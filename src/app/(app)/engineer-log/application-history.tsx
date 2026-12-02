

'use client';

import React, { useState, useContext, useEffect, useTransition } from 'react';
import Image from 'next/image';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from '@/components/ui/button';
import { MoreHorizontal, Bug, Hand, Leaf, SprayCan, Wind, Thermometer, Trash2, PlusCircle, Image as ImageIcon, MapPin, Navigation, Edit, ClipboardList, X } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import type { AgronomistLog, AgronomistLogType, ImageWithHint } from '@/lib/types';
import { getSanitaryStatus } from '@/lib/types';
import { SanitaryStatusControl } from '@/components/sanitary-status-control';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogClose, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { MultiSelect } from '@/components/ui/multi-select';
import { formatBatchLabel, formatBatchIdList } from '@/lib/utils';
import { ImageUploadButton } from '@/components/ui/image-upload-button';
import { ImageLightbox, type LightboxImageItem } from '@/components/ui/image-lightbox';
import { useUploadQueue } from '@/context/upload-queue-context';

const LogSchema = z.object({
  date: z.string().min(1, "La fecha es requerida."),
  type: z.enum(['Fertilización', 'Fumigación', 'Control', 'Sanidad', 'Labor Cultural', 'Riego', 'Condiciones Ambientales']),
  batchIds: z.array(z.string()).optional(),
  product: z.string().optional(),
  quantityUsed: z.coerce.number().optional(),
  notes: z.string().min(5, "Las notas deben tener al menos 5 caracteres."),
  dissolution: z.string().optional(),
  diagnosis: z.string().optional(),
  probability: z.coerce.number().optional(),
  latitude: z.coerce.number().optional(),
  longitude: z.coerce.number().optional(),
  images: z.array(z.object({
    url: z.string().url("Debe ser una URL de imagen válida.").or(z.literal('')),
  })).optional(),
  supplies: z.array(z.object({
    supplyId: z.string().optional(),
    name: z.string(),
    quantity: z.coerce.number(),
  })).optional(),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function ApplicationHistory() {
  const { loading, agronomistLogs, addAgronomistLog, editAgronomistLog, appendImagesToAgronomistLog, deleteAgronomistLog, currentUser, batches, supplies, establishmentData } = useContext(AppDataContext);
  const { enqueueBackgroundUpload } = useUploadQueue();
  const { toast } = useToast();
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AgronomistLog | null>(null);
  const [lightboxState, setLightboxState] = useState<{ images: LightboxImageItem[]; index: number } | null>(null);
  const [pendingEditPhotos, setPendingEditPhotos] = useState<{ file: File; previewUrl: string }[]>([]);
  const [isCapturingGps, setIsCapturingGps] = useState(false);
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

  const { fields: supplyFields, append: appendSupply, remove: removeSupply } = useFieldArray({
    control: form.control,
    name: "supplies"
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
        type: selectedLog.type,
        batchIds: selectedLog.batchIds || (selectedLog.batchId ? [selectedLog.batchId] : []),
        product: selectedLog.product,
        quantityUsed: selectedLog.quantityUsed,
        notes: selectedLog.notes,
        dissolution: selectedLog.dissolution || '',
        diagnosis: selectedLog.diagnosis,
        probability: selectedLog.probability,
        latitude: selectedLog.latitude,
        longitude: selectedLog.longitude,
        images: selectedLog.images?.map(img => ({ url: img.url })) || [{ url: '' }],
        supplies: selectedLog.supplies || (selectedLog.product ? [{ name: selectedLog.product, quantity: selectedLog.quantityUsed || 0, supplyId: supplies.find(s => s.name === selectedLog.product)?.id || '' }] : []),
      });
    }
  }, [selectedLog, isEditDialogOpen, form]);

  const handleEdit = (log: AgronomistLog) => {
    setSelectedLog(log);
    setIsEditDialogOpen(true);
  };

  const handleDetails = (log: AgronomistLog) => {
    setSelectedLog(log);
    setIsDetailOpen(true);
  }
  
  const handleDelete = (logId: string) => {
    startTransition(() => {
        deleteAgronomistLog(logId);
        toast({
          title: "Registro Eliminado",
          description: "La entrada del registro ha sido eliminada exitosamente.",
        });
        setIsDetailOpen(false); // Close detail view on successful delete
        setSelectedLog(null);
    });
  };

  const onEditSubmit = (values: LogFormValues) => {
    if (selectedLog) {
      const targetLogId = selectedLog.id;
      const targetLabel = values.product || values.type;
      const photosToUpload = [...pendingEditPhotos];

      startTransition(() => {
          const imagesWithHints: ImageWithHint[] = (values.images || [])
            .filter(img => img.url)
            .map(img => ({ url: img.url, hint: 'crop disease pest'}));

          const isSupplyActivity = values.type === 'Fertilización' || values.type === 'Fumigación';
          const cleanSupplies = isSupplyActivity
            ? (values.supplies || []).filter((s) => s.name?.trim())
            : undefined;

          // Update the current log with the selected batches
          editAgronomistLog({
            ...selectedLog,
            date: values.date,
            type: values.type as AgronomistLogType,
            batchIds: values.batchIds && values.batchIds.length > 0 ? values.batchIds : undefined,
            product: values.product,
            quantityUsed: isSupplyActivity ? values.quantityUsed : undefined,
            notes: values.notes,
            dissolution: values.dissolution,
            diagnosis: values.diagnosis,
            probability: values.probability,
            latitude: values.latitude,
            longitude: values.longitude,
            images: imagesWithHints,
            supplies: cleanSupplies && cleanSupplies.length > 0 ? cleanSupplies : undefined,
          });

          if (photosToUpload.length > 0 && appendImagesToAgronomistLog) {
            enqueueBackgroundUpload({
              label: targetLabel,
              files: photosToUpload.map((p) => p.file),
              onComplete: async (urls) => {
                await appendImagesToAgronomistLog(
                  targetLogId,
                  urls.map((url) => ({ url, hint: 'crop disease pest' }))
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

  const captureGPS = () => {
    setIsCapturingGps(true);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          form.setValue('latitude', position.coords.latitude);
          form.setValue('longitude', position.coords.longitude);
          setIsCapturingGps(false);
          toast({
            title: "GPS Capturado",
            description: "Coordenadas actualizadas con éxito.",
          });
        },
        (error) => {
          console.error("Error capturing GPS:", error);
          setIsCapturingGps(false);
          toast({
            title: "Error GPS",
            description: "No se pudo obtener la ubicación. Por favor ingrésela manualmente.",
            variant: "destructive",
          });
        }
      );
    } else {
      setIsCapturingGps(false);
      toast({
        title: "Error",
        description: "Su navegador no soporta geolocalización.",
        variant: "destructive",
      });
    }
  }

  const getTypeInfo = (type: AgronomistLog['type']) => {
    switch (type) {
      case 'Fertilización': return { variant: 'default', icon: Leaf, label: 'Fertilización' };
      case 'Fumigación': return { variant: 'destructive', icon: SprayCan, label: 'Fumigación' };
      case 'Control': return { variant: 'secondary', icon: Bug, label: 'Control' };
      case 'Sanidad': return { variant: 'destructive', icon: Bug, label: 'Sanidad'};
      case 'Labor Cultural': return { variant: 'secondary', icon: Hand, label: 'Labor Cultural'};
      case 'Riego': return { variant: 'default', icon: Wind, label: 'Riego'};
      case 'Condiciones Ambientales': return { variant: 'outline', icon: Thermometer, label: 'Clima'};
      default: return { variant: 'outline', icon: MoreHorizontal, label: type};
    }
  }

  const sortedLogs = [...agronomistLogs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const displayedLogs = sortedLogs.slice(0, displayLimit);

  return (
    <>
      <Card>
        <CardHeader>
            <CardTitle className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-primary" />
                Historial de Actividades
            </CardTitle>
            <CardDescription>Registro de todas las aplicaciones, labores, controles y observaciones realizadas en el campo.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="flex flex-col gap-2">
                {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}
                {!loading && agronomistLogs.length === 0 && (
                    <div className="text-center text-muted-foreground p-8 bg-muted/20 rounded-xl border border-dashed">
                        No hay registros de actividades.
                    </div>
                )}
                {!loading && displayedLogs.map((log) => {
                    const typeInfo = getTypeInfo(log.type);
                    return (
                        <div key={log.id} className="shrink-0 group flex items-center justify-between p-3 rounded-lg border bg-card text-card-foreground shadow-sm hover:border-primary/50 hover:bg-muted/30 transition-all cursor-pointer w-full min-w-0 overflow-hidden" onClick={() => handleDetails(log)}>
                            <div className="flex items-center gap-3 min-w-0 w-full overflow-hidden">
                                <div className="shrink-0 flex items-center justify-center">
                                    <Badge variant={typeInfo.variant as any} className="w-10 h-10 p-0 flex items-center justify-center rounded-full shrink-0">
                                        <typeInfo.icon className="h-5 w-5" />
                                    </Badge>
                                </div>
                                <div className="min-w-0 flex flex-col justify-center flex-1 pr-4">
                                    <div className="flex items-center justify-between gap-2 mb-0.5">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="font-semibold text-sm truncate leading-none">{typeInfo.label}</span>
                                            {log.type === 'Sanidad' && (() => {
                                                const st = getSanitaryStatus(log);
                                                return (
                                                    <span
                                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 leading-none ${
                                                            st === 'resolved'
                                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                                                                : st === 'monitoring'
                                                                    ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                                                                    : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900'
                                                        }`}
                                                    >
                                                        <span
                                                            className={`h-1.5 w-1.5 rounded-full ${
                                                                st === 'resolved'
                                                                    ? 'bg-emerald-600'
                                                                    : st === 'monitoring'
                                                                        ? 'bg-amber-500'
                                                                        : 'bg-red-600'
                                                            }`}
                                                        />
                                                        {st === 'resolved' ? 'Solucionado' : st === 'monitoring' ? 'En evaluación' : 'Activo'}
                                                    </span>
                                                );
                                            })()}
                                            <span className="text-xs text-muted-foreground shrink-0 leading-none">{new Date(log.date).toLocaleDateString('es-AR')}</span>
                                            {log.images && log.images.length > 0 && (
                                                <ImageIcon className="h-3 w-3 text-blue-500 shrink-0 ml-1" />
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-xs text-muted-foreground truncate leading-tight mt-1 w-full block">
                                        Lotes: {formatBatchIdList(log.batchIds, batches, establishmentData)} 
                                        <span className="mx-1.5 opacity-50">•</span>
                                        {log.supplies && log.supplies.length > 0 ? log.supplies.map(s => s.name).join(', ') : (log.product || '-')}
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
                                                    Esta acción no se puede deshacer. Esto eliminará permanentemente el registro de la aplicación.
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

    {/* Edit Dialog — Estética formal AgTech B2B, ordenada y adaptada a móvil */}
    <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="w-[95vw] sm:max-w-xl max-h-[88vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col gap-0 [&>button]:text-white/80 [&>button]:hover:text-white">
            <DialogHeader className="p-4 sm:px-5 sm:py-3.5 pr-12 bg-[#0D2618] text-white space-y-0 text-left shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 border border-white/15 text-white flex items-center justify-center shrink-0">
                  <Edit className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <DialogTitle className="text-sm sm:text-base font-semibold tracking-tight text-white">
                    Editar Registro de Actividad
                  </DialogTitle>
                  <DialogDescription className="text-[11px] text-stone-300 mt-0.5 text-left">
                    Modificá los datos del registro y guardá los cambios al finalizar.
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
                    name="type"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel className="text-xs font-medium">Tipo de Actividad</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value} disabled={!canManage || isPending}>
                            <FormControl>
                            <SelectTrigger className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm">
                                <SelectValue placeholder="Seleccione un tipo" />
                            </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                                <SelectItem value="Sanidad">Sanidad</SelectItem>
                                <SelectItem value="Fumigación">Fumigación</SelectItem>
                                <SelectItem value="Fertilización">Fertilización</SelectItem>
                                <SelectItem value="Riego">Riego</SelectItem>
                                <SelectItem value="Labor Cultural">Labor Cultural</SelectItem>
                                <SelectItem value="Condiciones Ambientales">Condiciones Ambientales</SelectItem>
                                <SelectItem value="Control">Control</SelectItem>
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

                {/* 2. Insumos (solo Fertilización / Fumigación) */}
                {(form.watch('type') === 'Fertilización' || form.watch('type') === 'Fumigación') && (
                    <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                              Insumos Utilizados
                            </p>
                            <Button 
                                type="button" 
                                variant="outline" 
                                size="sm" 
                                onClick={() => appendSupply({ name: '', quantity: 0, supplyId: '' })}
                                disabled={isPending || !canManage}
                                className="h-7 px-2.5 text-xs"
                            >
                                <PlusCircle className="h-3.5 w-3.5 mr-1.5" /> Agregar
                            </Button>
                        </div>
                        {supplyFields.length === 0 && (
                          <p className="text-xs text-muted-foreground">No hay insumos cargados en esta aplicación.</p>
                        )}
                        {supplyFields.map((item, index) => (
                            <div key={item.id} className="grid grid-cols-12 gap-2 items-center bg-white dark:bg-stone-950 p-2 rounded-lg border border-stone-200/80 dark:border-stone-800">
                                <div className="col-span-7">
                                    <FormField
                                        control={form.control}
                                        name={`supplies.${index}.supplyId`}
                                        render={({ field }) => (
                                            <FormItem>
                                                <Select 
                                                    onValueChange={(val) => {
                                                        field.onChange(val);
                                                        const s = supplies.find(sup => sup.id === val);
                                                        if (s) form.setValue(`supplies.${index}.name`, s.name);
                                                    }} 
                                                    value={field.value}
                                                >
                                                    <FormControl>
                                                        <SelectTrigger className="h-8 text-xs">
                                                            <SelectValue placeholder="Producto" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        {supplies.map(s => (
                                                            <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </FormItem>
                                        )}
                                    />
                                </div>
                                <div className="col-span-3">
                                    <FormField
                                        control={form.control}
                                        name={`supplies.${index}.quantity`}
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormControl>
                                                    <Input type="number" step="any" {...field} placeholder="Cant." className="h-8 text-xs" />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />
                                </div>
                                <div className="col-span-2 flex justify-end">
                                    <Button 
                                        type="button" 
                                        variant="ghost" 
                                        size="icon" 
                                        onClick={() => removeSupply(index)}
                                        className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* 3. Georreferenciación y Diagnóstico (solo Sanidad) */}
                {form.watch('type') === 'Sanidad' && (
                    <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                                <Navigation className="h-3.5 w-3.5 text-[#0D2618] dark:text-emerald-400 shrink-0" />
                                <span>Georreferenciación (GPS)</span>
                            </p>
                            <Button 
                                type="button" 
                                variant="outline" 
                                size="sm" 
                                onClick={captureGPS}
                                disabled={isCapturingGps || isPending}
                                className="w-full sm:w-auto h-8 text-xs font-medium bg-white dark:bg-stone-950"
                            >
                                <MapPin className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{isCapturingGps ? "Capturando..." : "Obtener Ubicación Actual"}</span>
                            </Button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <FormField
                                control={form.control}
                                name="latitude"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-[10px] uppercase text-muted-foreground font-semibold">Latitud</FormLabel>
                                    <FormControl>
                                        <Input type="number" step="any" {...field} disabled={!canManage || isPending} className="bg-white dark:bg-stone-950 h-9 font-mono text-xs" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="longitude"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-[10px] uppercase text-muted-foreground font-semibold">Longitud</FormLabel>
                                    <FormControl>
                                        <Input type="number" step="any" {...field} disabled={!canManage || isPending} className="bg-white dark:bg-stone-950 h-9 font-mono text-xs" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-stone-200/70 dark:border-stone-800">
                             <FormField
                                control={form.control}
                                name="diagnosis"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-xs font-medium">Diagnóstico</FormLabel>
                                    <FormControl>
                                        <Input placeholder="ej. Arañuela" {...field} disabled={!canManage || isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="probability"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-xs font-medium">Certeza (%)</FormLabel>
                                    <FormControl>
                                        <Input type="number" placeholder="0 - 100" {...field} disabled={!canManage || isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm font-mono" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </div>
                )}

                {/* 4. Detalle y Notas */}
                <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Detalle y Observaciones
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                        control={form.control}
                        name="product"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-xs font-medium">Producto / Detalle</FormLabel>
                            <FormControl>
                            <Input placeholder="ej. Plaga: Arañuela / Nitrato de Calcio" {...field} disabled={!canManage || isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm" />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="dissolution"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-xs font-medium">Preparación / Disolución</FormLabel>
                            <FormControl>
                            <Input placeholder="ej. Mochila 20L" {...field} disabled={!canManage || isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm" />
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
                            placeholder="Describa la aplicación, dosis, incidencia, observaciones, etc."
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

                {/* 5. Evidencia Fotográfica (Subida directa + URLs) */}
                <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Imágenes Adjuntas ({pendingEditPhotos.length + fields.filter((_, i) => Boolean(form.watch(`images.${i}.url`))).length}/5)
                    </p>
                    <ImageUploadButton
                      label="Tomar / Subir foto"
                      icon="camera"
                      size="sm"
                      variant="outline"
                      multiple
                      maxFiles={Math.max(1, 5 - pendingEditPhotos.length - fields.filter((_, i) => Boolean(form.watch(`images.${i}.url`))).length)}
                      disabled={!canManage || isPending || pendingEditPhotos.length + fields.filter((_, i) => Boolean(form.watch(`images.${i}.url`))).length >= 5}
                      className="w-full sm:w-auto h-8 text-xs font-semibold bg-white dark:bg-stone-950 border-stone-300 dark:border-stone-700"
                      onFilesSelected={(files) => {
                        const existingCount = (form.getValues('images') || []).filter((img) => Boolean(img.url?.trim())).length;
                        const remaining = Math.max(0, 5 - existingCount - pendingEditPhotos.length);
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
                      <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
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

                  {fields.length < 5 && (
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
              const typeInfo = getTypeInfo(selectedLog.type);
              const supply = supplies.find(s => s.name === selectedLog.product);
              const imagesToShow = selectedLog.images || [];
              if (supply?.photoUrl && !imagesToShow.some(img => img.url === supply.photoUrl)) {
                  imagesToShow.unshift({ url: supply.photoUrl, hint: 'supply product' });
              }

              return (
                 <AlertDialog>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                           {typeInfo.icon && <typeInfo.icon className="h-5 w-5" />}
                           Detalle del Registro de Actividad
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
                                {/* Grilla 2 columnas en PC para aprovechar mejor el ancho */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 space-y-1.5">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                            Tipo de Actividad
                                        </p>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <Badge variant={typeInfo.variant as any}>{typeInfo.label}</Badge>
                                            {selectedLog.type === 'Sanidad' && (() => {
                                                const st = getSanitaryStatus(selectedLog);
                                                return (
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                                            st === 'resolved'
                                                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                                                : st === 'monitoring'
                                                                    ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                                                    : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900'
                                                        }`}
                                                    >
                                                        <span
                                                            className={`h-1.5 w-1.5 rounded-full ${
                                                                st === 'resolved'
                                                                    ? 'bg-emerald-600'
                                                                    : st === 'monitoring'
                                                                        ? 'bg-amber-500'
                                                                        : 'bg-red-600'
                                                            }`}
                                                        />
                                                        {st === 'resolved' ? 'Solucionado' : st === 'monitoring' ? 'En evaluación' : 'Activo'}
                                                    </span>
                                                );
                                            })()}
                                        </div>
                                    </div>

                                    <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1.5">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                            Lotes
                                        </p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {selectedLog.batchIds && selectedLog.batchIds.length > 0 ? (
                                                selectedLog.batchIds.map(id => <Badge key={id} variant="outline" className="bg-white dark:bg-stone-950">{formatBatchLabel(id, batches, establishmentData)}</Badge>)
                                            ) : selectedLog.batchId ? (
                                                <Badge variant="outline" className="bg-white dark:bg-stone-950">{formatBatchLabel(selectedLog.batchId, batches, establishmentData)}</Badge>
                                            ) : (
                                                <span className="text-xs text-muted-foreground">General</span>
                                            )}
                                        </div>
                                    </div>

                                    {(() => {
                                        const isSupplyType =
                                            selectedLog.type === 'Fertilización' || selectedLog.type === 'Fumigación';
                                        const validSupplies = isSupplyType
                                            ? (selectedLog.supplies || []).filter((s) => s.name?.trim())
                                            : [];
                                        const detailLabelByType: Record<string, string> = {
                                            Sanidad: 'Detalle de Sanidad',
                                            'Condiciones Ambientales': 'Registro Climático',
                                            Riego: 'Detalle de Riego',
                                            'Labor Cultural': 'Labor Realizada',
                                            Control: 'Detalle de Control',
                                            Fertilización: 'Producto Aplicado',
                                            Fumigación: 'Producto Aplicado',
                                        };
                                        const detailLabel = detailLabelByType[selectedLog.type] || 'Detalle';

                                        if (validSupplies.length > 0) {
                                            return (
                                                <div className="sm:col-span-2 p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1.5">
                                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                                        Insumos Aplicados
                                                    </p>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {validSupplies.map((s, i) => (
                                                            <Badge key={i} variant="secondary" className="px-2 py-0.5 font-mono tabular-nums">
                                                                {s.name}: {s.quantity} kg/L
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        }

                                        return (
                                            <>
                                                {selectedLog.product && (
                                                    <div className={`p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1 ${!(isSupplyType && selectedLog.quantityUsed) && !selectedLog.dissolution && !selectedLog.diagnosis ? 'sm:col-span-2' : ''}`}>
                                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                                            {detailLabel}
                                                        </p>
                                                        <p className="text-sm font-semibold text-foreground leading-snug">{selectedLog.product}</p>
                                                    </div>
                                                )}

                                                {isSupplyType && selectedLog.quantityUsed && selectedLog.quantityUsed > 0 && (
                                                    <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1">
                                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                                            Cantidad Aplicada
                                                        </p>
                                                        <p className="text-sm font-semibold font-mono tabular-nums text-foreground">{selectedLog.quantityUsed} kg/L</p>
                                                    </div>
                                                )}
                                            </>
                                        );
                                    })()}

                                    {selectedLog.diagnosis && (
                                        <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1">
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                                Diagnóstico
                                            </p>
                                            <p className="text-sm font-semibold text-foreground leading-snug">
                                                {selectedLog.diagnosis} {selectedLog.probability && `(${selectedLog.probability}% de certeza)`}
                                            </p>
                                        </div>
                                    )}

                                    {selectedLog.dissolution && (
                                        <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1">
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                                Preparación / Disolución
                                            </p>
                                            <p className="text-sm font-semibold text-foreground leading-snug">{selectedLog.dissolution}</p>
                                        </div>
                                    )}
                                </div>
                                
                                {imagesToShow.length > 0 && (
                                    <div className="space-y-2">
                                        <p className="text-sm font-medium text-muted-foreground">Imágenes Adjuntas</p>
                                        <Carousel className="w-full">
                                          <CarouselContent>
                                            {imagesToShow.map((image, index) => (
                                              <CarouselItem key={index}>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    const subtitle = new Date(selectedLog.date).toLocaleString('es-AR', {
                                                      dateStyle: 'medium',
                                                      timeStyle: 'short',
                                                    });
                                                    setLightboxState({
                                                      images: imagesToShow.map((img) => ({
                                                        url: img.url,
                                                        title: selectedLog.product || typeInfo.label,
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
                                          {imagesToShow.length > 1 && (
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

                        {selectedLog.type === 'Sanidad' && (
                            <SanitaryStatusControl
                                log={selectedLog}
                                onUpdated={(updated) => setSelectedLog(updated)}
                            />
                        )}
                    </div>
                    <DialogFooter className="flex flex-row justify-between w-full pt-2">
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
                                  Esta acción no se puede deshacer. Esto eliminará permanentemente este registro de actividad.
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
