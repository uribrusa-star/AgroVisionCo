'use client';

import { useContext, useState, useTransition, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon, QrCode } from 'lucide-react';

import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { PackagingHistory } from './packaging-history';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Calendar } from '@/components/ui/calendar';
import { QRScannerDialog } from '@/components/qr-scanner-dialog';

const PackagingSchema = z.object({
  date: z.date({
    required_error: "La fecha es requerida.",
  }),
  packerId: z.string().min(1, "El embalador es requerido."),
  kilogramsPackaged: z.coerce.number().min(1, "Los kilos deben ser un número positivo."),
  hoursWorked: z.coerce.number().min(0.5, "Las horas trabajadas son requeridas."),
  costPerHour: z.coerce.number().min(1, "El costo por hora es requerido."),
});

type PackagingFormValues = z.infer<typeof PackagingSchema>;

export function PackagingForm() {
  const { toast } = useToast();
  const { packers, addPackagingLog, currentUser } = useContext(AppDataContext);
  const [isPending, startTransition] = useTransition();
  const [isQRScannerOpen, setIsQRScannerOpen] = useState(false);
  
  const canManage = currentUser?.role === 'Productor' || currentUser?.role === 'Encargado';

  const form = useForm<PackagingFormValues>({
    resolver: zodResolver(PackagingSchema),
    defaultValues: {
      date: new Date(),
      packerId: '',
      kilogramsPackaged: 0,
      hoursWorked: 8,
      costPerHour: 5,
    },
  });

  const selectedPackerId = form.watch('packerId');
  const watchedHours = form.watch('hoursWorked') || 0;
  const watchedCost = form.watch('costPerHour') || 0;
  const watchedKilos = form.watch('kilogramsPackaged') || 0;

  const currentPacker = useMemo(() => {
    return packers.find(p => p.id === selectedPackerId);
  }, [packers, selectedPackerId]);

  const estimatedTotal = useMemo(() => {
    return watchedHours * watchedCost;
  }, [watchedHours, watchedCost]);

  const estimatedRate = useMemo(() => {
    return watchedHours > 0 && watchedKilos > 0 ? (watchedKilos / watchedHours).toFixed(1) : null;
  }, [watchedHours, watchedKilos]);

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

    const matched = packers.find(p => 
      p.id === workerId || 
      (workerName && p.name.toLowerCase() === workerName.toLowerCase())
    );

    if (matched) {
      form.setValue('packerId', matched.id);
      toast({
        title: "Embalador Reconocido",
        description: `Se asignó a ${matched.name} exitosamente con su QR.`,
      });
      setIsQRScannerOpen(false);
    } else {
      toast({
        title: "Código no reconocido",
        description: "El código escaneado no corresponde a un embalador registrado.",
        variant: "destructive"
      });
    }
  };
  
  const savePackagingData = (values: PackagingFormValues) => {
    const packer = packers.find(p => p.id === values.packerId);
    if (!packer) {
      toast({ title: 'Error', description: 'Embalador no encontrado.', variant: 'destructive'});
      return;
    }
    
    startTransition(() => {
      const payment = values.hoursWorked * values.costPerHour;
      addPackagingLog({
          date: values.date.toISOString(),
          packerId: values.packerId,
          packerName: packer.name,
          kilogramsPackaged: values.kilogramsPackaged,
          hoursWorked: values.hoursWorked,
          costPerHour: values.costPerHour,
          payment: payment,
      });

      toast({
          title: '¡Éxito!',
          description: `Registro de embalaje para ${packer.name} guardado correctamente.`,
      });

      form.reset({
        ...form.getValues(),
        packerId: '',
        kilogramsPackaged: 0,
        date: new Date(),
      });
    });
  }
  
  return (
    <div className="grid lg:grid-cols-2 gap-8 items-start">
      <Card className="w-full relative shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
        <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-0.5">
          <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight">
            Registrar Costo de Embalaje
          </CardTitle>
          <CardDescription className="text-sm">
            Cargue los kilos embalados, las horas y calcule la liquidación.
          </CardDescription>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(savePackagingData)}>
            <CardContent className="p-4 sm:p-6 space-y-4">
              {/* Fila 1: Fecha y Embalador (+ QR compacto) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider">
                        Fecha del Trabajo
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
                  name="packerId"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                        Embalador
                      </FormLabel>
                      <div className="flex items-center gap-1.5">
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                          name={field.name}
                          disabled={!canManage || isPending}
                        >
                          <FormControl>
                            <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950 flex-1 min-w-0">
                              <SelectValue placeholder="Seleccione o escanee QR..." />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {packers.map(p => (
                              <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {canManage && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => setIsQRScannerOpen(true)}
                            disabled={isPending}
                            className="h-9 w-9 shrink-0 bg-white dark:bg-stone-950 border-stone-300 dark:border-stone-700 text-[#0D2618] dark:text-emerald-400 hover:bg-stone-100 hover:text-[#0D2618] dark:hover:bg-stone-800 dark:hover:text-emerald-300"
                            title="Escanear credencial QR"
                            aria-label="Escanear QR de embalador"
                          >
                            <QrCode className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      {currentPacker && (currentPacker.dni || currentPacker.phone) && (
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono truncate">
                          {[currentPacker.dni && `DNI ${currentPacker.dni}`, currentPacker.phone].filter(Boolean).join(' • ')}
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Fila 2: Kilos, Horas y Costo por Hora en bloque compacto */}
              <div className="bg-[#FAF9F6] dark:bg-stone-900/60 p-3 rounded-xl border border-stone-200/80 dark:border-stone-800">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <FormField
                    control={form.control}
                    name="kilogramsPackaged"
                    render={({ field }) => (
                      <FormItem className="space-y-1.5 col-span-2 sm:col-span-1">
                        <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                          Kilos Embalados
                        </FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Input
                              type="number"
                              step="any"
                              min="0"
                              placeholder="0"
                              {...field}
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
                  <FormField
                    control={form.control}
                    name="hoursWorked"
                    render={({ field }) => (
                      <FormItem className="space-y-1.5">
                        <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                          Horas
                        </FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Input
                              type="number"
                              step="0.5"
                              min="0"
                              {...field}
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
                  <FormField
                    control={form.control}
                    name="costPerHour"
                    render={({ field }) => (
                      <FormItem className="space-y-1.5">
                        <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                          Tarifa ($/h)
                        </FormLabel>
                        <FormControl>
                          <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground pointer-events-none">
                              $
                            </span>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              {...field}
                              disabled={!canManage || isPending}
                              className="h-9 pl-6 pr-2.5 text-sm font-mono tabular-nums font-bold bg-white dark:bg-stone-950"
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            </CardContent>

            {canManage && (
              <CardFooter className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800 px-4 sm:px-6 py-3.5 rounded-b-xl">
                <div className="flex items-center justify-between sm:justify-start gap-4 text-xs sm:text-sm flex-wrap">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 dark:text-stone-400 block">
                      Velocidad
                    </span>
                    <strong className="font-mono tabular-nums text-foreground text-sm sm:text-base font-bold">
                      {estimatedRate ? `${estimatedRate} kg/h` : '—'}
                    </strong>
                  </div>
                  <div className="h-7 w-px bg-stone-200 dark:bg-stone-700 hidden sm:block" />
                  <div className="text-right sm:text-left">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 dark:text-stone-400 block">
                      Total Liquidación
                    </span>
                    <strong className="font-mono tabular-nums text-[#0D2618] dark:text-emerald-400 font-bold text-base sm:text-lg">
                      ${estimatedTotal.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </strong>
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={isPending || !canManage}
                  className="h-10 px-5 font-semibold text-sm w-full sm:w-auto"
                >
                  {isPending ? 'Guardando...' : 'Guardar Embalaje'}
                </Button>
              </CardFooter>
            )}
          </form>
        </Form>
      </Card>

      <PackagingHistory />

      <QRScannerDialog
        isOpen={isQRScannerOpen}
        onOpenChange={setIsQRScannerOpen}
        onScanSuccess={handleScanSuccess}
        title="Escanear QR de Embalador"
        description="Apunte la cámara a la credencial del embalador para seleccionarlo instantáneamente."
      />
    </div>
  );
}
