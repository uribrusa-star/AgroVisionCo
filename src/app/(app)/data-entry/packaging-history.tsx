'use client';

import React, { useContext, useMemo, useState, useTransition } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Calendar, FileDown, Info, Trash2, Package, Search, X, RotateCcw, Edit2, Loader2 } from 'lucide-react';
import type { PackagingLog } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

// Función para convertir el logo a Base64 de forma segura
const getBase64ImageFromUrl = async (url: string): Promise<string> => {
  try {
    const res = await fetch(url);
    if (!res.ok) return '';
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
};

const formatDateForInput = (dateStr: string | Date | undefined) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return typeof dateStr === 'string' ? dateStr.slice(0, 16) : '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  } catch {
    return '';
  }
};

function PackagingHistoryComponent() {
  const { loading, packagingLogs, deletePackagingLog, editPackagingLog, currentUser, establishmentData } = useContext(AppDataContext);
  const [selectedLog, setSelectedLog] = useState<PackagingLog | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({
    date: '',
    kilogramsPackaged: 0,
    hoursWorked: 0,
    costPerHour: 0,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPacker, setSelectedPacker] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [specificDate, setSpecificDate] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState(10);

  const [isPending, startTransition] = useTransition();
  const [isPdfPending, startPdfTransition] = useTransition();
  const { toast } = useToast();

  const canManage = currentUser?.role === 'Productor' || currentUser?.role === 'Encargado';

  const sortedLogs = useMemo(() =>
    [...(packagingLogs || [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [packagingLogs]
  );

  const uniquePackers = useMemo(() => {
    const set = new Set<string>();
    sortedLogs.forEach(log => {
      if (log.packerName) set.add(log.packerName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [sortedLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    return sortedLogs.filter(log => {
      if (selectedPacker !== 'all' && log.packerName !== selectedPacker) return false;

      if (specificDate) {
        const d = new Date(log.date);
        const localStr = !isNaN(d.getTime())
          ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
          : '';
        if (localStr !== specificDate) return false;
      } else if (dateFilter !== 'all') {
        const logTime = new Date(log.date).getTime();
        if (dateFilter === 'today' && logTime < startOfToday) return false;
        if (dateFilter === '7d' && logTime < sevenDaysAgo) return false;
        if (dateFilter === '30d' && logTime < thirtyDaysAgo) return false;
      }

      if (q) {
        const nameStr = (log.packerName || '').toLowerCase();
        if (!nameStr.includes(q)) return false;
      }

      return true;
    });
  }, [sortedLogs, searchQuery, selectedPacker, dateFilter, specificDate]);

  const filteredSummary = useMemo(() => {
    let totalKg = 0;
    let totalHours = 0;
    let totalPayment = 0;
    for (const log of filteredLogs) {
      totalKg += Number(log.kilogramsPackaged) || 0;
      totalHours += Number(log.hoursWorked) || 0;
      totalPayment += Number(log.payment) || 0;
    }
    return { count: filteredLogs.length, totalKg, totalHours, totalPayment };
  }, [filteredLogs]);

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedPacker !== 'all' || dateFilter !== 'all' || specificDate);

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedPacker('all');
    setDateFilter('all');
    setSpecificDate('');
    setVisibleCount(10);
  };

  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });

  const openEdit = () => {
    if (!selectedLog) return;
    setEditData({
      date: formatDateForInput(selectedLog.date),
      kilogramsPackaged: selectedLog.kilogramsPackaged,
      hoursWorked: selectedLog.hoursWorked,
      costPerHour: selectedLog.costPerHour,
    });
    setIsEditing(true);
  };

  const handleEditSubmit = () => {
    if (!selectedLog) return;
    const computedPayment = Math.round(editData.hoursWorked * editData.costPerHour * 100) / 100;
    const isoDate = editData.date ? new Date(editData.date).toISOString() : selectedLog.date;

    startTransition(async () => {
      try {
        await editPackagingLog(selectedLog.id, {
          date: isoDate,
          kilogramsPackaged: editData.kilogramsPackaged,
          hoursWorked: editData.hoursWorked,
          costPerHour: editData.costPerHour,
          payment: computedPayment,
        });
        setSelectedLog({
          ...selectedLog,
          date: isoDate,
          kilogramsPackaged: editData.kilogramsPackaged,
          hoursWorked: editData.hoursWorked,
          costPerHour: editData.costPerHour,
          payment: computedPayment,
        });
        setIsEditing(false);
        toast({
          title: "Registro Actualizado",
          description: "El registro de embalaje ha sido modificado exitosamente.",
        });
      } catch {
        // Toast handled in context
      }
    });
  };

  const handleDelete = (logId: string) => {
    startTransition(async () => {
      await deletePackagingLog(logId);
      toast({ title: "Registro Eliminado", description: "El registro de embalaje ha sido eliminado." });
      setSelectedLog(null);
      setIsEditing(false);
    });
  };

  const handleGenerateReceipt = () => {
    if (!selectedLog || !establishmentData) return;

    startPdfTransition(async () => {
      toast({ title: 'Generando Recibo', description: 'Por favor espere...' });
      try {
        const { jsPDF } = await import('jspdf');
        const autoTable = (await import('jspdf-autotable')).default;
        const doc = new jsPDF() as any;

        const logoBase64 = await getBase64ImageFromUrl('/logo.png');
        if (logoBase64) {
          doc.addImage(logoBase64, 'PNG', 15, 12, 18, 18);
        }

        doc.setFontSize(10).setFont('helvetica', 'normal').setTextColor(100);
        doc.text('Establecimiento:', 40, 17);

        doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(0);
        doc.text(establishmentData.producer, 40, 24);

        doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(150);
        doc.text(`${establishmentData.location.locality}, ${establishmentData.location.province}`, 40, 30);

        doc.setFontSize(22).setFont('helvetica', 'bold').setTextColor(0);
        doc.text('RECIBO DE PAGO POR EMBALAJE', 105, 50, { align: 'center' });

        doc.setFontSize(11).setFont('helvetica', 'normal').setTextColor(80);
        doc.text(`Fecha: ${new Date(selectedLog.date).toLocaleDateString('es-AR')}`, 195, 60, { align: 'right' });

        const bodyY = 80;
        doc.setFontSize(12).setTextColor(0);
        doc.text(`Por medio del presente, se deja constancia de que ${selectedLog.packerName} ha recibido el pago por los servicios de embalaje detallados a continuación:`, 15, bodyY, { maxWidth: 180 });

        const tableBody = [
          ['Kilos Embalados', `${selectedLog.kilogramsPackaged.toLocaleString('es-AR')} kg`],
          ['Horas Trabajadas', `${selectedLog.hoursWorked.toLocaleString('es-AR')} hs`],
          ['Costo por Hora', `$${selectedLog.costPerHour.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`],
          ['Total Pagado', `$${selectedLog.payment.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`]
        ];

        autoTable(doc, {
          startY: bodyY + 25,
          body: tableBody,
          theme: 'grid',
          headStyles: { fillColor: [13, 38, 24] },
          styles: { fontSize: 12, cellPadding: 3 },
          columnStyles: { 0: { fontStyle: 'bold', fillColor: '#f8f9fa' } }
        });

        const finalY = doc.lastAutoTable?.finalY || 150;

        doc.setFontSize(11).text('Firma del Embalador: _________________________', 15, finalY + 30);
        doc.text(`Aclaración: ${selectedLog.packerName}`, 15, finalY + 40);

        doc.setFontSize(9).setTextColor(150);
        doc.text('Este es un comprobante no válido como factura.', 105, 280, { align: 'center' });

        doc.save(`Recibo_Embalaje_${selectedLog.packerName.replace(/\s+/g, '_')}.pdf`);
        toast({ title: '¡Recibo Generado!', description: 'El archivo PDF se ha descargado exitosamente.' });
      } catch (error) {
        console.error("PDF generation error:", error);
        toast({ title: 'Error', description: 'No se pudo generar el recibo.', variant: 'destructive' });
      }
    });
  };

  const computedEditPayment = Math.round(editData.hoursWorked * editData.costPerHour * 100) / 100;

  return (
    <>
      <Card className="w-full shadow-xs border-stone-200/90 dark:border-stone-800 bg-white dark:bg-card">
        <CardHeader className="px-4 sm:px-5 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight flex items-center gap-2">
                <Package className="w-5 h-5 text-[#0D2618] dark:text-primary shrink-0" />
                <span className="truncate">Historial de Embalaje</span>
              </CardTitle>
              <CardDescription className="text-sm">
                Registro de trabajos realizados. Haga clic para ver detalles, editar o descargar recibo.
              </CardDescription>
            </div>
            <span className="shrink-0 text-[11px] font-mono tabular-nums font-semibold px-2 py-0.5 rounded-md bg-[#FAF9F6] dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-stone-600 dark:text-stone-400">
              {filteredLogs.length} reg.
            </span>
          </div>

          {/* Buscador + Selector de Embalador */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative min-w-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(10);
                }}
                placeholder="Buscar embalador..."
                className="h-9 pl-8 pr-8 text-xs sm:text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setVisibleCount(10);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Select
              value={selectedPacker}
              onValueChange={(val) => {
                setSelectedPacker(val);
                setVisibleCount(10);
              }}
            >
              <SelectTrigger className="h-9 text-xs sm:text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800">
                <SelectValue placeholder="Todos los embaladores" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los embaladores ({uniquePackers.length})</SelectItem>
                {uniquePackers.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filtro de Período + Fecha puntual */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="grid grid-cols-4 p-0.5 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 h-9 flex-1">
              {([
                { key: 'all', label: 'Todos' },
                { key: 'today', label: 'Hoy' },
                { key: '7d', label: '7 días' },
                { key: '30d', label: '30 días' },
              ] as const).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setSpecificDate('');
                    setDateFilter(opt.key);
                    setVisibleCount(10);
                  }}
                  className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                    !specificDate && dateFilter === opt.key
                      ? 'bg-[#0D2618] text-white shadow-2xs dark:bg-primary'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-44 shrink-0 min-w-0">
              <Input
                type="date"
                value={specificDate}
                onChange={(e) => {
                  setSpecificDate(e.target.value);
                  if (e.target.value) setDateFilter('all');
                  setVisibleCount(10);
                }}
                aria-label="Filtrar por fecha específica"
                className="h-9 text-xs font-mono bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800 w-full min-w-0 max-w-full block appearance-none"
              />
            </div>
          </div>

          {/* Tira de Totales Filtrados */}
          {!loading && filteredLogs.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-stone-700 dark:text-stone-300">
                <span>
                  <span className="font-sans text-[11px] text-stone-500 mr-1">Embalado:</span>
                  <strong className="text-[#0D2618] dark:text-stone-100">
                    {filteredSummary.totalKg.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg
                  </strong>
                </span>
                <span className="text-stone-300 dark:text-stone-700">•</span>
                <span>
                  <span className="font-sans text-[11px] text-stone-500 mr-1">Horas:</span>
                  <strong className="text-[#0D2618] dark:text-stone-100">
                    {filteredSummary.totalHours.toLocaleString('es-AR', { maximumFractionDigits: 1 })} hs
                  </strong>
                </span>
                <span className="text-stone-300 dark:text-stone-700">•</span>
                <span>
                  <span className="font-sans text-[11px] text-stone-500 mr-1">Total:</span>
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    ${filteredSummary.totalPayment.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                  </strong>
                </span>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-[#0D2618] dark:hover:text-stone-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Limpiar
                </button>
              )}
            </div>
          )}
        </CardHeader>

        <CardContent className="p-3 sm:p-4">
          <div className="space-y-2 max-h-[380px] overflow-y-auto overflow-x-hidden pr-1">
            {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
            {!loading && filteredLogs.length === 0 && (
              <div className="flex flex-col items-center justify-center text-center py-8 px-4 bg-[#FAF9F6] dark:bg-stone-900/40 rounded-xl border border-dashed border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
                <Package className="h-6 w-6 mb-2 opacity-40" />
                <p className="text-sm font-medium">
                  {hasActiveFilters ? 'Sin resultados para los filtros aplicados.' : 'No hay registros de embalaje.'}
                </p>
                {hasActiveFilters && (
                  <Button type="button" variant="outline" size="sm" onClick={clearFilters} className="mt-3 h-8 text-xs gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" />
                    Limpiar filtros
                  </Button>
                )}
              </div>
            )}
            {!loading && filteredLogs.slice(0, visibleCount).map(log => (
              <div
                key={log.id}
                onClick={() => {
                  setSelectedLog(log);
                  setIsEditing(false);
                }}
                className="shrink-0 w-full max-w-full overflow-hidden bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800 rounded-xl px-3 py-2.5 cursor-pointer hover:border-[#0D2618]/35 hover:bg-stone-50 dark:hover:bg-stone-900 transition-colors"
              >
                <div className="flex items-start gap-2.5 w-full min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0D2618]/5 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 flex items-center justify-center shrink-0 mt-0.5 text-[#0D2618] dark:text-emerald-400">
                    <Package className="h-4 w-4" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    {/* Línea 1: Embalador + Pago total */}
                    <div className="flex items-baseline justify-between gap-2 min-w-0">
                      <p className="font-semibold text-sm text-[#0D2618] dark:text-stone-100 leading-snug truncate min-w-0">
                        {log.packerName}
                      </p>
                      <span className="shrink-0 font-mono tabular-nums font-bold text-sm text-[#0D2618] dark:text-emerald-400">
                        ${log.payment.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                    </div>

                    {/* Línea 2: Kilos + Horas + Fecha */}
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white dark:bg-stone-950 border border-stone-200/90 dark:border-stone-800 text-[10px] font-mono font-semibold text-stone-700 dark:text-stone-300 shrink-0">
                          {log.kilogramsPackaged.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg
                        </span>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-stone-200/60 dark:bg-stone-800 text-[10px] font-mono text-stone-600 dark:text-stone-400 shrink-0">
                          {log.hoursWorked.toLocaleString('es-AR', { maximumFractionDigits: 1 })} hs
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                        {formatShortDate(log.date)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {!loading && filteredLogs.length > visibleCount && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 w-full mt-1 h-9 text-xs font-semibold border-stone-200/90 bg-[#FAF9F6] hover:bg-stone-100 text-[#0D2618] dark:bg-stone-900 dark:text-stone-200"
                onClick={() => setVisibleCount(prev => prev + 10)}
              >
                Mostrar más ({filteredLogs.length - visibleCount} restantes)
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Dialog Detalle y Edición de Embalaje */}
      <Dialog
        open={!!selectedLog}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setSelectedLog(null);
            setIsEditing(false);
          }
        }}
      >
        <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-xl rounded-lg overflow-hidden p-4 sm:p-6">
          {selectedLog && (
            <>
              <DialogHeader className="text-left pr-8">
                <DialogTitle className="flex items-center gap-2 text-left">
                  <Info className="h-5 w-5 text-primary shrink-0" />
                  {isEditing ? 'Editar Registro de Embalaje' : 'Detalles de Embalaje'}
                </DialogTitle>
                <DialogDescription className="text-left">
                  {isEditing
                    ? `Modifique los datos registrados para ${selectedLog.packerName}.`
                    : 'Información detallada del pago de embalaje.'}
                </DialogDescription>
              </DialogHeader>

              {isEditing ? (
                <div className="flex flex-col gap-4 py-3 px-0.5 max-h-[60vh] overflow-y-auto overflow-x-hidden min-w-0 w-full">
                  <div className="space-y-2 min-w-0 w-full overflow-hidden">
                    <Label>Fecha y Hora de Embalaje</Label>
                    <Input
                      type="datetime-local"
                      value={editData.date}
                      onChange={e => setEditData({ ...editData, date: e.target.value })}
                      disabled={isPending}
                      className="w-full max-w-full min-w-0 block appearance-none text-left"
                    />
                  </div>

                  <div className="space-y-2 min-w-0 w-full">
                    <Label>Kilos Embalados</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      value={editData.kilogramsPackaged}
                      onChange={e => setEditData({ ...editData, kilogramsPackaged: parseFloat(e.target.value) || 0 })}
                      disabled={isPending}
                      className="w-full min-w-0"
                    />
                  </div>

                  <div className="space-y-2 min-w-0 w-full">
                    <Label>Horas Trabajadas</Label>
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      value={editData.hoursWorked}
                      onChange={e => setEditData({ ...editData, hoursWorked: parseFloat(e.target.value) || 0 })}
                      disabled={isPending}
                      className="w-full min-w-0"
                    />
                  </div>

                  <div className="space-y-2 min-w-0 w-full">
                    <Label>Tarifa por Hora ($/h)</Label>
                    <Input
                      type="number"
                      step="1"
                      min="0"
                      value={editData.costPerHour}
                      onChange={e => setEditData({ ...editData, costPerHour: parseFloat(e.target.value) || 0 })}
                      disabled={isPending}
                      className="w-full min-w-0"
                    />
                  </div>

                  <div className="rounded-lg bg-muted/40 border border-muted px-3.5 py-2.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-primary">Pago Total</span>
                    <span className="font-bold text-base font-mono tabular-nums text-primary">
                      ${computedEditPayment.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 py-2 max-h-[60vh] overflow-y-auto overflow-x-hidden min-w-0 w-full px-0.5">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span>{new Date(selectedLog.date).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}</span>
                  </div>
                  <Card className="shadow-none border-muted">
                    <CardContent className="p-4 space-y-3 text-sm">
                      <div className="flex justify-between">
                        <span>Embalador</span>
                        <span className="font-semibold">{selectedLog.packerName}</span>
                      </div>
                      <hr />
                      <div className="flex justify-between">
                        <span>Kilos Embalados</span>
                        <span className="font-medium">{selectedLog.kilogramsPackaged.toLocaleString('es-AR')} kg</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Horas Trabajadas</span>
                        <span className="font-medium">{selectedLog.hoursWorked.toLocaleString('es-AR')} hs</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Tarifa por Hora</span>
                        <span className="font-medium">
                          ${selectedLog.costPerHour.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} /h
                        </span>
                      </div>
                      <hr />
                      <div className="flex justify-between items-center">
                        <span className="font-medium text-primary">Pago Total</span>
                        <span className="font-bold text-lg text-primary">
                          ${selectedLog.payment.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}

              <DialogFooter className="flex flex-col gap-2.5 w-full sm:flex-col pt-3">
                {isEditing ? (
                  <>
                    <Button
                      type="button"
                      onClick={handleEditSubmit}
                      disabled={isPending}
                      className="w-full order-1 shadow-sm"
                    >
                      {isPending ? 'Guardando...' : 'Guardar Cambios'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setIsEditing(false)}
                      disabled={isPending}
                      className="w-full order-2 shadow-sm"
                    >
                      Cancelar
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setSelectedLog(null)}
                      className="w-full order-1 shadow-sm"
                    >
                      Cerrar
                    </Button>

                    {canManage && (
                      <div className="flex items-center gap-2 w-full order-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={openEdit}
                          disabled={isPending}
                          className="flex-1 shadow-sm text-xs sm:text-sm h-10"
                        >
                          <Edit2 className="h-4 w-4 mr-1.5" /> Editar
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="destructive"
                              size="icon"
                              disabled={isPending}
                              className="h-10 w-10 shrink-0 shadow-sm"
                              title="Eliminar registro"
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Eliminar</span>
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="max-w-[90vw] rounded-lg">
                            <AlertDialogHeader className="text-left">
                              <AlertDialogTitle>¿Confirmar eliminación?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Esta acción no se puede deshacer. Se eliminará el registro de embalaje y se reajustarán las estadísticas del embalador.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Volver</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(selectedLog.id)}>
                                Eliminar
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleGenerateReceipt}
                      disabled={isPdfPending || !canManage}
                      className="w-full order-3 text-xs sm:text-sm h-10 font-medium border-primary/30"
                    >
                      {isPdfPending ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin text-primary shrink-0" />
                          <span className="animate-pulse">Generando PDF...</span>
                        </>
                      ) : (
                        <>
                          <FileDown className="h-4 w-4 mr-1.5 shrink-0" />
                          <span>Recibo PDF</span>
                        </>
                      )}
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export const PackagingHistory = React.memo(PackagingHistoryComponent);
