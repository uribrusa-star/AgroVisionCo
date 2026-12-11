'use client';

import React, { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon, Bug, MapPin, Navigation, WifiOff, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, formatBatchLabel } from '@/lib/utils';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { MultiSelect } from '@/components/ui/multi-select';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { ImageUploadButton } from '@/components/ui/image-upload-button';
import { useUploadQueue } from '@/context/upload-queue-context';

const OBSERVATION_TYPES = ['Plaga', 'Enfermedad', 'Deficiencia', 'Exceso'] as const;

const LogSchema = z.object({
  date: z.date({
    required_error: "La fecha es requerida.",
  }),
  observationType: z.enum(OBSERVATION_TYPES, {
    required_error: "El tipo de observación es requerido.",
  }),
  batchIds: z.array(z.string()).optional(),
  product: z.string().min(1, "El agente o nutriente observado es requerido."),
  severity: z.string().min(2, "La incidencia o severidad es requerida."),
  notes: z.string().min(5, "Las notas deben tener al menos 5 caracteres."),
  latitude: z.coerce.number().optional().or(z.literal('')),
  longitude: z.coerce.number().optional().or(z.literal('')),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function HealthLogForm() {
  const { addAgronomistLog, appendImagesToAgronomistLog, currentUser, batches, establishmentData } = React.useContext(AppDataContext);
  const { enqueueBackgroundUpload } = useUploadQueue();
  const isOnline = useOnlineStatus();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [isCapturingGps, setIsCapturingGps] = useState(false);
  const [pendingPhotos, setPendingPhotos] = useState<{ file: File; previewUrl: string }[]>([]);

  if (!currentUser) return null;
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo' || currentUser.role === 'Encargado';

  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
    defaultValues: {
      date: new Date(),
      observationType: 'Plaga',
      batchIds: [],
      product: '',
      severity: '',
      notes: '',
      latitude: '',
      longitude: '',
    },
  });

  const selectedType = form.watch('observationType');
  const latVal = form.watch('latitude');
  const lngVal = form.watch('longitude');
  const hasGps = latVal !== '' && lngVal !== '' && latVal !== undefined && lngVal !== undefined;

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      toast({
        title: "No compatible",
        description: "Su navegador no soporta geolocalización.",
        variant: "destructive"
      });
      return;
    }

    setIsCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        form.setValue('latitude', Number(position.coords.latitude.toFixed(6)));
        form.setValue('longitude', Number(position.coords.longitude.toFixed(6)));
        setIsCapturingGps(false);
        toast({
          title: "Ubicación capturada",
          description: "Se han cargado las coordenadas actuales."
        });
      },
      (error) => {
        console.error(error);
        setIsCapturingGps(false);
        toast({
          title: "Error de GPS",
          description: "No se pudo obtener la ubicación. Verifique los permisos.",
          variant: "destructive"
        });
      },
      { enableHighAccuracy: true }
    );
  };

  const onSubmit = (data: LogFormValues) => {
    const photosToUpload = [...pendingPhotos];
    startTransition(async () => {
      const label = `${data.observationType}: ${data.product}`;
      const createdId = await addAgronomistLog({
        date: data.date.toISOString(),
        type: 'Sanidad',
        batchIds: data.batchIds && data.batchIds.length > 0 ? data.batchIds : undefined,
        product: label,
        notes: `Incidencia: ${data.severity}. Observaciones: ${data.notes}`,
        images: [],
        latitude: data.latitude ? Number(data.latitude) : undefined,
        longitude: data.longitude ? Number(data.longitude) : undefined,
      });

      if (createdId && photosToUpload.length > 0 && appendImagesToAgronomistLog) {
        enqueueBackgroundUpload({
          label,
          files: photosToUpload.map((p) => p.file),
          onComplete: async (urls) => {
            await appendImagesToAgronomistLog(
              createdId,
              urls.map((url) => ({ url, hint: 'crop disease pest deficiency' }))
            );
          },
        });
      }

      photosToUpload.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setPendingPhotos([]);

      toast({
        title: "¡Registro de Sanidad Exitoso!",
        description:
          photosToUpload.length > 0
            ? `Observación guardada. Subiendo ${photosToUpload.length} ${photosToUpload.length === 1 ? 'foto' : 'fotos'} en segundo plano.`
            : `Se ha agregado una nueva observación de ${data.observationType}.`,
      });

      form.reset({
        date: new Date(),
        observationType: 'Plaga',
        batchIds: [],
        product: '',
        severity: '',
        notes: '',
        latitude: '',
        longitude: '',
      });
    });
  };

  return (
    <Card className="w-full relative shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
      <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0D2618]/[0.07] dark:bg-emerald-950/50 text-[#0D2618] dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <Bug className="h-4 w-4" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight leading-snug">
                Registrar Sanidad y Monitoreo
              </CardTitle>
              <CardDescription className="text-sm">
                Plagas, enfermedades o desbalances nutricionales.
              </CardDescription>
            </div>
          </div>
          {!isOnline && (
            <div className="shrink-0 flex items-center gap-1 px-2 py-1 bg-amber-100 text-amber-800 rounded-md text-[10px] font-bold border border-amber-200 uppercase">
              <WifiOff className="h-3 w-3" /> Local
            </div>
          )}
        </div>
      </CardHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            {/* Selector segmentado de Tipo de Observación */}
            <FormField
              control={form.control}
              name="observationType"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 p-0.5 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 gap-0.5">
                    {OBSERVATION_TYPES.map((type) => {
                      const active = selectedType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          disabled={!canManage || isPending}
                          onClick={() => field.onChange(type)}
                          className={cn(
                            'h-8 rounded-md text-xs font-semibold transition-all cursor-pointer',
                            active
                              ? 'bg-[#0D2618] text-white shadow-2xs dark:bg-primary'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                          )}
                        >
                          {type}
                        </button>
                      );
                    })}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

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

            {/* Fila 2: Agente/Nutriente + Severidad */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="product"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Agente / Nutriente</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Ej. Araña Roja, Botrytis, Hierro..."
                        {...field}
                        disabled={!canManage || isPending}
                        className="h-9 text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="severity"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Incidencia / Severidad</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Ej. Leve - 15%, Focos aislados"
                        {...field}
                        disabled={!canManage || isPending}
                        className="h-9 text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Fila 3: Notas */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Notas y Observaciones</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Describa síntomas, ubicación en la planta o recomendaciones..."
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

            {/* Barra compacta de Foto y GPS */}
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

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCaptureGps}
                disabled={!canManage || isPending || isCapturingGps}
                className="h-9 px-3 text-xs font-semibold gap-1.5 bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800 text-[#0D2618] dark:text-stone-200 hover:bg-stone-100 hover:text-[#0D2618]"
              >
                <Navigation className={cn("h-3.5 w-3.5", isCapturingGps && "animate-spin")} />
                {isCapturingGps ? 'Capturando...' : hasGps ? 'Actualizar GPS' : 'Capturar GPS'}
              </Button>

              {hasGps && (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900 text-[11px] font-mono text-emerald-800 dark:text-emerald-300">
                  <MapPin className="h-3 w-3 shrink-0" />
                  {Number(latVal).toFixed(4)}, {Number(lngVal).toFixed(4)}
                  <button
                    type="button"
                    onClick={() => {
                      form.setValue('latitude', '');
                      form.setValue('longitude', '');
                    }}
                    className="ml-1 text-emerald-700 hover:text-rose-600"
                    aria-label="Quitar GPS"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>

            {/* Previsualización de fotos adjuntas */}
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
                {isPending ? 'Guardando...' : 'Guardar Sanidad'}
              </Button>
            </CardFooter>
          )}
        </form>
      </Form>
    </Card>
  );
}
