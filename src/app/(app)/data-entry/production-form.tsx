'use client';

import { useContext, useMemo, useState, useTransition } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon, Plus, Trash2, Calculator, QrCode, Scale, Clock, Banknote } from 'lucide-react';
import { QRScannerDialog } from '@/components/qr-scanner-dialog';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { MultiSelect } from '@/components/ui/multi-select';
import { getBatchPhiStatus } from '@/lib/phi-utils';

const CollectorEntrySchema = z.object({
  collectorId: z.string().min(1, "El recolector es requerido."),
  kilosPerBatch: z.coerce.number().min(0, "Los kilos deben ser mayores o iguales a 0.").default(0),
  hoursWorked: z.coerce.number().min(0, "Las horas deben ser mayores o iguales a 0.").default(8),
  ratePerKg: z.coerce.number().min(0.01, "La tarifa debe ser mayor a 0."),
});

const ProductionSchema = z.object({
  date: z.date({
    required_error: "La fecha de cosecha es requerida.",
  }),
  paymentType: z.enum(['kilo', 'hour']).default('kilo'),
  batchIds: z.array(z.string()).min(1, "Debe seleccionar al menos un lote."),
  collectors: z.array(CollectorEntrySchema).min(1, "Debe agregar al menos un recolector."),
});

type ProductionFormValues = z.infer<typeof ProductionSchema>;

export function ProductionForm({ onToggleCalculator, showCalculator }: { onToggleCalculator?: () => void, showCalculator?: boolean }) {
  const { toast } = useToast();
  const { collectors, batches, addMultipleHarvests, currentUser, agronomistLogs } = useContext(AppDataContext);
  const [isPending, startTransition] = useTransition();
  const [validationAlert, setValidationAlert] = useState<{ open: boolean; reason: string; data: ProductionFormValues | null }>({ open: false, reason: '', data: null });
  const [isQRScannerOpen, setIsQRScannerOpen] = useState(false);
  
  // Tarifa base del día (soporta string mientras se tipea para evitar saltos y números raros)
  const [baseRate, setBaseRate] = useState<string | number>(35);

  const canManage = currentUser?.role === 'Productor' || currentUser?.role === 'Encargado';

  const form = useForm<ProductionFormValues>({
    resolver: zodResolver(ProductionSchema),
    defaultValues: {
      date: new Date(),
      paymentType: 'kilo',
      batchIds: [],
      collectors: [{
        collectorId: '',
        kilosPerBatch: 0,
        hoursWorked: 8,
        ratePerKg: 35,
      }],
    },
  });

  // useWatch garantiza reactividad instantánea en el componente padre con cada tecla ingresada
  const watchedPaymentType = useWatch({
    control: form.control,
    name: 'paymentType',
  }) || 'kilo';

  const watchedCollectors = useWatch({
    control: form.control,
    name: 'collectors',
  });

  const { fields: collectorFields, append: appendCollector, remove: removeCollector } = useFieldArray({
    control: form.control,
    name: "collectors"
  });

  // Tarifa numérica validada
  const numericBaseRate = useMemo(() => {
    const parsed = typeof baseRate === 'number' ? baseRate : parseFloat(baseRate);
    return !isNaN(parsed) && parsed > 0 ? parsed : (watchedPaymentType === 'hour' ? 3500 : 35);
  }, [baseRate, watchedPaymentType]);

  // Cambiar modalidad de pago y sincronizar tarifa predeterminada
  const handleModeChange = (mode: 'kilo' | 'hour') => {
    form.setValue('paymentType', mode);
    const newRate = mode === 'hour' ? 3500 : 35;
    setBaseRate(newRate);
    const currentCollectors = form.getValues('collectors') || [];
    currentCollectors.forEach((_, idx) => {
      form.setValue(`collectors.${idx}.ratePerKg`, newRate, { shouldValidate: true, shouldDirty: true });
      if (mode === 'hour') {
        form.setValue(`collectors.${idx}.hoursWorked`, 8, { shouldValidate: true, shouldDirty: true });
      }
    });
  };

  // Modificar la tarifa base y actualizar todas las filas en tiempo real
  const handleBaseRateChange = (rawVal: string) => {
    setBaseRate(rawVal);
    const num = parseFloat(rawVal);
    if (!isNaN(num) && num > 0) {
      const currentCollectors = form.getValues('collectors') || [];
      currentCollectors.forEach((_, idx) => {
        form.setValue(`collectors.${idx}.ratePerKg`, num, { shouldValidate: true, shouldDirty: true });
      });
    }
  };

  const handleScanSuccess = (decodedText: string) => {
    let workerId = '';
    let workerName = '';

    try {
      const parsed = JSON.parse(decodedText);
      if (parsed.id) workerId = parsed.id;
      if (parsed.name) workerName = parsed.name;
    } catch {
      workerId = decodedText.trim();
    }

    const matched = collectors.find(c => c.id === workerId || (workerName && c.name.toLowerCase() === workerName.toLowerCase()));

    if (matched) {
      const currentList = form.getValues('collectors');
      const emptyIndex = currentList.findIndex(c => !c.collectorId);

      if (emptyIndex !== -1) {
        form.setValue(`collectors.${emptyIndex}.collectorId`, matched.id);
      } else {
        appendCollector({ 
          collectorId: matched.id, 
          kilosPerBatch: 0, 
          hoursWorked: 8, 
          ratePerKg: numericBaseRate 
        });
      }

      toast({
        title: "Recolector Reconocido",
        description: `Se asignó a ${matched.name}.`,
      });
    } else {
      toast({
        title: "Código no reconocido",
        description: "El código escaneado no corresponde a un recolector registrado.",
        variant: "destructive"
      });
    }
  };

  const availableBatches = useMemo(() => {
    return batches;
  }, [batches]);

  const selectedHarvestDate = form.watch('date') || new Date();

  const batchOptions = useMemo(() => {
    return availableBatches.map(b => {
      const phiStatus = getBatchPhiStatus(b.id, agronomistLogs, selectedHarvestDate);
      const isHistoricDate = selectedHarvestDate < new Date(Date.now() - 24 * 60 * 60 * 1000);
      
      // Obtener nombre de la variedad si existe
      let varietyName = '';
      if (b.varieties && Array.isArray(b.varieties) && b.varieties.length > 0) {
        const names = b.varieties
          .map((v: any) => (typeof v === 'string' ? v : v?.name)?.trim())
          .filter(Boolean);
        if (names.length > 0) varietyName = names.join(', ');
      } else if (typeof (b as any).variety === 'string' && (b as any).variety.trim()) {
        varietyName = (b as any).variety.trim();
      }

      const displayLabel = varietyName ? `${b.id} - ${varietyName}` : b.id;

      return {
        label: displayLabel,
        value: b.id,
        disabled: isHistoricDate ? false : phiStatus.isBlocked,
        tag: phiStatus.isBlocked ? `🔒 PHI (${phiStatus.remainingDays || 0}d rest.)` : undefined,
      };
    });
  }, [availableBatches, agronomistLogs, selectedHarvestDate]);

  // Cálculos de totales reactivos con parseFloat estricto
  const totalKilos = useMemo(() => {
    if (!watchedCollectors || !Array.isArray(watchedCollectors)) return 0;
    return watchedCollectors.reduce((acc, c) => {
      const val = parseFloat(String(c?.kilosPerBatch || 0));
      return acc + (isNaN(val) ? 0 : val);
    }, 0);
  }, [watchedCollectors]);

  const totalHours = useMemo(() => {
    if (!watchedCollectors || !Array.isArray(watchedCollectors)) return 0;
    return watchedCollectors.reduce((acc, c) => {
      const val = parseFloat(String(c?.hoursWorked || 0));
      return acc + (isNaN(val) ? 0 : val);
    }, 0);
  }, [watchedCollectors]);

  const totalPayment = useMemo(() => {
    if (!watchedCollectors || !Array.isArray(watchedCollectors)) return 0;
    return watchedCollectors.reduce((acc, c) => {
      const k = parseFloat(String(c?.kilosPerBatch || 0)) || 0;
      const h = parseFloat(String(c?.hoursWorked || 0)) || 0;
      const parsedR = parseFloat(String(c?.ratePerKg));
      const r = !isNaN(parsedR) && parsedR > 0 ? parsedR : numericBaseRate;
      return acc + (watchedPaymentType === 'hour' ? h * r : k * r);
    }, 0);
  }, [watchedCollectors, watchedPaymentType, numericBaseRate]);

  const saveHarvestData = (values: ProductionFormValues) => {
    startTransition(async () => {
      const pType = values.paymentType || 'kilo';
      const harvestsData = values.collectors.map(cEntry => {
         const collector = collectors.find(c => c.id === cEntry.collectorId);
         const parsedRate = parseFloat(String(cEntry.ratePerKg));
         const effectiveRate = !isNaN(parsedRate) && parsedRate > 0 ? parsedRate : numericBaseRate;

         return {
           harvest: {
             date: values.date.toISOString(),
             batchNumber: values.batchIds.join(', '),
             kilograms: pType === 'hour' ? (parseFloat(String(cEntry.kilosPerBatch)) || 0) : (parseFloat(String(cEntry.kilosPerBatch)) || 0),
             collector: {
               id: cEntry.collectorId,
               name: collector?.name || 'Unknown'
             }
           },
           hoursWorked: pType === 'hour' ? (parseFloat(String(cEntry.hoursWorked)) || 8) : (parseFloat(String(cEntry.hoursWorked)) || 8),
           ratePerKg: effectiveRate,
           paymentType: pType,
         };
      });

      await addMultipleHarvests(harvestsData);

      toast({
          title: '¡Carga Exitosa!',
          description: `Cosecha para lotes [${values.batchIds.join(', ')}] guardada correctamente.`,
      });

      form.reset({
          ...form.getValues(),
          batchIds: [],
          collectors: [{
             collectorId: '',
             kilosPerBatch: 0,
             hoursWorked: 8,
             ratePerKg: numericBaseRate
          }]
      });
    });
  };

  const onSubmit = (values: ProductionFormValues) => {
    startTransition(async () => {
      saveHarvestData(values);
    });
  };

  const handleConfirmValidation = () => {
    if (validationAlert.data) {
        saveHarvestData(validationAlert.data!);
        setValidationAlert({ open: false, reason: '', data: null });
    }
  };

  return (
    <>
      <Card className="w-full relative shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80">
          <div className="space-y-0.5 min-w-0">
            <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight">
              Registrar Carga de Producción
            </CardTitle>
            <CardDescription className="text-sm">
              Cargue la cosecha o jornada y asigne los lotes correspondientes.
            </CardDescription>
          </div>
          {onToggleCalculator && (
            <Button
              type="button"
              variant={showCalculator ? "default" : "outline"}
              size="icon"
              onClick={onToggleCalculator}
              className="shrink-0 h-9 w-9"
              title="Mostrar/Ocultar Calculadora de Taras"
            >
              <Calculator className="h-4 w-4" />
            </Button>
          )}
        </CardHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="p-4 sm:p-6 space-y-4">
              {/* Fila 1: Fecha y Lotes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider">
                        Fecha de Cosecha
                      </FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full justify-start pl-3 text-left font-normal h-9 text-sm bg-white dark:bg-stone-950",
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
                    <FormItem className="flex flex-col space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider">
                        Lotes Cosechados
                      </FormLabel>
                      <FormControl>
                        <MultiSelect
                          options={batchOptions}
                          selected={field.value}
                          onChange={field.onChange}
                          placeholder="Seleccione lotes..."
                          disabled={!canManage || isPending}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Fila 2: Modalidad de Liquidación (Segmentado compacto) + Tarifa en una sola línea */}
              <div className="bg-[#FAF9F6] dark:bg-stone-900/60 p-3 rounded-xl border border-stone-200/80 dark:border-stone-800">
                <div className="grid grid-cols-[1fr_112px] sm:grid-cols-[1fr_148px] gap-2.5 items-end">
                  <div className="space-y-1.5 min-w-0">
                    <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                      Modalidad
                    </span>
                    <div className="grid grid-cols-2 p-0.5 rounded-lg bg-stone-200/70 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 h-9">
                      <button
                        type="button"
                        onClick={() => handleModeChange('kilo')}
                        disabled={!canManage || isPending}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer",
                          watchedPaymentType === 'kilo'
                            ? "bg-[#0D2618] text-white shadow-2xs dark:bg-primary"
                            : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                        )}
                      >
                        <Scale className="h-3.5 w-3.5 shrink-0" />
                        <span>Por Kilo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModeChange('hour')}
                        disabled={!canManage || isPending}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer",
                          watchedPaymentType === 'hour'
                            ? "bg-[#0D2618] text-white shadow-2xs dark:bg-primary"
                            : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                        )}
                      >
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>Por Hora</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                      Tarifa ({watchedPaymentType === 'hour' ? '$/h' : '$/kg'})
                    </span>
                    <div className="relative w-full">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground pointer-events-none">
                        $
                      </span>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        value={baseRate}
                        onChange={(e) => handleBaseRateChange(e.target.value)}
                        className="pl-6 pr-2.5 h-9 font-mono tabular-nums font-bold text-foreground text-sm w-full bg-white dark:bg-stone-950"
                        disabled={!canManage || isPending}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Fila 3: Lista de Cosecheros */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                    Cosecheros ({collectorFields.length})
                  </span>
                </div>

                {collectorFields.map((field, index) => {
                  const entry = watchedCollectors?.[index];
                  const rowKilos = parseFloat(String(entry?.kilosPerBatch || 0)) || 0;
                  const rowHours = parseFloat(String(entry?.hoursWorked || 0)) || 0;
                  const parsedRate = parseFloat(String(entry?.ratePerKg));
                  const rowRate = !isNaN(parsedRate) && parsedRate > 0 ? parsedRate : numericBaseRate;
                  const hasCustomRate = !isNaN(parsedRate) && parsedRate > 0 && parsedRate !== numericBaseRate;
                  const rowSubtotal = watchedPaymentType === 'hour' ? rowHours * rowRate : rowKilos * rowRate;

                  return (
                    <div
                      key={field.id}
                      className="p-2.5 sm:p-3 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800 space-y-2.5"
                    >
                      {/* Línea 1: Selector de Cosechero + Tarifa especial + Quitar */}
                      <div className="flex items-start gap-1.5">
                        <div className="flex-1 min-w-0">
                          <FormField
                            control={form.control}
                            name={`collectors.${index}.collectorId`}
                            render={({ field: colField }) => (
                              <FormItem className="space-y-1">
                                <Select
                                  onValueChange={colField.onChange}
                                  value={colField.value}
                                  disabled={!canManage || isPending}
                                >
                                  <FormControl>
                                    <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950">
                                      <SelectValue placeholder={`Seleccione cosechero #${index + 1}...`} />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    {collectors.map(c => (
                                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        {/* Popover para tarifa individual personalizada */}
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className={cn(
                                "h-9 w-9 shrink-0 bg-white dark:bg-stone-950",
                                hasCustomRate
                                  ? "border-amber-400 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400"
                                  : "text-stone-500 hover:text-stone-900 dark:text-stone-400"
                              )}
                              title="Modificar tarifa para este cosechero"
                              disabled={!canManage || isPending}
                            >
                              <Banknote className="h-4 w-4" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-3" align="end">
                            <div className="space-y-2">
                              <label className="text-xs font-semibold text-foreground">
                                Tarifa especial ($/{watchedPaymentType === 'hour' ? 'h' : 'kg'}):
                              </label>
                              <Input
                                type="number"
                                min="0"
                                step="any"
                                value={entry?.ratePerKg ?? numericBaseRate}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  form.setValue(`collectors.${index}.ratePerKg`, val, {
                                    shouldValidate: true,
                                    shouldDirty: true,
                                    shouldTouch: true,
                                  });
                                }}
                                className="h-9 font-mono tabular-nums font-semibold text-sm"
                              />
                              <p className="text-[11px] text-muted-foreground">
                                Tarifa general del día: ${numericBaseRate.toLocaleString('es-AR')}
                              </p>
                            </div>
                          </PopoverContent>
                        </Popover>

                        {/* Botón Eliminar fila */}
                        {canManage && collectorFields.length > 1 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => removeCollector(index)}
                            disabled={isPending}
                            className="h-9 w-9 shrink-0 bg-white dark:bg-stone-950 text-stone-500 hover:text-destructive hover:border-destructive/40"
                            title="Quitar cosechero"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>

                      {/* Línea 2: Kilos/Horas a la izquierda + Subtotal a la derecha */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-36 sm:w-44">
                          {watchedPaymentType === 'kilo' ? (
                            <FormField
                              control={form.control}
                              name={`collectors.${index}.kilosPerBatch`}
                              render={({ field: kgField }) => (
                                <FormItem className="space-y-1">
                                  <FormControl>
                                    <div className="relative">
                                      <Input
                                        type="number"
                                        step="any"
                                        min="0"
                                        placeholder="0.0"
                                        aria-label="Kilos cosechados"
                                        {...kgField}
                                        onChange={(e) => kgField.onChange(e)}
                                        disabled={!canManage || isPending}
                                        className="h-9 pr-9 text-sm font-mono tabular-nums font-bold bg-white dark:bg-stone-950"
                                      />
                                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-muted-foreground pointer-events-none">
                                        kg
                                      </span>
                                    </div>
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          ) : (
                            <FormField
                              control={form.control}
                              name={`collectors.${index}.hoursWorked`}
                              render={({ field: hField }) => (
                                <FormItem className="space-y-1">
                                  <FormControl>
                                    <div className="relative">
                                      <Input
                                        type="number"
                                        step="any"
                                        min="0"
                                        placeholder="8"
                                        aria-label="Horas trabajadas"
                                        {...hField}
                                        onChange={(e) => hField.onChange(e)}
                                        disabled={!canManage || isPending}
                                        className="h-9 pr-9 text-sm font-mono tabular-nums font-bold bg-white dark:bg-stone-950"
                                      />
                                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-muted-foreground pointer-events-none">
                                        hs
                                      </span>
                                    </div>
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          )}
                        </div>

                        <div className="text-right min-w-0">
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums flex items-center justify-end gap-1.5">
                            {hasCustomRate && (
                              <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Tarifa esp.
                              </span>
                            )}
                            <span>
                              {watchedPaymentType === 'hour'
                                ? `${rowHours} hs × $${rowRate.toLocaleString('es-AR')}`
                                : `${rowKilos} kg × $${rowRate.toLocaleString('es-AR')}`}
                            </span>
                          </div>
                          <div className="text-sm sm:text-base font-mono tabular-nums font-bold text-[#0D2618] dark:text-emerald-400">
                            ${rowSubtotal.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Única barra de acciones para agregar cosecheros (siempre en 1 fila) */}
                {canManage && (
                  <div className="pt-1 grid grid-cols-[1fr_auto] gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        appendCollector(
                          {
                            collectorId: '',
                            kilosPerBatch: 0,
                            hoursWorked: 8,
                            ratePerKg: numericBaseRate,
                          },
                          { shouldFocus: false }
                        )
                      }
                      disabled={isPending}
                      className="h-9 border-dashed border-stone-300 dark:border-stone-700 hover:border-[#0D2618]/50 text-xs sm:text-sm font-medium gap-1.5"
                    >
                      <Plus className="h-4 w-4" />
                      Añadir Cosechero
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsQRScannerOpen(true)}
                      disabled={isPending}
                      className="h-9 px-3 sm:px-4 border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-[#0D2618] dark:text-emerald-400 hover:bg-stone-100 hover:text-[#0D2618] dark:hover:bg-stone-800 dark:hover:text-emerald-300 text-xs sm:text-sm font-medium gap-1.5"
                    >
                      <QrCode className="h-4 w-4" />
                      <span>Escanear QR</span>
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>

            {/* Footer con Resumen General */}
            {canManage && (
              <CardFooter className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800 px-4 sm:px-6 py-3.5 rounded-b-xl">
                <div className="flex items-center justify-between sm:justify-start gap-4 text-xs sm:text-sm flex-wrap">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 dark:text-stone-400 block">
                      {watchedPaymentType === 'hour' ? 'Horas Totales' : 'Kilos Totales'}
                    </span>
                    <strong className="font-mono tabular-nums text-foreground text-sm sm:text-base font-bold">
                      {watchedPaymentType === 'hour'
                        ? `${totalHours.toLocaleString('es-AR')} hs`
                        : `${totalKilos.toLocaleString('es-AR')} kg`}
                    </strong>
                  </div>
                  <div className="h-7 w-px bg-stone-200 dark:bg-stone-700 hidden sm:block" />
                  <div className="text-right sm:text-left">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 dark:text-stone-400 block">
                      Total Liquidación
                    </span>
                    <strong className="font-mono tabular-nums text-[#0D2618] dark:text-emerald-400 font-bold text-base sm:text-lg">
                      ${totalPayment.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </strong>
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={isPending || !canManage}
                  className="h-10 px-5 font-semibold text-sm w-full sm:w-auto"
                >
                  {isPending ? 'Guardando...' : 'Guardar Producción y Pago'}
                </Button>
              </CardFooter>
            )}
          </form>
        </Form>

        <QRScannerDialog
          isOpen={isQRScannerOpen}
          onOpenChange={setIsQRScannerOpen}
          onScanSuccess={handleScanSuccess}
          title="Escanear QR de Cosechero"
          description="Apunte la cámara a la credencial del recolector para asignarlo automáticamente a la pesada."
        />
      </Card>

      <AlertDialog open={validationAlert.open} onOpenChange={(open) => setValidationAlert(prev => ({...prev, open}))}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Advertencia de Validación de Cosecha</AlertDialogTitle>
                <AlertDialogDescription>
                    {validationAlert.reason}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Corregir Datos</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmValidation}>Continuar de Todos Modos</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
