'use client';

import React, { useContext, useMemo, useTransition, useState, useRef, useEffect } from 'react';
import Image from 'next/image';

import { TraceabilityLabelCard } from '@/components/traceability-label-card';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar, Info, Trash2, FileDown, QrCode, Edit2, Banknote, Loader2, Search, X, RotateCcw } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { useToast } from '@/hooks/use-toast';
import type { CollectorPaymentLog } from '@/lib/types';
import { generateA4TraceabilitySheetPDF, generateA4SheetFromImageDataUrl, saveOrSharePdf } from '@/lib/pdf-generator';

interface jsPDFWithAutoTable extends jsPDF {
  autoTable: (options: any) => jsPDF;
  lastAutoTable: { finalY: number };
}

// Nueva función auxiliar para cargar el logo correctamente en cualquier dispositivo
const getBase64ImageFromUrl = async (url: string): Promise<string> => {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

function ProductionPaymentHistoryComponent() {
  const { loading, collectorPaymentLogs, deleteCollectorPaymentLog, harvests, currentUser, establishmentData } = useContext(AppDataContext);
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [isPdfPending, startPdfTransition] = useTransition();
  const isGeneratingRef = useRef(false);
  const [selectedLog, setSelectedLog] = useState<CollectorPaymentLog | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState<{
    kilograms: number;
    hours: number;
    ratePerKg: number;
    ratePerHour?: number;
    paymentType: 'kilo' | 'hour';
    batchNumber: string;
    date: string;
  }>({
    kilograms: 0,
    hours: 0,
    ratePerKg: 0,
    ratePerHour: 0,
    paymentType: 'kilo',
    batchNumber: '',
    date: ''
  });
  const [visibleCount, setVisibleCount] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCollector, setSelectedCollector] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [specificDate, setSpecificDate] = useState<string>('');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState<'all' | 'kilo' | 'hour'>('all');
  const [isLabelOpen, setIsLabelOpen] = useState(false);
  const logoRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const labelContainerRef = useRef<HTMLDivElement>(null);
  const scaleWrapperRef = useRef<HTMLDivElement>(null);
  const [labelScale, setLabelScale] = useState(1);
  const { editHarvest } = useContext(AppDataContext);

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

  useEffect(() => {
    const updateScale = () => {
      if (typeof window !== 'undefined') {
        const screenWidth = window.innerWidth;
        if (screenWidth < 550) {
          // Adjust for dialog padding/margins on small screens (approx 32-40px total)
          const availableWidth = screenWidth - 40;
          setLabelScale(Math.min(1, availableWidth / 500));
        } else {
          setLabelScale(1);
        }
      }
    };
    
    updateScale();
    // Re-check after dialog animation finishes
    const timeout = setTimeout(updateScale, 300);
    window.addEventListener('resize', updateScale);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('resize', updateScale);
    };
  }, [isLabelOpen]);

  if (!currentUser) return null;
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Encargado';

  const handleDelete = (logId: string) => {
    startTransition(async () => {
      await deleteCollectorPaymentLog(logId);
      toast({
        title: "Registro Eliminado",
        description: "El registro ha sido eliminado exitosamente.",
      });
      setSelectedLog(null);
    });
  }

  const handleEditSubmit = () => {
    if (!selectedLog) return;
    startTransition(async () => {
      await editHarvest(selectedLog.id, selectedLog.harvestId, editData);
      setIsEditing(false);
      setSelectedLog(null);
    });
  };

  const openEdit = () => {
      if (!selectedLog) return;
      const harvest = getHarvestForLog(selectedLog);
      const pType = selectedLog.paymentType || 'kilo';
      setEditData({
          kilograms: selectedLog.kilograms,
          hours: selectedLog.hours,
          ratePerKg: selectedLog.ratePerKg,
          ratePerHour: selectedLog.ratePerHour || (pType === 'hour' ? selectedLog.ratePerKg : 0),
          paymentType: pType,
          batchNumber: harvest?.batchNumber || '',
          date: formatDateForInput(selectedLog.date)
      });
      setIsEditing(true);
  };

  const sortedLogs = useMemo(() =>
    [...collectorPaymentLogs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [collectorPaymentLogs]
  );

  const getHarvestForLog = (log: CollectorPaymentLog) => harvests.find(h => h.id === log.harvestId);

  const uniqueCollectors = useMemo(() => {
    const set = new Set<string>();
    sortedLogs.forEach(log => {
      if (log.collectorName) set.add(log.collectorName);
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
      if (selectedCollector !== 'all' && log.collectorName !== selectedCollector) return false;
      const pType = log.paymentType || 'kilo';
      if (paymentTypeFilter !== 'all' && pType !== paymentTypeFilter) return false;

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
        const harvest = harvests.find(h => h.id === log.harvestId);
        const batchStr = (harvest?.batchNumber || '').toLowerCase();
        const nameStr = (log.collectorName || '').toLowerCase();
        if (!nameStr.includes(q) && !batchStr.includes(q)) return false;
      }

      return true;
    });
  }, [sortedLogs, harvests, searchQuery, selectedCollector, dateFilter, specificDate, paymentTypeFilter]);

  const filteredSummary = useMemo(() => {
    let totalKg = 0;
    let totalPayment = 0;
    for (const log of filteredLogs) {
      totalKg += Number(log.kilograms) || 0;
      totalPayment += Number(log.payment) || 0;
    }
    return { count: filteredLogs.length, totalKg, totalPayment };
  }, [filteredLogs]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedCollector !== 'all' || dateFilter !== 'all' || specificDate || paymentTypeFilter !== 'all'
  );

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCollector('all');
    setDateFilter('all');
    setSpecificDate('');
    setPaymentTypeFilter('all');
    setVisibleCount(10);
  };

  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });

  const handleGenerateReceipt = (e?: React.MouseEvent) => {
    if (e) { (e.currentTarget as HTMLElement)?.blur(); }
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;
    setTimeout(() => { isGeneratingRef.current = false; }, 3000);
    if (!selectedLog || !establishmentData) return;

    startPdfTransition(async () => {
      toast({ title: 'Generando Recibo', description: 'Por favor espere...' });
      try {
        const { jsPDF } = await import('jspdf');
        const autoTable = (await import('jspdf-autotable')).default;
        const doc = new jsPDF() as jsPDFWithAutoTable;
        
        // MODIFICACIÓN: Carga del logo mediante Base64 para evitar errores en móviles
        try {
          const logoBase64 = await getBase64ImageFromUrl('/logo.png');
          doc.addImage(logoBase64, 'PNG', 15, 12, 18, 18);
        } catch (error) {
          console.error("Error al cargar el logo para el PDF:", error);
        }

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100);
        doc.text('Establecimiento:', 40, 17);
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.setTextColor(0);
        doc.text(establishmentData.producer, 40, 24);
        
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(150);
        doc.text(`${establishmentData.location.locality}, ${establishmentData.location.province}`, 40, 30);

        doc.setFontSize(22);
        doc.setFont('helvetica', 'bold');
        // Usar un gris oscuro/medio para el título en lugar de negro puro
        doc.setTextColor(100); 
        doc.text('RECIBO DE PAGO', 105, 50, { align: 'center' });

        doc.setFontSize(11);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80);
        doc.text(`Fecha: ${new Date(selectedLog.date).toLocaleDateString('es-AR')}`, 195, 60, { align: 'right' });

        const bodyY = 80;
        doc.setFontSize(12);
        doc.text(`Por medio del presente, se deja constancia de que ${selectedLog.collectorName} ha recibido el pago por los servicios de cosecha detallados a continuación:`, 15, bodyY, { maxWidth: 180 });

        const isHourPayment = selectedLog.paymentType === 'hour';
        const tableBody = isHourPayment ? [
          ['Lote Cosechado', getHarvestForLog(selectedLog)?.batchNumber || 'N/A'],
          ['Modalidad de Pago', 'Por Hora Trabajada'],
          ['Horas Trabajadas', `${selectedLog.hours} hs`],
          ['Tarifa por Hora', `$${(selectedLog.ratePerHour || selectedLog.ratePerKg).toLocaleString('es-AR', { minimumFractionDigits: 2 })}/h`],
          ['Kilos Cosechados (Referencia)', `${selectedLog.kilograms.toLocaleString('es-AR')} kg`],
          ['Total Pagado', `$${selectedLog.payment.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`]
        ] : [
          ['Lote Cosechado', getHarvestForLog(selectedLog)?.batchNumber || 'N/A'],
          ['Modalidad de Pago', 'Por Kilo Cosechado'],
          ['Kilos Cosechados', `${selectedLog.kilograms.toLocaleString('es-AR')} kg`],
          ['Tarifa por Kg', `$${selectedLog.ratePerKg.toLocaleString('es-AR', { minimumFractionDigits: 2 })}/kg`],
          ['Horas Trabajadas (Referencia)', `${selectedLog.hours} hs`],
          ['Total Pagado', `$${selectedLog.payment.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`]
        ];

        autoTable(doc, {
          startY: bodyY + 25,
          body: tableBody,
          theme: 'grid',
          headStyles: { fillColor: [38, 70, 83] },
          styles: { fontSize: 12, cellPadding: 3 },
          columnStyles: { 0: { fontStyle: 'bold', fillColor: '#f8f9fa' } }
        });

        const finalY = (doc as any).lastAutoTable.finalY || 150;
        doc.text('Firma del Recolector: _________________________', 15, finalY + 30);
        doc.text(`Aclaración: ${selectedLog.collectorName}`, 15, finalY + 40);

        doc.setFontSize(9);
        doc.setTextColor(150);
        doc.text('Este es un comprobante no válido como factura.', 105, 280, { align: 'center' });

        const fileName = `Recibo_Pago_${selectedLog.collectorName.replace(/\s+/g, '_')}.pdf`;
        await saveOrSharePdf(doc, fileName, 'Recibo de Pago');
        toast({ title: '¡Recibo Listo!', description: 'El comprobante ha sido generado correctamente.' });

      } catch (error) {
        console.error("PDF error:", error);
        toast({ title: 'Error', description: 'No se pudo generar el PDF.', variant: 'destructive' });
      }
    });
  }

  const handleGenerateA4Sheet = async (e?: React.MouseEvent) => {
    if (e) { (e.currentTarget as HTMLElement)?.blur(); }
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;
    setTimeout(() => { isGeneratingRef.current = false; }, 3000);
    if (!selectedLog) return;
    setIsLabelOpen(true);
    setTimeout(() => {
      handlePrintLabel('a4');
    }, 200);
  };

  const handlePrintLabel = async (action: 'download' | 'share' | 'a4' = 'download') => {
    if (!labelRef.current) return;
    toast({ title: action === 'share' ? 'Preparando...' : 'Generando Etiqueta', description: 'Por favor espere...' });
    
    try {
        if (scaleWrapperRef.current) {
            scaleWrapperRef.current.style.transform = 'scale(1)';
        }
        // Wait for web fonts and unscaled layout recalculation before capturing
        if (typeof document !== 'undefined' && 'fonts' in document) {
            await (document as any).fonts.ready;
        }
        await new Promise(resolve => setTimeout(resolve, 60));

        const html2canvas = (await import('html2canvas')).default;
        const canvas = await html2canvas(labelRef.current, { 
            scale: 3,
            useCORS: true,
            backgroundColor: '#ffffff',
            onclone: (doc) => {
                const el = doc.getElementById('traceability-label');
                if (el) {
                    el.style.transform = 'none';
                }
            }
        });
        
        if (scaleWrapperRef.current) {
            scaleWrapperRef.current.style.transform = `scale(${labelScale})`;
        }
        
        const dataUrl = canvas.toDataURL('image/png');
        
        if (action === 'a4') {
            const batchNum = selectedLog ? getHarvestForLog(selectedLog)?.batchNumber || 'N/A' : 'N/A';
            generateA4SheetFromImageDataUrl(dataUrl, batchNum);
            toast({ title: 'Éxito', description: 'Planilla A4 de 8 etiquetas descargada correctamente.' });
            return;
        }
        
        if (action === 'share') {
            try {
                const res = await fetch(dataUrl);
                const blob = await res.blob();
                const file = new File([blob], `etiqueta_${selectedLog?.collectorName || 'trazabilidad'}.png`, { type: 'image/png' });
                
                if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        files: [file],
                        title: 'Etiqueta de Trazabilidad',
                    });
                    toast({ title: 'Éxito', description: 'Etiqueta compartida correctamente.' });
                } else {
                    toast({ title: 'Aviso', description: 'Tu dispositivo no soporta compartir directamente, se descargará en su lugar.' });
                    action = 'download'; // Fallback to download
                }
            } catch (e) {
                console.error("Share failed", e);
                // If user cancels share, it throws an AbortError, we shouldn't necessarily download.
                return;
            }
        }

        if (action === 'download') {
            const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            
            if (isIOS) {
                // iOS heavily restricts programmatic downloads via a-tags for data URIs.
                // The most reliable fallback is to open it in a new tab or prompt the user.
                const newWindow = window.open();
                if (newWindow) {
                    newWindow.document.write(`
                        <html>
                            <head><title>Etiqueta AgroVista</title></head>
                            <body style="margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;background-color:#f3f4f6;font-family:sans-serif;">
                                <p style="padding:20px;text-align:center;color:#4b5563;">Mantén presionada la imagen para guardarla en Fotos.</p>
                                <img src="${dataUrl}" style="max-width:90%;border-radius:8px;box-shadow:0 4px 6px rgba(0,0,0,0.1);" />
                            </body>
                        </html>
                    `);
                    toast({ title: 'Éxito', description: 'Mantén presionada la imagen en la nueva pestaña para guardarla.' });
                } else {
                     toast({ title: 'Aviso', description: 'Tu navegador bloqueó la ventana emergente. Intenta usar el botón Compartir y selecciona "Guardar Imagen".' });
                }
            } else {
                const link = document.createElement('a');
                link.download = `etiqueta_${selectedLog?.collectorName || 'trazabilidad'}.png`;
                link.href = dataUrl;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                toast({ title: 'Éxito', description: 'Etiqueta descargada correctamente.' });
            }
        }
    } catch (e) {
        console.error("Label generation failed", e);
        toast({ title: 'Error', description: 'No se pudo generar la etiqueta.', variant: 'destructive' });
    }
  }

  return (
    <>
      <div style={{ position: 'fixed', opacity: 0, zIndex: -100 }} aria-hidden="true">
        <div ref={logoRef} style={{ width: '96px', height: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img src="/logo.png" alt="Logo" style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto' }} />
        </div>
      </div>

      <Card className="w-full shadow-xs border-stone-200/90 dark:border-stone-800 bg-white dark:bg-card">
        <CardHeader className="px-4 sm:px-5 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight flex items-center gap-2">
                <Banknote className="w-5 h-5 text-[#0D2618] dark:text-primary shrink-0" />
                <span className="truncate">Historial de Producción y Pagos</span>
              </CardTitle>
              <CardDescription className="text-sm">
                Haga clic en un registro para ver detalles, editar o generar recibo.
              </CardDescription>
            </div>
            <span className="shrink-0 text-[11px] font-mono tabular-nums font-semibold px-2 py-0.5 rounded-md bg-[#FAF9F6] dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-stone-600 dark:text-stone-400">
              {filteredLogs.length} reg.
            </span>
          </div>

          {/* Buscador + Selector de Recolector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative min-w-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(10);
                }}
                placeholder="Buscar recolector o lote..."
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
              value={selectedCollector}
              onValueChange={(val) => {
                setSelectedCollector(val);
                setVisibleCount(10);
              }}
            >
              <SelectTrigger className="h-9 text-xs sm:text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800">
                <SelectValue placeholder="Todos los recolectores" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los recolectores ({uniqueCollectors.length})</SelectItem>
                {uniqueCollectors.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filtros de Período, Fecha puntual y Modalidad */}
          <div className="flex flex-col gap-2">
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

              <div className="grid grid-cols-3 p-0.5 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 h-9 sm:w-44 shrink-0">
                {([
                  { key: 'all', label: 'Modal.' },
                  { key: 'kilo', label: 'Kg' },
                  { key: 'hour', label: 'Hora' },
                ] as const).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setPaymentTypeFilter(opt.key);
                      setVisibleCount(10);
                    }}
                    className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                      paymentTypeFilter === opt.key
                        ? 'bg-[#0D2618] text-white shadow-2xs dark:bg-primary'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex-1 min-w-0">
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
              {specificDate && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSpecificDate('');
                    setVisibleCount(10);
                  }}
                  className="h-9 px-2.5 text-xs text-stone-500 hover:text-[#0D2618] shrink-0"
                >
                  <X className="h-3.5 w-3.5 mr-1" />
                  Quitar fecha
                </Button>
              )}
            </div>
          </div>

          {/* Tira de Totales Filtrados */}
          {!loading && filteredLogs.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-stone-700 dark:text-stone-300">
                <span>
                  <span className="font-sans text-[11px] text-stone-500 mr-1">Cosechado:</span>
                  <strong className="text-[#0D2618] dark:text-stone-100">
                    {filteredSummary.totalKg.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg
                  </strong>
                </span>
                <span className="text-stone-300 dark:text-stone-700">•</span>
                <span>
                  <span className="font-sans text-[11px] text-stone-500 mr-1">Total Pagos:</span>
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
                <Banknote className="h-6 w-6 mb-2 opacity-40" />
                <p className="text-sm font-medium">
                  {hasActiveFilters ? 'Sin resultados para los filtros aplicados.' : 'No hay registros de producción y pagos.'}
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
                  const batchLabel = getHarvestForLog(log)?.batchNumber || 'Sin lote';
                  const isHour = log.paymentType === 'hour';
                  return (
                    <div
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="shrink-0 w-full max-w-full overflow-hidden bg-[#FAF9F6] dark:bg-stone-900/50 border border-stone-200/80 dark:border-stone-800 rounded-xl px-3 py-2.5 cursor-pointer hover:border-[#0D2618]/35 hover:bg-stone-50 dark:hover:bg-stone-900 transition-colors"
                    >
                      <div className="flex items-start gap-2.5 w-full min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#0D2618]/5 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 flex items-center justify-center shrink-0 mt-0.5 text-[#0D2618] dark:text-emerald-400">
                          <Banknote className="h-4 w-4" />
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          {/* Línea 1: Recolector + Monto */}
                          <div className="flex items-baseline justify-between gap-2 min-w-0">
                            <p className="font-semibold text-sm text-[#0D2618] dark:text-stone-100 leading-snug truncate min-w-0">
                              {log.collectorName}
                            </p>
                            <span className="shrink-0 font-mono tabular-nums font-bold text-sm text-[#0D2618] dark:text-emerald-400">
                              ${log.payment.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                            </span>
                          </div>

                          {/* Línea 2: Lote + Modalidad + Kg + Fecha */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white dark:bg-stone-950 border border-stone-200/90 dark:border-stone-800 text-[10px] font-mono font-semibold text-stone-700 dark:text-stone-300 truncate max-w-[110px]">
                                {batchLabel}
                              </span>
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-stone-200/60 dark:bg-stone-800 text-[10px] font-medium text-stone-600 dark:text-stone-400 shrink-0">
                                {isHour ? 'Por Hora' : 'Por Kilo'}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-stone-500 dark:text-stone-400 shrink-0">
                                {log.kilograms.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg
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
                    className="w-full mt-1 h-9 text-xs font-semibold border-stone-200/90 bg-[#FAF9F6] hover:bg-stone-100 text-[#0D2618] dark:bg-stone-900 dark:text-stone-200"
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

      <Dialog open={!!selectedLog} onOpenChange={(isOpen) => {
          if (!isOpen) {
              setSelectedLog(null);
              setIsEditing(false);
              if (typeof document !== 'undefined') {
                setTimeout(() => {
                  document.body.style.pointerEvents = '';
                }, 50);
              }
          }
      }}>
        <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-xl rounded-lg overflow-hidden p-4 sm:p-6">
          {selectedLog && (
            <>
              <DialogHeader className="text-left pr-8">
                <DialogTitle className="flex items-center gap-2 text-left">
                  <Info className="h-5 w-5 text-primary shrink-0" /> Detalles del Registro
                </DialogTitle>
                <DialogDescription className="text-left">Información detallada del pago.</DialogDescription>
              </DialogHeader>

              {isEditing ? (
                  <div className="flex flex-col gap-4 py-3 px-0.5 max-h-[60vh] overflow-y-auto overflow-x-hidden min-w-0 w-full">
                    <div className="space-y-2 min-w-0 w-full">
                        <Label>Modalidad de Pago</Label>
                        <div className="flex gap-2 w-full min-w-0">
                          <Button 
                            type="button" 
                            size="sm" 
                            variant={editData.paymentType === 'kilo' ? 'default' : 'outline'}
                            onClick={() => setEditData({...editData, paymentType: 'kilo'})}
                            className="flex-1 text-xs"
                          >
                            Por Kilo ($/kg)
                          </Button>
                          <Button 
                            type="button" 
                            size="sm" 
                            variant={editData.paymentType === 'hour' ? 'default' : 'outline'}
                            onClick={() => setEditData({...editData, paymentType: 'hour'})}
                            className="flex-1 text-xs"
                          >
                            Por Hora ($/h)
                          </Button>
                        </div>
                    </div>
                    <div className="space-y-2 min-w-0 w-full overflow-hidden">
                        <Label>Fecha y Hora de Cosecha</Label>
                        <Input
                          type="datetime-local"
                          value={editData.date}
                          onChange={e => setEditData({...editData, date: e.target.value})}
                          disabled={isPending}
                          className="w-full max-w-full min-w-0 block appearance-none text-left"
                        />
                    </div>
                    <div className="space-y-2 min-w-0 w-full">
                        <Label>Lote</Label>
                        <Input value={editData.batchNumber} onChange={e => setEditData({...editData, batchNumber: e.target.value})} disabled={isPending} className="w-full min-w-0" />
                    </div>
                    <div className="space-y-2 min-w-0 w-full">
                        <Label>Kilos Cosechados</Label>
                        <Input type="number" step="0.1" value={editData.kilograms} onChange={e => setEditData({...editData, kilograms: parseFloat(e.target.value) || 0})} disabled={isPending} className="w-full min-w-0" />
                    </div>
                    <div className="space-y-2 min-w-0 w-full">
                        <Label>Horas Trabajadas</Label>
                        <Input type="number" step="0.5" value={editData.hours} onChange={e => setEditData({...editData, hours: parseFloat(e.target.value) || 0})} disabled={isPending} className="w-full min-w-0" />
                    </div>
                    <div className="space-y-2 min-w-0 w-full">
                        <Label>{editData.paymentType === 'hour' ? 'Tarifa por Hora ($/h)' : 'Tarifa por Kg ($/kg)'}</Label>
                        <Input 
                          type="number" 
                          step={editData.paymentType === 'hour' ? '1' : '0.01'} 
                          value={editData.paymentType === 'hour' ? (editData.ratePerHour || editData.ratePerKg) : editData.ratePerKg} 
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            if (editData.paymentType === 'hour') {
                              setEditData({...editData, ratePerHour: val, ratePerKg: val});
                            } else {
                              setEditData({...editData, ratePerKg: val});
                            }
                          }} 
                          disabled={isPending}
                          className="w-full min-w-0"
                        />
                    </div>
                  </div>
              ) : (
                  <div className="flex flex-col gap-4 py-2 max-h-[60vh] overflow-y-auto overflow-x-hidden min-w-0 w-full px-0.5">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{new Date(selectedLog.date).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}</span>
                    </div>
                    <Card className="shadow-none border-muted">
                      <CardContent className="p-4 space-y-3 text-sm">
                        <div className="flex justify-between items-center">
                          <span>Modalidad</span>
                          <Badge variant="outline" className="text-xs font-semibold">
                            {selectedLog.paymentType === 'hour' ? 'Pago por Hora' : 'Pago por Kilo'}
                          </Badge>
                        </div>
                        <div className="flex justify-between"><span>Lote</span><Badge variant="secondary">{getHarvestForLog(selectedLog)?.batchNumber || 'N/A'}</Badge></div>
                        <div className="flex justify-between"><span>Recolector</span><span className="font-semibold">{selectedLog.collectorName}</span></div>
                        <hr />
                        <div className="flex justify-between">
                          <span>Kilos Cosechados</span>
                          <span className="font-medium">{selectedLog.kilograms.toLocaleString()} kg</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Horas Trabajadas</span>
                          <span className="font-medium">{selectedLog.hours} hs</span>
                        </div>
                        <div className="flex justify-between">
                          <span>{selectedLog.paymentType === 'hour' ? 'Tarifa por Hora' : 'Tarifa por Kg'}</span>
                          <span className="font-medium">
                            ${(selectedLog.paymentType === 'hour' ? (selectedLog.ratePerHour || selectedLog.ratePerKg) : selectedLog.ratePerKg).toLocaleString('es-AR')}
                            {selectedLog.paymentType === 'hour' ? ' /h' : ' /kg'}
                          </span>
                        </div>
                        <hr />
                        <div className="flex justify-between items-center">
                          <span className="font-medium text-primary">Pago Total</span>
                          <span className="font-bold text-lg text-primary">${selectedLog.payment.toLocaleString('es-AR')}</span>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
              )}

              {/* MODIFICACIÓN: Footer adaptativo para móviles */}
              <DialogFooter className="flex flex-col gap-3 w-full sm:flex-col pt-4">
                {isEditing ? (
                    <>
                        <Button onClick={handleEditSubmit} disabled={isPending} className="w-full order-1 shadow-sm">
                            {isPending ? 'Guardando...' : 'Guardar Cambios'}
                        </Button>
                        <Button onClick={() => setIsEditing(false)} variant="secondary" className="w-full order-2 shadow-sm" disabled={isPending}>
                            Cancelar
                        </Button>
                    </>
                ) : (
                    <>
                        <Button onClick={() => {
                          setSelectedLog(null);
                          if (typeof document !== 'undefined') {
                            setTimeout(() => {
                              document.body.style.pointerEvents = '';
                            }, 50);
                          }
                        }} variant="secondary" className="w-full order-1 shadow-sm">
                        Cerrar
                        </Button>

                        {canManage && (
                            <div className="grid grid-cols-2 gap-2 w-full order-2">
                                <Button variant="outline" onClick={openEdit} className="w-full shadow-sm text-[11px] h-10 px-1 sm:text-sm">
                                    <Edit2 className="h-4 w-4 mr-1" /> Editar
                                </Button>
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                    <Button variant="destructive" className="w-full shadow-sm text-[11px] h-10 px-1 sm:text-sm" disabled={isPending}>
                                        <Trash2 className="h-4 w-4 mr-1" /> Eliminar
                                    </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="max-w-[90vw] rounded-lg">
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>¿Confirmar eliminación?</AlertDialogTitle>
                                        <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Volver</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => handleDelete(selectedLog.id)}>Eliminar</AlertDialogAction>
                                    </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </div>
                        )}

                        <div className="grid grid-cols-3 gap-1.5 w-full order-3">
                        <Button 
                            variant="outline" 
                            onClick={handleGenerateReceipt} 
                            disabled={isPdfPending || !canManage}
                            className="w-full text-[10px] sm:text-xs h-10 px-1 font-medium border-primary/30"
                        >
                            {isPdfPending ? (
                                <>
                                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin text-primary shrink-0" />
                                    <span className="animate-pulse">Generando PDF...</span>
                                </>
                            ) : (
                                <>
                                    <FileDown className="h-3.5 w-3.5 mr-1 shrink-0" />
                                    <span>Recibo PDF</span>
                                </>
                            )}
                        </Button>
                        <Button 
                            variant="outline" 
                            onClick={() => setIsLabelOpen(true)} 
                            disabled={!canManage}
                            className="w-full text-[10px] sm:text-xs h-10 px-1 font-medium"
                        >
                            <QrCode className="h-3.5 w-3.5 mr-1 shrink-0" />
                            Etiqueta
                        </Button>
                        <Button 
                            variant="outline" 
                            onClick={handleGenerateA4Sheet} 
                            disabled={!canManage}
                            className="w-full text-[10px] sm:text-xs h-10 px-1 font-medium bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                        >
                            <QrCode className="h-3.5 w-3.5 mr-1 shrink-0 text-emerald-600" />
                            Planilla A4 (8x)
                        </Button>
                        </div>
                    </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isLabelOpen} onOpenChange={setIsLabelOpen}>
        <DialogContent className="max-w-[100vw] sm:max-w-[550px] p-2 sm:p-6">
          <DialogHeader>
            <DialogTitle>Etiqueta de Trazabilidad</DialogTitle>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-4">
              <div ref={labelContainerRef} className="w-full relative overflow-hidden transition-all duration-200" style={{ height: `${340 * labelScale}px` }}>
                <div ref={scaleWrapperRef} className="absolute top-0 left-1/2 -ml-[250px]" style={{ transform: `scale(${labelScale})`, transformOrigin: 'top center', width: '500px', height: '340px' }}>
                  <TraceabilityLabelCard
                    ref={labelRef}
                    establishmentName={establishmentData?.producer}
                    locality={establishmentData?.location?.locality}
                    batchNumber={getHarvestForLog(selectedLog)?.batchNumber}
                    date={selectedLog.date}
                    traceabilityId={selectedLog.traceabilityId || ''}
                    qrValue={`${window.location.origin}/trace/${selectedLog.traceabilityId}`}
                  />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 w-full">
                {typeof navigator !== 'undefined' && !!navigator.share && (
                  <Button onClick={() => handlePrintLabel('share')} variant="outline" className="flex-1 border-[#0F2A14] text-[#0F2A14] hover:bg-[#0F2A14] hover:text-white transition-colors text-xs">
                    Compartir (PNG)
                  </Button>
                )}
                <Button onClick={() => handlePrintLabel('download')} variant="outline" className="flex-1 border-stone-300 text-stone-800 hover:bg-stone-100 text-xs">
                  Descargar (PNG)
                </Button>
                <Button onClick={() => handlePrintLabel('a4')} className="flex-1 bg-[#0F2A14] hover:bg-[#193d20] text-white text-xs font-semibold">
                  <QrCode className="h-4 w-4 mr-1" />
                  Planilla A4 (8x)
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

export const ProductionPaymentHistory = React.memo(ProductionPaymentHistoryComponent);
