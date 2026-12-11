'use client';

import React, { useState, useTransition, useContext } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon, CalendarOff, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { ImageWithHint } from '@/lib/types';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { ImageUploadButton } from '@/components/ui/image-upload-button';

const LogSchema = z.object({
  date: z.date({
    required_error: "La fecha es requerida.",
  }),
  omittedActivity: z.string().min(1, "Debe seleccionar una actividad."),
  notes: z.string().min(10, "La razón debe tener al menos 10 caracteres."),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function ActivityOmissionLogForm() {
  const { addProducerLog, currentUser } = useContext(AppDataContext);
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([]);

  if (!currentUser) return null;
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo';

  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
    defaultValues: {
      date: new Date(),
      omittedActivity: '',
      notes: '',
    },
  });

  const onSubmit = (data: LogFormValues) => {
    startTransition(() => {
      const imagesWithHints: ImageWithHint[] = uploadedUrls.map(url => ({
        url,
        hint: 'field problem',
      }));

      addProducerLog({
        date: data.date.toISOString(),
        notes: data.notes,
        type: 'Actividad Omitida',
        omittedActivity: data.omittedActivity,
        images: imagesWithHints,
      });

      toast({
        title: "¡Registro Guardado!",
        description: "La falta de actividad ha sido registrada en la bitácora del productor.",
      });

      setUploadedUrls([]);
      form.reset({
        date: new Date(),
        omittedActivity: '',
        notes: '',
      });
    });
  };

  return (
    <Card className="w-full relative shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
      <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-1">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#0D2618]/[0.07] dark:bg-emerald-950/50 text-[#0D2618] dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
            <CalendarOff className="h-4 w-4" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight leading-snug">
              Registro de Falta de Actividad
            </CardTitle>
            <CardDescription className="text-sm">
              Informe tareas omitidas y su motivo en campo.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            {/* Fila 1: Fecha + Actividad Omitida */}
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
                name="omittedActivity"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Actividad Omitida</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value} disabled={isPending || !canManage}>
                      <FormControl>
                        <SelectTrigger className="h-9 text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800">
                          <SelectValue placeholder="Seleccione una actividad..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Labores Culturales">Labores Culturales</SelectItem>
                        <SelectItem value="Fertilización">Fertilización</SelectItem>
                        <SelectItem value="Fumigación">Fumigación</SelectItem>
                        <SelectItem value="Riego">Riego</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Fila 2: Motivo / Observaciones */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Motivo / Observaciones</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Ej. Lluvia intensa durante la madrugada, rotura de bomba, falta de insumo..."
                      rows={3}
                      {...field}
                      disabled={!canManage || isPending}
                      className="text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800 resize-none"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Adjuntar Foto */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <ImageUploadButton
                label="Adjuntar Foto"
                disabled={!canManage || isPending}
                onUploadSuccess={(url) => {
                  setUploadedUrls((prev) => [...prev, url]);
                }}
              />
            </div>

            {uploadedUrls.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {uploadedUrls.map((url, idx) => (
                  <div key={url} className="relative w-16 h-16 rounded-lg overflow-hidden border border-stone-200 dark:border-stone-700">
                    <img src={url} alt={`Adjunto ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setUploadedUrls((prev) => prev.filter((_, i) => i !== idx))}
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
                {isPending ? 'Guardando...' : 'Guardar Registro'}
              </Button>
            </CardFooter>
          )}
        </form>
      </Form>
    </Card>
  );
}
