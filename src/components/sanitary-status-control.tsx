'use client';

import React, { useContext, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2, Save } from 'lucide-react';
import { format } from 'date-fns';
import { AppDataContext } from '@/context/app-data-context';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { AgronomistLog, SanitaryStatus } from '@/lib/types';
import { getSanitaryStatus } from '@/lib/types';

interface SanitaryStatusControlProps {
  log: AgronomistLog;
  onUpdated?: (updated: AgronomistLog) => void;
}

const STATUS_OPTIONS: {
  value: SanitaryStatus;
  label: string;
  icon: React.ElementType;
  activeClass: string;
}[] = [
  {
    value: 'active',
    label: 'Activo',
    icon: AlertTriangle,
    activeClass: 'bg-red-600 text-white border-red-600',
  },
  {
    value: 'monitoring',
    label: 'En evaluación',
    icon: Clock,
    activeClass: 'bg-amber-600 text-white border-amber-600',
  },
  {
    value: 'resolved',
    label: 'Solucionado',
    icon: CheckCircle2,
    activeClass: 'bg-[#0D2618] text-white border-[#0D2618] dark:bg-emerald-700 dark:border-emerald-700',
  },
];

export function SanitaryStatusControl({ log, onUpdated }: SanitaryStatusControlProps) {
  const { currentUser, editAgronomistLog } = useContext(AppDataContext);
  const { toast } = useToast();

  const currentStatus = getSanitaryStatus(log);
  const [draftStatus, setDraftStatus] = useState<SanitaryStatus>(currentStatus);
  const [draftNotes, setDraftNotes] = useState<string>(log.resolutionNotes || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraftStatus(getSanitaryStatus(log));
    setDraftNotes(log.resolutionNotes || '');
  }, [log.id, log.sanitaryStatus, log.resolved, log.resolutionNotes]);

  const canEdit =
    currentUser?.role === 'Productor' ||
    currentUser?.role === 'Ingeniero Agronomo' ||
    currentUser?.role === 'SuperAdmin';

  const hasChanges =
    draftStatus !== currentStatus || draftNotes.trim() !== (log.resolutionNotes || '').trim();

  const handleSave = async () => {
    if (!editAgronomistLog || isSaving) return;
    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedLog: AgronomistLog = {
        ...log,
        sanitaryStatus: draftStatus,
        resolved: draftStatus === 'resolved',
        resolvedAt:
          draftStatus === 'resolved' ? log.resolvedAt || nowIso : undefined,
        resolutionNotes: draftNotes.trim() || undefined,
        statusUpdatedAt: nowIso,
        statusUpdatedBy: currentUser?.name || currentUser?.role || 'Usuario',
      };

      await editAgronomistLog(updatedLog);
      onUpdated?.(updatedLog);

      const labelMap: Record<SanitaryStatus, string> = {
        active: 'Activo',
        monitoring: 'En evaluación',
        resolved: 'Solucionado',
      };

      toast({
        title: 'Seguimiento Actualizado',
        description: `El foco quedó marcado como "${labelMap[draftStatus]}".`,
      });
    } catch (error) {
      console.error('Error updating sanitary status:', error);
      toast({
        title: 'Error',
        description: 'No se pudo actualizar el estado del foco sanitario.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (!canEdit) {
    if (!log.resolutionNotes && !log.statusUpdatedAt) return null;
    return (
      <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
          Nota de Seguimiento / Resolución
        </p>
        {log.resolutionNotes && (
          <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-wrap">
            {log.resolutionNotes}
          </p>
        )}
        {log.statusUpdatedAt && (
          <p className="text-[10px] text-stone-500 font-mono tabular-nums">
            Actualizado el {format(new Date(log.statusUpdatedAt), 'dd/MM/yyyy HH:mm')}
            {log.statusUpdatedBy ? ` por ${log.statusUpdatedBy}` : ''}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/70 border border-stone-200/90 dark:border-stone-800 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
          Gestión de Seguimiento
        </p>
        {log.statusUpdatedAt && (
          <span className="text-[10px] text-stone-400 font-mono tabular-nums">
            Últ. cambio: {format(new Date(log.statusUpdatedAt), 'dd/MM HH:mm')}
            {log.statusUpdatedBy ? ` · ${log.statusUpdatedBy}` : ''}
          </span>
        )}
      </div>

      {/* Selector de 3 estados */}
      <div className="grid grid-cols-3 gap-1.5">
        {STATUS_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const isActive = draftStatus === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={isSaving}
              onClick={() => setDraftStatus(opt.value)}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-semibold border transition-all whitespace-nowrap ${
                isActive
                  ? `${opt.activeClass} shadow-2xs`
                  : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Nota opcional de evolución o cierre */}
      <Textarea
        value={draftNotes}
        onChange={(e) => setDraftNotes(e.target.value)}
        placeholder="Nota de evolución o cierre (opcional, ej. 'Se aplicó fungicida, se reevalúa en 5 días')..."
        rows={2}
        disabled={isSaving}
        className="text-xs bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800 resize-none min-h-[56px]"
      />

      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          disabled={!hasChanges || isSaving}
          onClick={handleSave}
          className="h-7 px-3 text-xs font-semibold gap-1.5 bg-[#0D2618] hover:bg-[#153e27] text-white disabled:opacity-45"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Guardando...
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" />
              Guardar seguimiento
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
