
'use client';

import React, { useContext } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Trash2, Edit, Map, Sprout, Calendar, Ruler, Flag, RotateCcw } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { Batch } from '@/lib/types';

const safeFormatDate = (dateVal?: string | null): string => {
  if (!dateVal) return '';
  try {
    const d = new Date(dateVal);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-ES');
  } catch {
    return '';
  }
};

const safeFormatDateForInput = (dateVal?: string | null): string => {
  if (!dateVal) return '';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
  } catch {
    return '';
  }
};

const EditBatchSchema = z.object({
  id: z.string(),
  preloadedDate: z.string().optional().default(''),
  varieties: z.array(z.object({
    name: z.string().optional().default(''),
    plantCount: z.number().optional().nullable().or(z.literal(0)).transform(val => (val === 0 || val === null) ? undefined : val),
    area: z.number().optional().nullable().or(z.literal(0)).transform(val => (val === 0 || val === null) ? undefined : val),
    plantingDate: z.string().optional().nullable().transform(val => val || undefined),
  })).min(1, "Debe añadir al menos una variedad"),
});

type EditBatchValues = z.infer<typeof EditBatchSchema>;

export function BatchHistory() {
  const { loading, batches, deleteBatch, editBatch, currentUser, harvests } = useContext(AppDataContext);
  const { toast } = useToast();
  const [editingBatch, setEditingBatch] = React.useState<Batch | null>(null);
  const [viewingBatch, setViewingBatch] = React.useState<Batch | null>(null);
  
  const editForm = useForm<EditBatchValues>({
    resolver: zodResolver(EditBatchSchema),
  });

  const { fields, append, remove } = useFieldArray({
    control: editForm.control,
    name: "varieties",
  });

  React.useEffect(() => {
    if (editingBatch) {
      editForm.reset({
        id: editingBatch.id,
        preloadedDate: safeFormatDateForInput(editingBatch.preloadedDate) || new Date().toISOString().split('T')[0],
        varieties: editingBatch.varieties && editingBatch.varieties.length > 0 
          ? editingBatch.varieties.map(v => ({
              name: v.name || '',
              plantCount: v.plantCount ?? undefined,
              area: v.area ?? undefined,
              plantingDate: safeFormatDateForInput(v.plantingDate),
            })) 
          : [{ name: '', plantCount: undefined, area: undefined, plantingDate: '' }],
      });
    }
  }, [editingBatch, editForm]);

  const onEditSubmit = async (data: EditBatchValues) => {
    if (!editingBatch) return;
    
    // Si la fecha solo tiene YYYY-MM-DD (length 10), le agregamos el mediodía UTC 
    const safePreloadedDate = (data.preloadedDate && data.preloadedDate.length === 10) 
      ? `${data.preloadedDate}T12:00:00.000Z` 
      : (data.preloadedDate || editingBatch.preloadedDate || new Date().toISOString());
    
    const safeVarieties = data.varieties.map(v => ({
      name: v.name?.trim() || '',
      plantCount: v.plantCount,
      area: v.area,
      plantingDate: v.plantingDate && v.plantingDate.length === 10
        ? `${v.plantingDate}T12:00:00.000Z`
        : (v.plantingDate || undefined)
    }));
    
    const isCompleted = safeVarieties.some(v => Boolean(v.name && v.plantCount));

    await editBatch({
      ...editingBatch,
      status: isCompleted ? 'completed' : 'pending',
      preloadedDate: safePreloadedDate,
      varieties: safeVarieties,
    });

    toast({
      title: "Lote Actualizado",
      description: `Los datos del lote ${data.id} han sido guardados exitosamente.`,
    });
    setEditingBatch(null);
  };

  if (!currentUser) return null; // Guard clause
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo' || currentUser.role === 'Encargado';

  const handleDelete = (batchId: string) => {
    deleteBatch(batchId);
    toast({
      title: "Lote Eliminado",
      description: `El lote ${batchId} ha sido eliminado exitosamente.`,
    });
  };

  const handleToggleCampaignStatus = async (batch: Batch) => {
    const isClosing = batch.campaignStatus !== 'closed';
    const updatedBatch: Batch = {
      ...batch,
      campaignStatus: isClosing ? 'closed' : 'active',
      campaignClosedDate: isClosing ? new Date().toISOString() : undefined,
    };

    await editBatch(updatedBatch);
    setViewingBatch(updatedBatch);
    toast({
      title: isClosing ? "Campaña Cerrada" : "Campaña Reabierta",
      description: isClosing
        ? `El lote ${batch.id} fue marcado con campaña cerrada.`
        : `El lote ${batch.id} volvió a estado activo.`,
    });
  };
  
  const getBatchHarvestStatus = (batchId: string) => {
      return harvests.some(h => h.batchNumber === batchId || h.batchNumber.split(',').map(s => s.trim()).includes(batchId)) ? 'completed' : 'pending';
  };

  const isBatchIncomplete = (batch: Batch) => {
      if (!batch.varieties || batch.varieties.length === 0) return true;
      return batch.varieties.some(v => !v.name?.trim() || !v.plantCount);
  };

  const sortedBatches = [...batches].sort((a, b) => {
    const timeA = a.preloadedDate ? new Date(a.preloadedDate).getTime() : 0;
    const timeB = b.preloadedDate ? new Date(b.preloadedDate).getTime() : 0;
    return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA);
  });

  return (
    <Card className="w-full">
        <CardHeader>
            <CardTitle className="flex items-center gap-2">
                <Map className="w-5 h-5 text-primary" />
                Lotes del Establecimiento
            </CardTitle>
            <CardDescription>
                Consulte los lotes delimitados en el mapa, su estado agronómico y complete los datos pendientes de siembra o variedades.
            </CardDescription>
        </CardHeader>
        <CardContent>
            <div className="flex flex-col gap-2 max-h-[500px] overflow-auto pr-2">
                {loading ? (
                    Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)
                ) : sortedBatches.length === 0 ? (
                    <div className="text-center text-muted-foreground p-8 bg-muted/20 rounded-xl border border-dashed">
                        No hay lotes registrados. Puede delimitar nuevos lotes desde el mapa en la sección Establecimiento.
                    </div>
                ) : (
                    sortedBatches.map(batch => {
                        const harvestStatus = getBatchHarvestStatus(batch.id);
                        const isIncomplete = isBatchIncomplete(batch);
                        const varietyNames = (batch.varieties || [])
                            .map(v => v.name?.trim())
                            .filter(Boolean)
                            .join(', ');
                        const totalPlants = (batch.varieties || []).reduce((sum, v) => sum + (v.plantCount || 0), 0);
                        const totalArea = (batch.varieties || []).reduce((sum, v) => sum + (v.area || 0), 0);
                        const firstPlantingDate = batch.varieties?.find(v => v.plantingDate)?.plantingDate;

                        return (
                            <div 
                                key={batch.id} 
                                className="shrink-0 group flex items-center justify-between p-3.5 rounded-lg border bg-card text-card-foreground shadow-sm hover:border-primary/50 hover:bg-muted/30 transition-all cursor-pointer w-full min-w-0 overflow-hidden"
                                onClick={() => setViewingBatch(batch)}
                            >
                                <div className="flex items-center gap-3 min-w-0 w-full overflow-hidden">
                                    <div className="shrink-0 flex items-center justify-center">
                                        <Badge variant="secondary" className="w-10 h-10 p-0 flex items-center justify-center rounded-full shrink-0 bg-primary/10 text-primary">
                                            <Map className="h-5 w-5" />
                                        </Badge>
                                    </div>
                                    <div className="min-w-0 flex flex-col justify-center flex-1">
                                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                                            <span className="font-semibold text-sm truncate leading-none">Lote {batch.id}</span>
                                            <Badge variant={harvestStatus === 'completed' ? 'default' : 'secondary'} className="text-[10px] px-1.5 py-0 h-4 leading-tight">
                                                {harvestStatus === 'completed' ? 'Cosechado' : 'Pendiente de Cosecha'}
                                            </Badge>
                                            {isIncomplete ? (
                                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 leading-tight bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-300">
                                                    Datos Pendientes
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 leading-tight bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-300">
                                                    Completo
                                                </Badge>
                                            )}
                                            {batch.campaignStatus === 'closed' && (
                                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 leading-tight bg-stone-200/70 text-stone-700 dark:bg-stone-800 dark:text-stone-300 border-stone-300 dark:border-stone-700">
                                                    Campaña cerrada
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="text-xs text-muted-foreground truncate leading-tight w-full block">
                                            <span className="font-medium text-foreground">
                                                {varietyNames || 'Sin variedad definida'}
                                            </span>
                                            {totalArea > 0 && (
                                                <>
                                                    <span className="mx-1.5 opacity-50">•</span>
                                                    <span>{totalArea} ha</span>
                                                </>
                                            )}
                                            {totalPlants > 0 && (
                                                <>
                                                    <span className="mx-1.5 opacity-50">•</span>
                                                    <span>{totalPlants.toLocaleString('es-AR')} plantas</span>
                                                </>
                                            )}
                                            {firstPlantingDate && (
                                                <>
                                                    <span className="mx-1.5 opacity-50">•</span>
                                                    Plantación: <span>{safeFormatDate(firstPlantingDate)}</span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )
                    })
                )}
            </div>
        </CardContent>

        {/* Modal: Detalles del Lote */}
        <Dialog open={!!viewingBatch} onOpenChange={(open) => !open && setViewingBatch(null)}>
            <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-lg max-h-[90vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-card">
                {viewingBatch && (() => {
                    const harvestStatus = getBatchHarvestStatus(viewingBatch.id);
                    const totalPlants = (viewingBatch.varieties || []).reduce((sum, v) => sum + (v.plantCount || 0), 0);
                    const totalArea = (viewingBatch.varieties || []).reduce((sum, v) => sum + (v.area || 0), 0);

                    return (
                        <>
                            <DialogHeader className="px-5 pt-5 pb-4 border-b border-stone-100 dark:border-stone-800/80 text-left pr-12 space-y-1.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0D2618] dark:bg-primary text-white text-xs font-mono font-bold">
                                        <Map className="h-3.5 w-3.5" />
                                        Lote {viewingBatch.id}
                                    </span>
                                    <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                            viewingBatch.campaignStatus === 'closed'
                                                ? 'bg-stone-200/80 text-stone-700 border-stone-300 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700'
                                                : harvestStatus === 'completed'
                                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                                    : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                        }`}
                                    >
                                        {viewingBatch.campaignStatus === 'closed'
                                            ? 'Campaña cerrada'
                                            : harvestStatus === 'completed'
                                                ? 'En producción'
                                                : 'Pendiente de cosecha'}
                                    </span>
                                </div>
                                <DialogTitle className="text-xl font-bold text-[#0D2618] dark:text-stone-100 text-left leading-tight">
                                    Detalles del Lote
                                </DialogTitle>
                                <DialogDescription className="text-xs sm:text-sm text-left">
                                    Variedades plantadas, superficie y datos agronómicos registrados.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto overflow-x-hidden">
                                {/* Resumen compacto */}
                                <div className="grid grid-cols-3 gap-2.5">
                                    <div className="rounded-xl bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1">
                                            <Ruler className="h-3 w-3" /> Superficie
                                        </p>
                                        <p className="text-sm sm:text-base font-mono tabular-nums font-bold text-[#0D2618] dark:text-stone-100 mt-1">
                                            {totalArea > 0 ? `${totalArea.toLocaleString('es-AR', { maximumFractionDigits: 2 })} ha` : 's/d'}
                                        </p>
                                    </div>
                                    <div className="rounded-xl bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1">
                                            <Sprout className="h-3 w-3" /> Plantas
                                        </p>
                                        <p className="text-sm sm:text-base font-mono tabular-nums font-bold text-[#0D2618] dark:text-stone-100 mt-1">
                                            {totalPlants > 0 ? totalPlants.toLocaleString('es-AR') : 's/d'}
                                        </p>
                                    </div>
                                    <div className="rounded-xl bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1">
                                            <Calendar className="h-3 w-3" /> Alta
                                        </p>
                                        <p className="text-xs sm:text-sm font-mono tabular-nums font-bold text-[#0D2618] dark:text-stone-100 mt-1.5">
                                            {safeFormatDate(viewingBatch.preloadedDate) || 's/d'}
                                        </p>
                                    </div>
                                </div>

                                {/* Variedades */}
                                <div className="space-y-2.5">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                                        Variedades Plantadas ({viewingBatch.varieties?.length || 0})
                                    </h4>
                                    {viewingBatch.varieties && viewingBatch.varieties.length > 0 ? (
                                        <div className="space-y-2">
                                            {viewingBatch.varieties.map((v, i) => (
                                                <div
                                                    key={i}
                                                    className="rounded-xl border border-stone-200/85 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/50 p-3.5 space-y-1.5"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-bold text-sm sm:text-base text-[#0D2618] dark:text-stone-100">
                                                            {v.name?.trim() || <span className="italic text-muted-foreground font-normal">Variedad sin asignar</span>}
                                                        </span>
                                                        {v.area !== undefined && v.area > 0 && (
                                                            <span className="shrink-0 text-xs font-mono tabular-nums font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-stone-950 border border-stone-200/90 dark:border-stone-800 text-[#0D2618] dark:text-stone-200">
                                                                {v.area} ha
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
                                                        {v.plantCount !== undefined && v.plantCount > 0 && (
                                                            <span className="font-mono tabular-nums">
                                                                <strong className="text-stone-800 dark:text-stone-200">{v.plantCount.toLocaleString('es-AR')}</strong> plantas
                                                            </span>
                                                        )}
                                                        {v.plantingDate && (
                                                            <span className="font-mono tabular-nums">
                                                                Plantación: <strong className="text-stone-800 dark:text-stone-200">{safeFormatDate(v.plantingDate)}</strong>
                                                            </span>
                                                        )}
                                                        {(!v.plantCount && !v.plantingDate && !v.area) && (
                                                            <span className="italic text-muted-foreground">Sin datos de superficie o plantas cargados.</span>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center p-6 rounded-xl border border-dashed border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/40 text-xs sm:text-sm text-muted-foreground">
                                            No hay variedades registradas en este lote. Tocá <strong>Editar Lote</strong> para completar los datos.
                                        </div>
                                    )}
                                </div>

                                {/* Estado de Campaña */}
                                {canManage && (
                                    <div className="rounded-xl border border-stone-200/85 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="space-y-0.5 min-w-0">
                                            <p className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300">
                                                Estado de Campaña
                                            </p>
                                            <p className="text-xs text-stone-500 dark:text-stone-400 leading-snug">
                                                {viewingBatch.campaignStatus === 'closed'
                                                    ? `Campaña cerrada${viewingBatch.campaignClosedDate ? ` el ${safeFormatDate(viewingBatch.campaignClosedDate)}` : ''}. Podés reabrirla si retomás actividad.`
                                                    : 'Campaña en curso. Cerrala cuando finalice la cosecha de este lote.'}
                                            </p>
                                        </div>

                                        {viewingBatch.campaignStatus === 'closed' ? (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => handleToggleCampaignStatus(viewingBatch)}
                                                className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5 shrink-0 border-[#0D2618]/30 text-[#0D2618] hover:bg-[#0D2618]/5 dark:border-primary/40 dark:text-primary"
                                            >
                                                <RotateCcw className="h-3.5 w-3.5" />
                                                Reabrir Campaña
                                            </Button>
                                        ) : (
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5 shrink-0 border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                                                    >
                                                        <Flag className="h-3.5 w-3.5" />
                                                        Cerrar Campaña
                                                    </Button>
                                                </AlertDialogTrigger>
                                                <AlertDialogContent className="max-w-[90vw] sm:max-w-md rounded-2xl">
                                                    <AlertDialogHeader className="text-left">
                                                        <AlertDialogTitle>¿Cerrar la campaña del lote {viewingBatch.id}?</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            El lote pasará a mostrarse como <strong>Campaña cerrada</strong> en Trazabilidad y reportes. No se borrará ningún registro y podrás reabrirlo más adelante si lo necesitás.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
                                                        <AlertDialogAction
                                                            onClick={() => handleToggleCampaignStatus(viewingBatch)}
                                                            className="rounded-xl bg-[#0D2618] hover:bg-[#143a25] text-white"
                                                        >
                                                            Confirmar Cierre
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        )}
                                    </div>
                                )}
                            </div>

                            <DialogFooter className="flex flex-row items-center justify-between gap-2 w-full px-5 py-3.5 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800">
                                {canManage ? (
                                    <div className="flex items-center gap-2">
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="icon"
                                                    className="h-9 w-9 shrink-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 dark:border-rose-900"
                                                    title="Eliminar lote"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                    <span className="sr-only">Eliminar</span>
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent className="max-w-[90vw] sm:max-w-md rounded-xl">
                                                <AlertDialogHeader className="text-left">
                                                    <AlertDialogTitle>¿Eliminar el lote {viewingBatch.id}?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        Esta acción no se puede deshacer. Se eliminará permanentemente el lote de los registros.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                                    <AlertDialogAction
                                                        onClick={() => {
                                                            handleDelete(viewingBatch.id);
                                                            setViewingBatch(null);
                                                        }}
                                                        className="bg-red-600 hover:bg-red-700 text-white"
                                                    >
                                                        Eliminar
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>

                                        <Button
                                            type="button"
                                            size="sm"
                                            className="h-9 px-3.5 text-xs font-semibold gap-1.5"
                                            onClick={() => {
                                                setEditingBatch(viewingBatch);
                                                setViewingBatch(null);
                                            }}
                                        >
                                            <Edit className="h-3.5 w-3.5" /> Editar Lote
                                        </Button>
                                    </div>
                                ) : <div />}

                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setViewingBatch(null)}
                                    className="h-9 px-4 text-xs font-semibold"
                                >
                                    Cerrar
                                </Button>
                            </DialogFooter>
                        </>
                    );
                })()}
            </DialogContent>
        </Dialog>

        {/* Modal: Editar Lote (mobile-first y iOS-safe) */}
        <Dialog open={!!editingBatch} onOpenChange={(open) => !open && setEditingBatch(null)}>
            <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-xl max-h-[90vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-card">
                <DialogHeader className="px-5 pt-5 pb-4 border-b border-stone-100 dark:border-stone-800/80 text-left pr-12 space-y-1">
                    <DialogTitle className="text-xl font-bold text-[#0D2618] dark:text-stone-100 text-left">
                        Editar Lote {editingBatch?.id}
                    </DialogTitle>
                    <DialogDescription className="text-xs sm:text-sm text-left">
                        Actualice las variedades, plantas, superficie y fechas del lote.
                    </DialogDescription>
                </DialogHeader>

                {editingBatch && (
                    <Form {...editForm}>
                        <form onSubmit={editForm.handleSubmit(onEditSubmit)}>
                            <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto overflow-x-hidden min-w-0">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                                    <FormItem className="space-y-1.5 min-w-0">
                                        <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">
                                            ID del Lote
                                        </FormLabel>
                                        <Input value={editingBatch.id} disabled className="h-9 font-mono bg-muted text-sm" />
                                    </FormItem>

                                    <FormField
                                        control={editForm.control}
                                        name="preloadedDate"
                                        render={({ field }) => (
                                            <FormItem className="space-y-1.5 min-w-0 overflow-hidden">
                                                <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">
                                                    Fecha de Alta
                                                </FormLabel>
                                                <FormControl>
                                                    <Input
                                                        type="date"
                                                        {...field}
                                                        className="h-9 text-sm font-mono bg-[#FAF9F6] dark:bg-stone-950 w-full min-w-0 max-w-full block appearance-none text-left"
                                                    />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>

                                <div className="space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <FormLabel className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                                            Variedades Plantadas ({fields.length})
                                        </FormLabel>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => append({ name: '', plantCount: undefined, area: undefined, plantingDate: '' })}
                                            className="h-8 px-2.5 text-xs font-semibold gap-1.5 border-stone-200/90 bg-[#FAF9F6] hover:bg-stone-100 text-[#0D2618] dark:bg-stone-900 dark:text-stone-200"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Añadir Variedad
                                        </Button>
                                    </div>

                                    <div className="space-y-3">
                                        {fields.map((field, index) => (
                                            <div
                                                key={field.id}
                                                className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/50 p-3.5 space-y-3 min-w-0 overflow-hidden"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                                                        Variedad #{index + 1}
                                                    </span>
                                                    {fields.length > 1 && (
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => remove(index)}
                                                            className="h-7 w-7 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                                            title="Quitar variedad"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    )}
                                                </div>

                                                <FormField
                                                    control={editForm.control}
                                                    name={`varieties.${index}.name`}
                                                    render={({ field }) => (
                                                        <FormItem className="space-y-1 min-w-0">
                                                            <FormLabel className="text-xs font-medium">Nombre de Variedad</FormLabel>
                                                            <FormControl>
                                                                <Input
                                                                    list="history-strawberry-varieties"
                                                                    placeholder="Ej. San Andreas, Marisma, Cleopatra..."
                                                                    {...field}
                                                                    className="h-9 text-sm bg-white dark:bg-stone-950"
                                                                />
                                                            </FormControl>
                                                            <FormMessage />
                                                        </FormItem>
                                                    )}
                                                />

                                                <div className="grid grid-cols-2 gap-3 min-w-0">
                                                    <FormField
                                                        control={editForm.control}
                                                        name={`varieties.${index}.plantCount`}
                                                        render={({ field }) => (
                                                            <FormItem className="space-y-1 min-w-0">
                                                                <FormLabel className="text-xs font-medium">Cant. Plantas</FormLabel>
                                                                <FormControl>
                                                                    <Input
                                                                        type="number"
                                                                        placeholder="Ej. 15000"
                                                                        {...field}
                                                                        value={field.value ?? ''}
                                                                        onChange={e => field.onChange(e.target.value === '' ? undefined : Number(e.target.value))}
                                                                        className="h-9 text-sm font-mono tabular-nums bg-white dark:bg-stone-950"
                                                                    />
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />

                                                    <FormField
                                                        control={editForm.control}
                                                        name={`varieties.${index}.area`}
                                                        render={({ field }) => (
                                                            <FormItem className="space-y-1 min-w-0">
                                                                <FormLabel className="text-xs font-medium">Superficie (ha)</FormLabel>
                                                                <FormControl>
                                                                    <Input
                                                                        type="number"
                                                                        step="0.01"
                                                                        placeholder="Ej. 0.5"
                                                                        {...field}
                                                                        value={field.value ?? ''}
                                                                        onChange={e => field.onChange(e.target.value === '' ? undefined : Number(e.target.value))}
                                                                        className="h-9 text-sm font-mono tabular-nums bg-white dark:bg-stone-950"
                                                                    />
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                </div>

                                                <FormField
                                                    control={editForm.control}
                                                    name={`varieties.${index}.plantingDate`}
                                                    render={({ field }) => (
                                                        <FormItem className="space-y-1 min-w-0 overflow-hidden">
                                                            <FormLabel className="text-xs font-medium">Fecha de Plantación</FormLabel>
                                                            <FormControl>
                                                                <Input
                                                                    type="date"
                                                                    {...field}
                                                                    value={safeFormatDateForInput(field.value)}
                                                                    onChange={e => field.onChange(e.target.value || undefined)}
                                                                    className="h-9 text-sm font-mono bg-white dark:bg-stone-950 w-full min-w-0 max-w-full block appearance-none text-left"
                                                                />
                                                            </FormControl>
                                                            <FormMessage />
                                                        </FormItem>
                                                    )}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <datalist id="history-strawberry-varieties">
                                    <option value="San Andreas" />
                                    <option value="Marisma" />
                                    <option value="Cleopatra" />
                                    <option value="Camarosa" />
                                    <option value="Fronteras" />
                                    <option value="Monterey" />
                                    <option value="Albion" />
                                    <option value="Portola" />
                                    <option value="Benicia" />
                                    <option value="Petaluma" />
                                </datalist>
                            </div>

                            <DialogFooter className="px-5 py-3.5 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setEditingBatch(null)}
                                    className="w-full sm:w-auto h-9 text-xs font-semibold"
                                >
                                    Cancelar
                                </Button>
                                <Button type="submit" className="w-full sm:w-auto h-9 text-xs font-semibold">
                                    Guardar Cambios
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                )}
            </DialogContent>
        </Dialog>
    </Card>
  )
}
