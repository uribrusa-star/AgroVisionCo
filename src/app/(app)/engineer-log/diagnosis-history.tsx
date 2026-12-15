'use client';

import React, { useContext, useTransition, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar, ChevronRight, ExternalLink, FlaskConical, AlertTriangle, ImageIcon, Leaf, Stethoscope, Trash2 } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import type { DiagnosisLog } from '@/lib/types';
import { Progress } from '@/components/ui/progress';

export function DiagnosisHistory() {
    const { diagnosisLogs, loading, deleteDiagnosisLog, currentUser } = useContext(AppDataContext);
    const { toast } = useToast();
    const [isPending, startTransition] = useTransition();
    const [selectedLog, setSelectedLog] = useState<DiagnosisLog | null>(null);

    const canDelete = currentUser?.role === 'Productor' || currentUser?.role === 'Ingeniero Agronomo';

    const getProbabilityStyle = (prob: number) => {
        if (prob > 70) {
            return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
        }
        if (prob > 40) {
            return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
        }
        return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
    };

    const handleDelete = (logId: string) => {
        startTransition(() => {
            deleteDiagnosisLog(logId);
            toast({
                title: "Diagnóstico Eliminado",
                description: "El registro del diagnóstico ha sido eliminado.",
            });
            setSelectedLog(null);
        });
    };

    return (
        <>
            <Card className="w-full rounded-2xl border border-[#0D2618]/20 border-t-2 border-t-[#0D2618]/45 dark:border-primary/25 dark:border-t-primary/50 shadow-xs overflow-hidden bg-white dark:bg-card">
                <CardHeader className="pb-4 border-b border-stone-100 dark:border-stone-800/80 bg-[#FAF9F6] dark:bg-stone-900/40">
                    <div className="flex items-start gap-3">
                        <div className="p-2 rounded-xl bg-[#0D2618]/8 text-[#0D2618] dark:bg-primary/15 dark:text-primary shrink-0 mt-0.5">
                            <Stethoscope className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <CardTitle className="text-lg sm:text-xl font-bold tracking-tight text-[#0D2618] dark:text-foreground">
                                Historial de Diagnósticos
                            </CardTitle>
                            <div className="flex items-center justify-between gap-2 mt-1">
                                <CardDescription className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                                    Análisis de sanidad validados. Tocá un registro para ver el detalle.
                                </CardDescription>
                                {!loading && (
                                    <span className="shrink-0 text-[11px] font-semibold text-stone-500 dark:text-stone-400 bg-stone-200/70 dark:bg-stone-800 px-2 py-0.5 rounded-full tabular-nums">
                                        {diagnosisLogs.length} reg.
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-4">
                    <div className="h-[520px] overflow-y-auto pr-1 space-y-2.5">
                        {loading && Array.from({ length: 4 }).map((_, i) => (
                            <Skeleton key={`skel-${i}`} className="h-24 w-full rounded-xl" />
                        ))}

                        {!loading && diagnosisLogs.length === 0 && (
                            <div className="flex flex-col items-center justify-center h-44 rounded-xl border border-dashed border-stone-200 dark:border-stone-800 bg-[#FAF9F6]/60 dark:bg-stone-900/30 text-stone-500 text-sm text-center px-4">
                                <Leaf className="h-7 w-7 text-stone-300 dark:text-stone-700 mb-2" />
                                No hay diagnósticos guardados todavía.
                            </div>
                        )}

                        {!loading && diagnosisLogs.map(log => {
                            const mainDiagnosis = log.result.posiblesDiagnosticos.find(
                                d => d.nombre === log.result.diagnosticoPrincipal
                            );
                            const mainProb = mainDiagnosis?.probabilidad ?? 0;

                            return (
                                <div
                                    key={log.id}
                                    onClick={() => setSelectedLog(log)}
                                    className="group flex items-center gap-3 p-3 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-[#FAF9F6]/60 dark:bg-stone-900/30 hover:bg-[#FAF9F6] dark:hover:bg-stone-900/70 hover:border-[#0D2618]/30 dark:hover:border-primary/40 cursor-pointer transition-all"
                                >
                                    {log.imageUrl ? (
                                        <div className="w-14 h-14 rounded-xl overflow-hidden border border-stone-200/80 dark:border-stone-700 bg-stone-100 dark:bg-stone-900 shrink-0">
                                            <img
                                                src={log.imageUrl}
                                                alt={`Diagnóstico ${log.batchId}`}
                                                className="w-full h-full object-cover"
                                                loading="lazy"
                                            />
                                        </div>
                                    ) : (
                                        <div className="w-12 h-12 rounded-xl bg-[#0D2618]/8 dark:bg-primary/15 text-[#0D2618] dark:text-primary flex items-center justify-center shrink-0">
                                            <Leaf className="h-5 w-5" />
                                        </div>
                                    )}

                                    <div className="flex-1 min-w-0 space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#0D2618] text-white tracking-wide">
                                                {log.batchId}
                                            </span>
                                            <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                                                {new Date(log.date).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                            {log.userCorrection && (
                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                                    Corregido
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                                                {log.result.diagnosticoPrincipal}
                                            </p>
                                            {mainProb > 0 && (
                                                <Badge variant="outline" className={`text-[11px] font-semibold rounded-full px-2 py-0 border tabular-nums ${getProbabilityStyle(mainProb)}`}>
                                                    {mainProb}%
                                                </Badge>
                                            )}
                                        </div>

                                        {log.description && (
                                            <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-1">
                                                {log.description}
                                            </p>
                                        )}
                                    </div>

                                    <ChevronRight className="h-4 w-4 text-stone-400 group-hover:text-[#0D2618] dark:group-hover:text-primary shrink-0 transition-transform group-hover:translate-x-0.5" />
                                </div>
                            );
                        })}
                    </div>
                </CardContent>
            </Card>

            <Dialog open={!!selectedLog} onOpenChange={(isOpen) => !isOpen && setSelectedLog(null)}>
                <DialogContent className="sm:max-w-lg rounded-2xl p-0 overflow-hidden gap-0 max-h-[88vh] flex flex-col">
                    {selectedLog && (
                        <AlertDialog>
                            <DialogHeader className="p-5 pb-4 bg-[#FAF9F6] dark:bg-stone-900/50 border-b border-stone-200/70 dark:border-stone-800 text-left space-y-2">
                                <div className="flex items-center gap-2.5 pr-6">
                                    <div className="p-2 rounded-xl bg-[#0D2618]/10 text-[#0D2618] dark:bg-primary/15 dark:text-primary shrink-0">
                                        <Stethoscope className="h-4 w-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <DialogTitle className="text-base sm:text-lg font-bold text-[#0D2618] dark:text-foreground">
                                            Detalle del Diagnóstico de IA
                                        </DialogTitle>
                                        <DialogDescription className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                                            Resultado sanitario validado y guardado en historial
                                        </DialogDescription>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#0D2618] text-white">
                                        Lote {selectedLog.batchId}
                                    </span>
                                    <Badge className="bg-emerald-100 text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-full text-xs font-semibold">
                                        {selectedLog.result.diagnosticoPrincipal}
                                    </Badge>
                                    <span className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                                        <Calendar className="h-3.5 w-3.5" />
                                        {new Date(selectedLog.date).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}
                                    </span>
                                </div>
                            </DialogHeader>

                            <div className="p-5 overflow-y-auto flex-1 space-y-4">
                                {selectedLog.imageUrl && (
                                    <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/40 overflow-hidden">
                                        <div className="flex items-center justify-between px-3.5 py-2 border-b border-stone-200/60 dark:border-stone-800">
                                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                                <ImageIcon className="h-3.5 w-3.5" />
                                                Imagen Analizada
                                            </span>
                                            {!selectedLog.imageUrl.startsWith('data:') && (
                                                <a
                                                    href={selectedLog.imageUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D2618] dark:text-primary hover:underline"
                                                >
                                                    Abrir imagen
                                                    <ExternalLink className="h-3 w-3" />
                                                </a>
                                            )}
                                        </div>
                                        <div className="p-2 flex items-center justify-center bg-stone-100/70 dark:bg-stone-950/60">
                                            <img
                                                src={selectedLog.imageUrl}
                                                alt={`Planta analizada - Lote ${selectedLog.batchId}`}
                                                className="max-h-60 w-auto rounded-lg object-contain"
                                            />
                                        </div>
                                    </div>
                                )}

                                {selectedLog.description && (
                                    <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-[#FAF9F6]/70 dark:bg-stone-900/40 p-3.5 space-y-1">
                                        <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                            Descripción Observada
                                        </p>
                                        <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 leading-relaxed text-left">
                                            {selectedLog.description}
                                        </p>
                                    </div>
                                )}

                                <div className="space-y-2.5">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                        Posibles Diagnósticos
                                    </p>
                                    {selectedLog.result.posiblesDiagnosticos.map((diag) => (
                                        <div key={diag.nombre} className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900/30 p-3.5 space-y-1.5">
                                            <div className="flex justify-between items-center gap-2">
                                                <p className="font-semibold text-sm text-stone-900 dark:text-stone-100">{diag.nombre}</p>
                                                <span className="text-xs font-bold tabular-nums text-stone-600 dark:text-stone-300">
                                                    {diag.probabilidad}%
                                                </span>
                                            </div>
                                            <Progress
                                                value={diag.probabilidad}
                                                className="h-1.5"
                                                indicatorClassName={
                                                    diag.probabilidad > 70
                                                        ? 'bg-destructive'
                                                        : diag.probabilidad > 40
                                                        ? 'bg-amber-500'
                                                        : 'bg-[#0D2618]'
                                                }
                                            />
                                            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed pt-0.5 text-left">
                                                {diag.descripcion}
                                            </p>
                                        </div>
                                    ))}
                                </div>

                                <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-1.5">
                                    <div className="flex items-center gap-2 text-[#0D2618] dark:text-emerald-300 font-bold text-xs uppercase tracking-wider">
                                        <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                                        Recomendación de Experto
                                    </div>
                                    <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 leading-relaxed text-left">
                                        {selectedLog.result.recomendacionGeneral}
                                    </p>
                                </div>

                                {selectedLog.userCorrection && (
                                    <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 space-y-1.5">
                                        <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-xs uppercase tracking-wider">
                                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                            Corrección del Usuario
                                        </div>
                                        <p className="text-xs sm:text-sm text-amber-950 dark:text-amber-200 leading-relaxed text-left">
                                            {selectedLog.userCorrection}
                                        </p>
                                    </div>
                                )}
                            </div>

                            <DialogFooter className="flex-row items-center justify-between gap-2 p-4 border-t border-stone-200/70 dark:border-stone-800 bg-[#FAF9F6]/60 dark:bg-stone-900/40">
                                {canDelete ? (
                                    <AlertDialogTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            disabled={isPending}
                                            className="rounded-xl border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-900/60 dark:hover:bg-rose-950/40"
                                            title="Eliminar diagnóstico"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                            <span className="sr-only">Eliminar</span>
                                        </Button>
                                    </AlertDialogTrigger>
                                ) : <div />}
                                <Button onClick={() => setSelectedLog(null)} variant="outline" className="rounded-xl px-5">
                                    Cerrar
                                </Button>
                            </DialogFooter>

                            <AlertDialogContent className="rounded-2xl">
                                <AlertDialogHeader>
                                    <AlertDialogTitle>¿Está seguro de eliminar este diagnóstico?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Esta acción no se puede deshacer. El registro se eliminará permanentemente.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDelete(selectedLog.id)} className="rounded-xl bg-destructive hover:bg-destructive/90">
                                        Eliminar
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
