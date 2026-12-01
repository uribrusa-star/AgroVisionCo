'use client';

import React from 'react';
import { Award, ShieldCheck, Droplet, Leaf, Package, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import type { BpaChecklistKey, BpaItemStatus, EstablishmentData } from '@/lib/types';
import { getResolvedBpaChecklist } from '@/lib/types';

export const BPA_CRITERIA_DEFINITIONS: {
  key: BpaChecklistKey;
  title: string;
  description: string;
  icon: React.ElementType;
}[] = [
  {
    key: 'officialAudit',
    title: 'Auditoría Oficial del Establecimiento',
    description: 'Inspección técnica de lotes, registros fitosanitarios y empaque.',
    icon: Award,
  },
  {
    key: 'phiCompliance',
    title: 'Carencia PHI Cumplida',
    description: 'Período de carencia fitosanitaria verificado antes del corte.',
    icon: ShieldCheck,
  },
  {
    key: 'safeWaterIrrigation',
    title: 'Agua y Riego Seguro',
    description: 'Riego por goteo y análisis periódico de fuentes de agua.',
    icon: Droplet,
  },
  {
    key: 'integratedPestManagement',
    title: 'Manejo Integrado (MIP)',
    description: 'Monitoreo continuo de plagas y priorización de control biológico.',
    icon: Leaf,
  },
  {
    key: 'harvestHygiene',
    title: 'Higiene de Recolección',
    description: 'Manipulación protegida, bandejas higiénicas y despacho ágil.',
    icon: Package,
  },
];

interface AdminBpaChecklistControlProps {
  establishment: EstablishmentData;
  onToggleSeal: (newValue: boolean) => Promise<void> | void;
  onChangeItemStatus: (key: BpaChecklistKey, status: BpaItemStatus) => Promise<void> | void;
  onApplyAllStatus: (status: BpaItemStatus) => Promise<void> | void;
  disabled?: boolean;
}

export function AdminBpaChecklistControl({
  establishment,
  onToggleSeal,
  onChangeItemStatus,
  onApplyAllStatus,
  disabled = false,
}: AdminBpaChecklistControlProps) {
  const hasSeal = Boolean(establishment.hasGoodPracticesSeal);
  const checklist = getResolvedBpaChecklist(establishment, true);
  const values = Object.values(checklist);
  const verifiedCount = values.filter((s) => s === 'verified').length;
  const inProgressCount = values.filter((s) => s === 'in_progress').length;
  const unverifiedCount = values.filter((s) => s === 'unverified').length;

  const statusOptions: {
    value: BpaItemStatus;
    label: string;
    icon: React.ElementType;
    activeClass: string;
  }[] = [
    {
      value: 'verified',
      label: 'Verificado',
      icon: CheckCircle2,
      activeClass: 'bg-[#0F2A1D] text-white border-[#0F2A1D] dark:bg-emerald-700 dark:border-emerald-700',
    },
    {
      value: 'in_progress',
      label: 'En proceso',
      icon: Clock,
      activeClass: 'bg-amber-600 text-white border-amber-600',
    },
    {
      value: 'unverified',
      label: 'Sin verificar',
      icon: XCircle,
      activeClass: 'bg-red-600 text-white border-red-600',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Cabecera de estado maestro y acciones rápidas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700/80">
        <div className="flex items-center gap-3 min-w-0">
          <Switch
            checked={hasSeal}
            disabled={disabled}
            onCheckedChange={(checked) => onToggleSeal(checked)}
            className="data-[state=checked]:bg-[#0F2A1D] dark:data-[state=checked]:bg-emerald-600 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                Mostrar Tarjeta BPA en Historia de la Frutilla
              </span>
              <Badge
                variant="outline"
                className={`text-[10px] font-mono ${
                  verifiedCount === 5
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                    : unverifiedCount > 0
                      ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
                      : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                }`}
              >
                {verifiedCount}/5 verificados
                {inProgressCount > 0 ? ` · ${inProgressCount} en proceso` : ''}
                {unverifiedCount > 0 ? ` · ${unverifiedCount} sin verificar` : ''}
              </Badge>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Define el color e ícono de cada criterio que ve el consumidor al abrir el sello BPA.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => onApplyAllStatus('verified')}
            className="h-7 text-[11px] px-2.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
          >
            Tildar todos (5/5)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => onApplyAllStatus('in_progress')}
            className="h-7 text-[11px] px-2.5 border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/40"
          >
            En proceso
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => onApplyAllStatus('unverified')}
            className="h-7 text-[11px] px-2.5 border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
          >
            Destildar todos
          </Button>
        </div>
      </div>

      {/* Lista de los 5 criterios */}
      <div className="space-y-2.5">
        {BPA_CRITERIA_DEFINITIONS.map((item) => {
          const ItemIcon = item.icon;
          const currentStatus = checklist[item.key];

          const rowBorderClass =
            currentStatus === 'verified'
              ? 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900'
              : currentStatus === 'in_progress'
                ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/30 dark:bg-amber-950/15'
                : 'border-red-200 dark:border-red-900/60 bg-red-50/30 dark:bg-red-950/15';

          const iconClass =
            currentStatus === 'verified'
              ? 'bg-[#0F2A1D] text-emerald-300'
              : currentStatus === 'in_progress'
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                : 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300';

          return (
            <div
              key={item.key}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${rowBorderClass}`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconClass}`}>
                  <ItemIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-xs sm:text-sm text-stone-900 dark:text-stone-100 leading-snug">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug mt-0.5">
                    {item.description}
                  </p>
                </div>
              </div>

              {/* Selector de 3 estados (Verde / Ámbar / Rojo) */}
              <div className="grid grid-cols-3 gap-1 shrink-0 sm:w-auto w-full">
                {statusOptions.map((opt) => {
                  const OptIcon = opt.icon;
                  const isActive = currentStatus === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={disabled}
                      onClick={() => onChangeItemStatus(item.key, opt.value)}
                      className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                        isActive
                          ? `${opt.activeClass} shadow-xs`
                          : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <OptIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
