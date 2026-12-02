

'use client';

import React, { useContext, useMemo, useState, useTransition, useEffect } from 'react';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import type { ProducerLog } from '@/lib/types';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Calendar, AlertCircle, NotebookText, Trash2, Image as ImageIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Pencil } from 'lucide-react';
import { ImageLightbox, type LightboxImageItem } from '@/components/ui/image-lightbox';

const LogSchema = z.object({
  date: z.string().min(1, "La fecha es requerida."),
  type: z.enum(['Nota', 'Actividad Omitida']),
  notes: z.string().min(5, "La nota debe tener al menos 5 caracteres."),
  omittedActivity: z.string().optional(),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function NotesHistory() {
  const { loading, producerLogs, editProducerLog, deleteProducerLog, currentUser } = useContext(AppDataContext);
  const { toast } = useToast();
  const [selectedLog, setSelectedLog] = useState<ProducerLog | null>(null);
  const [lightboxState, setLightboxState] = useState<{ images: LightboxImageItem[]; index: number } | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [displayLimit, setDisplayLimit] = useState(5);

  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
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
        type: selectedLog.type || 'Nota',
        notes: selectedLog.notes,
        omittedActivity: selectedLog.omittedActivity || '',
      });
    }
  }, [selectedLog, isEditDialogOpen, form]);

  if (!currentUser) return null; // Guard clause
  const canManage = currentUser.role === 'Productor';

  const sortedLogs = useMemo(() => 
    [...(producerLogs || [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()), 
    [producerLogs]
  );

  const getLogTypeInfo = (log: ProducerLog) => {
    if (log.type === 'Actividad Omitida') {
        return { icon: AlertCircle, color: 'text-amber-500', title: 'Actividad Omitida' };
    }
    return { icon: NotebookText, color: 'text-muted-foreground', title: 'Nota Personal' };
  };
  
  const handleDelete = (logId: string) => {
    startTransition(() => {
        deleteProducerLog(logId);
        toast({
            title: "Observación Eliminada",
            description: "El registro ha sido eliminado exitosamente.",
        });
        setSelectedLog(null);
    });
  }

  const onEditSubmit = (values: LogFormValues) => {
    if (selectedLog) {
      startTransition(() => {
        editProducerLog({
          ...selectedLog,
          date: values.date,
          type: values.type as any,
          notes: values.notes,
          omittedActivity: values.type === 'Actividad Omitida' ? values.omittedActivity : null,
        });
        toast({
          title: "Observación Actualizada",
          description: "El registro ha sido actualizado exitosamente.",
        });
        setIsEditDialogOpen(false);
        setSelectedLog(null);
      });
    }
  };


  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4 space-y-1">
            <CardTitle className="flex items-center gap-2 text-[19px] sm:text-2xl font-bold tracking-tight whitespace-nowrap">
                <NotebookText className="w-5 h-5 text-primary shrink-0" />
                <span>Historial de Observaciones</span>
            </CardTitle>
            <CardDescription className="text-[13px] sm:text-sm leading-snug">
              Sus últimas notas y registros de actividad omitida.
            </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
            <div className="flex flex-col gap-2 w-full min-w-0">
              {loading && Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
              {!loading && sortedLogs.length === 0 && (
                <div className="text-center text-muted-foreground text-sm p-8 bg-muted/20 rounded-xl border border-dashed">
                  No hay notas registradas.
                </div>
              )}
              {!loading && sortedLogs.slice(0, displayLimit).map(log => {
                const { icon: Icon, title } = getLogTypeInfo(log);
                return (
                  <div
                    key={log.id}
                    className="group flex items-start gap-3 p-3 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-card text-card-foreground hover:border-primary/40 hover:bg-muted/30 transition-all cursor-pointer w-full min-w-0 overflow-hidden"
                    onClick={() => setSelectedLog(log)}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        log.type === 'Actividad Omitida'
                          ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400 border border-red-200/80 dark:border-red-900'
                          : 'bg-emerald-950/5 text-[#0D2618] dark:bg-emerald-950/50 dark:text-emerald-400 border border-stone-200/80 dark:border-stone-700'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-xs sm:text-sm text-foreground truncate">
                            {title}
                          </span>
                          {log.images && log.images.length > 0 && (
                            <ImageIcon className="h-3 w-3 text-blue-500 shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                          {new Date(log.date).toLocaleDateString('es-AR')}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2 leading-snug mt-1 break-words">
                        {log.omittedActivity ? `${log.omittedActivity} — ` : ''}{log.notes}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {!loading && sortedLogs.length > 5 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-4 border-t mt-4">
                <span className="text-xs text-muted-foreground font-medium">
                  Mostrando {Math.min(displayLimit, sortedLogs.length)} de {sortedLogs.length} registros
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

      <Dialog
        open={!!selectedLog}
        onOpenChange={(open) => {
          if (!open && lightboxState) {
            setLightboxState(null);
            return;
          }
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          {selectedLog && (() => {
            const { icon: Icon, title } = getLogTypeInfo(selectedLog);
            return (
                <AlertDialog>
                    <DialogHeader className="text-left">
                        <DialogTitle className="flex items-center gap-2 text-left">{Icon && <Icon className="h-5 w-5" />}{title}</DialogTitle>
                        <DialogDescription className="text-left">
                            Revisión de la nota registrada en la bitácora.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4 max-h-[80vh] overflow-y-auto pr-4">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Calendar className="h-4 w-4" />
                            <span>{new Date(selectedLog.date).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}</span>
                        </div>
                        <Card>
                            <CardContent className="p-4 space-y-4">
                                {selectedLog.omittedActivity && (
                                    <div>
                                        <p className="text-sm font-medium text-muted-foreground">Actividad Omitida</p>
                                        <p className="font-semibold">{selectedLog.omittedActivity}</p>
                                    </div>
                                )}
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
                                                            title,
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
                                    <p className="text-sm font-medium text-muted-foreground">{selectedLog.omittedActivity ? 'Razón / Notas' : 'Notas'}</p>
                                    <p className="text-foreground whitespace-pre-wrap">{selectedLog.notes}</p>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                     <DialogFooter className="flex flex-row justify-between w-full pt-2">
                        {canManage ? (
                           <>
                             <AlertDialogTrigger asChild>
                                <Button variant="destructive" size="icon" disabled={isPending}>
                                  <Trash2 className="h-4 w-4" />
                                  <span className="sr-only">Eliminar</span>
                                </Button>
                              </AlertDialogTrigger>
                              <Button 
                                variant="outline" 
                                size="icon" 
                                onClick={() => setIsEditDialogOpen(true)}
                                disabled={isPending}
                              >
                                <Pencil className="h-4 w-4" />
                                <span className="sr-only">Editar</span>
                              </Button>
                           </>
                        ) : <div />}
                        <Button onClick={() => setSelectedLog(null)} variant="secondary">Cerrar</Button>
                    </DialogFooter>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>¿Está absolutamente seguro?</AlertDialogTitle>
                            <AlertDialogDescription>
                                Esta acción no se puede deshacer. Esto eliminará permanentemente la observación de sus registros.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(selectedLog.id)}>Continuar y Eliminar</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            );
            })()}
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Editar Observación</DialogTitle>
            <DialogDescription>
              Actualice los detalles de su nota o actividad omitida.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onEditSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha y Hora</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} disabled={isPending} />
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
                    <FormLabel>Tipo de Registro</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccione un tipo" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Nota">Nota Personal</SelectItem>
                        <SelectItem value="Actividad Omitida">Actividad Omitida</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {form.watch('type') === 'Actividad Omitida' && (
                <FormField
                  control={form.control}
                  name="omittedActivity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Actividad Omitida</FormLabel>
                      <FormControl>
                        <Input placeholder="ej. Riego Programado" {...field} disabled={isPending} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{form.watch('type') === 'Actividad Omitida' ? 'Razón / Notas' : 'Notas'}</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Escriba sus observaciones aquí..." 
                        className="min-h-[100px]"
                        {...field} 
                        disabled={isPending} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)} disabled={isPending}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Guardando..." : "Guardar Cambios"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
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
