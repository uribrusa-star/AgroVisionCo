'use client';

import React, { useContext, useMemo, useState, useTransition, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { ArrowDownLeft, ArrowUpRight, Calendar, Trash2, Pencil, Save, Receipt } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Transaction } from '@/lib/types';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';

const EditTransactionSchema = z.object({
  type: z.enum(['Ingreso', 'Gasto']),
  category: z.string().min(1, "La categoría es requerida."),
  description: z.string().min(3, "La descripción es requerida."),
  amount: z.coerce.number().positive("El monto debe ser un número positivo."),
  date: z.string().min(1, "La fecha es requerida."),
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

type EditTransactionFormValues = z.infer<typeof EditTransactionSchema>;

function TransactionHistoryComponent() {
  const { loading, transactions, deleteTransaction, editTransaction, currentUser } = useContext(AppDataContext);
  const { toast } = useToast();
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'Ingreso' | 'Gasto'>('all');
  const [isPending, startTransition] = useTransition();

  if (!currentUser) return null; // Guard clause
  const canManage = currentUser.role === 'Productor';

  const editForm = useForm<EditTransactionFormValues>({
    resolver: zodResolver(EditTransactionSchema),
    defaultValues: {
      type: 'Gasto',
      category: '',
      description: '',
      amount: 0,
      date: '',
      quantity: 0,
      unit: 'kg',
      pricePerUnit: 0,
    },
  });

  const editType = editForm.watch('type');
  const editCategory = editForm.watch('category');
  const editAmount = editForm.watch('amount');
  const editQuantity = editForm.watch('quantity');

  const expenseCategories = ['Insumos', 'Mano de Obra', 'Mantenimiento', 'Servicios', 'Riego', 'Otro'];
  const incomeCategories = ['Venta Mayorista', 'Venta Minorista', 'Otro'];

  useEffect(() => {
    if (editCategory === 'Insumos' && editAmount && editQuantity && editQuantity > 0) {
      editForm.setValue('pricePerUnit', editAmount / editQuantity);
    } else {
      editForm.setValue('pricePerUnit', undefined);
    }
  }, [editAmount, editQuantity, editCategory, editForm]);

  const handleOpenEdit = (transaction: Transaction) => {
    const formattedDate = transaction.date ? new Date(transaction.date).toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16);
    editForm.reset({
      type: transaction.type,
      category: transaction.category,
      description: transaction.description,
      amount: transaction.amount,
      date: formattedDate,
      quantity: transaction.quantity || 0,
      unit: transaction.unit || 'kg',
      pricePerUnit: transaction.pricePerUnit || 0,
    });
    setIsEditDialogOpen(true);
  };

  const onEditSubmit = (data: EditTransactionFormValues) => {
    if (!selectedTransaction) return;
    startTransition(() => {
      const updatedTx: Transaction = {
        ...selectedTransaction,
        type: data.type,
        category: data.category,
        description: data.description,
        amount: data.amount,
        date: new Date(data.date).toISOString(),
        quantity: data.quantity || undefined,
        unit: data.unit || undefined,
        pricePerUnit: data.pricePerUnit || undefined,
      };

      editTransaction(updatedTx);
      setSelectedTransaction(updatedTx);
      setIsEditDialogOpen(false);

      toast({
        title: "Transacción Actualizada",
        description: "El registro financiero ha sido modificado exitosamente.",
      });
    });
  };

  const sortedTransactions = useMemo(
    () => [...transactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    if (typeFilter === 'all') return sortedTransactions;
    return sortedTransactions.filter(t => t.type === typeFilter);
  }, [sortedTransactions, typeFilter]);

  const counts = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of sortedTransactions) {
      if (t.type === 'Ingreso') income++;
      else expense++;
    }
    return { all: sortedTransactions.length, income, expense };
  }, [sortedTransactions]);

  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
  
  const handleRowClick = (transaction: Transaction) => {
    setSelectedTransaction(transaction);
  }

  const handleDelete = (transactionId: string) => {
    startTransition(() => {
        deleteTransaction(transactionId);
        toast({
            title: "Transacción Eliminada",
            description: "El registro financiero ha sido eliminado exitosamente.",
        });
        setSelectedTransaction(null);
    });
  }

  return (
    <>
        <Card className="w-full shadow-xs border-[#0D2618]/20 border-t-2 border-t-[#0D2618]/45 dark:border-primary/25 dark:border-t-primary/50 bg-white dark:bg-card">
            <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                        <CardTitle className="text-base sm:text-lg font-bold text-[#0D2618] dark:text-foreground">
                            Historial de Transacciones
                        </CardTitle>
                        <CardDescription className="text-xs sm:text-sm">
                            Últimos movimientos de ingresos y gastos registrados.
                        </CardDescription>
                    </div>
                    <span className="shrink-0 text-[11px] font-mono tabular-nums font-semibold px-2 py-0.5 rounded-md bg-[#FAF9F6] dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-stone-600 dark:text-stone-400">
                        {filteredTransactions.length} mov.
                    </span>
                </div>

                {/* Filtro segmentado compacto */}
                <div className="grid grid-cols-3 p-0.5 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 h-8">
                    <button
                        type="button"
                        onClick={() => setTypeFilter('all')}
                        className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                            typeFilter === 'all'
                                ? 'bg-[#0D2618] text-white shadow-2xs dark:bg-primary'
                                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                        }`}
                    >
                        <span>Todos</span>
                        <span className="font-mono tabular-nums opacity-75">({counts.all})</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setTypeFilter('Ingreso')}
                        className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                            typeFilter === 'Ingreso'
                                ? 'bg-[#0D2618] text-white shadow-2xs dark:bg-primary'
                                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                        }`}
                    >
                        <span>Ingresos</span>
                        <span className="font-mono tabular-nums opacity-75">({counts.income})</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setTypeFilter('Gasto')}
                        className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                            typeFilter === 'Gasto'
                                ? 'bg-[#0D2618] text-white shadow-2xs dark:bg-primary'
                                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                        }`}
                    >
                        <span>Gastos</span>
                        <span className="font-mono tabular-nums opacity-75">({counts.expense})</span>
                    </button>
                </div>
            </CardHeader>

            <CardContent className="p-3 sm:p-4">
              <div className="max-h-[320px] overflow-y-auto overflow-x-hidden pr-1">
                <div className="flex flex-col gap-2 w-full min-w-0">
                    {loading && (
                        <>
                            <Skeleton className="h-16 w-full rounded-xl" />
                            <Skeleton className="h-16 w-full rounded-xl" />
                            <Skeleton className="h-16 w-full rounded-xl" />
                        </>
                    )}
                    {!loading && filteredTransactions.length === 0 && (
                        <div className="flex flex-col items-center justify-center text-center py-10 px-4 text-stone-500 dark:text-stone-400">
                            <Receipt className="h-7 w-7 mb-2 opacity-40" />
                            <p className="text-sm font-medium">No hay transacciones registradas.</p>
                            <p className="text-xs opacity-75 mt-0.5">
                                {typeFilter === 'all'
                                    ? 'Los ingresos y gastos que cargue aparecerán aquí.'
                                    : `No hay movimientos de tipo "${typeFilter}".`}
                            </p>
                        </div>
                    )}
                    {!loading && filteredTransactions.map((transaction) => {
                        const isIncome = transaction.type === 'Ingreso';
                        return (
                            <div
                                key={transaction.id}
                                onClick={() => handleRowClick(transaction)}
                                className="w-full max-w-full overflow-hidden bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800 rounded-xl px-3 py-2.5 cursor-pointer hover:border-[#0D2618]/35 hover:bg-stone-50 dark:hover:bg-stone-900 transition-colors"
                            >
                                <div className="flex items-start gap-2.5 w-full min-w-0">
                                    <div
                                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                                            isIncome
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-900'
                                                : 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900'
                                        }`}
                                    >
                                        {isIncome ? (
                                            <ArrowUpRight className="h-4 w-4" />
                                        ) : (
                                            <ArrowDownLeft className="h-4 w-4" />
                                        )}
                                    </div>

                                    <div className="flex-1 min-w-0 space-y-1">
                                        {/* Línea 1: Descripción + Monto */}
                                        <div className="flex items-baseline justify-between gap-2 min-w-0">
                                            <p className="font-semibold text-sm text-[#0D2618] dark:text-stone-100 leading-snug truncate min-w-0">
                                                {transaction.description}
                                            </p>
                                            <span
                                                className={`shrink-0 font-mono tabular-nums font-bold text-sm ${
                                                    isIncome
                                                        ? 'text-emerald-700 dark:text-emerald-400'
                                                        : 'text-rose-700 dark:text-rose-400'
                                                }`}
                                            >
                                                {isIncome ? '+' : '-'}${transaction.amount.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                            </span>
                                        </div>

                                        {/* Línea 2: Categoría (+ cantidad si aplica) + Fecha */}
                                        <div className="flex items-center justify-between gap-2 min-w-0">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white dark:bg-stone-950 border border-stone-200/90 dark:border-stone-800 text-[10px] font-semibold text-stone-600 dark:text-stone-400 truncate">
                                                    {transaction.category}
                                                </span>
                                                {(transaction.quantity ?? 0) > 0 && transaction.unit ? (
                                                    <span className="text-[10px] font-mono tabular-nums text-stone-500 dark:text-stone-400 truncate">
                                                        {transaction.quantity} {transaction.unit}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <span className="shrink-0 text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                                                {formatShortDate(transaction.date)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
              </div>
            </CardContent>
        </Card>

        {/* Dialog Detalle Transacción */}
        <Dialog open={!!selectedTransaction && !isEditDialogOpen} onOpenChange={(open) => !open && setSelectedTransaction(null)}>
            <DialogContent className="w-[95vw] sm:max-w-md p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-card [&>button]:text-white/80 [&>button]:hover:text-white">
                {selectedTransaction && (
                    <AlertDialog>
                        <DialogHeader className="p-4 sm:p-5 bg-[#0D2618] text-white space-y-1 text-left">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                                    {selectedTransaction.type === 'Ingreso' ? (
                                        <ArrowUpRight className="h-4 w-4 text-emerald-300" />
                                    ) : (
                                        <ArrowDownLeft className="h-4 w-4 text-rose-300" />
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <DialogTitle className="text-base font-bold text-white leading-tight">
                                        Detalle de la Transacción
                                    </DialogTitle>
                                    <DialogDescription className="text-xs text-emerald-100/75 font-mono tabular-nums mt-0.5">
                                        {new Date(selectedTransaction.date).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}
                                    </DialogDescription>
                                </div>
                            </div>
                        </DialogHeader>

                        <div className="p-4 sm:p-5 space-y-3.5 max-h-[70vh] overflow-y-auto">
                            {/* Monto destacado */}
                            <div className="rounded-xl bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 p-3.5 flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                        Monto Total
                                    </p>
                                    <p
                                        className={`font-mono tabular-nums font-bold text-xl mt-0.5 ${
                                            selectedTransaction.type === 'Ingreso'
                                                ? 'text-emerald-700 dark:text-emerald-400'
                                                : 'text-rose-700 dark:text-rose-400'
                                        }`}
                                    >
                                        {selectedTransaction.type === 'Ingreso' ? '+' : '-'}${selectedTransaction.amount.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                    </p>
                                </div>
                                <Badge
                                    variant="outline"
                                    className={
                                        selectedTransaction.type === 'Ingreso'
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 font-semibold'
                                            : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800 font-semibold'
                                    }
                                >
                                    {selectedTransaction.type}
                                </Badge>
                            </div>

                            {/* Ficha de datos */}
                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="p-2.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                        Categoría
                                    </p>
                                    <p className="text-xs sm:text-sm font-semibold text-[#0D2618] dark:text-stone-100 mt-0.5">
                                        {selectedTransaction.category}
                                    </p>
                                </div>
                                <div className="p-2.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                        Fecha
                                    </p>
                                    <p className="text-xs sm:text-sm font-mono tabular-nums font-semibold text-[#0D2618] dark:text-stone-100 mt-0.5">
                                        {formatShortDate(selectedTransaction.date)}
                                    </p>
                                </div>
                                {(selectedTransaction.quantity ?? 0) > 0 && selectedTransaction.unit ? (
                                    <div className="p-2.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                            Cantidad
                                        </p>
                                        <p className="text-xs sm:text-sm font-mono tabular-nums font-semibold text-[#0D2618] dark:text-stone-100 mt-0.5">
                                            {selectedTransaction.quantity} {selectedTransaction.unit}
                                        </p>
                                    </div>
                                ) : null}
                                {(selectedTransaction.pricePerUnit ?? 0) > 0 ? (
                                    <div className="p-2.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                            Precio Unitario
                                        </p>
                                        <p className="text-xs sm:text-sm font-mono tabular-nums font-semibold text-[#0D2618] dark:text-stone-100 mt-0.5">
                                            ${selectedTransaction.pricePerUnit!.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                        </p>
                                    </div>
                                ) : null}
                            </div>

                            <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                    Descripción / Concepto
                                </p>
                                <p className="text-sm font-medium text-stone-800 dark:text-stone-200 mt-1 leading-relaxed">
                                    {selectedTransaction.description}
                                </p>
                            </div>
                        </div>

                        <DialogFooter className="flex-row items-center justify-between w-full px-4 sm:px-5 py-3 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800">
                            {canManage ? (
                                <div className="flex items-center gap-2">
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="icon" disabled={isPending} className="h-9 w-9 text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 dark:border-rose-900">
                                            <Trash2 className="h-4 w-4" />
                                            <span className="sr-only">Eliminar</span>
                                        </Button>
                                    </AlertDialogTrigger>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleOpenEdit(selectedTransaction)}
                                        disabled={isPending}
                                        className="h-9 gap-1.5 text-xs font-semibold"
                                    >
                                        <Pencil className="h-3.5 w-3.5" />
                                        Editar
                                    </Button>
                                </div>
                            ) : <div />}
                            <Button onClick={() => setSelectedTransaction(null)} variant="outline" size="sm" className="h-9 px-4 text-xs font-semibold">
                                Cerrar
                            </Button>

                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>¿Está absolutamente seguro?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Esta acción no se puede deshacer. Esto eliminará permanentemente la transacción de sus registros.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDelete(selectedTransaction.id)}>Continuar y Eliminar</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </DialogFooter>
                    </AlertDialog>
                )}
            </DialogContent>
        </Dialog>

        {/* Dialog Edición Transacción */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="w-[95vw] sm:max-w-lg p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-card [&>button]:text-white/80 [&>button]:hover:text-white">
            <DialogHeader className="p-4 sm:p-5 bg-[#0D2618] text-white space-y-1 text-left">
              <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
                <Pencil className="h-4 w-4 text-emerald-300" />
                Editar Transacción
              </DialogTitle>
              <DialogDescription className="text-xs text-emerald-100/75">
                Modifique los datos del movimiento financiero.
              </DialogDescription>
            </DialogHeader>

            <Form {...editForm}>
              <form onSubmit={editForm.handleSubmit(onEditSubmit)}>
                <div className="p-4 sm:p-5 space-y-3.5 max-h-[70vh] overflow-y-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                      control={editForm.control}
                      name="type"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                            Tipo de Movimiento
                          </FormLabel>
                          <Select
                            onValueChange={(val) => {
                              field.onChange(val);
                              editForm.setValue('category', '');
                            }}
                            value={field.value}
                            disabled={isPending}
                          >
                            <FormControl>
                              <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950">
                                <SelectValue placeholder="Seleccione Tipo" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="Gasto">Gasto (Egreso)</SelectItem>
                              <SelectItem value="Ingreso">Ingreso</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={editForm.control}
                      name="category"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                            Categoría
                          </FormLabel>
                          <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                            <FormControl>
                              <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950">
                                <SelectValue placeholder="Seleccione Categoría" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {(editType === 'Ingreso' ? incomeCategories : expenseCategories).map(cat => (
                                <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={editForm.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem className="space-y-1.5">
                        <FormLabel className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                          Descripción o Concepto
                        </FormLabel>
                        <FormControl>
                          <Input placeholder="ej. Fertilizante NPK, Venta 15 cajas..." {...field} disabled={isPending} className="h-9 text-sm bg-white dark:bg-stone-950" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                      control={editForm.control}
                      name="amount"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                            Monto Total ($ ARS)
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground pointer-events-none">$</span>
                              <Input type="number" step="any" placeholder="0.00" {...field} disabled={isPending} className="h-9 pl-6 text-sm font-mono tabular-nums font-bold bg-white dark:bg-stone-950" />
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={editForm.control}
                      name="date"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5 min-w-0">
                          <FormLabel className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                            Fecha y Hora
                          </FormLabel>
                          <FormControl>
                            <Input type="datetime-local" {...field} disabled={isPending} className="h-9 text-sm bg-white dark:bg-stone-950 w-full min-w-0 max-w-full block appearance-none text-left" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  {editCategory === 'Insumos' && (
                    <div className="grid grid-cols-2 gap-3 p-3 bg-[#FAF9F6] dark:bg-stone-900/60 rounded-xl border border-stone-200/80 dark:border-stone-800">
                      <FormField
                        control={editForm.control}
                        name="quantity"
                        render={({ field }) => (
                          <FormItem className="space-y-1.5">
                            <FormLabel className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                              Cantidad
                            </FormLabel>
                            <FormControl>
                              <Input type="number" step="any" placeholder="10" {...field} disabled={isPending} className="h-9 text-sm font-mono tabular-nums bg-white dark:bg-stone-950" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={editForm.control}
                        name="unit"
                        render={({ field }) => (
                          <FormItem className="space-y-1.5">
                            <FormLabel className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                              Unidad
                            </FormLabel>
                            <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                              <FormControl>
                                <SelectTrigger className="h-9 text-sm bg-white dark:bg-stone-950">
                                  <SelectValue placeholder="Unidad" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="kg">kg</SelectItem>
                                <SelectItem value="L">L</SelectItem>
                                <SelectItem value="unidades">unidades</SelectItem>
                                <SelectItem value="bolsas">bolsas</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}
                </div>

                <DialogFooter className="flex-row justify-end gap-2 px-4 sm:px-5 py-3 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800">
                  <Button type="button" variant="outline" size="sm" onClick={() => setIsEditDialogOpen(false)} disabled={isPending} className="h-9 px-4 text-xs font-semibold">
                    Cancelar
                  </Button>
                  <Button type="submit" size="sm" disabled={isPending} className="h-9 px-4 text-xs font-semibold">
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                    {isPending ? "Guardando..." : "Guardar Cambios"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
    </>
  )
}

export const TransactionHistory = React.memo(TransactionHistoryComponent);
