
'use client';

import React, { useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { useToast } from '@/hooks/use-toast';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const TransactionSchema = z.object({
  type: z.enum(['Ingreso', 'Gasto']),
  category: z.string().min(1, "La categoría es requerida."),
  description: z.string().min(3, "La descripción es requerida."),
  amount: z.coerce.number().positive("El monto debe ser un número positivo."),
  quantity: z.coerce.number().optional(),
  unit: z.string().optional(),
  pricePerUnit: z.coerce.number().optional(),
}).refine(data => {
    if (data.category === 'Insumos') {
        return data.quantity && data.quantity > 0 && data.unit && data.unit.length > 0;
    }
    return true;
}, {
    message: "La cantidad y la unidad son requeridas para la categoría 'Insumos'.",
    path: ['quantity'],
});

type TransactionFormValues = z.infer<typeof TransactionSchema>;

export function TransactionForm() {
  const { addTransaction } = React.useContext(AppDataContext);
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  
  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(TransactionSchema),
    defaultValues: {
      type: 'Gasto',
      category: '',
      description: '',
      amount: 0,
      quantity: 0,
      unit: 'kg',
    },
  });

  const transactionType = form.watch('type');
  const category = form.watch('category');
  const amount = form.watch('amount');
  const quantity = form.watch('quantity');
  const unit = form.watch('unit') || 'kg';

  const numericAmount = Number(amount) || 0;
  const numericQuantity = Number(quantity) || 0;
  const estimatedUnitPrice =
    category === 'Insumos' && numericAmount > 0 && numericQuantity > 0
      ? numericAmount / numericQuantity
      : null;

  React.useEffect(() => {
    if (category === 'Insumos' && amount && quantity && quantity > 0) {
        form.setValue('pricePerUnit', amount / quantity);
    } else {
        form.setValue('pricePerUnit', undefined);
    }
  }, [amount, quantity, category, form]);

  const expenseCategories = ['Insumos', 'Mano de Obra', 'Mantenimiento', 'Servicios', 'Riego', 'Otro'];
  const incomeCategories = ['Venta Mayorista', 'Venta Minorista', 'Otro'];

  const onSubmit = (data: TransactionFormValues) => {
    startTransition(() => {
      addTransaction({
        date: new Date().toISOString(),
        ...data
      });

      toast({
        title: "¡Transacción Guardada!",
        description: `Se ha registrado un ${data.type.toLowerCase()} de $${data.amount}.`,
      });

      form.reset({
        type: 'Gasto',
        category: '',
        description: '',
        amount: 0,
        quantity: 0,
        unit: 'kg',
        pricePerUnit: 0,
      });
    });
  };
  
  return (
    <Card
      id="gastos-ingresos-del-dia"
      className="scroll-mt-24 w-full shadow-xs border-stone-200/90 dark:border-stone-800 bg-white dark:bg-card"
    >
      <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-0.5">
        <CardTitle className="text-base sm:text-lg font-bold text-[#0D2618] dark:text-foreground">
          Gastos e Ingresos del Día
        </CardTitle>
        <CardDescription className="text-xs sm:text-sm">
          Registre las transacciones financieras diarias del establecimiento.
        </CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            {/* Fila 1: Tipo (Segmentado compacto) y Categoría */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                      Tipo de Movimiento
                    </FormLabel>
                    <div className="grid grid-cols-2 p-0.5 rounded-lg bg-stone-200/70 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 h-9">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          if (field.value !== 'Gasto') {
                            field.onChange('Gasto');
                            form.setValue('category', '');
                          }
                        }}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer",
                          field.value === 'Gasto'
                            ? "bg-[#0D2618] text-white shadow-2xs dark:bg-primary"
                            : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                        )}
                      >
                        <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" />
                        <span>Gasto</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          if (field.value !== 'Ingreso') {
                            field.onChange('Ingreso');
                            form.setValue('category', '');
                          }
                        }}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer",
                          field.value === 'Ingreso'
                            ? "bg-[#0D2618] text-white shadow-2xs dark:bg-primary"
                            : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                        )}
                      >
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                        <span>Ingreso</span>
                      </button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                      Categoría
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                      <FormControl>
                        <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950">
                          <SelectValue placeholder="Seleccione categoría..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(transactionType === 'Gasto' ? expenseCategories : incomeCategories).map(cat => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Fila 2: Descripción */}
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                    Descripción / Concepto
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Ej. Compra de fertilizante Nitrato de Calcio"
                      {...field}
                      disabled={isPending}
                      className="h-9 text-sm bg-white dark:bg-stone-950"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Fila 3: Bloque numérico en #FAF9F6 */}
            <div className="bg-[#FAF9F6] dark:bg-stone-900/60 p-3 rounded-xl border border-stone-200/80 dark:border-stone-800 space-y-2.5">
              {category === 'Insumos' ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
                    <FormField
                      control={form.control}
                      name="amount"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5 col-span-2 sm:col-span-1">
                          <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                            Monto Total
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
                                disabled={isPending}
                                className="h-9 pl-6 pr-2.5 text-sm font-mono tabular-nums font-bold bg-white dark:bg-stone-950"
                              />
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="quantity"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                            Cantidad
                          </FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              {...field}
                              disabled={isPending}
                              className="h-9 text-sm font-mono tabular-nums font-bold bg-white dark:bg-stone-950"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="unit"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                            Unidad
                          </FormLabel>
                          <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                            <FormControl>
                              <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950">
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="kg">kg</SelectItem>
                              <SelectItem value="L">Litro (L)</SelectItem>
                              <SelectItem value="unidad">Unidad</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  {estimatedUnitPrice !== null && (
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-stone-200/70 dark:border-stone-800 text-stone-600 dark:text-stone-400">
                      <span>Precio unitario estimado</span>
                      <span className="font-mono tabular-nums font-semibold text-[#0D2618] dark:text-stone-200">
                        ${estimatedUnitPrice.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} / {unit}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                        Monto (ARS)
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
                            disabled={isPending}
                            className="h-9 pl-6 pr-2.5 text-sm font-mono tabular-nums font-bold bg-white dark:bg-stone-950"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>
          </CardContent>

          <CardFooter className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800 px-4 sm:px-6 py-3.5 rounded-b-xl">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 dark:text-stone-400">
                {transactionType === 'Ingreso' ? 'Ingreso' : 'Gasto'}:
              </span>
              <strong
                className={cn(
                  "font-mono tabular-nums font-bold text-base",
                  numericAmount <= 0
                    ? "text-stone-400"
                    : transactionType === 'Ingreso'
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-rose-700 dark:text-rose-400"
                )}
              >
                {numericAmount > 0
                  ? `${transactionType === 'Ingreso' ? '+' : '-'}$${numericAmount.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
                  : '—'}
              </strong>
            </div>
            <Button
              type="submit"
              disabled={isPending}
              className="h-10 px-5 font-semibold text-sm w-full sm:w-auto"
            >
              {isPending ? 'Guardando...' : 'Guardar Transacción'}
            </Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
