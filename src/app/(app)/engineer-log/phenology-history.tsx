

'use client';

import React, { useState, useContext, useEffect, useTransition } from 'react';
import Image from 'next/image';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from '@/components/ui/button';
import { MoreHorizontal, Flower, Grape, Sun, Trash2, PlusCircle, Image as ImageIcon, Edit, Sprout, Leaf, Wind, Apple, Palette, Store, X } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import type { PhenologyLog, ImageWithHint } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogClose, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { ImageUploadButton } from '@/components/ui/image-upload-button';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { MultiSelect } from '@/components/ui/multi-select';
import { formatBatchLabel, formatBatchIdList } from '@/lib/utils';
import { ImageLightbox, type LightboxImageItem } from '@/components/ui/image-lightbox';
import { useUploadQueue } from '@/context/upload-queue-context';

const LogSchema = z.object({
  date: z.string().min(1, "La fecha es requerida."),
  developmentState: z.enum([
    'Plantación', 'Desarrollo foliar', 'Floración', 'Caida de petalos', 
    'Fase de fruto verde', 'Fructificación', 'Cambio de color (Vire)', 
    'Maduracion comercial', 'Maduración'
  ], {
    required_error: "El estado de desarrollo es requerido.",
  }),
  batchIds: z.array(z.string()).optional(),
  flowerCount: z.preprocess((val) => (val === '' ? undefined : Number(val)), z.number().optional()),
  fruitCount: z.preprocess((val) => (val === '' ? undefined : Number(val)), z.number().optional()),
  notes: z.string().min(5, "Las notas deben tener al menos 5 caracteres."),
  images: z.array(z.object({
    url: z.string().url("Debe ser una URL de imagen válida.").or(z.literal('')),
  })).optional(),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function PhenologyHistory() {
  const { loading, phenologyLogs, addPhenologyLog, editPhenologyLog, appendImagesToPhenologyLog, deletePhenologyLog, currentUser, batches, establishmentData } = useContext(AppDataContext);
  const { enqueueBackgroundUpload } = useUploadQueue();
  const { toast } = useToast();
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState<PhenologyLog | null>(null);
  const [lightboxState, setLightboxState] = useState<{ images: LightboxImageItem[]; index: number } | null>(null);
  const [pendingEditPhotos, setPendingEditPhotos] = useState<{ file: File; previewUrl: string }[]>([]);
  const [isPending, startTransition] = useTransition();
  const [displayLimit, setDisplayLimit] = useState(5);

  if (!currentUser) return null; // Guard clause
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo' || currentUser.role === 'Encargado';

  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "images"
  });

  const formatDateForInput = (dateStr: string | Date | undefined) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return typeof dateStr === 'string' ? dateStr.slice(0, 16) : '';
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      return `${year}-${month}-${day}T${hours}:${minutes}`;
    } catch {
      return '';
    }
  };

  useEffect(() => {
    if (selectedLog && isEditDialogOpen) {
      form.reset({
        date: formatDateForInput(selectedLog.date),
        developmentState: selectedLog.developmentState,
        batchIds: selectedLog.batchIds || (selectedLog.batchId ? [selectedLog.batchId] : []),
        flowerCount: selectedLog.flowerCount,
        fruitCount: selectedLog.fruitCount,
        notes: selectedLog.notes,
        images: selectedLog.images?.map(img => ({ url: img.url })) || [{ url: '' }],
      });
    }
  }, [selectedLog, isEditDialogOpen, form]);

  const handleEdit = (log: PhenologyLog) => {
    setSelectedLog(log);
    setIsEditDialogOpen(true);
  };
  
  const handleDetails = (log: PhenologyLog) => {
    setSelectedLog(log);
    setIsDetailOpen(true);
  };

  const handleDelete = (logId: string) => {
    startTransition(() => {
        deletePhenologyLog(logId).then(() => {
          toast({
            title: "Registro Eliminado",
            description: "La entrada del registro de fenología ha sido eliminada exitosamente.",
          });
          setIsDetailOpen(false);
          setSelectedLog(null);
        });
    });
  };

  const onEditSubmit = (values: LogFormValues) => {
    if (selectedLog) {
      const targetLogId = selectedLog.id;
      const targetLabel = `Fenología: ${values.developmentState}`;
      const photosToUpload = [...pendingEditPhotos];

      startTransition(() => {
          const imagesWithHints: ImageWithHint[] = (values.images || [])
            .filter(img => img.url)
            .map(img => ({ url: img.url, hint: 'crop phenology' }));

          // Update the current log with the selected batches
          editPhenologyLog({
            ...selectedLog,
            date: values.date,
            developmentState: values.developmentState,
            batchIds: values.batchIds && values.batchIds.length > 0 ? values.batchIds : undefined,
            flowerCount: values.flowerCount,
            fruitCount: values.fruitCount,
            notes: values.notes,
            images: imagesWithHints,
          });

          if (photosToUpload.length > 0 && appendImagesToPhenologyLog) {
            enqueueBackgroundUpload({
              label: targetLabel,
              files: photosToUpload.map((p) => p.file),
              onComplete: async (urls) => {
                await appendImagesToPhenologyLog(
                  targetLogId,
                  urls.map((url) => ({ url, hint: 'crop phenology' }))
                );
              },
            });
          }

          photosToUpload.forEach((p) => URL.revokeObjectURL(p.previewUrl));
          setPendingEditPhotos([]);

          toast({
            title: "Registro Actualizado",
            description:
              photosToUpload.length > 0
                ? `Cambios guardados. Subiendo ${photosToUpload.length} ${photosToUpload.length === 1 ? 'foto' : 'fotos'} en segundo plano.`
                : "La entrada del registro ha sido actualizada exitosamente.",
          });
          setIsEditDialogOpen(false);
          setSelectedLog(null);
      });
    }
  };

  const getStateInfo = (state: PhenologyLog['developmentState']) => {
    switch (state) {
      case 'Plantación': return { variant: 'secondary', icon: Sprout, label: state };
      case 'Desarrollo foliar': return { variant: 'secondary', icon: Leaf, label: state };
      case 'Floración': return { variant: 'default', icon: Flower, label: state };
      case 'Caida de petalos': return { variant: 'outline', icon: Wind, label: state };
      case 'Fase de fruto verde': return { variant: 'secondary', icon: Apple, label: state };
      case 'Fructificación': return { variant: 'secondary', icon: Grape, label: state };
      case 'Cambio de color (Vire)': return { variant: 'default', icon: Palette, label: state };
      case 'Maduracion comercial': return { variant: 'default', icon: Store, label: state };
      case 'Maduración': return { variant: 'destructive', icon: Sun, label: state };
      default: return { variant: 'outline', icon: MoreHorizontal, label: state };
    }
  }

  const sortedLogs = [...phenologyLogs].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const displayedLogs = sortedLogs.slice(0, displayLimit);

  return (
    <>
      <Card>
        <CardHeader>
            <CardTitle className="flex items-center gap-2">
                <Leaf className="w-5 h-5 text-primary" />
                Historial de Fenología
            </CardTitle>
            <CardDescription>Registro de todas las observaciones fenológicas del cultivo.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="flex flex-col gap-2">
                {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}
                {!loading && phenologyLogs.length === 0 && (
                    <div className="text-center text-muted-foreground p-8 bg-muted/20 rounded-xl border border-dashed">
                        No hay registros de fenología.
                    </div>
                )}
                {!loading && displayedLogs.map((log) => {
                    const stateInfo = getStateInfo(log.developmentState);
                    return (
                        <div key={log.id} className="shrink-0 group flex items-center justify-between p-3 rounded-lg border bg-card text-card-foreground shadow-sm hover:border-primary/50 hover:bg-muted/30 transition-all cursor-pointer w-full min-w-0 overflow-hidden" onClick={() => handleDetails(log)}>
                            <div className="flex items-center gap-3 min-w-0 w-full overflow-hidden">
                                <div className="shrink-0 flex items-center justify-center">
                                    <Badge variant={stateInfo.variant as any} className="w-10 h-10 p-0 flex items-center justify-center rounded-full shrink-0">
                                        <stateInfo.icon className="h-5 w-5" />
                                    </Badge>
                                </div>
                                <div className="min-w-0 flex flex-col justify-center flex-1">
                                    <div className="flex items-center gap-2 mb-0.5">
                                        <span className="font-semibold text-sm truncate leading-none">{stateInfo.label}</span>
                                        <span className="text-xs text-muted-foreground shrink-0 leading-none">{new Date(log.date).toLocaleDateString('es-AR')}</span>
                                        {log.images && log.images.length > 0 && (
                                            <ImageIcon className="h-3 w-3 text-blue-500 shrink-0 ml-1" />
                                        )}
                                    </div>
                                    <p className="text-xs text-muted-foreground truncate leading-tight mt-1 w-full block">
                                        Lotes: {formatBatchIdList(log.batchIds, batches, establishmentData)} 
                                        <span className="mx-1.5 opacity-50">•</span>
                                        Flores: {log.flowerCount ?? '-'} 
                                        <span className="mx-1.5 opacity-50">•</span>
                                        Frutos: {log.fruitCount ?? '-'}
                                    </p>
                                </div>
                            </div>
                            
                            {canManage && (
                                <div className="shrink-0 ml-2" onClick={(e) => e.stopPropagation()}>
                                    <AlertDialog>
                                        <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button aria-haspopup="true" size="icon" variant="ghost" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity" disabled={isPending}>
                                                <MoreHorizontal className="h-4 w-4" />
                                                <span className="sr-only">Toggle menu</span>
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuLabel>Acciones</DropdownMenuLabel>
                                            <DropdownMenuItem onSelect={() => handleDetails(log)}>Ver Detalles</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => handleEdit(log)}>Editar</DropdownMenuItem>
                                            <AlertDialogTrigger asChild>
                                              <DropdownMenuItem className="text-destructive" onSelect={(e) => e.preventDefault()}>Eliminar</DropdownMenuItem>
                                            </AlertDialogTrigger>
                                        </DropdownMenuContent>
                                        </DropdownMenu>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>¿Está absolutamente seguro?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    Esta acción no se puede deshacer. Esto eliminará permanentemente el registro de fenología.
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                                <AlertDialogAction onClick={() => handleDelete(log.id)}>Continuar</AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>
            {!loading && sortedLogs.length > 5 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t mt-4">
                    <span className="text-xs text-muted-foreground font-medium">
                        Mostrando {displayedLogs.length} de {sortedLogs.length} registros
                    </span>
                    <div className="flex items-center gap-2">
                        {displayLimit < sortedLogs.length && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setDisplayLimit(prev => prev + 5)}
                                className="text-xs font-semibold h-8 px-3"
                            >
                                Mostrar más ({Math.min(5, sortedLogs.length - displayLimit)} restantes)
                            </Button>
                        )}
                        {displayLimit > 5 && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDisplayLimit(5)}
                                className="text-xs text-muted-foreground h-8 px-3 hover:text-foreground"
                            >
                                Mostrar menos
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </CardContent>
    </Card>
      
    {/* Edit Dialog */}
    {/* Edit Dialog — Estética formal AgTech B2B sincronizada con Editar Registro de Actividad */}
    <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="w-[95vw] sm:max-w-xl max-h-[88vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col gap-0 [&>button]:text-white/80 [&>button]:hover:text-white">
            <DialogHeader className="p-4 sm:px-5 sm:py-3.5 pr-12 bg-[#0D2618] text-white space-y-0 text-left shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 border border-white/15 text-white flex items-center justify-center shrink-0">
                  <Edit className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <DialogTitle className="text-sm sm:text-base font-semibold tracking-tight text-white">
                    Editar Registro de Fenología
                  </DialogTitle>
                  <DialogDescription className="text-[11px] text-stone-300 mt-0.5 text-left">
                    Modificá los datos del registro fenológico y guardá los cambios al finalizar.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <Form {...form}>
            <form onSubmit={form.handleSubmit(onEditSubmit)} className="flex flex-col flex-1 min-h-0">
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 bg-white dark:bg-stone-950">
                {/* 1. Datos Principales */}
                <div className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 space-y-3 overflow-hidden">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Datos Principales
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                    <FormField
                        control={form.control}
                        name="date"
                        render={({ field }) => (
                        <FormItem className="min-w-0 overflow-hidden">
                            <FormLabel className="text-xs font-medium">Fecha y Hora</FormLabel>
                            <FormControl>
                                <Input
                                  type="datetime-local"
                                  {...field}
                                  disabled={!canManage || isPending}
                                  className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm w-full min-w-0 max-w-full block appearance-none"
                                />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="developmentState"
                        render={({ field }) => (
                            <FormItem className="min-w-0">
                            <FormLabel className="text-xs font-medium">Estado de Desarrollo</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value} disabled={!canManage || isPending}>
                                <FormControl>
                                <SelectTrigger className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm">
                                    <SelectValue placeholder="Seleccione un estado" />
                                </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    <SelectItem value="Plantación">Plantación</SelectItem>
                                    <SelectItem value="Desarrollo foliar">Desarrollo foliar</SelectItem>
                                    <SelectItem value="Floración">Floración</SelectItem>
                                    <SelectItem value="Caida de petalos">Caida de petalos</SelectItem>
                                    <SelectItem value="Fase de fruto verde">Fase de fruto verde</SelectItem>
                                    <SelectItem value="Fructificación">Fructificación</SelectItem>
                                    <SelectItem value="Cambio de color (Vire)">Cambio de color (Vire)</SelectItem>
                                    <SelectItem value="Maduracion comercial">Maduracion comercial</SelectItem>
                                    <SelectItem value="Maduración">Maduración</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="batchIds"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-medium">
                          Lotes afectados <span className="text-muted-foreground font-normal">(vacío = general)</span>
                        </FormLabel>
                        <FormControl>
                          <MultiSelect
                            options={batches.map(b => ({ label: formatBatchLabel(b, batches, establishmentData), value: b.id }))}
                            selected={field.value || []}
                            onChange={field.onChange}
                            placeholder="Seleccionar lotes..."
                            disabled={!canManage || isPending}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* 2. Conteo y Observaciones */}
                <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Conteo y Observaciones
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                      <FormField
                          control={form.control}
                          name="flowerCount"
                          render={({ field }) => (
                          <FormItem>
                              <FormLabel className="text-xs font-medium">Flores (aprox.)</FormLabel>
                              <FormControl>
                              <Input 
                                  type="number" 
                                  placeholder="Opcional"
                                  {...field} 
                                  value={field.value ?? ''}
                                  onChange={(e) => field.onChange(e.target.value === '' ? undefined : e.target.value)}
                                  disabled={!canManage || isPending}
                                  className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm font-mono"
                              />
                              </FormControl>
                              <FormMessage />
                          </FormItem>
                          )}
                      />
                      <FormField
                          control={form.control}
                          name="fruitCount"
                          render={({ field }) => (
                          <FormItem>
                              <FormLabel className="text-xs font-medium">Frutos (aprox.)</FormLabel>
                              <FormControl>
                              <Input 
                                  type="number" 
                                  placeholder="Opcional"
                                  {...field} 
                                  value={field.value ?? ''}
                                  onChange={(e) => field.onChange(e.target.value === '' ? undefined : e.target.value)}
                                  disabled={!canManage || isPending}
                                  className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm font-mono"
                              />
                              </FormControl>
                              <FormMessage />
                          </FormItem>
                          )}
                      />
                  </div>

                  <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                      <FormItem>
                      <FormLabel className="text-xs font-medium">Notas</FormLabel>
                      <FormControl>
                          <Textarea
                          placeholder="Describa el vigor, color de hojas, síntomas, etc."
                          className="resize-none bg-white dark:bg-stone-950 text-xs sm:text-sm min-h-[84px]"
                          rows={3}
                          {...field}
                          disabled={!canManage || isPending}
                          />
                      </FormControl>
                      <FormMessage />
                      </FormItem>
                  )}
                  />
                </div>

                {/* 3. Imágenes Adjuntas (Subida en segundo plano + URLs) */}
                <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Imágenes Adjuntas ({pendingEditPhotos.length + fields.filter((_, i) => Boolean(form.watch(`images.${i}.url`))).length}/4)
                    </p>
                    <ImageUploadButton
                      label="Tomar / Subir foto"
                      icon="camera"
                      size="sm"
                      variant="outline"
                      multiple
                      maxFiles={Math.max(1, 4 - pendingEditPhotos.length - fields.filter((_, i) => Boolean(form.watch(`images.${i}.url`))).length)}
                      disabled={!canManage || isPending || pendingEditPhotos.length + fields.filter((_, i) => Boolean(form.watch(`images.${i}.url`))).length >= 4}
                      className="w-full sm:w-auto h-8 text-xs font-semibold bg-white dark:bg-stone-950 border-stone-300 dark:border-stone-700"
                      onFilesSelected={(files) => {
                        const existingCount = (form.getValues('images') || []).filter((img) => Boolean(img.url?.trim())).length;
                        const remaining = Math.max(0, 4 - existingCount - pendingEditPhotos.length);
                        const nextItems = files.slice(0, remaining).map((file) => ({
                          file,
                          previewUrl: URL.createObjectURL(file),
                        }));
                        if (nextItems.length > 0) {
                          setPendingEditPhotos((prev) => [...prev, ...nextItems]);
                        }
                      }}
                    />
                  </div>

                  {pendingEditPhotos.length > 0 && (
                    <div className="p-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 space-y-2">
                      <p className="text-[11px] font-medium text-stone-600 dark:text-stone-300">
                        {pendingEditPhotos.length} {pendingEditPhotos.length === 1 ? 'foto lista' : 'fotos listas'} para subir en segundo plano al guardar:
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {pendingEditPhotos.map((photo, idx) => (
                          <div key={photo.previewUrl} className="relative h-14 rounded-md overflow-hidden border bg-muted">
                            <img src={photo.previewUrl} alt={`Pendiente ${idx + 1}`} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => {
                                URL.revokeObjectURL(photo.previewUrl);
                                setPendingEditPhotos((prev) => prev.filter((_, i) => i !== idx));
                              }}
                              className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center"
                              aria-label="Quitar foto"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {fields.map((item, index) => {
                      const currentUrl = form.watch(`images.${index}.url`);
                      return (
                        <div key={item.id} className="flex items-center gap-2">
                          {currentUrl ? (
                            <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-stone-200 dark:border-stone-700 bg-stone-100 shrink-0">
                              <img
                                src={currentUrl}
                                alt={`Vista previa ${index + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="w-10 h-10 rounded-lg border border-dashed border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 flex items-center justify-center text-stone-400 shrink-0">
                              <ImageIcon className="h-4 w-4" />
                            </div>
                          )}
                          <FormField
                            control={form.control}
                            name={`images.${index}.url`}
                            render={({ field }) => (
                              <FormItem className="flex-1 min-w-0">
                                <FormControl>
                                  <Input
                                    placeholder={`Pegá una URL o subí una foto (${index + 1})`}
                                    {...field}
                                    disabled={!canManage || isPending}
                                    className="bg-white dark:bg-stone-950 h-9 text-xs"
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              if (fields.length <= 1) {
                                form.setValue(`images.${index}.url`, '');
                              } else {
                                remove(index);
                              }
                            }}
                            disabled={!canManage || isPending || (fields.length <= 1 && !currentUrl)}
                            className="h-9 w-9 text-destructive hover:bg-destructive/10 shrink-0"
                            title="Quitar imagen"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>

                  {fields.length < 4 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => append({ url: '' })}
                      disabled={!canManage || isPending}
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                      Añadir otra URL manualmente
                    </Button>
                  )}
                </div>
              </div>

              {/* Pie fijo con botones bien separados en móvil y PC */}
              <div className="px-4 sm:px-5 py-3 bg-stone-50/90 dark:bg-stone-900/80 border-t border-stone-200/80 dark:border-stone-800 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 shrink-0">
                <DialogClose asChild>
                    <Button type="button" variant="outline" className="w-full sm:w-auto h-9 text-xs sm:text-sm font-medium">
                      Cancelar
                    </Button>
                </DialogClose>
                <Button
                  type="submit"
                  disabled={isPending || !canManage}
                  className="w-full sm:w-auto h-9 text-xs sm:text-sm font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white"
                >
                  {isPending ? 'Guardando...' : 'Guardar Cambios'}
                </Button>
              </div>
            </form>
            </Form>
        </DialogContent>
    </Dialog>

    {/* Detail View Dialog */}
     <Dialog
        open={isDetailOpen}
        onOpenChange={(open) => {
          if (!open && lightboxState) {
            setLightboxState(null);
            return;
          }
          setIsDetailOpen(open);
        }}
     >
        <DialogContent className="sm:max-w-2xl">
           {selectedLog && (() => {
              const stateInfo = getStateInfo(selectedLog.developmentState);
              return (
                 <AlertDialog>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                           {stateInfo.icon && <stateInfo.icon className="h-5 w-5" />}
                           Detalle del Registro de Fenología
                        </DialogTitle>
                        <DialogDescription>
                           Revisión de la entrada de la bitácora.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4 max-h-[60vh] overflow-y-auto pr-4">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <MoreHorizontal className="h-4 w-4" />
                            <span>{new Date(selectedLog.date).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}</span>
                        </div>
                        <Card className="border-stone-200/80 dark:border-stone-800 shadow-none">
                            <CardContent className="p-4 space-y-4">
                                {/* 1 sola fila compacta en 2 columnas: Estado del Cultivo | Lotes · Flores · Frutos */}
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
                                    <div className="sm:col-span-5 px-3 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 flex flex-col justify-center gap-1">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                            Estado del Cultivo
                                        </p>
                                        <div>
                                            <Badge variant={stateInfo.variant as any} className="text-xs px-2.5 py-0.5">
                                                {stateInfo.label}
                                            </Badge>
                                        </div>
                                    </div>

                                    <div className="sm:col-span-7 px-3 py-2.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 grid grid-cols-3 gap-2 items-center divide-x divide-stone-200/70 dark:divide-stone-800">
                                        <div className="min-w-0">
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 truncate">
                                                Lotes
                                            </p>
                                            <div className="flex flex-wrap gap-1 mt-1">
                                                {selectedLog.batchIds && selectedLog.batchIds.length > 0 ? (
                                                    selectedLog.batchIds.map(id => (
                                                        <Badge key={id} variant="outline" className="bg-white dark:bg-stone-950 text-[10px] px-1.5 py-0 font-mono">
                                                            {formatBatchLabel(id, batches, establishmentData)}
                                                        </Badge>
                                                    ))
                                                ) : selectedLog.batchId ? (
                                                    <Badge variant="outline" className="bg-white dark:bg-stone-950 text-[10px] px-1.5 py-0 font-mono">
                                                        {formatBatchLabel(selectedLog.batchId, batches, establishmentData)}
                                                    </Badge>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">General</span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="pl-2.5 min-w-0">
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1 truncate">
                                                <Flower className="h-3 w-3 text-stone-400 shrink-0" />
                                                <span>Flores</span>
                                            </p>
                                            <p className="text-sm font-bold font-mono tabular-nums text-foreground mt-0.5">
                                                {selectedLog.flowerCount !== undefined && selectedLog.flowerCount !== null
                                                    ? selectedLog.flowerCount.toLocaleString('es-AR')
                                                    : <span className="text-xs font-sans font-normal text-muted-foreground">—</span>}
                                            </p>
                                        </div>

                                        <div className="pl-2.5 min-w-0">
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1 truncate">
                                                <Apple className="h-3 w-3 text-stone-400 shrink-0" />
                                                <span>Frutos</span>
                                            </p>
                                            <p className="text-sm font-bold font-mono tabular-nums text-foreground mt-0.5">
                                                {selectedLog.fruitCount !== undefined && selectedLog.fruitCount !== null
                                                    ? selectedLog.fruitCount.toLocaleString('es-AR')
                                                    : <span className="text-xs font-sans font-normal text-muted-foreground">—</span>}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                                
                                {selectedLog.images && selectedLog.images.length > 0 && (
                                    <div className="space-y-2">
                                        <p className="text-sm font-medium text-muted-foreground">Imágenes Adjuntas</p>
                                         <Carousel className="w-full">
                                          <CarouselContent>
                                            {selectedLog.images.map((image, index) => (
                                              <CarouselItem key={index}>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    const subtitle = new Date(selectedLog.date).toLocaleString('es-AR', {
                                                      dateStyle: 'medium',
                                                      timeStyle: 'short',
                                                    });
                                                    setLightboxState({
                                                      images: (selectedLog.images || []).map((img) => ({
                                                        url: img.url,
                                                        title: `Fenología: ${selectedLog.developmentState}`,
                                                        subtitle,
                                                      })),
                                                      index,
                                                    });
                                                  }}
                                                  className="relative w-full aspect-video rounded-md overflow-hidden border cursor-pointer group block focus:outline-none focus:ring-2 focus:ring-[#0D2618]"
                                                >
                                                  <Image
                                                    src={image.url}
                                                    alt={`${selectedLog.notes} - Imagen ${index + 1}`}
                                                    fill
                                                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                                                    data-ai-hint={image.hint}
                                                  />
                                                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                                    <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white text-xs font-medium px-2.5 py-1 rounded-md">
                                                      Ampliar imagen
                                                    </span>
                                                  </div>
                                                </button>
                                              </CarouselItem>
                                            ))}
                                          </CarouselContent>
                                          {selectedLog.images.length > 1 && (
                                            <>
                                              <CarouselPrevious className="-left-8" />
                                              <CarouselNext className="-right-8" />
                                            </>
                                          )}
                                        </Carousel>
                                    </div>
                                )}

                                <div className="space-y-1">
                                    <p className="text-sm font-medium text-muted-foreground">Notas</p>
                                    <p className="text-foreground whitespace-pre-wrap">{selectedLog.notes}</p>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                    <DialogFooter className="flex-row justify-between w-full pt-2">
                       {canManage ? (
                            <AlertDialogTrigger asChild>
                                <Button variant="destructive" size="icon" disabled={isPending}>
                                    <Trash2 className="h-4 w-4" />
                                    <span className="sr-only">Eliminar</span>
                                </Button>
                            </AlertDialogTrigger>
                        ) : <div />}
                                <div className="flex gap-2">
                                  <Button variant="outline" onClick={() => {
                                      setIsDetailOpen(false);
                                      handleEdit(selectedLog);
                                  }}>
                                      <Edit className="h-4 w-4 mr-2" />
                                      Editar
                                  </Button>
                                  <Button onClick={() => setIsDetailOpen(false)} variant="secondary">Cerrar</Button>
                                </div>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>¿Está absolutamente seguro?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Esta acción no se puede deshacer. Esto eliminará permanentemente este registro de fenología.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(selectedLog.id)}>Continuar y Eliminar</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </DialogFooter>
                 </AlertDialog>
              );
           })()}
        </DialogContent>
     </Dialog>

     <ImageLightbox
        images={lightboxState?.images || []}
        index={lightboxState?.index ?? null}
        onClose={() => setLightboxState(null)}
        onIndexChange={(nextIndex) =>
          setLightboxState((prev) => (prev ? { ...prev, index: nextIndex } : null))
        }
     />
    </>
  )
}
