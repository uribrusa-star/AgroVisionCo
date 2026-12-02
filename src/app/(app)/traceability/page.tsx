'use client';

import React, { useContext, useMemo, useState, useTransition } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { 
  Search, 
  FileText, 
  Download, 
  History, 
  Leaf, 
  Sprout, 
  Activity, 
  Calendar,
  Filter,
  ArrowRight,
  ShieldCheck,
  Award,
  Loader2,
  Bug,
  SprayCan,
  Droplets,
  Wrench,
  X,
  Image as ImageIcon
} from 'lucide-react';

import { PageHeader } from '@/components/page-header';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { generateTraceabilityPDF, generateMonthlyProductionPDF } from '@/lib/pdf-generator';
import { summarizeTraceabilityData } from '@/ai/flows/summarize-traceability-data';
import { cn, getBatchVarietyLabel } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { getBatchPhiStatus } from '@/lib/phi-utils';
import { getSanitaryStatus } from '@/lib/types';
import { ImageLightbox, type LightboxImageItem } from '@/components/ui/image-lightbox';

type TimelineCategory =
  | 'all'
  | 'Sanidad'
  | 'Fumigación'
  | 'Fertilización'
  | 'Fenología'
  | 'Cosecha'
  | 'Riego'
  | 'Otros';

const TIMELINE_FILTERS: { id: TimelineCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'Sanidad', label: 'Sanidad' },
  { id: 'Fumigación', label: 'Fumigación' },
  { id: 'Fertilización', label: 'Fertilización' },
  { id: 'Fenología', label: 'Fenología' },
  { id: 'Cosecha', label: 'Cosecha' },
  { id: 'Riego', label: 'Riego' },
  { id: 'Otros', label: 'Otros' },
];

export default function TraceabilityPage() {
  const { 
    batches, 
    harvests, 
    agronomistLogs, 
    phenologyLogs, 
    establishmentData,
    loading 
  } = useContext(AppDataContext);
  const { toast } = useToast();

  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>(format(new Date(), 'yyyy-MM'));
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lightboxState, setLightboxState] = useState<{ images: LightboxImageItem[]; index: number } | null>(null);

  const selectedBatch = useMemo(() => 
    batches.find(b => b.id === selectedBatchId), 
    [batches, selectedBatchId]
  );

  const timelineEvents = useMemo(() => {
    if (!selectedBatchId) return [];

    const batchHarvests = harvests.filter(h => h.batchNumber === selectedBatchId || h.batchNumber.split(',').map(s => s.trim()).includes(selectedBatchId));
    const batchAgLogs = agronomistLogs.filter(l => 
      (l.batchIds && l.batchIds.includes(selectedBatchId)) || ((l as any).batchId === selectedBatchId)
    );
    const batchPhenology = phenologyLogs.filter(p => 
      (p.batchIds && p.batchIds.includes(selectedBatchId)) || ((p as any).batchId === selectedBatchId)
    );

    const getAgMeta = (logType: string) => {
      switch (logType) {
        case 'Sanidad':
          return { category: 'Sanidad' as TimelineCategory, icon: Bug, color: 'text-red-600', bgColor: 'bg-red-50', badgeClass: 'bg-red-50 text-red-700 border-red-200' };
        case 'Fumigación':
          return { category: 'Fumigación' as TimelineCategory, icon: SprayCan, color: 'text-purple-600', bgColor: 'bg-purple-50', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200' };
        case 'Fertilización':
          return { category: 'Fertilización' as TimelineCategory, icon: Leaf, color: 'text-emerald-700', bgColor: 'bg-emerald-50', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
        case 'Riego':
          return { category: 'Riego' as TimelineCategory, icon: Droplets, color: 'text-sky-600', bgColor: 'bg-sky-50', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' };
        default:
          return { category: 'Otros' as TimelineCategory, icon: Wrench, color: 'text-slate-600', bgColor: 'bg-slate-100', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' };
      }
    };

    const events = [
      ...batchPhenology.map(p => ({
        id: p.id,
        date: new Date(p.date),
        category: 'Fenología' as TimelineCategory,
        badgeLabel: 'Fenología',
        badgeClass: 'bg-lime-50 text-lime-800 border-lime-200',
        title: p.developmentState,
        description: p.notes,
        supplies: [] as { name: string; quantity: number }[],
        sanitaryStatus: null as 'active' | 'monitoring' | 'resolved' | null,
        images: (p.images || []).map(img => img.url).filter(Boolean),
        icon: Sprout,
        color: 'text-lime-700',
        bgColor: 'bg-lime-50',
      })),
      ...batchAgLogs.map(l => {
        const meta = getAgMeta(l.type);
        const suppliesList = l.supplies || [];
        const suppliesText = suppliesList.length > 0 ? suppliesList.map(s => s.name).join(', ') : '';
        const titleDetail = l.product || suppliesText;
        return {
          id: l.id,
          date: new Date(l.date),
          category: meta.category,
          badgeLabel: l.type,
          badgeClass: meta.badgeClass,
          title: titleDetail ? `${l.type}: ${titleDetail}` : l.type,
          description: l.notes,
          supplies: suppliesList,
          sanitaryStatus: l.type === 'Sanidad' ? getSanitaryStatus(l) : null,
          images: (l.images || []).map(img => img.url).filter(Boolean),
          icon: meta.icon,
          color: meta.color,
          bgColor: meta.bgColor,
        };
      }),
      ...batchHarvests.map(h => ({
        id: h.id,
        date: new Date(h.date),
        category: 'Cosecha' as TimelineCategory,
        badgeLabel: 'Cosecha',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        title: `Cosecha: ${Number(h.kilograms).toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`,
        description: `ID de Trazabilidad: ${h.traceabilityId}`,
        supplies: [] as { name: string; quantity: number }[],
        sanitaryStatus: null as 'active' | 'monitoring' | 'resolved' | null,
        images: [] as string[],
        icon: Activity,
        color: 'text-amber-600',
        bgColor: 'bg-amber-50',
      }))
    ];

    return events.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [selectedBatchId, harvests, agronomistLogs, phenologyLogs]);

  const categoryCounts = useMemo(() => {
    const counts: Record<TimelineCategory, number> = {
      all: timelineEvents.length,
      Sanidad: 0,
      Fumigación: 0,
      Fertilización: 0,
      Fenología: 0,
      Cosecha: 0,
      Riego: 0,
      Otros: 0,
    };
    timelineEvents.forEach((ev) => {
      counts[ev.category] = (counts[ev.category] || 0) + 1;
    });
    return counts;
  }, [timelineEvents]);

  const filteredTimelineEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return timelineEvents.filter((ev) => {
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
      if (!q) return true;
      const haystack = [
        ev.title,
        ev.badgeLabel,
        ev.description || '',
        ...ev.supplies.map((s) => s.name),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [timelineEvents, categoryFilter, searchQuery]);

  const [isExportPending, startExportTransition] = useTransition();
  const isGeneratingRef = React.useRef(false);

  const handleExportTraceability = (e?: React.MouseEvent) => {
    if (e) { (e.currentTarget as HTMLElement)?.blur(); }
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;
    setTimeout(() => { isGeneratingRef.current = false; }, 3000);
    if (!selectedBatch) return;
    
    startExportTransition(async () => {
      toast({
        title: 'Generando Reporte y Síntesis IA...',
        description: 'Por favor espere, estamos analizando la cronología de eventos...',
      });

    try {
      let logoPngDataUri = '';
      try {
        const response = await fetch('/logo.png');
        const blob = await response.blob();
        logoPngDataUri = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      } catch (e) {
        console.error("Error loading logo:", e);
      }

      const batchHarvests = harvests.filter(h => h.batchNumber === selectedBatchId || h.batchNumber.split(',').map(s => s.trim()).includes(selectedBatchId));
      const batchAgLogs = agronomistLogs.filter(l => 
        (l.batchIds && l.batchIds.includes(selectedBatchId)) || (l.batchId === selectedBatchId)
      );
      const batchPhenology = phenologyLogs.filter(p => 
        (p.batchIds && p.batchIds.includes(selectedBatchId)) || (p.batchId === selectedBatchId)
      );

      // Generate AI summary
      let aiSummary = '';
      try {
        const eventsDataStr = JSON.stringify(timelineEvents.map(e => ({
          fecha: format(e.date, 'dd/MM/yyyy'),
          tipo: e.title,
          notas: e.description || '-'
        })));
        
        aiSummary = await summarizeTraceabilityData({
          batchName: selectedBatch.id,
          establishmentName: establishmentData?.producer || 'AgroVista',
          eventsData: eventsDataStr
        });
      } catch (error) {
        console.error("Error generating AI summary:", error);
      }

      generateTraceabilityPDF(selectedBatch, batchHarvests, batchAgLogs, batchPhenology, establishmentData, logoPngDataUri, aiSummary);
      
      toast({
        title: 'Reporte Generado',
        description: 'El PDF de trazabilidad se ha descargado correctamente.',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'No se pudo generar el reporte PDF.',
        variant: 'destructive',
      });
    }
    });
  };

  const handleExportMonthly = async (e?: React.MouseEvent) => {
    if (e) { (e.currentTarget as HTMLElement)?.blur(); }
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;
    setTimeout(() => { isGeneratingRef.current = false; }, 3000);
    toast({
      title: 'Exportando Mes',
      description: 'Generando reporte de producción mensual...',
    });

    try {
      let logoPngDataUri = '';
      try {
        const response = await fetch('/logo.png');
        const blob = await response.blob();
        logoPngDataUri = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      } catch (e) {
        console.error("Error loading logo:", e);
      }

      const [year, month] = selectedMonth.split('-').map(Number);
      const date = new Date(year, month - 1);
      const monthlyHarvests = harvests.filter(h => {
          const hDate = new Date(h.date);
          return hDate.getFullYear() === year && hDate.getMonth() === month - 1;
      });

      generateMonthlyProductionPDF(monthlyHarvests, date, establishmentData, logoPngDataUri);

      toast({
        title: 'Mes Exportado',
        description: 'El reporte de producción mensual está listo.',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'No se pudo exportar el reporte mensual.',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trazabilidad y Reportes"
        description="Historial completo del cultivo y exportación de datos oficiales."
        className="mb-0 pb-0"
      >
        <div className="flex items-center gap-2 flex-wrap">
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="w-[180px]">
                    <Calendar className="mr-2 h-4 w-4" />
                    <SelectValue placeholder="Seleccionar Mes" />
                </SelectTrigger>
                <SelectContent>
                    {/* Generar últimos 6 meses */}
                    {Array.from({ length: 6 }).map((_, i) => {
                        const d = new Date();
                        d.setMonth(d.getMonth() - i);
                        const val = format(d, 'yyyy-MM');
                        return (
                            <SelectItem key={val} value={val}>
                                {format(d, 'MMMM yyyy', { locale: es }).charAt(0).toUpperCase() + format(d, 'MMMM yyyy', { locale: es }).slice(1)}
                            </SelectItem>
                        );
                    })}
                </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={handleExportMonthly}>
                <Download className="mr-2 h-4 w-4" /> Exportar Mes
            </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Batch Selector and Info */}
        <div className="lg:col-span-1 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Filter className="h-5 w-5 text-primary" />
                Seleccionar Lote
              </CardTitle>
              <CardDescription>Visualiza la trazabilidad por sector.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select value={selectedBatchId} onValueChange={setSelectedBatchId}>
                <SelectTrigger>
                  <SelectValue placeholder="Elige un lote..." />
                </SelectTrigger>
                <SelectContent>
                  {batches.map(b => {
                    const variety = getBatchVarietyLabel(b, establishmentData);
                    return (
                      <SelectItem key={b.id} value={b.id}>
                        Lote {b.id}{variety ? ` (${variety})` : ''}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>

              {selectedBatch && (
                <div className="pt-4 space-y-4">
                  <Separator />
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-muted-foreground">Variedades</p>
                    <div className="flex flex-wrap gap-2">
                      {selectedBatch.varieties?.map((v, i) => (
                        <Badge key={i} variant="secondary">{v.name} ({v.plantCount})</Badge>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="font-medium text-muted-foreground">Estado</p>
                      <p className={cn("capitalize font-bold", selectedBatch.status === 'completed' ? 'text-emerald-600' : 'text-blue-600')}>
                        {selectedBatch.status === 'completed' ? 'Finalizado' : 'Activo'}
                      </p>
                    </div>
                    <div>
                      <p className="font-medium text-muted-foreground">Inicio</p>
                      <p>{format(new Date(selectedBatch.preloadedDate), 'dd MMM yyyy', { locale: es })}</p>
                    </div>
                  </div>

                  {(() => {
                    const phiStatus = getBatchPhiStatus(selectedBatch.id, agronomistLogs);
                    const isBpaCertified = !phiStatus.isBlocked;
                    return (
                      <div className={cn(
                        "p-3 rounded-lg border flex items-center justify-between gap-2 transition-colors",
                        isBpaCertified 
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800" 
                          : "bg-amber-50 border-amber-200 text-amber-800"
                      )}>
                        <div className="flex items-center gap-2">
                          <ShieldCheck className={cn("h-5 w-5 flex-shrink-0", isBpaCertified ? "text-emerald-600" : "text-amber-600")} />
                          <div>
                            <p className="font-bold text-xs">
                              {isBpaCertified ? "🟢 Sello BPA Cumplido / Certificado" : "🟡 BPA En Revisión (Carencia Activa)"}
                            </p>
                            <p className="text-[11px] opacity-80">
                              {isBpaCertified 
                                ? "Libre de residuos químicos y apto para cosecha." 
                                : `En carencia hasta ${phiStatus.releaseDateFormatted || ''}.`}
                            </p>
                          </div>
                        </div>
                        <Award className={cn("h-6 w-6 flex-shrink-0", isBpaCertified ? "text-amber-500" : "text-gray-300")} />
                      </div>
                    );
                  })()}

                  <Button 
                    className="w-full bg-[#2d4a22] hover:bg-[#1a2d13] text-white font-bold transition-all shadow-md" 
                    onClick={handleExportTraceability}
                    disabled={isExportPending}
                  >
                    {isExportPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-400" />
                        <span className="animate-pulse">Generando PDF Lote {selectedBatch.id}...</span>
                      </>
                    ) : (
                      <>
                        <FileText className="mr-2 h-4 w-4" /> 
                        <span>Generar PDF Lote {selectedBatch.id}</span>
                      </>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-emerald-50 to-green-100/60 border-emerald-300/50 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5 text-emerald-900 font-bold">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Sello Oficial Buenas Prácticas (BPA)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-emerald-800 leading-relaxed">
                El sistema valida matemáticamente el cumplimiento del período de carencia (PHI) y monitorea el manejo sanitario y fenológico de cada lote para emitir el Sello de Calidad al comprador.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Timeline */}
        <div className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader className="border-b pb-4 space-y-3">
              <div className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <History className="h-5 w-5 text-primary" />
                    Cronología del Cultivo
                  </CardTitle>
                  <CardDescription>Filtrá por tipo de evento o buscá enfermedades, insumos y aplicaciones.</CardDescription>
                </div>
                {selectedBatchId && (
                  <Badge variant="outline" className="bg-primary/5 font-mono tabular-nums shrink-0">
                    {filteredTimelineEvents.length === timelineEvents.length
                      ? `${timelineEvents.length} Eventos`
                      : `${filteredTimelineEvents.length} de ${timelineEvents.length}`}
                  </Badge>
                )}
              </div>

              {selectedBatchId && (
                <div className="space-y-2.5 pt-1">
                  {/* Buscador por texto */}
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar enfermedad, plaga, insumo, fertilización o nota..."
                      className="pl-9 pr-9 h-9 text-xs sm:text-sm bg-background"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        aria-label="Limpiar búsqueda"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Chips de filtro rápido por tipo */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {TIMELINE_FILTERS.filter((f) => f.id === 'all' || categoryCounts[f.id] > 0).map((f) => {
                      const isActive = categoryFilter === f.id;
                      const count = categoryCounts[f.id];
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setCategoryFilter(f.id)}
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all',
                            isActive
                              ? 'bg-[#0D2618] text-white border-[#0D2618] shadow-2xs'
                              : 'bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                          )}
                        >
                          <span>{f.label}</span>
                          <span
                            className={cn(
                              'text-[10px] font-mono tabular-nums px-1.5 py-0 rounded-full',
                              isActive ? 'bg-white/20 text-white' : 'bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                            )}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}

                    {(categoryFilter !== 'all' || searchQuery.trim() !== '') && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter('all');
                          setSearchQuery('');
                        }}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline underline-offset-2 ml-1"
                      >
                        Limpiar filtros
                      </button>
                    )}
                  </div>
                </div>
              )}
            </CardHeader>
            <CardContent className="pt-6">
              {!selectedBatchId ? (
                <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
                  <div className="bg-muted p-4 rounded-full">
                    <Search className="h-10 w-10 text-muted-foreground" />
                  </div>
                  <div className="max-w-[250px]">
                    <p className="font-medium text-lg text-muted-foreground">Sin selección</p>
                    <p className="text-sm text-muted-foreground">Selecciona un lote para ver su historial de trazabilidad.</p>
                  </div>
                </div>
              ) : filteredTimelineEvents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-3">
                  <div className="bg-muted p-3.5 rounded-full">
                    <Search className="h-7 w-7 text-muted-foreground" />
                  </div>
                  <div className="max-w-[280px] space-y-1">
                    <p className="font-semibold text-sm text-foreground">Sin eventos que coincidan</p>
                    <p className="text-xs text-muted-foreground">
                      Probá cambiando el filtro de categoría o limpiando el texto de búsqueda.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCategoryFilter('all');
                      setSearchQuery('');
                    }}
                    className="h-8 text-xs"
                  >
                    Ver toda la cronología
                  </Button>
                </div>
              ) : (
                <ScrollArea className="h-[600px]">
                  <div className="relative space-y-7 ml-4 mr-2 pb-4">
                    {/* Vertical line */}
                    <div className="absolute left-0 top-2 bottom-2 w-0.5 bg-border -ml-[1px]" />
                    
                    {filteredTimelineEvents.map((event) => (
                      <div key={event.id} className="relative pl-8">
                        {/* Dot */}
                        <div className={cn(
                          "absolute left-0 top-0 -translate-x-1/2 w-8 h-8 rounded-full border-4 border-background flex items-center justify-center shadow-sm z-10",
                          event.bgColor
                        )}>
                          <event.icon className={cn("h-4 w-4", event.color)} />
                        </div>
                        
                        <div className="flex flex-col gap-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] md:text-xs font-bold text-muted-foreground uppercase tracking-wider">
                              {format(event.date, "dd 'de' MMMM, yyyy", { locale: es })}
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {event.sanitaryStatus && (
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border',
                                    event.sanitaryStatus === 'resolved'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : event.sanitaryStatus === 'monitoring'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-red-50 text-red-700 border-red-200'
                                  )}
                                >
                                  <span
                                    className={cn(
                                      'h-1.5 w-1.5 rounded-full',
                                      event.sanitaryStatus === 'resolved'
                                        ? 'bg-emerald-600'
                                        : event.sanitaryStatus === 'monitoring'
                                          ? 'bg-amber-500'
                                          : 'bg-red-600'
                                    )}
                                  />
                                  {event.sanitaryStatus === 'resolved'
                                    ? 'Solucionado'
                                    : event.sanitaryStatus === 'monitoring'
                                      ? 'En evaluación'
                                      : 'Activo'}
                                </span>
                              )}
                              <span
                                className={cn(
                                  'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border',
                                  event.badgeClass
                                )}
                              >
                                {event.badgeLabel}
                              </span>
                            </div>
                          </div>
                          <h4 className="text-sm md:text-base font-semibold leading-tight">{event.title}</h4>
                          {event.supplies.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {event.supplies.map((s, idx) => (
                                <Badge key={idx} variant="secondary" className="text-[10px] font-mono tabular-nums px-2 py-0.5">
                                  {s.name}: {s.quantity} kg/L
                                </Badge>
                              ))}
                            </div>
                          )}
                          {event.description && (
                            <p className="text-xs md:text-sm text-muted-foreground bg-muted/40 p-3 rounded-lg border border-border/50 break-words whitespace-pre-wrap">
                              {event.description}
                            </p>
                          )}
                          {event.images.length > 0 && (
                            <div className="flex items-center gap-2 flex-wrap pt-0.5">
                              {event.images.slice(0, 4).map((url, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    setLightboxState({
                                      images: event.images.map((u) => ({
                                        url: u,
                                        title: event.title,
                                        subtitle: format(event.date, "dd 'de' MMMM, yyyy", { locale: es }),
                                      })),
                                      index: idx,
                                    })
                                  }
                                  className="relative h-14 w-14 rounded-lg overflow-hidden border border-border bg-muted group cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0D2618]"
                                >
                                  <img
                                    src={url}
                                    alt={`${event.title} - foto ${idx + 1}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    loading="lazy"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    
                    {/* Start event (solo cuando no hay filtro activo) */}
                    {categoryFilter === 'all' && !searchQuery.trim() && selectedBatch && (
                      <div className="relative pl-8">
                           <div className="absolute left-0 top-0 -translate-x-1/2 w-8 h-8 rounded-full border-4 border-background bg-slate-900 flex items-center justify-center shadow-sm z-10">
                            <ArrowRight className="h-4 w-4 text-white" />
                          </div>
                          <div className="flex flex-col gap-1">
                               <span className="text-[10px] md:text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                {format(new Date(selectedBatch.preloadedDate), "dd 'de' MMMM, yyyy", { locale: es })}
                              </span>
                              <h4 className="text-sm md:text-base font-semibold">Inicio del Ciclo de Lote</h4>
                              <p className="text-xs md:text-sm text-muted-foreground">Lote precargado en el sistema.</p>
                          </div>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ImageLightbox
        images={lightboxState?.images || []}
        index={lightboxState?.index ?? null}
        onClose={() => setLightboxState(null)}
        onIndexChange={(nextIndex) =>
          setLightboxState((prev) => (prev ? { ...prev, index: nextIndex } : null))
        }
      />
    </div>
  );
}
