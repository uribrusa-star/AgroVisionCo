'use client';

import React, { useTransition, useContext, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Calendar as CalendarIcon, QrCode } from 'lucide-react';

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn, formatBatchLabel } from '@/lib/utils';
import { Calendar } from '@/components/ui/calendar';
import { MultiSelect } from '@/components/ui/multi-select';
import { QRScannerDialog } from '@/components/qr-scanner-dialog';

const LogSchema = z.object({
  date: z.date({
    required_error: "La fecha es requerida.",
  }),
  practiceType: z.string().min(1, "El tipo de labor es requerido."),
  personId: z.string().min(1, "Debe seleccionar a una persona."),
  hoursWorked: z.coerce.number().min(0.5, "Las horas deben ser un número positivo."),
  costPerHour: z.coerce.number().min(1, "El costo por hora es requerido."),
  batchIds: z.array(z.string()).optional(),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function CulturalPracticesLogForm() {
  const { addCulturalPracticeLog, currentUser, collectors, packers, batches, establishmentData } = useContext(AppDataContext);
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [isQRScannerOpen, setIsQRScannerOpen] = useState(false);
  
  if (!currentUser) return null; // Guard clause
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Encargado';

  const combinedPersonnel = useMemo(() => {
    const allPersonnel = [
      ...collectors.map(c => ({ id: c.id, name: c.name, dni: c.dni, phone: c.phone, type: 'Recolector' as const })),
      ...packers.map(p => ({ id: p.id, name: p.name, dni: p.dni, phone: p.phone, type: 'Embalador' as const }))
    ];
    return allPersonnel.sort((a, b) => a.name.localeCompare(b.name));
  }, [collectors, packers]);

  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
    defaultValues: {
      date: new Date(),
      practiceType: '',
      personId: '',
      hoursWorked: 8,
      costPerHour: 0,
      batchIds: [],
    },
  });

  const selectedPersonId = form.watch('personId');
  const watchedHours = form.watch('hoursWorked') || 0;
  const watchedCost = form.watch('costPerHour') || 0;

  const currentPerson = useMemo(() => {
    return combinedPersonnel.find(p => p.id === selectedPersonId);
  }, [combinedPersonnel, selectedPersonId]);

  const estimatedTotal = useMemo(() => {
    return watchedHours * watchedCost;
  }, [watchedHours, watchedCost]);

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

    const matched = combinedPersonnel.find(p => 
      p.id === workerId || 
      (workerName && p.name.toLowerCase() === workerName.toLowerCase())
    );

    if (matched) {
      form.setValue('personId', matched.id);
      toast({
        title: `${matched.type} Reconocido`,
        description: `Se asignó a ${matched.name} (${matched.type}) exitosamente con su QR.`,
      });
      setIsQRScannerOpen(false);
    } else {
      toast({
        title: "Código no reconocido",
        description: "El código escaneado no corresponde a ningún recolector o embalador registrado.",
        variant: "destructive"
      });
    }
  };

  const onSubmit = (data: LogFormValues) => {
    startTransition(() => {
      const person = combinedPersonnel.find(p => p.id === data.personId);
      if (!person) {
        toast({ title: "Error", description: "No se encontró a la persona seleccionada.", variant: "destructive" });
        return;
      }
      
      const payment = data.hoursWorked * data.costPerHour;

      const batchIdsToProcess = data.batchIds && data.batchIds.length > 0 ? data.batchIds : undefined;
      
      addCulturalPracticeLog({
        date: data.date.toISOString(),
        practiceType: data.practiceType,
        personnelId: person.id,
        personnelName: person.name,
        personnelType: person.type,
        hoursWorked: data.hoursWorked,
        costPerHour: data.costPerHour,
        payment: payment,
        notes: `Pago por labor de ${data.practiceType}`,
        batchIds: batchIdsToProcess,
      });

      toast({
        title: "¡Registro Exitoso!",
        description: `Se ha guardado el pago por la labor cultural a ${person.name}.`,
      });

      form.reset({
        date: new Date(),
        practiceType: '',
        personId: '',
        hoursWorked: 8,
        costPerHour: 0,
        batchIds: [],
      });
    });
  };
  
  return (
    <>
      <Card className="w-full relative shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
        <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-0.5">
          <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight">
            Registrar Labores Culturales
          </CardTitle>
          <CardDescription className="text-sm">
            Registre la labor, el personal, el lote y el costo asociado.
          </CardDescription>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="p-4 sm:p-6 space-y-4">
              {/* Fila 1: Fecha y Tipo de Labor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider">
                        Fecha de la Actividad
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
                  name="practiceType"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                        Tipo de Labor
                      </FormLabel>
                      <Select onValueChange={field.onChange} value={field.value} disabled={!canManage || isPending}>
                        <FormControl>
                          <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950">
                            <SelectValue placeholder="Seleccione una labor..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Deshoje">Deshoje / Limpieza</SelectItem>
                          <SelectItem value="Reposición de plantas">Reposición de plantas</SelectItem>
                          <SelectItem value="Mantenimiento de mulching">Mantenimiento de mulching</SelectItem>
                          <SelectItem value="Mantenimiento de túnel">Mantenimiento de túnel</SelectItem>
                          <SelectItem value="Polinización">Polinización</SelectItem>
                          <SelectItem value="Otra">Otra</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Fila 2: Personal (+ QR compacto) y Lotes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="personId"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                        Personal
                      </FormLabel>
                      <div className="flex items-center gap-1.5">
                        <Select onValueChange={field.onChange} value={field.value} disabled={!canManage || isPending}>
                          <FormControl>
                            <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950 flex-1 min-w-0">
                              <SelectValue placeholder="Seleccione o escanee QR..." />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {combinedPersonnel.map(p => (
                              <SelectItem key={p.id} value={p.id}>{p.name} ({p.type})</SelectItem>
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
                            aria-label="Escanear QR de personal"
                          >
                            <QrCode className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      {currentPerson && (
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono truncate">
                          {[currentPerson.type, currentPerson.dni && `DNI ${currentPerson.dni}`, currentPerson.phone].filter(Boolean).join(' • ')}
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="batchIds"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                        Lotes <span className="font-normal normal-case text-muted-foreground">(opcional)</span>
                      </FormLabel>
                      <FormControl>
                        <MultiSelect
                          options={batches.map(b => ({ label: formatBatchLabel(b, batches, establishmentData), value: b.id }))}
                          selected={field.value || []}
                          onChange={field.onChange}
                          placeholder="Labor general o lotes..."
                          disabled={!canManage || isPending}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Fila 3: Horas y Tarifa en bloque compacto */}
              <div className="bg-[#FAF9F6] dark:bg-stone-900/60 p-3 rounded-xl border border-stone-200/80 dark:border-stone-800">
                <div className="grid grid-cols-2 gap-2.5">
                  <FormField
                    control={form.control}
                    name="hoursWorked"
                    render={({ field }) => (
                      <FormItem className="space-y-1.5">
                        <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                          Horas Trabajadas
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
                <div className="flex items-center justify-between sm:justify-start gap-4 text-xs sm:text-sm">
                  <div>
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
                  disabled={isPending}
                  className="h-10 px-5 font-semibold text-sm w-full sm:w-auto"
                >
                  {isPending ? 'Guardando...' : 'Guardar Pago de Labor'}
                </Button>
              </CardFooter>
            )}
          </form>
        </Form>
      </Card>

      <QRScannerDialog
        isOpen={isQRScannerOpen}
        onOpenChange={setIsQRScannerOpen}
        onScanSuccess={handleScanSuccess}
        title="Escanear QR de Personal (Labores)"
        description="Apunte la cámara a la credencial del recolector o embalador para seleccionarlo instantáneamente."
      />
    </>
  );
}
