

'use client';

import React, { useContext, useState, useMemo, useTransition } from 'react';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FlaskConical, MoreVertical, PlusCircle, Trash2, Sprout, Bug, ShieldAlert, BugOff, Edit } from 'lucide-react';

import { AppDataContext } from '@/context/app-data-context.tsx';
import type { Supply, SupplyType } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { ImageUploadButton } from '@/components/ui/image-upload-button';
import { ImageLightbox } from '@/components/ui/image-lightbox';


const SupplySchema = z.object({
  name: z.string().min(3, "El nombre debe tener al menos 3 caracteres."),
  type: z.enum(['Fertilizante', 'Fungicida', 'Insecticida', 'Acaricida']),
  photoUrl: z.string().url("Debe ser una URL de imagen válida.").or(z.literal('')).optional(),
  activeIngredient: z.string().min(3, "La composición es requerida."),
  dose: z.string().min(1, "La dosis es requerida."),
  notes: z.string().optional(),
  stock: z.coerce.number().min(0, "El stock no puede ser negativo.").optional(),
  lowStockThreshold: z.coerce.number().min(0, "El umbral no puede ser negativo.").optional(),
});

type SupplyFormValues = z.infer<typeof SupplySchema>;

const SupplyDialog = ({
  open,
  onOpenChange,
  supply,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supply: Supply | null;
  onSave: (values: SupplyFormValues, id?: string) => void;
}) => {
  const [isPending, startTransition] = useTransition();
  
  const form = useForm<SupplyFormValues>({
    resolver: zodResolver(SupplySchema),
    defaultValues: supply ? {
      name: supply.name,
      type: supply.type,
      photoUrl: supply.photoUrl || '',
      activeIngredient: supply.info.activeIngredient,
      dose: supply.info.dose,
      notes: supply.info.notes || '',
      stock: supply.stock || 0,
      lowStockThreshold: supply.lowStockThreshold || 0,
    } : {
      name: '',
      type: 'Fertilizante',
      photoUrl: '',
      activeIngredient: '',
      dose: '',
      notes: '',
      stock: 0,
      lowStockThreshold: 0,
    }
  });

  React.useEffect(() => {
    if (open) {
      form.reset(supply ? {
        name: supply.name,
        type: supply.type,
        photoUrl: supply.photoUrl || '',
        activeIngredient: supply.info.activeIngredient,
        dose: supply.info.dose,
        notes: supply.info.notes || '',
        stock: supply.stock || 0,
        lowStockThreshold: supply.lowStockThreshold || 0,
      } : {
        name: '',
        type: 'Fertilizante',
        photoUrl: '',
        activeIngredient: '',
        dose: '',
        notes: '',
        stock: 0,
        lowStockThreshold: 0,
      });
    }
  }, [open, supply, form]);
  
  const handleSubmit = (values: SupplyFormValues) => {
    startTransition(() => {
        onSave(values, supply?.id);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-xl max-h-[88vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col gap-0 [&>button]:text-white/80 [&>button]:hover:text-white">
        <DialogHeader className="p-4 sm:px-5 sm:py-3.5 pr-12 bg-[#0D2618] text-white space-y-0 text-left shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 border border-white/15 text-white flex items-center justify-center shrink-0">
              <FlaskConical className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <DialogTitle className="text-sm sm:text-base font-semibold tracking-tight text-white">
                {supply ? 'Editar Insumo' : 'Agregar Nuevo Insumo'}
              </DialogTitle>
              <DialogDescription className="text-[11px] text-stone-300 mt-0.5 text-left">
                {supply ? 'Actualizá los datos técnicos y de stock de este insumo.' : 'Completá los datos para incorporar un insumo al inventario.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col flex-1 min-h-0">
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 bg-white dark:bg-stone-950">
              {/* 1. Identificación */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 space-y-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Identificación del Producto
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-medium">Nombre Comercial</FormLabel>
                        <FormControl><Input {...field} placeholder="Ej. Folisol" disabled={isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-medium">Categoría</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                          <FormControl><SelectTrigger className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm"><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="Fertilizante">Fertilizante</SelectItem>
                            <SelectItem value="Fungicida">Fungicida</SelectItem>
                            <SelectItem value="Insecticida">Insecticida</SelectItem>
                            <SelectItem value="Acaricida">Acaricida</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="activeIngredient"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Composición / Principio Activo</FormLabel>
                      <FormControl><Input {...field} placeholder="Ej. N-P-K 10-5-30" disabled={isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="dose"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Dosis Recomendada</FormLabel>
                      <FormControl><Input {...field} placeholder="Ej. 5 L/ha" disabled={isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* 2. Control de Stock */}
              <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Inventario y Alerta
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="stock"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-medium">Stock Actual (kg/L)</FormLabel>
                        <FormControl><Input type="number" step="any" {...field} placeholder="Ej. 50" disabled={isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm font-mono" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="lowStockThreshold"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-medium">Umbral Stock Bajo</FormLabel>
                        <FormControl><Input type="number" step="any" {...field} placeholder="Ej. 10" disabled={isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm font-mono" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* 3. Foto y Notas */}
              <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                <FormField 
                  control={form.control} 
                  name="photoUrl" 
                  render={({ field }) => (
                    <FormItem className="space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <FormLabel className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                          Foto del Insumo / Envase (Opcional)
                        </FormLabel>
                        <ImageUploadButton
                          onImageUploaded={(url) => field.onChange(url)}
                          disabled={isPending}
                          label="Tomar / Subir foto"
                          variant="outline"
                          className="w-full sm:w-auto h-8 text-xs font-semibold bg-white dark:bg-stone-950 border-stone-300 dark:border-stone-700"
                        />
                      </div>
                      <div className="flex gap-2 items-center">
                        {field.value && (
                          <div className="relative w-10 h-10 rounded-lg border overflow-hidden bg-background shrink-0">
                            <img src={field.value} alt="Preview insumo" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <FormControl>
                          <Input {...field} placeholder="https://ejemplo.com/foto.jpg o subí una foto" disabled={isPending} className="bg-white dark:bg-stone-950 h-9 text-xs flex-1 min-w-0" />
                        </FormControl>
                        {field.value && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => field.onChange('')}
                            className="h-9 w-9 text-destructive hover:bg-destructive/10 shrink-0"
                            title="Quitar foto"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      <FormMessage />
                    </FormItem>
                  )} 
                />
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Notas Adicionales (Opcional)</FormLabel>
                      <FormControl><Textarea {...field} placeholder="Ej. Aplicar en pre-floración" disabled={isPending} rows={3} className="resize-none bg-white dark:bg-stone-950 text-xs sm:text-sm" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="px-4 sm:px-5 py-3 bg-stone-50/90 dark:bg-stone-900/80 border-t border-stone-200/80 dark:border-stone-800 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 shrink-0">
              <DialogClose asChild>
                <Button variant="outline" type="button" className="w-full sm:w-auto h-9 text-xs sm:text-sm font-medium">
                  Cancelar
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isPending} className="w-full sm:w-auto h-9 text-xs sm:text-sm font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white">
                {isPending ? 'Guardando...' : 'Guardar Insumo'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};


const SupplyDetailsDialog = ({ open, onOpenChange, supply, onEdit, onDelete }: { open: boolean, onOpenChange: (open: boolean) => void, supply: Supply | null, onEdit: (supply: Supply) => void, onDelete: (supplyId: string) => void }) => {
    const [lightboxOpen, setLightboxOpen] = useState(false);
    if (!supply) return null;

    const isLowStock =
      supply.stock !== undefined &&
      supply.lowStockThreshold !== undefined &&
      supply.stock < supply.lowStockThreshold;

    const CategoryIcon =
      supply.type === 'Fertilizante'
        ? Sprout
        : supply.type === 'Fungicida'
          ? ShieldAlert
          : supply.type === 'Insecticida'
            ? Bug
            : BugOff;

    return (
        <>
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen && lightboxOpen) {
                    setLightboxOpen(false);
                    return;
                }
                onOpenChange(nextOpen);
            }}
        >
            <DialogContent className="w-[95vw] sm:max-w-xl max-h-[88vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col gap-0 [&>button]:text-white/80 [&>button]:hover:text-white">
                 <AlertDialog>
                    {/* Cabecera formal AgTech B2B */}
                    <DialogHeader className="p-4 sm:px-5 sm:py-3.5 pr-12 bg-[#0D2618] text-white space-y-0 text-left shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 border border-white/15 text-white flex items-center justify-center shrink-0">
                                <CategoryIcon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1 text-left">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <DialogTitle className="text-sm sm:text-base font-semibold tracking-tight text-white truncate">
                                        {supply.name}
                                    </DialogTitle>
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                        isLowStock
                                          ? 'bg-red-500/20 text-red-200 border-red-400/40'
                                          : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                                      }`}
                                    >
                                      <span className={`h-1.5 w-1.5 rounded-full ${isLowStock ? 'bg-red-400' : 'bg-emerald-400'}`} />
                                      {isLowStock ? 'Stock bajo' : 'Disponible'}
                                    </span>
                                </div>
                                <DialogDescription className="text-[11px] text-stone-300 mt-0.5 text-left">
                                    {supply.type} • Ficha técnica e inventario
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    {/* Cuerpo scrollable */}
                    <div className="p-4 sm:p-5 space-y-3.5 bg-white dark:bg-stone-950 overflow-y-auto flex-1">
                        {/* Métricas de Stock y Dosis en 1 fila limpia */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            <div className={`p-3 rounded-xl border space-y-1 ${isLowStock ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900' : 'bg-[#FAF9F6] dark:bg-stone-900/70 border-stone-200/80 dark:border-stone-800'}`}>
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                    Stock Actual
                                </p>
                                <p className={`text-sm sm:text-base font-bold font-mono tabular-nums ${isLowStock ? 'text-red-700 dark:text-red-400' : 'text-foreground'}`}>
                                    {supply.stock !== undefined
                                      ? `${supply.stock.toLocaleString('es-AR', { maximumFractionDigits: 3 })} kg/L`
                                      : 'N/A'}
                                </p>
                            </div>

                            <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                    Umbral Mínimo
                                </p>
                                <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-foreground">
                                    {supply.lowStockThreshold !== undefined
                                      ? `${supply.lowStockThreshold.toLocaleString('es-AR', { maximumFractionDigits: 3 })} kg/L`
                                      : 'N/A'}
                                </p>
                            </div>

                            <div className="col-span-2 sm:col-span-1 p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                    Dosis
                                </p>
                                <p className="text-xs sm:text-sm font-semibold text-foreground leading-snug">
                                    {supply.info.dose || 'No especificada'}
                                </p>
                            </div>
                        </div>

                        {/* Imagen del producto / envase */}
                        {supply.photoUrl && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                              Imagen del Envase
                            </p>
                            <button
                              type="button"
                              onClick={() => setLightboxOpen(true)}
                              className="relative w-full h-48 sm:h-56 rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 cursor-pointer group block focus:outline-none focus:ring-2 focus:ring-[#0D2618]"
                            >
                                <img
                                  src={supply.photoUrl}
                                  alt={supply.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                  <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white text-xs font-medium px-2.5 py-1 rounded-md">
                                    Ampliar imagen
                                  </span>
                                </div>
                            </button>
                          </div>
                        )}

                        {/* Composición */}
                        <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                Composición / Principio Activo
                            </p>
                            <p className="text-xs sm:text-sm text-foreground leading-relaxed break-words">
                                {supply.info.activeIngredient || 'Sin especificar'}
                            </p>
                        </div>

                        {/* Notas adicionales */}
                        {supply.info.notes && (
                          <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                  Notas
                              </p>
                              <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-wrap">
                                  {supply.info.notes}
                              </p>
                          </div>
                        )}
                    </div>

                    {/* Pie fijo */}
                    <div className="px-4 sm:px-5 py-3 bg-stone-50/90 dark:bg-stone-900/80 border-t border-stone-200/80 dark:border-stone-800 flex items-center justify-between gap-2 shrink-0">
                         <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-9 w-9 text-destructive hover:bg-destructive/10">
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Eliminar</span>
                            </Button>
                         </AlertDialogTrigger>
                         <div className="flex items-center gap-2">
                             <Button variant="outline" size="sm" onClick={() => onEdit(supply)} className="h-9 px-3 text-xs sm:text-sm font-medium">
                               <Edit className="h-3.5 w-3.5 mr-1.5" />
                               Editar
                             </Button>
                             <Button size="sm" onClick={() => onOpenChange(false)} className="h-9 px-4 text-xs sm:text-sm font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white">
                               Cerrar
                             </Button>
                         </div>
                         <AlertDialogContent>
                             <AlertDialogHeader>
                                <AlertDialogTitle>¿Está absolutamente seguro?</AlertDialogTitle>
                                <AlertDialogDescription>Esta acción no se puede deshacer. Esto eliminará permanentemente el insumo del inventario.</AlertDialogDescription>
                             </AlertDialogHeader>
                             <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={() => onDelete(supply.id)}>Continuar y Eliminar</AlertDialogAction>
                             </AlertDialogFooter>
                         </AlertDialogContent>
                    </div>
                 </AlertDialog>
            </DialogContent>
        </Dialog>
        {supply.photoUrl && (
            <ImageLightbox
                images={[{ url: supply.photoUrl, title: supply.name, subtitle: supply.type }]}
                index={lightboxOpen ? 0 : null}
                onClose={() => setLightboxOpen(false)}
            />
        )}
        </>
    );
};

export function Supplies() {
  const { loading, supplies, addSupply, editSupply, deleteSupply, currentUser } = useContext(AppDataContext);
  const { toast } = useToast();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [selectedSupply, setSelectedSupply] = useState<Supply | null>(null);

  if (!currentUser) return null;
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo';

  const categorizedSupplies = useMemo(() => {
    return {
      Fertilizante: supplies.filter(s => s.type === 'Fertilizante'),
      Fungicida: supplies.filter(s => s.type === 'Fungicida'),
      Insecticida: supplies.filter(s => s.type === 'Insecticida'),
      Acaricida: supplies.filter(s => s.type === 'Acaricida'),
    };
  }, [supplies]);

  const handleSaveSupply = (values: SupplyFormValues, id?: string) => {
    const supplyData = {
        name: values.name,
        type: values.type as SupplyType,
        photoUrl: values.photoUrl,
        stock: values.stock,
        lowStockThreshold: values.lowStockThreshold,
        info: {
            activeIngredient: values.activeIngredient,
            dose: values.dose,
            notes: values.notes,
        },
    };

    if (id) {
        editSupply({ id, ...supplyData });
        toast({ title: 'Insumo Actualizado', description: `Se ha actualizado ${values.name}.` });
    } else {
        addSupply(supplyData);
        toast({ title: 'Insumo Agregado', description: `Se ha agregado ${values.name} al inventario.` });
    }
    setIsFormOpen(false);
    setSelectedSupply(null);
  }

  const handleDeleteSupply = (supplyId: string) => {
    deleteSupply(supplyId);
    toast({ title: 'Insumo Eliminado', description: 'El insumo ha sido eliminado del inventario.' });
    setIsDetailsOpen(false);
    setSelectedSupply(null);
  };

  const handleAddNew = () => {
    setSelectedSupply(null);
    setIsFormOpen(true);
  };
  
  const handleEdit = (supply: Supply) => {
    setSelectedSupply(supply);
    setIsDetailsOpen(false);
    setIsFormOpen(true);
  }
  
  const handleViewDetails = (supply: Supply) => {
    setSelectedSupply(supply);
    setIsDetailsOpen(true);
  };
  
  const SupplyTable = ({ data }: { data: Supply[] }) => (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-4">
        {loading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        {!loading && data.length === 0 && <p className="col-span-full text-center text-muted-foreground p-8 bg-muted/20 rounded-xl border border-dashed">No hay insumos en esta categoría.</p>}
        {!loading && data.map(supply => {
            const isLowStock = supply.stock !== undefined && supply.lowStockThreshold !== undefined && supply.stock < supply.lowStockThreshold;
            return (
                <div key={supply.id} onClick={() => handleViewDetails(supply)} className="p-4 rounded-xl border bg-card text-card-foreground shadow-sm cursor-pointer hover:-translate-y-1 hover:shadow-md active:scale-[0.98] transition-all hover:border-primary/50 flex flex-col justify-between">
                    <div>
                        <div className="flex justify-between items-start mb-2 gap-3">
                            <span className="font-bold text-lg leading-tight break-words">{supply.name}</span>
                            <span className={cn("font-bold text-sm px-2 py-1 rounded-md shrink-0 whitespace-nowrap", isLowStock ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary")}>
                                {supply.stock !== undefined ? `${supply.stock.toFixed(2)} kg/L` : 'N/A'}
                            </span>
                        </div>
                        <div className="text-sm text-muted-foreground mt-3">
                            <span className="font-semibold text-foreground/80 block mb-1">Composición:</span>
                            <span className="break-words">{supply.info.activeIngredient}</span>
                        </div>
                    </div>
                </div>
            );
        })}
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-6 pb-3 sm:pb-6">
        <div className="space-y-1">
          <CardTitle className="text-lg sm:text-xl font-bold tracking-tight">Insumos del Establecimiento</CardTitle>
          <CardDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Inventario de fertilizantes, fungicidas, insecticidas y acaricidas.
          </CardDescription>
        </div>
        {canManage && (
          <Button 
            size="sm" 
            onClick={handleAddNew} 
            className="w-full sm:w-auto h-9 font-semibold shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs gap-1.5"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Agregar Insumo</span>
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="Fertilizante">
          <TabsList className="grid w-full grid-cols-2 lg:grid-cols-4 h-auto p-1 bg-muted/30">
            <TabsTrigger value="Fertilizante" className="flex items-center gap-2 py-2 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 data-[state=active]:border-blue-200 border border-transparent transition-all"><Sprout className="w-4 h-4" /> Fertilizantes</TabsTrigger>
            <TabsTrigger value="Fungicida" className="flex items-center gap-2 py-2 data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700 data-[state=active]:border-purple-200 border border-transparent transition-all"><ShieldAlert className="w-4 h-4" /> Fungicidas</TabsTrigger>
            <TabsTrigger value="Insecticida" className="flex items-center gap-2 py-2 data-[state=active]:bg-orange-50 data-[state=active]:text-orange-700 data-[state=active]:border-orange-200 border border-transparent transition-all"><Bug className="w-4 h-4" /> Insecticidas</TabsTrigger>
            <TabsTrigger value="Acaricida" className="flex items-center gap-2 py-2 data-[state=active]:bg-rose-50 data-[state=active]:text-rose-700 data-[state=active]:border-rose-200 border border-transparent transition-all"><BugOff className="w-4 h-4" /> Acaricidas</TabsTrigger>
          </TabsList>
          <TabsContent value="Fertilizante"><SupplyTable data={categorizedSupplies.Fertilizante} /></TabsContent>
          <TabsContent value="Fungicida"><SupplyTable data={categorizedSupplies.Fungicida} /></TabsContent>
          <TabsContent value="Insecticida"><SupplyTable data={categorizedSupplies.Insecticida} /></TabsContent>
          <TabsContent value="Acaricida"><SupplyTable data={categorizedSupplies.Acaricida} /></TabsContent>
        </Tabs>
      </CardContent>

      <SupplyDialog open={isFormOpen} onOpenChange={setIsFormOpen} supply={selectedSupply} onSave={handleSaveSupply} />
      <SupplyDetailsDialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen} supply={selectedSupply} onEdit={handleEdit} onDelete={handleDeleteSupply} />
    </Card>
  );
}
