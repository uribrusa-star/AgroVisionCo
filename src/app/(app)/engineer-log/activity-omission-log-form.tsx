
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
import { PlusCircle, Trash2 } from 'lucide-react';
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

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <FormLabel>Imágenes (Opcional - máx 5)</FormLabel>
                <ImageUploadButton
                  onImageUploaded={(url) => {
                    const current = form.getValues('images') || [];
                    const emptyIdx = current.findIndex(img => !img.url);
                    if (emptyIdx !== -1) {
                      form.setValue(`images.${emptyIdx}.url`, url, { shouldValidate: true });
                    } else if (current.length < 5) {
                      append({ url });
                    }
                  }}
                  disabled={!canManage || isPending || fields.length >= 5}
                  label="Tomar / Subir Foto"
                  variant="secondary"
                  size="sm"
                  className="h-8 border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200"
                />
              </div>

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
                              <Input placeholder={`https://ejemplo.com/imagen-${index + 1}.jpg o subir foto`} {...field} disabled={!canManage || isPending} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <ImageUploadButton
                        onImageUploaded={(url) => form.setValue(`images.${index}.url`, url, { shouldValidate: true })}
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

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ url: '' })}
                disabled={!canManage || isPending || fields.length >= 5}
              >
                <PlusCircle className="mr-2 h-4 w-4" />
                Añadir Espacio para Imagen
              </Button>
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
