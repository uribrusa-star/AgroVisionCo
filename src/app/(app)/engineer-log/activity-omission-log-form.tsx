
'use client';

import React, { useTransition, useContext } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { ImageWithHint } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, Trash2, X } from 'lucide-react';
import { ImageUploadButton } from '@/components/ui/image-upload-button';

const LogSchema = z.object({
  date: z.date({
    required_error: "La fecha es requerida.",
  }),
  omittedActivity: z.string().min(1, "Debe seleccionar una actividad."),
  notes: z.string().min(10, "La razón debe tener al menos 10 caracteres."),
  images: z.array(z.object({
    url: z.string().url("Debe ser una URL de imagen válida.").or(z.literal('')),
  })).optional(),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function ActivityOmissionLogForm() {
  const { addProducerLog, currentUser } = useContext(AppDataContext);
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  
  if (!currentUser) return null; // Guard clause
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo';
  
  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
    defaultValues: { 
        date: new Date(),
        omittedActivity: '',
        notes: '',
        images: [{ url: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "images"
  });

  const onSubmit = (data: LogFormValues) => {
    startTransition(() => {
        const imagesWithHints: ImageWithHint[] = (data.images || [])
            .filter(img => img.url)
            .map(img => ({ url: img.url, hint: 'field problem' }));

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

      form.reset({
        date: new Date(),
        omittedActivity: '',
        notes: '',
        images: [{ url: '' }],
      });
    });
  };
  
  return (
    <Card>
      <CardHeader>
        <CardTitle>Registro de Falta de Actividad</CardTitle>
        <CardDescription>Anote una labor importante que no se realizó y la razón. El registro aparecerá en la bitácora del productor.</CardDescription>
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
                    <FormLabel>Fecha de la Actividad Omitida</FormLabel>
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
                name="omittedActivity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Actividad Omitida</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value} disabled={isPending || !canManage}>
                          <FormControl>
                          <SelectTrigger>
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
             <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Razón / Observaciones</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Ej. 'No se pudo regar por corte de energía en la bomba.'"
                      className="resize-y min-h-[100px]"
                      {...field}
                      disabled={isPending || !canManage}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <FormLabel>Imágenes (Opcional - máx 5)</FormLabel>
                <ImageUploadButton
                  multiple
                  maxFiles={Math.max(1, 5 - (form.watch('images') || []).filter((img) => Boolean(img.url)).length)}
                  onImagesUploaded={(urls) => {
                    const existing = (form.getValues('images') || [])
                      .map((img) => img.url?.trim())
                      .filter(Boolean) as string[];
                    const merged = [...existing, ...urls].slice(0, 5);
                    form.setValue(
                      'images',
                      merged.map((url) => ({ url })),
                      { shouldValidate: true }
                    );
                  }}
                  disabled={!canManage || isPending || (form.watch('images') || []).filter((img) => Boolean(img.url)).length >= 5}
                  label="Tomar / Subir Foto"
                  className="bg-[#0D2618] hover:bg-[#153E26] text-white font-medium text-xs shadow-sm h-8"
                />
              </div>

              {(() => {
                const uploadedImages = (form.watch('images') || [])
                  .map((img, index) => ({ url: img.url?.trim() || '', index }))
                  .filter((item) => Boolean(item.url));
                if (uploadedImages.length === 0) return null;
                return (
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 p-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/60">
                    {uploadedImages.map((item, idx) => (
                      <div key={`${item.url}-${idx}`} className="relative h-16 rounded-md overflow-hidden border bg-background">
                        <img src={item.url} alt={`Foto ${idx + 1}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            if (fields.length <= 1) {
                              form.setValue(`images.${item.index}.url`, '');
                            } else {
                              remove(item.index);
                            }
                          }}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition-colors"
                          aria-label="Quitar foto"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })()}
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
