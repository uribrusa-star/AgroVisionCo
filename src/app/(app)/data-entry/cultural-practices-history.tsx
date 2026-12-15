'use client';

import React, { useContext, useMemo, useState, useTransition, useRef } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import type { CulturalPracticeLog } from '@/lib/types';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DateFilterInput } from '@/components/ui/date-filter-input';
import { Calendar, HardHat, Info, Trash2, FileDown, Search, X, RotateCcw, Loader2, Shovel, Edit2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';

// Extend jsPDF with autoTable
interface jsPDFWithAutoTable extends jsPDF {
  autoTable: (options: any) => jsPDF;
  lastAutoTable: { finalY: number };
}

const isSameLocalDate = (isoDate: string, yyyyMmDd: string) => {
  if (!isoDate || !yyyyMmDd) return true;
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return false;
  const localStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return localStr === yyyyMmDd;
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

function CulturalPracticesHistoryComponent() {
  const { loading, culturalPracticeLogs, deleteCulturalPracticeLog, editCulturalPracticeLog, currentUser, establishmentData } = useContext(AppDataContext);
  const [selectedLog, setSelectedLog] = useState<CulturalPracticeLog | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({
    date: '',
    practiceType: '',
    batchIdsText: '',
    hoursWorked: 0,
    costPerHour: 0,
    notes: '',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPersonnel, setSelectedPersonnel] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [specificDate, setSpecificDate] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState(10);

  const [isPending, startTransition] = useTransition();
  const [isPdfPending, startPdfTransition] = useTransition();
  const { toast } = useToast();
  const logoRef = useRef<HTMLDivElement>(null);

  const canManage = currentUser?.role === 'Productor' || currentUser?.role === 'Encargado';

  const sortedLogs = useMemo(() =>
    [...(culturalPracticeLogs || [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [culturalPracticeLogs]
  );

  const uniquePersonnel = useMemo(() => {
    const set = new Set<string>();
    sortedLogs.forEach(log => {
      if (log.personnelName) set.add(log.personnelName);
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
      if (selectedPersonnel !== 'all' && log.personnelName !== selectedPersonnel) return false;

      if (specificDate) {
        if (!isSameLocalDate(log.date, specificDate)) return false;
      } else if (dateFilter !== 'all') {
        const logTime = new Date(log.date).getTime();
        if (dateFilter === 'today' && logTime < startOfToday) return false;
        if (dateFilter === '7d' && logTime < sevenDaysAgo) return false;
        if (dateFilter === '30d' && logTime < thirtyDaysAgo) return false;
      }

      if (q) {
        const nameStr = (log.personnelName || '').toLowerCase();
        const practiceStr = (log.practiceType || '').toLowerCase();
        const batchesStr = (log.batchIds || []).join(' ').toLowerCase();
        if (!nameStr.includes(q) && !practiceStr.includes(q) && !batchesStr.includes(q)) return false;
      }

      return true;
    });
  }, [sortedLogs, searchQuery, selectedPersonnel, dateFilter, specificDate]);

  const filteredSummary = useMemo(() => {
    let totalHours = 0;
    let totalPayment = 0;
    for (const log of filteredLogs) {
      totalHours += Number(log.hoursWorked) || 0;
      totalPayment += Number(log.payment) || 0;
    }
    return { count: filteredLogs.length, totalHours, totalPayment };
  }, [filteredLogs]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedPersonnel !== 'all' || dateFilter !== 'all' || specificDate
  );

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedPersonnel('all');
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
      practiceType: selectedLog.practiceType || '',
      batchIdsText: (selectedLog.batchIds || []).join(', '),
      hoursWorked: selectedLog.hoursWorked || 0,
      costPerHour: selectedLog.costPerHour || 0,
      notes: selectedLog.notes || '',
    });
    setIsEditing(true);
  };

  const handleEditSubmit = () => {
    if (!selectedLog) return;
    const computedPayment = Math.round(editData.hoursWorked * editData.costPerHour * 100) / 100;
    const isoDate = editData.date ? new Date(editData.date).toISOString() : selectedLog.date;
    const parsedBatches = editData.batchIdsText
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    startTransition(async () => {
      try {
        await editCulturalPracticeLog(selectedLog.id, {
          date: isoDate,
          practiceType: editData.practiceType.trim() || selectedLog.practiceType,
          batchIds: parsedBatches,
          hoursWorked: editData.hoursWorked,
          costPerHour: editData.costPerHour,
          payment: computedPayment,
          notes: editData.notes.trim(),
        });
        setSelectedLog({
          ...selectedLog,
          date: isoDate,
          practiceType: editData.practiceType.trim() || selectedLog.practiceType,
          batchIds: parsedBatches,
          hoursWorked: editData.hoursWorked,
          costPerHour: editData.costPerHour,
          payment: computedPayment,
          notes: editData.notes.trim(),
        });
        setIsEditing(false);
        toast({
          title: "Registro Actualizado",
          description: "El registro de labor cultural ha sido modificado exitosamente.",
        });
      } catch {
        // Toast handled in context
      }
    });
  };

  const handleDelete = (logId: string) => {
    startTransition(async () => {
      await deleteCulturalPracticeLog(logId);
      toast({
        title: "Registro Eliminado",
        description: "El registro de la labor ha sido eliminado exitosamente.",
      });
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
        const html2canvas = (await import('html2canvas')).default;
        const doc = new jsPDF() as jsPDFWithAutoTable;
        let logoPngDataUri = '';

        if (logoRef.current) {
          const canvas = await html2canvas(logoRef.current, { backgroundColor: null, scale: 3 });
          logoPngDataUri = canvas.toDataURL('image/png');
        }

        if (logoPngDataUri) {
          doc.addImage(logoPngDataUri, 'PNG', 15, 12, 18, 18);
        }
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100);
        doc.text('Establecimiento:', 40, 17);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.setTextColor(0);
        doc.text(establishmentData.producer, 40, 24);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(150);
        doc.text(`${establishmentData.location.locality}, ${establishmentData.location.province}`, 40, 30);

        doc.setFontSize(22);
        doc.setFont('helvetica', 'bold');
        doc.text('RECIBO DE PAGO POR LABOR CULTURAL', 105, 50, { align: 'center' });

        doc.setFontSize(11);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80);
        doc.text(`Fecha: ${new Date(selectedLog.date).toLocaleDateString('es-AR')}`, 195, 60, { align: 'right' });

        const bodyY = 80;
        doc.setFontSize(12);
        doc.text(`Por medio del presente, se deja constancia de que ${selectedLog.personnelName} ha recibido el pago por los servicios detallados a continuación:`, 15, bodyY, { maxWidth: 180 });

        const tableBody = [
          ['Tipo de Labor', `${selectedLog.practiceType}`],
          ['Lotes', `${selectedLog.batchIds && selectedLog.batchIds.length > 0 ? selectedLog.batchIds.join(', ') : 'General'}`],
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

        const finalY = (doc as any).lastAutoTable?.finalY || 150;
        doc.setFontSize(11);
        doc.text('Firma: _________________________', 15, finalY + 30);
        doc.text(`Aclaración: ${selectedLog.personnelName}`, 15, finalY + 40);

        doc.setFontSize(9);
        doc.setTextColor(150);
        doc.text('Este es un comprobante no válido como factura.', 105, 280, { align: 'center' });

        doc.save(`Recibo_Labor_${selectedLog.personnelName.replace(/\s+/g, '_')}_${new Date(selectedLog.date).toLocaleDateString('sv-SE')}.pdf`);
        toast({ title: '¡Recibo Generado!', description: 'El archivo PDF se ha descargado exitosamente.' });
      } catch (error) {
        console.error("PDF generation error:", error);
        toast({ title: 'Error', description: 'No se pudo generar el recibo en PDF.', variant: 'destructive' });
      }
    });
  };

  return (
    <>
      <div style={{ position: 'fixed', opacity: 0, zIndex: -100, left: 0, top: 0, width: 'auto', height: 'auto' }} aria-hidden="true">
        <div ref={logoRef} style={{ width: '96px', height: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img src="/logo.png" alt="AgroVista Logo" style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto' }} />
        </div>
      </div>

      <Card className="w-full shadow-xs border-[#0D2618]/20 border-t-2 border-t-[#0D2618]/45 dark:border-primary/25 dark:border-t-primary/50 bg-white dark:bg-card">
        <CardHeader className="px-4 sm:px-5 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-3">
          <div className="space-y-1">
            <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight flex items-center gap-2">
              <Shovel className="w-5 h-5 text-[#0D2618] dark:text-primary shrink-0" />
              <span className="truncate">Historial de Labores Culturales</span>
            </CardTitle>
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="text-sm min-w-0">
                Pagos registrados por labores culturales. Haga clic para ver detalles o recibo.
              </CardDescription>
              <span className="shrink-0 text-[11px] font-mono tabular-nums font-semibold px-2 py-0.5 rounded-md bg-[#FAF9F6] dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-stone-600 dark:text-stone-400">
                {filteredLogs.length} reg.
              </span>
            </div>
          </div>

          {/* Buscador + Fecha puntual */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_11rem] gap-2 min-w-0">
            <div className="relative min-w-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(10);
                }}
                placeholder="Buscar personal, labor o lote..."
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

            <DateFilterInput
              value={specificDate}
              onChange={(val) => {
                setSpecificDate(val);
                setDateFilter('all');
                setVisibleCount(10);
              }}
            />
          </div>

          {/* Tira de Totales Filtrados */}
          {!loading && filteredLogs.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-stone-700 dark:text-stone-300">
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
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)
            ) : filteredLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-8 px-4 bg-[#FAF9F6] dark:bg-stone-900/40 rounded-xl border border-dashed border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
                <Shovel className="h-6 w-6 mb-2 opacity-40" />
                <p className="text-sm font-medium">
                  {hasActiveFilters ? 'Sin resultados para los filtros aplicados.' : 'No hay registros de labores culturales.'}
                </p>
                {hasActiveFilters && (
                  <Button type="button" variant="outline" size="sm" onClick={clearFilters} className="mt-3 h-8 text-xs gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" />
                    Limpiar filtros
                  </Button>
                )}
              </div>
            ) : (
              <>
                {filteredLogs.slice(0, visibleCount).map(log => {
                  const batchLabel = log.batchIds && log.batchIds.length > 0 ? log.batchIds.join(', ') : 'General';
                  return (
                    <div
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="shrink-0 w-full max-w-full overflow-hidden bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800 rounded-xl px-3 py-2.5 cursor-pointer hover:border-[#0D2618]/35 hover:bg-stone-50 dark:hover:bg-stone-900 transition-colors"
                    >
                      <div className="flex items-start gap-2.5 w-full min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#0D2618]/5 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 flex items-center justify-center shrink-0 mt-0.5 text-[#0D2618] dark:text-emerald-400">
                          <HardHat className="h-4 w-4" />
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          {/* Línea 1: Personal + Pago */}
                          <div className="flex items-baseline justify-between gap-2 min-w-0">
                            <p className="font-semibold text-sm text-[#0D2618] dark:text-stone-100 leading-snug truncate min-w-0">
                              {log.personnelName}
                            </p>
                            <span className="shrink-0 font-mono tabular-nums font-bold text-sm text-[#0D2618] dark:text-emerald-400">
                              ${log.payment.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                            </span>
                          </div>

                          {/* Línea 2: Labor + Lote + Horas + Fecha */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white dark:bg-stone-950 border border-stone-200/90 dark:border-stone-800 text-[10px] font-semibold text-stone-700 dark:text-stone-300 truncate max-w-[130px]">
                                {log.practiceType}
                              </span>
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-stone-200/60 dark:bg-stone-800 text-[10px] font-mono text-stone-600 dark:text-stone-400 truncate max-w-[90px]">
                                {batchLabel}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-stone-500 dark:text-stone-400 shrink-0">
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
                  );
                })}
                {filteredLogs.length > visibleCount && (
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
              </>
            )}
          </div>
        </CardContent>
      </Card>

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
          {selectedLog && (() => {
            const computedEditPayment = Math.round(editData.hoursWorked * editData.costPerHour * 100) / 100;
            return (
              <AlertDialog>
                <DialogHeader className="text-left pr-8">
                  <DialogTitle className="flex items-center gap-2 text-left">
                    <Info className="h-5 w-5 text-primary shrink-0" />
                    {isEditing ? 'Editar Registro de Labor' : 'Detalles del Registro de Labor'}
                  </DialogTitle>
                  <DialogDescription className="text-left">
                    {isEditing
                      ? `Modifique los datos registrados para ${selectedLog.personnelName}.`
                      : 'Revisión del registro de labor cultural y pago asociado.'}
                  </DialogDescription>
                </DialogHeader>

                {isEditing ? (
                  <div className="flex flex-col gap-4 py-3 px-0.5 max-h-[60vh] overflow-y-auto overflow-x-hidden min-w-0 w-full">
                    <div className="grid grid-cols-2 gap-3 min-w-0 w-full">
                      <div className="space-y-2 min-w-0">
                        <Label>Fecha</Label>
                        <Input
                          type="date"
                          value={(editData.date || '').split('T')[0] || ''}
                          onChange={e => {
                            const timePart = (editData.date || '').split('T')[1] || '08:00';
                            setEditData({ ...editData, date: e.target.value ? `${e.target.value}T${timePart}` : '' });
                          }}
                          disabled={isPending}
                          className="w-full min-w-0 font-mono text-sm"
                        />
                      </div>
                      <div className="space-y-2 min-w-0">
                        <Label>Hora</Label>
                        <Input
                          type="time"
                          value={(editData.date || '').split('T')[1]?.slice(0, 5) || '08:00'}
                          onChange={e => {
                            const datePart = (editData.date || '').split('T')[0] || new Date().toISOString().split('T')[0];
                            setEditData({ ...editData, date: `${datePart}T${e.target.value || '08:00'}` });
                          }}
                          disabled={isPending}
                          className="w-full min-w-0 font-mono text-sm"
                        />
                      </div>
                    </div>
                    <div className="space-y-2 min-w-0 w-full">
                      <Label>Tipo de Labor</Label>
                      <Input
                        value={editData.practiceType}
                        onChange={e => setEditData({ ...editData, practiceType: e.target.value })}
                        disabled={isPending}
                        placeholder="Ej. Desmalezado, Poda, Limpieza..."
                        className="w-full min-w-0"
                      />
                    </div>
                    <div className="space-y-2 min-w-0 w-full">
                      <Label>Lotes (separados por coma)</Label>
                      <Input
                        value={editData.batchIdsText}
                        onChange={e => setEditData({ ...editData, batchIdsText: e.target.value })}
                        disabled={isPending}
                        placeholder="Ej. L001, L002 (dejar vacío para General)"
                        className="w-full min-w-0"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 min-w-0 w-full">
                      <div className="space-y-2 min-w-0">
                        <Label>Horas Trabajadas</Label>
                        <Input
                          type="number"
                          step="0.5"
                          min="0"
                          value={editData.hoursWorked}
                          onChange={e => setEditData({ ...editData, hoursWorked: parseFloat(e.target.value) || 0 })}
                          disabled={isPending}
                          className="w-full min-w-0 font-mono tabular-nums"
                        />
                      </div>
                      <div className="space-y-2 min-w-0">
                        <Label>Tarifa por Hora ($/h)</Label>
                        <Input
                          type="number"
                          step="1"
                          min="0"
                          value={editData.costPerHour}
                          onChange={e => setEditData({ ...editData, costPerHour: parseFloat(e.target.value) || 0 })}
                          disabled={isPending}
                          className="w-full min-w-0 font-mono tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="space-y-2 min-w-0 w-full">
                      <Label>Notas</Label>
                      <Textarea
                        value={editData.notes}
                        onChange={e => setEditData({ ...editData, notes: e.target.value })}
                        disabled={isPending}
                        rows={2}
                        placeholder="Observaciones adicionales..."
                        className="w-full min-w-0 resize-none"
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
                        <div className="flex items-center justify-between">
                          <span>Tipo de Labor</span>
                          <Badge variant="secondary">{selectedLog.practiceType}</Badge>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Personal</span>
                          <span className="font-semibold flex items-center gap-1.5">
                            <HardHat className="h-4 w-4 text-muted-foreground" /> {selectedLog.personnelName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Lotes</span>
                          <div className="flex flex-wrap gap-1 justify-end max-w-[200px]">
                            {selectedLog.batchIds && selectedLog.batchIds.length > 0 ? (
                              selectedLog.batchIds.map(id => <Badge key={id} variant="outline">{id}</Badge>)
                            ) : (
                              <Badge variant="outline">General</Badge>
                            )}
                          </div>
                        </div>
                        <hr />
                        <div className="flex items-center justify-between">
                          <span>Horas Trabajadas</span>
                          <span className="font-medium font-mono tabular-nums">{selectedLog.hoursWorked.toLocaleString('es-AR')} hs</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Tarifa por Hora</span>
                          <span className="font-medium font-mono tabular-nums">${selectedLog.costPerHour.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} /h</span>
                        </div>
                        <hr />
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-primary">Pago Total</span>
                          <span className="font-bold text-lg text-primary font-mono tabular-nums">${selectedLog.payment.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
                        </div>
                        {selectedLog.notes && (
                          <>
                            <hr />
                            <div className="space-y-1">
                              <span className="text-xs text-muted-foreground">Notas</span>
                              <p className="text-sm font-medium">{selectedLog.notes}</p>
                            </div>
                          </>
                        )}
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
                      <Button onClick={() => setSelectedLog(null)} variant="secondary" className="w-full order-1 shadow-sm">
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
                          <AlertDialogTrigger asChild>
                            <Button variant="destructive" size="icon" disabled={isPending} className="h-10 w-10 shrink-0 shadow-sm" title="Eliminar registro">
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Eliminar</span>
                            </Button>
                          </AlertDialogTrigger>
                        </div>
                      )}

                      <Button
                        variant="outline"
                        onClick={handleGenerateReceipt}
                        disabled={isPdfPending || !canManage}
                        className="w-full order-3 text-xs sm:text-sm h-10 font-medium border-primary/30"
                      >
                        {isPdfPending ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin text-primary shrink-0" />
                            <span>Generando PDF...</span>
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

                  <AlertDialogContent className="max-w-[90vw] rounded-lg">
                    <AlertDialogHeader className="text-left">
                      <AlertDialogTitle>¿Confirmar eliminación?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Esta acción no se puede deshacer. Esto eliminará permanentemente el registro de la labor y el pago asociado.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Volver</AlertDialogCancel>
                      <AlertDialogAction onClick={() => handleDelete(selectedLog.id)}>Eliminar</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </DialogFooter>
              </AlertDialog>
            );
          })()}
        </DialogContent>
      </Dialog>
    </>
  );
}

export const CulturalPracticesHistory = React.memo(CulturalPracticesHistoryComponent);
