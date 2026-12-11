'use client';

import React, { useTransition, useContext, useMemo } from 'react';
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
import { Calendar as CalendarIcon, Droplets, Plus, Trash2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, formatBatchLabel } from '@/lib/utils';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { MultiSelect } from '@/components/ui/multi-select';

const APPLICATION_TYPES = ['Riego', 'Fertilización', 'Fumigación'] as const;

const LogSchema = z.object({
  date: z.date({
    required_error: "La fecha es requerida.",
  }),
  type: z.enum(APPLICATION_TYPES),
  batchIds: z.array(z.string()).optional(),
  product: z.string().optional(),
  quantityUsed: z.coerce.number().optional(),
  notes: z.string().min(5, "Las notas son requeridas."),
  dissolution: z.string().optional(),
  supplies: z.array(z.object({
    supplyId: z.string().min(1, "Seleccione un insumo"),
    name: z.string(),
    quantity: z.coerce.number().min(0.01, "La cantidad debe ser mayor a 0"),
  })).optional(),
  phiDays: z.coerce.number().optional().or(z.literal('')),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function IrrigationLogForm() {
  const { addAgronomistLog, currentUser, batches, supplies, establishmentData } = useContext(AppDataContext);
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  if (!currentUser) return null;
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo' || currentUser.role === 'Encargado';

  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
    defaultValues: {
      date: new Date(),
      type: 'Riego',
      batchIds: [],
      notes: '',
      dissolution: '',
      supplies: [],
      phiDays: '',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "supplies"
  });

  const applicationType = form.watch('type');

  const availableSupplies = useMemo(() => {
    if (applicationType === 'Riego') return [];
    const supplyTypeMap = {
      'Fertilización': 'Fertilizante',
      'Fumigación': ['Fungicida', 'Insecticida', 'Acaricida', 'Fertilizante'],
    };
    const targetType = supplyTypeMap[applicationType as keyof typeof supplyTypeMap];
    if (!targetType) return [];
    return supplies.filter(s => Array.isArray(targetType) ? targetType.includes(s.type) : s.type === targetType);
  }, [applicationType, supplies]);

  const onSubmit = (data: LogFormValues) => {
    if (data.type !== 'Riego' && (!data.supplies || data.supplies.length === 0)) {
      toast({
        title: "Datos Incompletos",
        description: "Para Fertilización o Fumigación, debe agregar al menos un insumo.",
        variant: "destructive"
      });
      return;
    }

    startTransition(() => {
      addAgronomistLog({
        date: data.date.toISOString(),
        type: data.type,
        batchIds: data.batchIds && data.batchIds.length > 0 ? data.batchIds : undefined,
        supplies: data.supplies,
        dissolution: data.dissolution,
        notes: data.notes,
        phiDays: data.phiDays !== '' && data.phiDays !== undefined ? Number(data.phiDays) : undefined,
      });

      toast({
        title: "¡Registro Exitoso!",
        description: `Se ha agregado un nuevo registro de ${data.type}.`,
      });

      form.reset({
        date: new Date(),
        type: 'Riego',
        batchIds: [],
        notes: '',
        dissolution: '',
        supplies: [],
        phiDays: '',
      });
    });
  };

  return (
    <Card className="w-full relative shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
      <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-1">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#0D2618]/[0.07] dark:bg-emerald-950/50 text-[#0D2618] dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
            <Droplets className="h-4 w-4" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight leading-snug">
              Aplicaciones
            </CardTitle>
            <CardDescription className="text-sm">
              Riego, fertilización o tratamientos fitosanitarios.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            {/* Selector segmentado de Tipo de Aplicación */}
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <div className="grid grid-cols-3 p-0.5 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 gap-0.5">
                    {APPLICATION_TYPES.map((type) => {
                      const active = applicationType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          disabled={!canManage || isPending}
                          onClick={() => {
                            field.onChange(type);
                            if (type === 'Riego') {
                              form.setValue('supplies', []);
                              form.setValue('phiDays', '');
                            } else if (fields.length === 0) {
                              append({ supplyId: '', name: '', quantity: 0 }, { shouldFocus: false });
                            }
                          }}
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
                    <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Lotes (vacío = general)</FormLabel>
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

            {/* Bloque Insumos (cuando es Fertilización o Fumigación) */}
            {applicationType !== 'Riego' && (
              <div className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/50 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    Insumos aplicados ({fields.length})
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canManage || isPending}
                    onClick={() => append({ supplyId: '', name: '', quantity: 0 }, { shouldFocus: false })}
                    className="h-7 px-2.5 text-xs font-semibold gap-1 bg-white dark:bg-stone-950 border-stone-200/90 text-[#0D2618] dark:text-stone-200 hover:bg-stone-100 hover:text-[#0D2618]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Insumo
                  </Button>
                </div>

                {fields.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-2">
                    Agregue al menos un insumo del inventario.
                  </p>
                )}

                <div className="space-y-2">
                  {fields.map((field, index) => (
                    <div key={field.id} className="grid grid-cols-[1fr_5.5rem_auto] gap-2 items-start">
                      <FormField
                        control={form.control}
                        name={`supplies.${index}.supplyId`}
                        render={({ field: supplyField }) => (
                          <FormItem className="space-y-1 min-w-0">
                            <Select
                              value={supplyField.value}
                              onValueChange={(val) => {
                                supplyField.onChange(val);
                                const found = availableSupplies.find(s => s.id === val);
                                if (found) {
                                  form.setValue(`supplies.${index}.name`, found.name);
                                }
                              }}
                              disabled={!canManage || isPending}
                            >
                              <FormControl>
                                <SelectTrigger className="h-9 text-xs sm:text-sm bg-white dark:bg-stone-950">
                                  <SelectValue placeholder="Seleccionar insumo..." />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {availableSupplies.map(s => (
                                  <SelectItem key={s.id} value={s.id}>
                                    {s.name} ({s.stock !== undefined ? `${s.stock} disp.` : s.type})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name={`supplies.${index}.quantity`}
                        render={({ field: qtyField }) => (
                          <FormItem className="space-y-1">
                            <FormControl>
                              <Input
                                type="number"
                                step="any"
                                min="0"
                                placeholder="Cant."
                                {...qtyField}
                                disabled={!canManage || isPending}
                                className="h-9 text-xs sm:text-sm font-mono tabular-nums bg-white dark:bg-stone-950"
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
                        onClick={() => remove(index)}
                        disabled={!canManage || isPending}
                        className="h-9 w-9 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                        title="Quitar insumo"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Fila 2: Preparación + Carencia (días PHI) */}
            {applicationType !== 'Riego' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="dissolution"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Preparación / Disolución</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Ej. 200 L de agua / tanque"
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
                  name="phiDays"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Carencia (días PHI)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          placeholder="Ej. 3 días"
                          {...field}
                          disabled={!canManage || isPending}
                          className="h-9 text-sm font-mono tabular-nums bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            {/* Notas */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs font-semibold text-stone-600 dark:text-stone-400">Notas y Detalles</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder={applicationType === 'Riego' ? 'Ej. Riego de 45 minutos por goteo, presión normal...' : 'Detalles de la aplicación, clima o pH del caldo...'}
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
          </CardContent>

          {canManage && (
            <CardFooter className="px-4 sm:px-6 py-3.5 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800 flex justify-end rounded-b-xl">
              <Button type="submit" disabled={isPending} className="w-full sm:w-auto h-9 px-5 text-xs sm:text-sm font-semibold">
                {isPending ? 'Guardando...' : 'Guardar Aplicación'}
              </Button>
            </CardFooter>
          )}
        </form>
      </Form>
    </Card>
  );
}
