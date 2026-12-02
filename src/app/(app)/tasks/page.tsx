
'use client';

import React, { useContext, useMemo, useState, useTransition } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format, formatDistanceToNow, isPast } from 'date-fns';
import { es } from 'date-fns/locale';

import { PageHeader } from "@/components/page-header";
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { AppDataContext } from '@/context/app-data-context.tsx';
import type { Task, TaskStatus } from '@/lib/types';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuCheckboxItem } from '@/components/ui/dropdown-menu';
import { Calendar as CalendarIcon, MoreHorizontal, ArrowRight, Flag, Wrench, PlusCircle, Trash2, GripVertical, Box, LayoutGrid, List, Search, ChevronsUpDown, Check, ChevronDown, ChevronUp, Eye, Info, RotateCcw } from 'lucide-react';
import { cn, getRoleAvatar, formatBatchLabel } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

// DND Kit Imports
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  defaultDropAnimationSideEffects,
  TouchSensor,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const TaskSchema = z.object({
    title: z.string().min(5, "El título debe tener al menos 5 caracteres."),
    description: z.string().min(10, "La descripción debe tener al menos 10 caracteres."),
    assignedToId: z.string().min(1, "Debe asignar la tarea a un usuario."),
    dueDate: z.date().optional(),
    priority: z.enum(['baja', 'media', 'alta']).default('media'),
    batchIds: z.array(z.string()).optional(),
    materials: z.array(z.object({ 
        supplyId: z.string().min(1, "Debe seleccionar un material."),
        quantity: z.coerce.number().min(0.1, "La cantidad debe ser mayor a 0."),
     })).optional(),
});

type TaskFormValues = z.infer<typeof TaskSchema>;


function TaskDetailsDialog({
    task,
    isOpen,
    onClose,
    onUpdateStatus,
    canUpdateStatus,
    isPending,
    assignablePeople = [],
}: {
    task: Task | null;
    isOpen: boolean;
    onClose: () => void;
    onUpdateStatus: (taskId: string, newStatus: TaskStatus) => void;
    canUpdateStatus: boolean;
    isPending: boolean;
    assignablePeople?: { id: string; name: string; role: string }[];
}) {
    const { batches, establishmentData } = useContext(AppDataContext);
    const [confirmAction, setConfirmAction] = useState<{
        status: TaskStatus;
        title: string;
        description: string;
        confirmLabel: string;
        confirmColor: string;
    } | null>(null);

    if (!task) return null;

    const priorityInfo = {
        alta: { label: 'Alta', color: 'bg-red-500/20 text-red-200 border-red-400/40', dot: 'bg-red-400' },
        media: { label: 'Media', color: 'bg-amber-500/20 text-amber-200 border-amber-400/40', dot: 'bg-amber-400' },
        baja: { label: 'Baja', color: 'bg-white/15 text-stone-200 border-white/25', dot: 'bg-stone-300' },
    }[task.priority || 'media'];

    const statusInfo = {
        pending: { label: 'Pendiente', color: 'bg-white/15 text-stone-100 border-white/25', dot: 'bg-stone-300' },
        'in-progress': { label: 'En Progreso', color: 'bg-amber-500/20 text-amber-200 border-amber-400/40', dot: 'bg-amber-400' },
        completed: { label: 'Completada', color: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40', dot: 'bg-emerald-400' },
    }[task.status];

    const assignedPerson = assignablePeople.find(u => u.id === task.assignedTo.id);
    const isTaskOverdue = Boolean(task.dueDate && isPast(new Date(task.dueDate)) && task.status !== 'completed');

    return (
        <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="w-[95vw] sm:max-w-lg max-h-[88vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col gap-0 [&>button]:text-white/80 [&>button]:hover:text-white">
                {/* Cabecera formal AgTech B2B */}
                <DialogHeader className="p-4 sm:px-5 sm:py-4 pr-12 bg-[#0D2618] text-white space-y-2 text-left shrink-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border", statusInfo.color)}>
                            <span className={cn("h-1.5 w-1.5 rounded-full", statusInfo.dot)} />
                            {statusInfo.label}
                        </span>
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border", priorityInfo.color)}>
                            Prioridad {priorityInfo.label}
                        </span>
                        {isTaskOverdue && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-red-500/25 text-red-100 border-red-400/50">
                                Vencida
                            </span>
                        )}
                    </div>
                    <DialogTitle className="text-sm sm:text-base font-semibold tracking-tight text-white leading-snug text-left">
                        {task.title}
                    </DialogTitle>
                </DialogHeader>

                {/* Cuerpo scrollable */}
                <div className="p-4 sm:p-5 space-y-3.5 bg-white dark:bg-stone-950 overflow-y-auto flex-1">
                    {/* Responsable y Plazo */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="p-3 bg-[#FAF9F6] dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 rounded-xl flex items-center gap-2.5">
                            <Avatar className="h-8 w-8 border border-stone-200 dark:border-stone-700 shrink-0">
                                <AvatarFallback className="text-xs font-bold bg-[#0D2618]/10 text-[#0D2618] dark:bg-emerald-950 dark:text-emerald-300">
                                    {(assignedPerson?.name || task.assignedTo.name || '?').charAt(0)}
                                </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">Responsable</p>
                                <p className="text-xs sm:text-sm font-semibold text-foreground truncate">
                                    {assignedPerson?.name || task.assignedTo.name}
                                </p>
                                {assignedPerson?.role && (
                                    <p className="text-[10px] text-muted-foreground truncate">{assignedPerson.role}</p>
                                )}
                            </div>
                        </div>

                        <div className={cn(
                            "p-3 border rounded-xl flex items-center gap-2.5",
                            isTaskOverdue
                                ? "bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900"
                                : "bg-stone-50/70 dark:bg-stone-900/60 border-stone-200/70 dark:border-stone-800"
                        )}>
                            <div className={cn(
                                "p-2 rounded-lg shrink-0",
                                isTaskOverdue ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-white dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 text-stone-600 dark:text-stone-300"
                            )}>
                                <CalendarIcon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">Fecha Límite</p>
                                {task.dueDate ? (
                                    <>
                                        <p className={cn("text-xs sm:text-sm font-semibold font-mono tabular-nums", isTaskOverdue ? "text-red-700 dark:text-red-300" : "text-foreground")}>
                                            {format(new Date(task.dueDate), "dd/MM/yyyy", { locale: es })}
                                        </p>
                                        <p className="text-[10px] text-muted-foreground truncate">
                                            {isPast(new Date(task.dueDate))
                                                ? `Venció hace ${formatDistanceToNow(new Date(task.dueDate), { locale: es })}`
                                                : `Vence en ${formatDistanceToNow(new Date(task.dueDate), { locale: es })}`
                                            }
                                        </p>
                                    </>
                                ) : (
                                    <p className="text-xs text-muted-foreground mt-0.5">Sin fecha límite</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Lotes asociados */}
                    {((task.batchIds && task.batchIds.length > 0) || task.batchId) && (
                        <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                Lotes Vinculados
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {(task.batchIds && task.batchIds.length > 0 ? task.batchIds : [task.batchId]).map(id => id && (
                                    <Badge key={id} variant="outline" className="text-xs px-2 py-0.5 bg-white dark:bg-stone-950 font-medium">
                                        {formatBatchLabel(id, batches, establishmentData)}
                                    </Badge>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Descripción completa */}
                    <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                            Descripción e Instrucciones
                        </p>
                        <p className="text-xs sm:text-sm text-foreground whitespace-pre-wrap leading-relaxed select-text">
                            {task.description}
                        </p>
                    </div>

                    {/* Materiales e Insumos */}
                    {task.materials && task.materials.length > 0 && (
                        <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800 space-y-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                Insumos Requeridos
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {task.materials.map((m, i) => (
                                    <div key={i} className="flex items-center justify-between px-2.5 py-1.5 bg-white dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 rounded-lg text-xs">
                                        <span className="font-medium text-foreground truncate pr-2">{m.name}</span>
                                        {m.quantity ? (
                                            <span className="text-[11px] font-mono tabular-nums text-stone-500 shrink-0">
                                                {m.quantity} un.
                                            </span>
                                        ) : null}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Pie fijo */}
                <div className="px-4 sm:px-5 py-3 bg-stone-50/90 dark:bg-stone-900/80 border-t border-stone-200/80 dark:border-stone-800 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 shrink-0">
                    <Button type="button" variant="outline" onClick={onClose} className="w-full sm:w-auto h-9 text-xs sm:text-sm font-medium">
                        Cerrar
                    </Button>
                    {canUpdateStatus && (
                        <>
                            {task.status === 'pending' && (
                                <Button
                                    type="button"
                                    className="w-full sm:w-auto h-9 text-xs sm:text-sm font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white gap-1.5"
                                    onClick={() => {
                                        setConfirmAction({
                                            status: 'in-progress',
                                            title: '¿Desea iniciar esta tarea?',
                                            description: `La tarea "${task.title}" pasará al estado "En Progreso" para comenzar los trabajos.`,
                                            confirmLabel: 'Iniciar Tarea',
                                            confirmColor: 'bg-[#0D2618] hover:bg-[#153e27] text-white',
                                        });
                                    }}
                                    disabled={isPending}
                                >
                                    <span>Iniciar Tarea</span>
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                            )}
                            {task.status === 'in-progress' && (
                                <Button
                                    type="button"
                                    className="w-full sm:w-auto h-9 text-xs sm:text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white gap-1.5"
                                    onClick={() => {
                                        setConfirmAction({
                                            status: 'completed',
                                            title: '¿Confirmar finalización de la tarea?',
                                            description: `¿Confirma que se han completado todas las labores de "${task.title}"? Pasará a "Completado".`,
                                            confirmLabel: 'Sí, Completar Tarea',
                                            confirmColor: 'bg-emerald-700 hover:bg-emerald-800 text-white',
                                        });
                                    }}
                                    disabled={isPending}
                                >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Completar Tarea</span>
                                </Button>
                            )}
                            {task.status === 'completed' && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="w-full sm:w-auto h-9 text-xs sm:text-sm font-semibold gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800"
                                    onClick={() => {
                                        setConfirmAction({
                                            status: 'in-progress',
                                            title: '¿Desea reabrir esta tarea?',
                                            description: `La tarea "${task.title}" volverá a estar "En Progreso" para continuar o corregir los trabajos.`,
                                            confirmLabel: 'Reabrir Tarea',
                                            confirmColor: 'bg-amber-600 hover:bg-amber-700 text-white',
                                        });
                                    }}
                                    disabled={isPending}
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>Reabrir Tarea</span>
                                </Button>
                            )}
                        </>
                    )}
                </div>
            </DialogContent>

            {confirmAction && (
                <AlertDialog open={!!confirmAction} onOpenChange={(open) => { if (!open) setConfirmAction(null); }}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>{confirmAction.title}</AlertDialogTitle>
                            <AlertDialogDescription>{confirmAction.description}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel onClick={() => setConfirmAction(null)}>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                                onClick={() => {
                                    onUpdateStatus(task.id, confirmAction.status);
                                    setConfirmAction(null);
                                    onClose();
                                }}
                                className={confirmAction.confirmColor}
                            >
                                {confirmAction.confirmLabel}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
        </Dialog>
    );
}

const SortableTaskCard = ({ task, isOverlay = false, onViewDetails }: { task: Task, isOverlay?: boolean, onViewDetails?: (task: Task) => void }) => {
    const { users, currentUser, updateTaskStatus, deleteTask, batches, establishmentData } = useContext(AppDataContext);
    const [isPending, startTransition] = useTransition();
    const { toast } = useToast();
    const [isExpanded, setIsExpanded] = useState(false);
    const [confirmAction, setConfirmAction] = useState<{
        status: TaskStatus;
        title: string;
        description: string;
        confirmLabel: string;
        confirmColor: string;
    } | null>(null);
    const assignedUser = users.find(u => u.id === task.assignedTo.id);

    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({
        id: task.id,
        data: {
            type: 'Task',
            task,
        },
    });

    const style = {
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.3 : 1,
    };

    const handleUpdateStatus = (newStatus: TaskStatus) => {
        startTransition(() => {
            updateTaskStatus(task.id, newStatus);
            toast({
                title: 'Tarea Actualizada',
                description: `La tarea "${task.title}" se ha movido a "${newStatus === 'in-progress' ? 'En Progreso' : newStatus === 'pending' ? 'Pendiente' : 'Completado'}".`,
            });
        });
    }
    
    const handleDelete = () => {
        startTransition(() => {
            deleteTask(task.id);
            toast({
                title: 'Tarea Eliminada',
                description: `La tarea "${task.title}" ha sido eliminada.`,
                variant: 'destructive'
            });
        });
    }

    const canUpdateStatus = currentUser?.id === task.assignedTo.id || currentUser?.role === 'Productor' || currentUser?.role === 'Encargado' || currentUser?.role === 'SuperAdmin';
    const canDeleteTask = currentUser?.role === 'Productor' || currentUser?.role === 'Encargado' || currentUser?.role === 'SuperAdmin' || currentUser?.id === task.createdBy.id;
    
    const priorityInfo = {
        alta: { label: 'Alta', pillClass: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900', dot: 'bg-red-600' },
        media: { label: 'Media', pillClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800', dot: 'bg-amber-500' },
        baja: { label: 'Baja', pillClass: 'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700', dot: 'bg-stone-400' },
    }[task.priority || 'media'];

    const isTaskOverdue = Boolean(task.dueDate && isPast(new Date(task.dueDate)) && task.status !== 'completed');

    return (
        <div ref={setNodeRef} style={style} className={cn(isOverlay && "z-50 shadow-2xl scale-[1.02]")}>
            <Card 
                {...attributes} 
                {...listeners}
                className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-none hover:border-stone-300 dark:hover:border-stone-700 transition-colors relative overflow-hidden group cursor-grab active:cursor-grabbing"
            >
                <CardHeader className="p-3.5 pb-2 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0", priorityInfo.pillClass)}>
                            <span className={cn("h-1.5 w-1.5 rounded-full", priorityInfo.dot)} />
                            {priorityInfo.label}
                        </span>
                        <div className="hidden sm:flex items-center shrink-0" onPointerDown={(e) => e.stopPropagation()}>
                            <AlertDialog>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6 text-stone-400 hover:text-foreground" disabled={isPending}>
                                            <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        {onViewDetails && (
                                            <>
                                                <DropdownMenuItem onSelect={() => onViewDetails(task)}>
                                                    <Eye className="mr-2 h-4 w-4 text-primary" />
                                                    <span>Ver detalles</span>
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                            </>
                                        )}
                                        <DropdownMenuLabel>Mover a</DropdownMenuLabel>
                                        {task.status !== 'pending' && canUpdateStatus && <DropdownMenuItem onSelect={() => handleUpdateStatus('pending')}><ArrowRight className="mr-2 h-4 w-4" />Pendiente</DropdownMenuItem>}
                                        {task.status !== 'in-progress' && canUpdateStatus && <DropdownMenuItem onSelect={() => handleUpdateStatus('in-progress')}><ArrowRight className="mr-2 h-4 w-4" />En Progreso</DropdownMenuItem>}
                                        {task.status !== 'completed' && canUpdateStatus && <DropdownMenuItem onSelect={() => handleUpdateStatus('completed')}><ArrowRight className="mr-2 h-4 w-4" />Completado</DropdownMenuItem>}
                                        {canDeleteTask && (
                                            <>
                                                <DropdownMenuSeparator />
                                                <AlertDialogTrigger asChild>
                                                    <DropdownMenuItem className="text-destructive" onSelect={(e) => e.preventDefault()}>
                                                        <Trash2 className="mr-2 h-4 w-4" />
                                                        Eliminar
                                                    </DropdownMenuItem>
                                                </AlertDialogTrigger>
                                            </>
                                        )}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>¿Está absolutamente seguro?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            Esta acción no se puede deshacer. Esto eliminará permanentemente la tarea.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleDelete}>Continuar y Eliminar</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>
                    </div>

                    <CardTitle 
                       className="text-sm font-semibold text-foreground leading-snug cursor-pointer hover:text-[#0D2618] dark:hover:text-emerald-400 transition-colors"
                       onPointerDown={(e) => e.stopPropagation()}
                       onClick={(e) => {
                           e.stopPropagation();
                           onViewDetails?.(task);
                       }}
                       title="Toca para ver detalles de la tarea"
                    >
                       <span className="line-clamp-2">{task.title}</span>
                    </CardTitle>

                    {((task.batchIds && task.batchIds.length > 0) || task.batchId) && (
                        <div className="flex items-center gap-1 flex-wrap">
                            {(task.batchIds && task.batchIds.length > 0 ? task.batchIds : [task.batchId]).map(id => id && (
                                <Badge key={id} variant="outline" className="text-[10px] py-0 px-1.5 bg-[#FAF9F6] dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 font-medium">
                                    {formatBatchLabel(id, batches, establishmentData)}
                                </Badge>
                            ))}
                        </div>
                    )}
                </CardHeader>
                <CardContent className="px-3.5 pb-3 pt-0 text-xs text-muted-foreground space-y-2.5">
                    <div>
                        <p className={cn("leading-relaxed transition-all text-stone-600 dark:text-stone-400", !isExpanded && "line-clamp-2")}>
                            {task.description}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1.5" onPointerDown={(e) => e.stopPropagation()}>
                            {task.description && task.description.length > 70 ? (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setIsExpanded(prev => !prev);
                                    }}
                                    className="text-[11px] font-medium text-stone-500 hover:text-foreground inline-flex items-center gap-0.5"
                                >
                                    {isExpanded ? (
                                        <>
                                            <span>Ver menos</span>
                                            <ChevronUp className="h-3 w-3" />
                                        </>
                                    ) : (
                                        <>
                                            <span>Ver más</span>
                                            <ChevronDown className="h-3 w-3" />
                                        </>
                                    )}
                                </button>
                            ) : <div />}

                            {onViewDetails && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onViewDetails(task);
                                    }}
                                    className="text-[11px] font-semibold text-[#0D2618] dark:text-emerald-400 hover:underline inline-flex items-center gap-1 ml-auto"
                                    title="Ver todos los detalles"
                                >
                                    <span>Ver detalle</span>
                                </button>
                            )}
                        </div>
                    </div>
                     {task.materials && task.materials.length > 0 && (
                        <div className="flex items-start gap-1.5 pt-0.5">
                            <Wrench className="h-3 w-3 mt-0.5 text-stone-400 flex-shrink-0" />
                            <div className="flex flex-wrap gap-1">
                                {task.materials.map((m, i) => (
                                    <span key={i} className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                                        {m.name}{m.quantity ? ` · ${m.quantity}` : ''}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </CardContent>
                {canUpdateStatus && !isOverlay && (
                    <div className="px-3.5 pb-3 pt-0" onPointerDown={(e) => e.stopPropagation()}>
                        {task.status === 'pending' && (
                            <Button
                                type="button"
                                size="sm"
                                className="w-full h-8 text-xs font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white flex items-center justify-center gap-1.5 shadow-none"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmAction({
                                        status: 'in-progress',
                                        title: '¿Desea iniciar esta tarea?',
                                        description: `La tarea "${task.title}" pasará al estado "En Progreso" para comenzar los trabajos.`,
                                        confirmLabel: 'Iniciar Tarea',
                                        confirmColor: 'bg-[#0D2618] hover:bg-[#153e27] text-white',
                                    });
                                }}
                                disabled={isPending}
                            >
                                <span>Iniciar Tarea</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                        )}
                        {task.status === 'in-progress' && (
                            <div className="flex items-center gap-1.5">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-2.5 text-xs text-stone-500 hover:text-foreground border-stone-200 dark:border-stone-700 shrink-0"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setConfirmAction({
                                            status: 'pending',
                                            title: '¿Regresar tarea a Pendiente?',
                                            description: `La tarea "${task.title}" regresará al estado Pendiente.`,
                                            confirmLabel: 'Mover a Pendiente',
                                            confirmColor: 'bg-stone-700 hover:bg-stone-800 text-white',
                                        });
                                    }}
                                    disabled={isPending}
                                    title="Regresar a Pendiente"
                                >
                                    ←
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    className="flex-1 h-8 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center gap-1.5 shadow-none"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setConfirmAction({
                                            status: 'completed',
                                            title: '¿Confirmar finalización de la tarea?',
                                            description: `¿Confirma que se han completado todas las labores de "${task.title}"? Pasará a "Completado".`,
                                            confirmLabel: 'Sí, Completar Tarea',
                                            confirmColor: 'bg-emerald-700 hover:bg-emerald-800 text-white',
                                        });
                                    }}
                                    disabled={isPending}
                                >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Completar</span>
                                </Button>
                            </div>
                        )}
                        {task.status === 'completed' && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="w-full h-8 text-xs font-semibold bg-amber-50 hover:bg-amber-100/80 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200 border-amber-200 dark:border-amber-800 transition-colors flex items-center justify-center gap-1.5 shadow-none"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmAction({
                                        status: 'in-progress',
                                        title: '¿Desea reabrir esta tarea?',
                                        description: `La tarea "${task.title}" volverá a estar "En Progreso" para continuar o corregir los trabajos.`,
                                        confirmLabel: 'Reabrir Tarea',
                                        confirmColor: 'bg-amber-600 hover:bg-amber-700 text-white',
                                    });
                                }}
                                disabled={isPending}
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Reabrir Tarea</span>
                            </Button>
                        )}
                    </div>
                )}
                 <CardFooter className="px-3.5 py-2.5 border-t border-stone-100 dark:border-stone-800/80 flex justify-between items-center text-[10.5px] bg-stone-50/40 dark:bg-stone-950/30">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <Avatar className="h-5 w-5 shrink-0">
                                <AvatarImage src={assignedUser ? getRoleAvatar(assignedUser.role) : undefined} />
                                <AvatarFallback className="text-[9px] font-bold">{(assignedUser?.name || task.assignedTo?.name || '?').charAt(0)}</AvatarFallback>
                            </Avatar>
                            <span className="font-medium text-stone-600 dark:text-stone-400 truncate">{assignedUser?.name || task.assignedTo?.name}</span>
                        </div>
                        {task.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
                                <Check className="h-3 w-3" />
                                Completada
                            </span>
                        ) : task.dueDate ? (
                            <span className={cn("inline-flex items-center gap-1 font-mono tabular-nums shrink-0", isTaskOverdue ? "text-red-600 font-semibold" : "text-stone-500")}>
                                <CalendarIcon className="h-3 w-3" />
                                {format(new Date(task.dueDate), 'dd/MM')}
                            </span>
                        ) : null}
                    </CardFooter>
            </Card>

            {confirmAction && (
                <AlertDialog open={!!confirmAction} onOpenChange={(open) => { if (!open) setConfirmAction(null); }}>
                    <AlertDialogContent onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                        <AlertDialogHeader>
                            <AlertDialogTitle>{confirmAction.title}</AlertDialogTitle>
                            <AlertDialogDescription>{confirmAction.description}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel onClick={() => setConfirmAction(null)}>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                                onClick={() => {
                                    handleUpdateStatus(confirmAction.status);
                                    setConfirmAction(null);
                                }}
                                className={confirmAction.confirmColor}
                            >
                                {confirmAction.confirmLabel}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
        </div>
    )
}

const KanbanColumn = ({ id, title, tasks, onViewDetails }: { id: TaskStatus, title: string, tasks: Task[], onViewDetails?: (task: Task) => void }) => {
    const { setNodeRef } = useDroppable({
        id: id,
    });
    const [showAllCompleted, setShowAllCompleted] = useState(false);

    const dotClass =
        id === 'completed'
            ? 'bg-emerald-500'
            : id === 'in-progress'
                ? 'bg-amber-500'
                : 'bg-stone-400';

    const orderedTasks = useMemo(() => {
        if (id !== 'completed') return tasks;
        return [...tasks].sort(
            (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
    }, [id, tasks]);

    const COMPLETED_LIMIT = 3;
    const isTruncated = id === 'completed' && !showAllCompleted && orderedTasks.length > COMPLETED_LIMIT;
    const visibleTasks = isTruncated ? orderedTasks.slice(0, COMPLETED_LIMIT) : orderedTasks;
    const hiddenCount = orderedTasks.length - visibleTasks.length;

    return (
        <Card ref={setNodeRef} className="bg-stone-50/70 dark:bg-stone-900/40 border border-stone-200/80 dark:border-stone-800 rounded-2xl shadow-none flex flex-col min-h-[420px]">
            <CardHeader className="py-3.5 px-4 border-b border-stone-200/70 dark:border-stone-800/80">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-[11px] font-semibold flex items-center gap-2 uppercase tracking-wider text-stone-600 dark:text-stone-300">
                        <span className={cn("h-2 w-2 rounded-full shrink-0", dotClass)} />
                        <span>{title}</span>
                    </CardTitle>
                    <span className="inline-flex items-center justify-center rounded-full h-5 min-w-5 px-1.5 text-[11px] font-mono tabular-nums font-semibold bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200/80 dark:border-stone-700">
                        {tasks.length}
                    </span>
                </div>
            </CardHeader>
            <CardContent className="flex-grow p-3 space-y-2.5">
                <SortableContext id={id} items={visibleTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                    {visibleTasks.length > 0 ? (
                        <>
                            {visibleTasks.map(task => <SortableTaskCard key={task.id} task={task} onViewDetails={onViewDetails} />)}
                            {id === 'completed' && orderedTasks.length > COMPLETED_LIMIT && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setShowAllCompleted(prev => !prev)}
                                    className="w-full h-8 text-xs font-semibold bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-foreground gap-1.5"
                                >
                                    {showAllCompleted ? (
                                        <>
                                            <ChevronUp className="h-3.5 w-3.5" />
                                            <span>Mostrar solo las últimas {COMPLETED_LIMIT}</span>
                                        </>
                                    ) : (
                                        <>
                                            <ChevronDown className="h-3.5 w-3.5" />
                                            <span>Ver {hiddenCount} {hiddenCount === 1 ? 'completada más' : 'completadas más'}</span>
                                        </>
                                    )}
                                </Button>
                            )}
                        </>
                    ) : (
                        <div className="border border-dashed border-stone-300/80 dark:border-stone-700 rounded-xl h-28 flex flex-col items-center justify-center bg-white/50 dark:bg-stone-950/30">
                            <p className="text-xs text-stone-400 font-medium">Sin tareas en esta columna</p>
                        </div>
                    )}
                </SortableContext>
            </CardContent>
        </Card>
    );
}

export default function TasksPage() {
    const { tasks, users, currentUser, addTask, updateTaskStatus, supplies, batches, collectors, packers, establishmentData } = useContext(AppDataContext);
    const { toast } = useToast();
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
    const [isPending, startTransition] = useTransition();
    const [activeTask, setActiveTask] = useState<Task | null>(null);
    const [filterType, setFilterType] = useState('all');
    const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedTaskDetail, setSelectedTaskDetail] = useState<Task | null>(null);

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 8,
            },
        }),
        useSensor(TouchSensor, {
            activationConstraint: {
                delay: 250,
                tolerance: 5,
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const form = useForm<TaskFormValues>({
        resolver: zodResolver(TaskSchema),
        defaultValues: { title: '', description: '', assignedToId: '', dueDate: undefined, priority: 'media', batchIds: [], materials: [] },
    });

    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: "materials"
    });

    if (!currentUser) return null;
    const canCreateTasks = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo' || currentUser.role === 'Encargado' || currentUser.role === 'SuperAdmin';

    // Solo usuarios con acceso a la plataforma (sección Usuarios) pueden ser responsables de tareas
    const assignablePeople = useMemo(() => {
        return (users || []).map(u => ({ id: u.id, name: u.name, role: u.role }));
    }, [users]);

    const taskStats = useMemo(() => {
        const pending = tasks.filter(t => t.status === 'pending' || !t.status).length;
        const inProgress = tasks.filter(t => t.status === 'in-progress').length;
        const completed = tasks.filter(t => t.status === 'completed').length;
        const overdue = tasks.filter(t => t.status !== 'completed' && t.dueDate && isPast(new Date(t.dueDate))).length;
        const myTasks = tasks.filter(t => t.assignedTo.id === currentUser.id).length;
        const highPriority = tasks.filter(t => t.priority === 'alta').length;
        const completionRate = tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;
        return { pending, inProgress, completed, overdue, myTasks, highPriority, completionRate };
    }, [tasks, currentUser.id]);

    const filteredTasks = useMemo(() => {
        return tasks.filter(task => {
            if (filterType === 'my-tasks' && task.assignedTo.id !== currentUser.id) return false;
            if (filterType === 'high-priority' && task.priority !== 'alta') return false;
            if (filterType === 'overdue' && (task.status === 'completed' || !task.dueDate || !isPast(new Date(task.dueDate)))) return false;
            if (searchQuery && !task.title.toLowerCase().includes(searchQuery.toLowerCase()) && !task.description.toLowerCase().includes(searchQuery.toLowerCase())) return false;
            return true;
        });
    }, [tasks, filterType, currentUser, searchQuery]);

    const categorizedTasks = useMemo(() => {
        const pending: Task[] = [];
        const inProgress: Task[] = [];
        const completed: Task[] = [];

        filteredTasks.forEach(task => {
            if (task.status === 'in-progress') inProgress.push(task);
            else if (task.status === 'completed') completed.push(task);
            else pending.push(task);
        });

        return { pending, inProgress, completed };
    }, [filteredTasks]);

    const handleDragStart = (event: DragStartEvent) => {
        const { active } = event;
        const task = tasks.find(t => t.id === active.id);
        if (task) setActiveTask(task);
    }

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        setActiveTask(null);

        if (!over) return;

        const activeId = active.id as string;
        const overId = over.id as string;

        // Find the status of the drop target
        let newStatus: TaskStatus | null = null;
        if (['pending', 'in-progress', 'completed'].includes(overId)) {
            newStatus = overId as TaskStatus;
        } else {
            const overTask = tasks.find(t => t.id === overId);
            if (overTask) newStatus = overTask.status;
        }

        const activeTask = tasks.find(t => t.id === activeId);
        
        if (activeTask && newStatus && activeTask.status !== newStatus) {
            startTransition(() => {
                updateTaskStatus(activeId, newStatus);
                toast({
                    title: 'Tarea Movida',
                    description: `Estado actualizado a ${newStatus === 'in-progress' ? 'En Progreso' : newStatus === 'pending' ? 'Pendiente' : 'Completado'}.`,
                });
            });
        }
    }

    const onAddTask = (values: TaskFormValues) => {
        const assignedPerson = assignablePeople.find(u => u.id === values.assignedToId);
        if (!assignedPerson || !currentUser) return;
        
        startTransition(() => {
            const validMaterials = values.materials
                ?.filter(m => m.supplyId && m.quantity > 0)
                .map(m => {
                    const supply = supplies.find(s => s.id === m.supplyId);
                    return {
                        supplyId: m.supplyId,
                        name: supply?.name || 'Desconocido',
                        quantity: m.quantity
                    };
                });

            const taskPayload: Omit<Task, 'id'> = {
                title: values.title,
                description: values.description,
                assignedTo: { id: assignedPerson.id, name: assignedPerson.name },
                createdBy: { id: currentUser.id, name: currentUser.name },
                status: 'pending',
                priority: values.priority,
                createdAt: new Date().toISOString(),
            };

            if (values.batchIds && values.batchIds.length > 0) {
                taskPayload.batchIds = values.batchIds;
            }
            if (validMaterials && validMaterials.length > 0) {
                taskPayload.materials = validMaterials;
            }
            if (values.dueDate) {
                taskPayload.dueDate = values.dueDate.toISOString();
            }

            addTask(taskPayload);
            toast({ title: "Tarea Creada", description: `La tarea "${values.title}" ha sido asignada a ${assignedPerson.name}.` });
            setIsAddDialogOpen(false);
            form.reset({ title: '', description: '', assignedToId: '', dueDate: undefined, priority: 'media', batchIds: [], materials: [] });
        });
    }

  return (
    <>
      <PageHeader
        title="Gestión de Tareas"
        description="Asigne y siga el avance operativo de las labores del establecimiento."
      >
        {canCreateTasks && (
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                    <Button className="bg-[#0D2618] hover:bg-[#153e27] text-white font-semibold h-9 px-3.5 text-xs sm:text-sm shadow-none gap-1.5">
                        <PlusCircle className="h-4 w-4" />
                        <span>Nueva Tarea</span>
                    </Button>
                </DialogTrigger>
                <DialogContent className="w-[95vw] sm:max-w-xl max-h-[88vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col gap-0 [&>button]:text-white/80 [&>button]:hover:text-white">
                    <DialogHeader className="p-4 sm:px-5 sm:py-3.5 pr-12 bg-[#0D2618] text-white space-y-0 text-left shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 border border-white/15 text-white flex items-center justify-center shrink-0">
                                <PlusCircle className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1 text-left">
                                <DialogTitle className="text-sm sm:text-base font-semibold tracking-tight text-white">
                                    Crear Nueva Tarea
                                </DialogTitle>
                                <DialogDescription className="text-[11px] text-stone-300 mt-0.5 text-left">
                                    Completá los datos para asignar una labor al equipo.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onAddTask)} className="flex flex-col flex-1 min-h-0">
                          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 bg-white dark:bg-stone-950">
                            {/* 1. Información */}
                            <div className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 space-y-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                    Información de la Tarea
                                </p>
                                <FormField control={form.control} name="title" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-medium">Título</FormLabel>
                                        <FormControl><Input {...field} placeholder="Ej. Revisar riego en Lote L001" disabled={isPending} className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm" /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="description" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-medium">Descripción e Instrucciones</FormLabel>
                                        <FormControl><Textarea {...field} placeholder="Proporcione instrucciones detalladas..." className="min-h-[84px] resize-none bg-white dark:bg-stone-950 text-xs sm:text-sm" rows={3} disabled={isPending} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>
                            
                            {/* 2. Asignación y Lotes */}
                            <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                    Asignación y Planificación
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <FormField control={form.control} name="assignedToId" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-xs font-medium">Responsable</FormLabel>
                                            <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                                                <FormControl><SelectTrigger className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm"><SelectValue placeholder="Seleccione un responsable" /></SelectTrigger></FormControl>
                                                <SelectContent>
                                                    {assignablePeople.map(person => (
                                                        <SelectItem key={person.id} value={person.id}>
                                                            <div className="flex items-center gap-2">
                                                                <span>{person.name}</span>
                                                                <span className="text-[11px] text-muted-foreground">({person.role})</span>
                                                            </div>
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                    <FormField control={form.control} name="batchIds" render={({ field }) => (
                                        <FormItem className="flex flex-col justify-end">
                                            <FormLabel className="text-xs font-medium">Vincular a Lotes (Opcional)</FormLabel>
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button variant="outline" role="combobox" className={cn("justify-between w-full h-9 font-normal text-xs sm:text-sm bg-white dark:bg-stone-950", !(field.value && field.value.length > 0) && "text-muted-foreground")} disabled={isPending}>
                                                            {field.value && field.value.length > 0 ? `${field.value.length} lote(s) seleccionado(s)` : "Seleccionar lotes"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[240px] p-2">
                                                    <div className="space-y-1 max-h-60 overflow-y-auto">
                                                        {batches.map(batch => (
                                                            <div key={batch.id} className="flex items-center space-x-2 p-1 hover:bg-muted rounded cursor-pointer" onClick={() => {
                                                                const current = field.value || [];
                                                                const isSelected = current.includes(batch.id);
                                                                field.onChange(isSelected ? current.filter(id => id !== batch.id) : [...current, batch.id]);
                                                            }}>
                                                                <div className={cn("flex h-4 w-4 items-center justify-center rounded-sm border border-primary shrink-0", (field.value || []).includes(batch.id) ? "bg-primary text-primary-foreground" : "opacity-50")}>
                                                                    {(field.value || []).includes(batch.id) && <Check className="h-3 w-3" />}
                                                                </div>
                                                                <span className="text-sm truncate">{formatBatchLabel(batch, batches, establishmentData)}</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </PopoverContent>
                                            </Popover>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <FormField control={form.control} name="dueDate" render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel className="text-xs font-medium">Fecha Límite</FormLabel>
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button variant={"outline"} className={cn("h-9 pl-3 text-left font-normal text-xs sm:text-sm bg-white dark:bg-stone-950", !field.value && "text-muted-foreground")} disabled={isPending}>
                                                            {field.value ? format(field.value, "PPP", { locale: es }) : <span>Sin fecha límite</span>}
                                                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-auto p-0" align="start">
                                                    <Calendar mode="single" selected={field.value} onSelect={field.onChange} disabled={(date) => date < new Date()} initialFocus />
                                                </PopoverContent>
                                            </Popover>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                     <FormField control={form.control} name="priority" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-xs font-medium">Prioridad</FormLabel>
                                            <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                                                <FormControl><SelectTrigger className="bg-white dark:bg-stone-950 h-9 text-xs sm:text-sm"><SelectValue/></SelectTrigger></FormControl>
                                                <SelectContent>
                                                    <SelectItem value="baja">Baja</SelectItem>
                                                    <SelectItem value="media">Media</SelectItem>
                                                    <SelectItem value="alta">Alta</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}/>
                                </div>
                            </div>

                            {/* 3. Insumos Opcionales */}
                            <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                                    <Wrench className="h-3.5 w-3.5" /> Insumos Requeridos (Opcional)
                                </p>
                                {fields.map((item, index) => (
                                    <div key={item.id} className="flex items-center gap-2">
                                        <FormField
                                            control={form.control}
                                            name={`materials.${index}.supplyId`}
                                            render={({ field }) => (
                                            <FormItem className="flex-grow min-w-0">
                                                <Select onValueChange={field.onChange} value={field.value} disabled={isPending}>
                                                    <FormControl><SelectTrigger className="bg-white dark:bg-stone-950 h-9 text-xs"><SelectValue placeholder="Seleccione insumo..." /></SelectTrigger></FormControl>
                                                    <SelectContent>
                                                        {supplies.map(supply => <SelectItem key={supply.id} value={supply.id}>{supply.name} ({supply.stock} kg/L)</SelectItem>)}
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name={`materials.${index}.quantity`}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormControl><Input type="number" step="any" {...field} placeholder="Cant." className="w-20 bg-white dark:bg-stone-950 h-9 text-xs font-mono" disabled={isPending} /></FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} disabled={isPending} className="h-9 w-9 text-destructive hover:bg-destructive/10 shrink-0"><Trash2 className="h-4 w-4" /></Button>
                                    </div>
                                ))}
                                <Button type="button" variant="outline" size="sm" onClick={() => append({ supplyId: '', quantity: 0 })} disabled={isPending} className="w-full h-8 text-xs border-dashed bg-white dark:bg-stone-950">
                                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" />Añadir Insumo
                                </Button>
                            </div>
                          </div>

                          <div className="px-4 sm:px-5 py-3 bg-stone-50/90 dark:bg-stone-900/80 border-t border-stone-200/80 dark:border-stone-800 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 shrink-0">
                              <DialogClose asChild><Button type="button" variant="outline" className="w-full sm:w-auto h-9 text-xs sm:text-sm font-medium">Cancelar</Button></DialogClose>
                              <Button type="submit" disabled={isPending} className="w-full sm:w-auto h-9 text-xs sm:text-sm font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white min-w-32">{isPending ? "Agendando..." : "Asignar Tarea"}</Button>
                          </div>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>
        )}
      </PageHeader>

      {/* 1. Franja de KPIs Operativos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-3 mb-5">
          <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-card p-3.5 sm:p-4">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Pendientes
              </p>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-foreground mt-1">
                  {taskStats.pending}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                  Por iniciar
              </p>
          </div>

          <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-card p-3.5 sm:p-4">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  En Progreso
              </p>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                  {taskStats.inProgress}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                  En ejecución actualmente
              </p>
          </div>

          <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-card p-3.5 sm:p-4">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Atrasadas
              </p>
              <p className={cn("text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1", taskStats.overdue > 0 ? "text-red-600 dark:text-red-400" : "text-foreground")}>
                  {taskStats.overdue}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                  {taskStats.overdue > 0 ? 'Requieren atención' : 'Sin vencimientos pendientes'}
              </p>
          </div>

          <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-card p-3.5 sm:p-4">
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Completadas
              </p>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                  {taskStats.completed} <span className="text-xs font-normal text-muted-foreground">({taskStats.completionRate}%)</span>
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                  De {tasks.length} tareas totales
              </p>
          </div>
      </div>

      {/* 2. Barra de Filtros, Búsqueda y Vista */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3 mb-5 p-3 rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40">
          <div className="flex flex-wrap gap-1.5">
              {[
                  { id: 'all' as const, label: 'Todas', count: tasks.length },
                  { id: 'my-tasks' as const, label: 'Mis Tareas', count: taskStats.myTasks },
                  { id: 'high-priority' as const, label: 'Alta Prioridad', count: taskStats.highPriority },
                  { id: 'overdue' as const, label: 'Atrasadas', count: taskStats.overdue, danger: true },
              ].map((f) => {
                  const isActive = filterType === f.id;
                  return (
                      <button
                          key={f.id}
                          type="button"
                          onClick={() => setFilterType(f.id)}
                          className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer',
                              isActive
                                  ? f.danger
                                      ? 'bg-red-600 text-white border-red-600'
                                      : 'bg-[#0D2618] text-white border-[#0D2618]'
                                  : f.danger && f.count > 0
                                      ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100/70 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900'
                                      : 'bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                          )}
                      >
                          <span>{f.label}</span>
                          <span className={cn(
                              'text-[10px] font-mono tabular-nums px-1.5 rounded-full',
                              isActive ? 'bg-white/20 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400'
                          )}>
                              {f.count}
                          </span>
                      </button>
                  );
              })}
          </div>
          <div className="flex items-center gap-2 w-full lg:w-auto">
              <div className="relative flex-1 lg:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input type="text" placeholder="Buscar tareas..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-8 h-8 text-xs sm:text-sm bg-white dark:bg-stone-950" />
              </div>
              <div className="inline-flex bg-white dark:bg-stone-950 rounded-lg p-0.5 border border-stone-200/80 dark:border-stone-700 shrink-0">
                  <Button
                      variant="ghost"
                      size="icon"
                      className={cn("h-7 w-7 rounded-md", viewMode === 'board' ? 'bg-[#0D2618] text-white hover:bg-[#0D2618] hover:text-white' : 'text-stone-500')}
                      onClick={() => setViewMode('board')}
                      title="Vista Tablero"
                  >
                      <LayoutGrid className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                      variant="ghost"
                      size="icon"
                      className={cn("h-7 w-7 rounded-md", viewMode === 'list' ? 'bg-[#0D2618] text-white hover:bg-[#0D2618] hover:text-white' : 'text-stone-500')}
                      onClick={() => setViewMode('list')}
                      title="Vista Lista"
                  >
                      <List className="h-3.5 w-3.5" />
                  </Button>
              </div>
          </div>
      </div>

      <div className="flex-grow">
        {viewMode === 'board' ? (
        <DndContext 
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
        >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <KanbanColumn id="pending" title="Pendiente" tasks={categorizedTasks.pending} onViewDetails={setSelectedTaskDetail} />
                <KanbanColumn id="in-progress" title="En Progreso" tasks={categorizedTasks.inProgress} onViewDetails={setSelectedTaskDetail} />
                <KanbanColumn id="completed" title="Completado" tasks={categorizedTasks.completed} onViewDetails={setSelectedTaskDetail} />
            </div>

            <DragOverlay dropAnimation={{
                sideEffects: defaultDropAnimationSideEffects({
                    styles: {
                        active: {
                            opacity: '0.4',
                        },
                    },
                }),
            }}>
                {activeTask ? (
                    <SortableTaskCard task={activeTask} isOverlay />
                ) : null}
            </DragOverlay>
        </DndContext>
        ) : (
            <Card className="rounded-2xl border border-stone-200/80 dark:border-stone-800 shadow-none overflow-hidden">
                <CardContent className="p-0 overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm text-left whitespace-nowrap">
                        <thead className="bg-stone-50/80 dark:bg-stone-900/50 border-b border-border/60">
                            <tr>
                                <th className="px-4 py-3 text-[11px] uppercase tracking-wider font-semibold text-stone-500">Tarea</th>
                                <th className="px-4 py-3 text-[11px] uppercase tracking-wider font-semibold text-stone-500">Estado</th>
                                <th className="px-4 py-3 text-[11px] uppercase tracking-wider font-semibold text-stone-500">Prioridad</th>
                                <th className="px-4 py-3 text-[11px] uppercase tracking-wider font-semibold text-stone-500">Responsable</th>
                                <th className="px-4 py-3 text-[11px] uppercase tracking-wider font-semibold text-stone-500">Vencimiento</th>
                                <th className="px-4 py-3 text-[11px] uppercase tracking-wider font-semibold text-stone-500 text-right">Acción</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {filteredTasks.length > 0 ? filteredTasks.map(task => {
                                const isOverdue = Boolean(task.dueDate && isPast(new Date(task.dueDate)) && task.status !== 'completed');
                                return (
                                    <tr key={task.id} className="hover:bg-stone-50/70 dark:hover:bg-stone-900/40 transition-colors cursor-pointer" onClick={() => setSelectedTaskDetail(task)}>
                                        <td className="px-4 py-3 font-semibold text-foreground">
                                            <span className="truncate block max-w-[200px] sm:max-w-xs">{task.title}</span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className={cn(
                                                "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border",
                                                task.status === 'completed'
                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                                    : task.status === 'in-progress'
                                                        ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                                        : 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700'
                                            )}>
                                                {task.status === 'in-progress' ? 'En Progreso' : task.status === 'completed' ? 'Completada' : 'Pendiente'}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className={cn(
                                                "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize",
                                                task.priority === 'alta'
                                                    ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900'
                                                    : task.priority === 'media'
                                                        ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                                        : 'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700'
                                            )}>
                                                {task.priority}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                <Avatar className="h-6 w-6"><AvatarFallback className="text-[10px] font-bold">{(assignablePeople.find(u => u.id === task.assignedTo.id)?.name || task.assignedTo.name || '?').charAt(0)}</AvatarFallback></Avatar>
                                                <span className="truncate max-w-[120px] text-stone-700 dark:text-stone-300">{assignablePeople.find(u => u.id === task.assignedTo.id)?.name || task.assignedTo.name}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 font-mono tabular-nums text-xs">
                                            {task.status === 'completed' ? (
                                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold font-sans">
                                                    <Check className="h-3.5 w-3.5" /> Completada
                                                </span>
                                            ) : task.dueDate ? (
                                                <span className={isOverdue ? 'text-red-600 font-semibold' : 'text-stone-600 dark:text-stone-300'}>
                                                    {format(new Date(task.dueDate), 'dd/MM/yyyy')}
                                                    {isOverdue && ' (Vencida)'}
                                                </span>
                                            ) : <span className="text-muted-foreground">—</span>}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <Button 
                                                variant="ghost" 
                                                size="sm" 
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setSelectedTaskDetail(task);
                                                }}
                                                className="h-7 px-2.5 text-xs font-semibold text-[#0D2618] dark:text-emerald-400 hover:bg-stone-100 dark:hover:bg-stone-800"
                                            >
                                                Ver detalle
                                            </Button>
                                        </td>
                                    </tr>
                                );
                            }) : (
                                <tr><td colSpan={6} className="p-8 text-center text-muted-foreground text-xs sm:text-sm">No se encontraron tareas.</td></tr>
                            )}
                        </tbody>
                    </table>
                </CardContent>
            </Card>
        )}
      </div>

      <TaskDetailsDialog
          task={selectedTaskDetail}
          isOpen={!!selectedTaskDetail}
          onClose={() => setSelectedTaskDetail(null)}
          onUpdateStatus={(taskId, newStatus) => {
              updateTaskStatus(taskId, newStatus);
              setSelectedTaskDetail(prev => prev && prev.id === taskId ? { ...prev, status: newStatus } : null);
              toast({
                  title: 'Tarea Actualizada',
                  description: `Estado actualizado a ${newStatus === 'in-progress' ? 'En Progreso' : newStatus === 'pending' ? 'Pendiente' : 'Completado'}.`,
              });
          }}
          canUpdateStatus={
              selectedTaskDetail 
                  ? Boolean(currentUser?.id === selectedTaskDetail.assignedTo.id || currentUser?.role === 'Productor' || currentUser?.role === 'Encargado' || currentUser?.role === 'SuperAdmin')
                  : false
          }
          isPending={isPending}
          assignablePeople={assignablePeople}
      />
    </>
  );
}
