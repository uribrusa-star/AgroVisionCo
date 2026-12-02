'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { Loader2, UploadCloud } from 'lucide-react';
import { uploadImageFile } from '@/lib/image-upload-client';
import { useToast } from '@/hooks/use-toast';

export interface BackgroundUploadJobInput {
  label: string;
  files: File[];
  onComplete: (uploadedUrls: string[]) => Promise<void> | void;
}

interface ActiveUploadJob {
  id: string;
  label: string;
  total: number;
  completed: number;
}

interface UploadQueueContextValue {
  enqueueBackgroundUpload: (job: BackgroundUploadJobInput) => void;
  activeJobsCount: number;
}

const UploadQueueContext = createContext<UploadQueueContextValue>({
  enqueueBackgroundUpload: () => {},
  activeJobsCount: 0,
});

export function UploadQueueProvider({ children }: { children: React.ReactNode }) {
  const [jobs, setJobs] = useState<ActiveUploadJob[]>([]);
  const { toast } = useToast();

  const enqueueBackgroundUpload = useCallback(
    ({ label, files, onComplete }: BackgroundUploadJobInput) => {
      if (!files || files.length === 0) return;

      const jobId = `upload_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setJobs((prev) => [...prev, { id: jobId, label, total: files.length, completed: 0 }]);

      (async () => {
        try {
          const results = await Promise.allSettled(
            files.map(async (file) => {
              const url = await uploadImageFile(file);
              setJobs((prev) =>
                prev.map((j) =>
                  j.id === jobId ? { ...j, completed: Math.min(j.total, j.completed + 1) } : j
                )
              );
              return url;
            })
          );

          const uploadedUrls: string[] = [];
          let failedCount = 0;

          results.forEach((res) => {
            if (res.status === 'fulfilled' && res.value) {
              uploadedUrls.push(res.value);
            } else {
              failedCount += 1;
            }
          });

          if (uploadedUrls.length > 0) {
            await onComplete(uploadedUrls);
            toast({
              title:
                uploadedUrls.length === 1
                  ? 'Foto adjuntada'
                  : `${uploadedUrls.length} fotos adjuntadas`,
              description:
                failedCount > 0
                  ? `Se vincularon a "${label}" (${failedCount} no se pudieron subir).`
                  : `Las imágenes ya están disponibles en "${label}".`,
            });
          } else {
            toast({
              title: 'No se pudieron subir las fotos',
              description: `El registro "${label}" se guardó, pero falló la subida de imágenes. Podés adjuntarlas desde Editar.`,
              variant: 'destructive',
            });
          }
        } catch (error) {
          console.error('Background upload error:', error);
          toast({
            title: 'Error en subida en segundo plano',
            description: `El registro "${label}" quedó guardado, pero ocurrió un error al vincular las fotos.`,
            variant: 'destructive',
          });
        } finally {
          setJobs((prev) => prev.filter((j) => j.id !== jobId));
        }
      })();
    },
    [toast]
  );

  const totalPendingFiles = jobs.reduce((acc, j) => acc + (j.total - j.completed), 0);
  const totalFiles = jobs.reduce((acc, j) => acc + j.total, 0);
  const totalCompleted = jobs.reduce((acc, j) => acc + j.completed, 0);

  return (
    <UploadQueueContext.Provider
      value={{
        enqueueBackgroundUpload,
        activeJobsCount: jobs.length,
      }}
    >
      {children}

      {/* Indicador flotante sobrio AgTech B2B mientras hay fotos subiéndose en segundo plano */}
      {jobs.length > 0 && (
        <div
          className="fixed bottom-20 md:bottom-5 right-4 z-[900] max-w-[290px] bg-[#0D2618] text-white border border-white/15 rounded-xl px-3.5 py-2.5 shadow-2xl flex items-center gap-2.5 animate-in slide-in-from-bottom-3 fade-in duration-200"
          role="status"
          aria-live="polite"
        >
          <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold leading-tight flex items-center gap-1.5">
              <UploadCloud className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
              <span className="truncate">Subiendo en segundo plano</span>
            </p>
            <p className="text-[10.5px] text-stone-300 font-mono tabular-nums mt-0.5 truncate">
              {totalCompleted}/{totalFiles} {totalFiles === 1 ? 'foto' : 'fotos'} · {totalPendingFiles} restante{totalPendingFiles === 1 ? '' : 's'}
            </p>
          </div>
        </div>
      )}
    </UploadQueueContext.Provider>
  );
}

export function useUploadQueue() {
  return useContext(UploadQueueContext);
}
