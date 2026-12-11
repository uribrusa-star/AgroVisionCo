'use client';

import React, { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon, Sprout, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, formatBatchLabel } from '@/lib/utils';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { MultiSelect } from '@/components/ui/multi-select';
import { ImageUploadButton } from '@/components/ui/image-upload-button';
import { useUploadQueue } from '@/context/upload-queue-context';

const DEVELOPMENT_STATES = [
  'Plantación',
  'Desarrollo foliar',
  'Floración',
  'Caida de petalos',
  'Fase de fruto verde',
  'Fructificación',
  'Cambio de color (Vire)',
  'Maduracion comercial',
  'Maduración',
] as const;

const LogSchema = z.object({
  date: z.date({
    required_error: "La fecha es requerida.",
  }),
  developmentState: z.enum(DEVELOPMENT_STATES, {
    required_error: "El estado de desarrollo es requerido.",
  }),
  batchIds: z.array(z.string()).optional(),
  flowerCount: z.preprocess((val) => (val === '' || val === undefined ? undefined : Number(val)), z.number().optional()),
  fruitCount: z.preprocess((val) => (val === '' || val === undefined ? undefined : Number(val)), z.number().optional()),
  notes: z.string().min(5, "Las notas deben tener al menos 5 caracteres."),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function PhenologyLogForm() {
  const { addPhenologyLog, appendImagesToPhenologyLog, currentUser, batches, establishmentData } = React.useContext(AppDataContext);
  const { enqueueBackgroundUpload } = useUploadQueue();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [pendingPhotos, setPendingPhotos] = useState<{ file: File; previewUrl: string }[]>([]);

  if (!currentUser) return null;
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
    },
  });

  const onSubmit = (data: LogFormValues) => {
    const photosToUpload = [...pendingPhotos];
    startTransition(async () => {
      const createdId = await addPhenologyLog({
        date: data.date.toISOString(),
        developmentState: data.developmentState,
        batchIds: data.batchIds && data.batchIds.length > 0 ? data.batchIds : undefined,
        flowerCount: data.flowerCount,
        fruitCount: data.fruitCount,
        notes: data.notes,
        images: [],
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
      });
    });
  };

  return (
    <Card className="w-full relative shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
      <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-1">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#0D2618]/[0.07] dark:bg-emerald-950/50 text-[#0D2618] dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
            <Sprout className="h-4 w-4" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight leading-snug">
              Registrar Estado Fenológico
            </CardTitle>
            <CardDescription className="text-sm">
              Etapa de desarrollo, floración y fructificación.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            {/* Fila 1: Fecha + Lotes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Fecha</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            type="button"
                            variant="outline"
                            className={cn(
                              "w-full h-9 justify-start px-3 text-left font-mono text-xs sm:text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800 hover:bg-stone-100 hover:text-[#0D2618]",
                              !field.value && "text-muted-foreground"
                            )}
                            disabled={!canManage || isPending}
                          >
                            <CalendarIcon className="mr-2 h-3.5 w-3.5 text-stone-400 shrink-0" />
                            {field.value ? format(field.value, "dd/MM/yyyy", { locale: es }) : <span>Seleccione fecha</span>}
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          disabled={(date) => date > new Date() || date < new Date("2020-01-01")}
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
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Lotes (opcional)</FormLabel>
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

            {/* Fila 2: Etapa Fenológica */}
            <FormField
              control={form.control}
              name="developmentState"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Etapa Fenológica</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''} disabled={!canManage || isPending}>
                    <FormControl>
                      <SelectTrigger className="h-9 text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800">
                        <SelectValue placeholder="Seleccione etapa de desarrollo..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {DEVELOPMENT_STATES.map(stage => (
                        <SelectItem key={stage} value={stage}>{stage}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Fila 3: Flores + Frutos por planta */}
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="flowerCount"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Flores / planta</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min="0"
                        placeholder="Ej. 12"
                        value={field.value ?? ''}
                        onChange={(e) => field.onChange(e.target.value)}
                        disabled={!canManage || isPending}
                        className="h-9 text-sm font-mono tabular-nums bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800"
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
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Frutos / planta</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min="0"
                        placeholder="Ej. 8"
                        value={field.value ?? ''}
                        onChange={(e) => field.onChange(e.target.value)}
                        disabled={!canManage || isPending}
                        className="h-9 text-sm font-mono tabular-nums bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Fila 4: Observaciones + Foto */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Observaciones</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Estado del follaje, vigor de la planta, uniformidad del cuajado..."
                      rows={2}
                      {...field}
                      disabled={!canManage || isPending}
                      className="text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800 resize-none"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <ImageUploadButton
                deferUpload
                label="Adjuntar Foto"
                disabled={!canManage || isPending}
                onFileSelected={(file, previewUrl) => {
                  setPendingPhotos((prev) => [...prev, { file, previewUrl }]);
                }}
                onUploadSuccess={() => {}}
              />
            </div>

            {pendingPhotos.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {pendingPhotos.map((photo, idx) => (
                  <div key={photo.previewUrl} className="relative w-16 h-16 rounded-lg overflow-hidden border border-stone-200 dark:border-stone-700">
                    <img src={photo.previewUrl} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(photo.previewUrl);
                        setPendingPhotos((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600"
                      aria-label="Quitar foto"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>

          {canManage && (
            <CardFooter className="px-4 sm:px-6 py-3.5 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800 flex justify-end rounded-b-xl">
              <Button type="submit" disabled={isPending} className="w-full sm:w-auto h-9 px-5 text-xs sm:text-sm font-semibold">
                {isPending ? 'Guardando...' : 'Guardar Fenología'}
              </Button>
            </CardFooter>
          )}
        </form>
      </Form>
    </Card>
  );
}
