'use client';

import React, { useRef, useState } from 'react';
import { FileText, Upload, ExternalLink, Trash2, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { LabAnalysisPdf } from '@/lib/types';

interface LabAnalysisPdfSectionProps {
  type: 'water' | 'soil';
  pdf?: LabAnalysisPdf | null;
  mode: 'card' | 'editor';
  onUpdated?: (pdf: LabAnalysisPdf | null) => void;
}

export function LabAnalysisPdfSection({
  type,
  pdf,
  mode,
  onUpdated,
}: LabAnalysisPdfSectionProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const { toast } = useToast();

  const label = type === 'water' ? 'Análisis de Agua' : 'Análisis de Suelo';
  const viewUrl = `/api/establishment/analysis-pdf?type=${type}`;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      toast({
        title: 'Formato no válido',
        description: 'Solo se permiten archivos PDF (.pdf).',
        variant: 'destructive',
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: 'Archivo demasiado grande',
        description: 'El PDF no puede superar los 5 MB.',
        variant: 'destructive',
      });
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('type', type);
      formData.append('file', file);

      const res = await fetch('/api/establishment/analysis-pdf', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'No se pudo cargar el archivo PDF.');
      }

      onUpdated?.(data.pdf);
      toast({
        title: `${label} cargado`,
        description: 'El PDF fue procesado y sus datos ya están disponibles para el Chat Experto.',
      });
    } catch (error: any) {
      toast({
        title: 'Error al subir PDF',
        description: error?.message || 'Ocurrió un error al procesar el archivo.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/establishment/analysis-pdf?type=${type}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'No se pudo eliminar el PDF.');
      }
      onUpdated?.(null);
      toast({
        title: 'PDF eliminado',
        description: `Se quitó el archivo de ${label.toLowerCase()}.`,
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error?.message || 'No se pudo eliminar el archivo.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  if (mode === 'card') {
    if (!pdf) return null;
    return (
      <div className="mt-2 pt-2 border-t border-stone-200/70 dark:border-stone-800/80">
        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 px-2.5 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md bg-[#0D2618]/5 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 flex items-center justify-center shrink-0 text-[#0D2618] dark:text-emerald-400">
              <FileText className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0D2618] dark:text-stone-100 truncate" title={pdf.fileName}>
                {pdf.fileName}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <Sparkles className="h-2.5 w-2.5" />
                  Disponible para IA
                </span>
                {pdf.uploadedAt && (
                  <span className="text-[10px] font-mono text-stone-400">
                    · {new Date(pdf.uploadedAt).toLocaleDateString('es-AR')}
                  </span>
                )}
              </div>
            </div>
          </div>
          <a
            href={viewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-[#0D2618] dark:text-stone-200 bg-white dark:bg-stone-950 border border-stone-200/90 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
          >
            <span>Ver PDF</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/50 p-3.5 space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#0D2618] dark:text-stone-100 flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-[#0D2618] dark:text-emerald-400" />
            Informe de Laboratorio (PDF)
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
            Cargá 1 PDF (máx. 5 MB). La IA extraerá los valores para asistirte en el Chat Experto.
          </p>
        </div>
      </div>

      {isUploading ? (
        <div className="flex items-center gap-2.5 rounded-lg bg-white dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 px-3 py-2.5 text-xs text-stone-600 dark:text-stone-300">
          <Loader2 className="h-4 w-4 animate-spin text-[#0D2618] dark:text-emerald-400 shrink-0" />
          <span>Subiendo y leyendo valores con IA...</span>
        </div>
      ) : pdf ? (
        <div className="rounded-lg bg-white dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0D2618] dark:text-stone-100 truncate" title={pdf.fileName}>
                {pdf.fileName}
              </p>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                <Sparkles className="h-2.5 w-2.5" />
                Leído por IA · {new Date(pdf.uploadedAt).toLocaleDateString('es-AR')}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={viewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center h-8 px-2.5 rounded-md text-xs font-medium border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200"
                title="Abrir PDF"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => inputRef.current?.click()}
                disabled={isDeleting}
                className="h-8 px-2.5 text-xs"
              >
                Reemplazar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleDelete}
                disabled={isDeleting}
                className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 dark:border-rose-900"
                title="Eliminar PDF"
              >
                {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          className="w-full h-9 text-xs font-semibold gap-2 bg-white dark:bg-stone-950 border-dashed border-stone-300 dark:border-stone-700 hover:border-[#0D2618] text-[#0D2618] dark:text-stone-200"
        >
          <Upload className="h-3.5 w-3.5" />
          Subir PDF de {label}
        </Button>
      )}
    </div>
  );
}
