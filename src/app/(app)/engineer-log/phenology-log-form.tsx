
'use client';

import React, { useState, useTransition } from 'react';
import Image from 'next/image';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, formatBatchLabel } from '@/lib/utils';
import { AppDataContext } from '@/context/app-data-context.tsx';
import type { ImageWithHint } from '@/lib/types';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, Trash2, X } from 'lucide-react';
import { MultiSelect } from '@/components/ui/multi-select';
import { ImageUploadButton } from '@/components/ui/image-upload-button';
import { useUploadQueue } from '@/context/upload-queue-context';

const LogSchema = z.object({
  date: z.date({
    required_error: "La fecha es requerida.",
  }),
  developmentState: z.enum(['Plantación', 'Desarrollo foliar', 'Floración', 'Caida de petalos', 'Fase de fruto verde', 'Fructificación', 'Cambio de color (Vire)', 'Maduracion comercial', 'Maduración'], {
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

export function PhenologyLogForm() {
  const { addPhenologyLog, appendImagesToPhenologyLog, currentUser, batches, establishmentData } = React.useContext(AppDataContext);
  const { enqueueBackgroundUpload } = useUploadQueue();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [pendingPhotos, setPendingPhotos] = useState<{ file: File; previewUrl: string }[]>([]);
  
  if (!currentUser) return null; // Guard clause
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo' || currentUser.role === 'Encargado';

  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
    defaultValues: {
      date: new Date(),
      developmentState: undefined,
      batchIds: [],
      flowerCount: undefined,
      fruitCount: undefined,
      notes: '',
      images: [{ url: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "images"
  });

  const onSubmit = (data: LogFormValues) => {
    const photosToUpload = [...pendingPhotos];
    startTransition(async () => {
      const imagesWithHints: ImageWithHint[] = (data.images || [])
        .filter(img => img.url)
        .map(img => ({ url: img.url, hint: 'crop phenology' }));
      
      const createdId = await addPhenologyLog({
        date: data.date.toISOString(),
        developmentState: data.developmentState,
        batchIds: data.batchIds && data.batchIds.length > 0 ? data.batchIds : undefined,
        flowerCount: data.flowerCount,
        fruitCount: data.fruitCount,
        notes: data.notes,
        images: imagesWithHints,
      });

      if (createdId && photosToUpload.length > 0 && appendImagesToPhenologyLog) {
        enqueueBackgroundUpload({
          label: `Fenología: ${data.developmentState}`,
          files: photosToUpload.map((p) => p.file),
          onComplete: async (urls) => {
            await appendImagesToPhenologyLog(
              createdId,
              urls.map((url) => ({ url, hint: 'crop phenology' }))
            );
          },
        });
      }

      photosToUpload.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setPendingPhotos([]);

      toast({
        title: "¡Registro Exitoso!",
        description:
          photosToUpload.length > 0
            ? `Registro guardado. Subiendo ${photosToUpload.length} ${photosToUpload.length === 1 ? 'foto' : 'fotos'} en segundo plano.`
            : `Se ha agregado un nuevo registro de fenología.`,
      });

      form.reset({
        date: new Date(),
        developmentState: undefined,
        batchIds: [],
        flowerCount: undefined,
        fruitCount: undefined,
        notes: '',
        images: [{ url: '' }],
      });
    });
  };
  
  return (
    <Card>
      <CardHeader>
        <CardTitle>Registrar Estado Fenológico</CardTitle>
        <CardDescription>Ingrese observaciones sobre el estado del cultivo en un lote específico.</CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Fecha de Observación</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={"outline"}
                            className={cn(
                              "w-full justify-start pl-3 text-left font-normal",
                              !field.value && "text-muted-foreground"
                            )}
                            disabled={!canManage || isPending}
                          >
                            {field.value ? (
                              format(field.value, "PPP", { locale: es })
                            ) : (
                              <span>Seleccione una fecha</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          disabled={(date) =>
                            date > new Date() || date < new Date("2020-01-01")
                          }
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="batchIds"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lotes (Opcional - Dejar vacío para Observación General)</FormLabel>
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
            <div className="grid md:grid-cols-1 gap-4">
              <FormField
                control={form.control}
                name="developmentState"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado de Desarrollo</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value} disabled={!canManage || isPending}>
                      <FormControl>
                        <SelectTrigger>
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
            <div className="grid md:grid-cols-2 gap-4">
                <FormField
                    control={form.control}
                    name="flowerCount"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>Nº Flores (aprox.) - Opcional</FormLabel>
                        <FormControl>
                        <Input 
                          type="number" 
                          placeholder="Dejar vacío si no aplica" 
                          {...field} 
                          value={field.value ?? ''}
                          onChange={(e) => field.onChange(e.target.value === '' ? undefined : e.target.value)}
                          disabled={!canManage || isPending} 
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
                        <FormLabel>Nº Frutos (aprox.) - Opcional</FormLabel>
                        <FormControl>
                        <Input 
                          type="number" 
                          placeholder="Dejar vacío si no aplica" 
                          {...field} 
                          value={field.value ?? ''}
                          onChange={(e) => field.onChange(e.target.value === '' ? undefined : e.target.value)}
                          disabled={!canManage || isPending} 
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
                  <FormLabel>Notas de Observación</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Describa el vigor, color de hojas, síntomas, etc."
                      className="resize-none"
                      {...field}
                      disabled={!canManage || isPending}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <FormLabel>Imágenes (Opcional - máx 4)</FormLabel>
                <ImageUploadButton
                  multiple
                  maxFiles={Math.max(1, 4 - pendingPhotos.length - fields.filter((_, i) => Boolean(form.watch(`images.${i}.url`))).length)}
                  onFilesSelected={(files) => {
                    const remaining = Math.max(
                      0,
                      4 - pendingPhotos.length - (form.getValues('images') || []).filter((img) => Boolean(img.url)).length
                    );
                    const nextItems = files.slice(0, remaining).map((file) => ({
                      file,
                      previewUrl: URL.createObjectURL(file),
                    }));
                    if (nextItems.length > 0) {
                      setPendingPhotos((prev) => [...prev, ...nextItems]);
                    }
                  }}
                  disabled={!canManage || isPending || pendingPhotos.length + fields.filter((_, i) => Boolean(form.watch(`images.${i}.url`))).length >= 4}
                  label="Tomar / Subir Foto"
                  className="bg-[#0D2618] hover:bg-[#153E26] text-white font-medium text-xs shadow-sm h-8"
                />
              </div>

              {pendingPhotos.length > 0 && (
                <div className="p-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/60 space-y-2">
                  <p className="text-[11px] font-medium text-stone-600 dark:text-stone-300">
                    {pendingPhotos.length} {pendingPhotos.length === 1 ? 'foto lista' : 'fotos listas'} para subir en segundo plano al guardar:
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {pendingPhotos.map((photo, idx) => (
                      <div key={photo.previewUrl} className="relative h-16 rounded-md overflow-hidden border bg-background group">
                        <img src={photo.previewUrl} alt={`Pendiente ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            URL.revokeObjectURL(photo.previewUrl);
                            setPendingPhotos((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition-colors"
                          aria-label="Quitar foto"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {fields.map((item, index) => {
                const currentUrl = form.watch(`images.${index}.url`);
                return (
                  <div key={item.id} className="space-y-2 p-2.5 rounded-lg border bg-muted/20">
                    <div className="flex items-center gap-2">
                      <FormField
                        control={form.control}
                        name={`images.${index}.url`}
                        render={({ field }) => (
                          <FormItem className="flex-grow">
                            <FormControl>
                              <Input placeholder={`Foto ${index + 1}`} {...field} disabled={!canManage || isPending} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <ImageUploadButton
                        onImageUploaded={(url) => form.setValue(`images.${index}.url`, url)}
                        disabled={!canManage || isPending}
                        label="Subir"
                        size="sm"
                        variant="outline"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() => remove(index)}
                        disabled={!canManage || isPending || fields.length <= 1}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    {currentUrl && (
                      <div className="flex items-center gap-2 pt-1">
                        <div className="relative w-14 h-14 rounded border overflow-hidden bg-background shrink-0">
                          <img src={currentUrl} alt={`Foto ${index + 1}`} className="w-full h-full object-cover" />
                        </div>
                        <span className="text-[11px] text-muted-foreground truncate font-mono">
                          {currentUrl}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
          {canManage && (
            <CardFooter>
                <Button type="submit" disabled={isPending}>{isPending ? 'Guardando...' : 'Guardar Registro'}</Button>
            </CardFooter>
          )}
        </form>
      </Form>
    </Card>
  );
}
