'use client';

import React, { useContext, useTransition, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar, ChevronRight, Sparkles, Trash2, TrendingUp } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import type { PredictionLog } from '@/lib/types';

export function PredictionHistory() {
    const { predictionLogs, loading, deletePredictionLog, currentUser } = useContext(AppDataContext);
    const { toast } = useToast();
    const [isPending, startTransition] = useTransition();
    const [selectedLog, setSelectedLog] = useState<PredictionLog | null>(null);

    const canDelete = currentUser?.role === 'Productor' || currentUser?.role === 'Ingeniero Agronomo';

    const getConfidenceStyle = (confidence: 'Alta' | 'Media' | 'Baja') => {
        switch (confidence) {
            case 'Alta':
                return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
            case 'Media':
                return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
            case 'Baja':
                return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
            default:
                return 'bg-stone-100 text-stone-700 border-stone-200';
        }
    };

    const handleDelete = (logId: string) => {
        startTransition(() => {
            deletePredictionLog(logId);
            toast({
                title: "Predicción Eliminada",
                description: "El registro de la predicción ha sido eliminado.",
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
                            <TrendingUp className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <CardTitle className="text-lg sm:text-xl font-bold tracking-tight text-[#0D2618] dark:text-foreground">
                                Historial de Predicciones
                            </CardTitle>
                            <div className="flex items-center justify-between gap-2 mt-1">
                                <CardDescription className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                                    Últimos análisis de rendimiento. Tocá un registro para ver el detalle.
                                </CardDescription>
                                {!loading && (
                                    <span className="shrink-0 text-[11px] font-semibold text-stone-500 dark:text-stone-400 bg-stone-200/70 dark:bg-stone-800 px-2 py-0.5 rounded-full tabular-nums">
                                        {predictionLogs.length} reg.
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

                        {!loading && predictionLogs.length === 0 && (
                            <div className="flex flex-col items-center justify-center h-44 rounded-xl border border-dashed border-stone-200 dark:border-stone-800 bg-[#FAF9F6]/60 dark:bg-stone-900/30 text-stone-500 text-sm text-center px-4">
                                <TrendingUp className="h-7 w-7 text-stone-300 dark:text-stone-700 mb-2" />
                                No hay predicciones guardadas todavía.
                            </div>
                        )}

                        {!loading && predictionLogs.map(log => (
                            <div
                                key={log.id}
                                onClick={() => setSelectedLog(log)}
                                className="group flex items-center justify-between gap-3 p-3.5 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-[#FAF9F6]/60 dark:bg-stone-900/30 hover:bg-[#FAF9F6] dark:hover:bg-stone-900/70 hover:border-[#0D2618]/30 dark:hover:border-primary/40 cursor-pointer transition-all"
                            >
                                <div className="space-y-2 flex-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#0D2618] text-white tracking-wide">
                                            {log.batchId}
                                        </span>
                                        <Badge variant="outline" className={`text-[11px] font-semibold rounded-full px-2.5 py-0 border ${getConfidenceStyle(log.confidence)}`}>
                                            Confianza {log.confidence}
                                        </Badge>
                                        <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                                            {new Date(log.date).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
                                    <p className="text-xs sm:text-sm font-medium line-clamp-2 text-stone-800 dark:text-stone-200 leading-snug">
                                        {log.prediction}
                                    </p>
                                </div>
                                <ChevronRight className="h-4 w-4 text-stone-400 group-hover:text-[#0D2618] dark:group-hover:text-primary shrink-0 transition-transform group-hover:translate-x-0.5" />
                            </div>
                        ))}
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
                                        <Sparkles className="h-4 w-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <DialogTitle className="text-base sm:text-lg font-bold text-[#0D2618] dark:text-foreground">
                                            Detalle de la Predicción
                                        </DialogTitle>
                                        <DialogDescription className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                                            Proyección de rendimiento generada por IA
                                        </DialogDescription>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#0D2618] text-white">
                                        Lote {selectedLog.batchId}
                                    </span>
                                    <Badge variant="outline" className={`text-xs font-semibold rounded-full border ${getConfidenceStyle(selectedLog.confidence)}`}>
                                        Confianza {selectedLog.confidence}
                                    </Badge>
                                    <span className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                                        <Calendar className="h-3.5 w-3.5" />
                                        {new Date(selectedLog.date).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}
                                    </span>
                                </div>
                            </DialogHeader>

                            <div className="p-5 overflow-y-auto flex-1 space-y-4">
                                <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-[#FAF9F6]/70 dark:bg-stone-900/40 p-4 space-y-2">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                        Análisis y Proyección
                                    </p>
                                    <p className="text-sm sm:text-[15px] text-stone-800 dark:text-stone-100 leading-relaxed whitespace-pre-wrap text-left">
                                        {selectedLog.prediction}
                                    </p>
                                </div>
                            </div>

                            <DialogFooter className="flex-row items-center justify-between gap-2 p-4 border-t border-stone-200/70 dark:border-stone-800 bg-[#FAF9F6]/60 dark:bg-stone-900/40">
                                {canDelete ? (
                                    <AlertDialogTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            disabled={isPending}
                                            className="rounded-xl border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-900/60 dark:hover:bg-rose-950/40"
                                            title="Eliminar predicción"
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
                                    <AlertDialogTitle>¿Está seguro de eliminar esta predicción?</AlertDialogTitle>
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
