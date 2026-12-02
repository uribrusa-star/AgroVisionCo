
'use client';
import React, { useContext, useMemo, useState, useTransition, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, BrainCircuit, Map as MapIcon, Sparkles, Milestone, Save, Layers, Crosshair } from 'lucide-react';
import { format, isToday, isYesterday } from "date-fns";
import { es } from "date-fns/locale";

import { PageHeader } from "@/components/page-header";
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from "@/components/ui/card";
import { AppDataContext } from "@/context/app-data-context";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { generateWeatherAlerts } from "@/ai/flows/generate-weather-alerts";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { AgronomistLog } from "@/lib/types";
import { computeMapLotAnalytics, type MapLayerMode } from "@/lib/map-lot-analytics";

const MapComponent = dynamic(() => import('@/components/map'), { ssr: false });

const WindyMapEmbed = ({ lat, lng }: { lat: number, lng: number }) => {
    const windyUrl = `https://embed.windy.com/embed.html?lat=${lat}&lon=${lng}&zoom=12&overlay=wind&product=ecmwf&menu_panels=wind,rain,temp&metricWind=default&metricTemp=default`;

    return (
        <iframe
            width="100%"
            height="100%"
            src={windyUrl}
            frameBorder="0"
            title="Windy Map"
        ></iframe>
    );
};

const AlertSchema = z.object({
    risk: z.string(),
    recommendation: z.string(),
    urgency: z.enum(['Alta', 'Media', 'Baja']),
});

type Alert = z.infer<typeof AlertSchema>;

const WeatherAlertsSchema = z.object({
    latitude: z.coerce.number(),
    longitude: z.coerce.number(),
});

const AIAlertsPanel = ({
    mapCenter,
    onCoordsChange
}: {
    mapCenter: { lat: number, lng: number },
    onCoordsChange: (coords: { lat: number, lng: number }) => void
}) => {
    const { phenologyLogs, agronomistLogs, addAgronomistLog, addMultipleAgronomistLogs } = useContext(AppDataContext);
    const [isGenerating, startGeneratingTransition] = useTransition();
    const [isSaving, startSavingTransition] = useTransition();
    const [alerts, setAlerts] = useState<Alert[] | null>(null);
    const [alertsSaved, setAlertsSaved] = useState(false);
    const { toast } = useToast();

    const form = useForm<z.infer<typeof WeatherAlertsSchema>>({
        resolver: zodResolver(WeatherAlertsSchema),
        defaultValues: {
            latitude: mapCenter.lat,
            longitude: mapCenter.lng,
        },
    });

    const watchedCoords = useWatch({
        control: form.control,
        name: ['latitude', 'longitude'],
    });

    useEffect(() => {
        const [lat, lng] = watchedCoords;
        if (typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng)) {
            onCoordsChange({ lat, lng });
        }
    }, [watchedCoords, onCoordsChange]);

    useEffect(() => {
        form.reset({
            latitude: mapCenter.lat,
            longitude: mapCenter.lng,
        });
    }, [mapCenter, form]);

    const onSubmit = (values: z.infer<typeof WeatherAlertsSchema>) => {
        setAlerts(null);
        setAlertsSaved(false);
        startGeneratingTransition(async () => {
            try {
                const result = await generateWeatherAlerts({
                    latitude: values.latitude,
                    longitude: values.longitude,
                    phenologyLogs: JSON.stringify(phenologyLogs.slice(0, 10)),
                    agronomistLogs: JSON.stringify(agronomistLogs.slice(0, 20)),
                });
                if (result.alerts) {
                    setAlerts(result.alerts);
                    toast({
                        title: "Análisis Completo",
                        description: `Se generaron ${result.alerts.length} alerta(s) climática(s).`
                    });
                } else {
                    setAlerts([]);
                    toast({ title: "Análisis Completo", description: "La IA no identificó riesgos mayores con el pronóstico provisto." });
                }
            } catch (error) {
                console.error("Error generating alerts:", error);
                toast({
                    title: "Error de IA",
                    description: "No se pudieron generar las alertas. Intente de nuevo.",
                    variant: "destructive",
                });
            }
        });
    };

    const handleSaveChanges = () => {
        if (!alerts || alerts.length === 0) return;

        startSavingTransition(() => {
            const logsToSave: Omit<AgronomistLog, 'id'>[] = alerts.map(alert => ({
                date: new Date().toISOString(),
                type: 'Condiciones Ambientales',
                product: `Alerta IA: ${alert.risk}`,
                notes: `Recomendación: ${alert.recommendation} (Urgencia: ${alert.urgency})`,
            }));

            addMultipleAgronomistLogs(logsToSave).then(() => {
                toast({
                    title: "Alertas Guardadas",
                    description: "Las alertas climáticas han sido guardadas en la bitácora del agrónomo.",
                });
                setAlertsSaved(true);
            }).catch(error => {
                console.error("Failed to save alerts:", error);
                toast({ title: "Error", description: "No se pudieron guardar las alertas.", variant: "destructive" });
            });
        });
    };

    const getUrgencyBadgeVariant = (urgency: Alert['urgency']) => {
        switch (urgency) {
            case 'Alta': return 'destructive';
            case 'Media': return 'secondary';
            case 'Baja': return 'outline';
            default: return 'default';
        }
    }

    return (
        <Card className="w-full">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-6 w-6 text-primary" />
                    Alertas Climáticas con IA
                </CardTitle>
                <CardDescription>
                    Ingrese coordenadas para que la IA busque el clima y genere recomendaciones.
                </CardDescription>
            </CardHeader>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="w-full">
                    <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="latitude"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Latitud</FormLabel>
                                    <FormControl>
                                        <Input type="number" step="any" {...field} placeholder="Ej. -31.953" disabled={isGenerating} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="longitude"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Longitud</FormLabel>
                                    <FormControl>
                                        <Input type="number" step="any" {...field} placeholder="Ej. -60.934" disabled={isGenerating} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </CardContent>
                    <CardFooter className="flex-col items-start gap-4">
                        <Button type="submit" disabled={isGenerating}>
                            {isGenerating ? (
                                <>
                                    <BrainCircuit className="mr-2 h-4 w-4 animate-spin" />
                                    Buscando pronóstico y analizando...
                                </>
                            ) : "Generar Alertas"}
                        </Button>

                        {isGenerating && (
                            <div className="w-full space-y-4">
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                            </div>
                        )}

                        {alerts && (
                            <div className="w-full space-y-4">
                                <h3 className="font-semibold">Resultados del Análisis:</h3>
                                {alerts.length === 0 ? (
                                    <Alert>
                                        <AlertCircle className="h-4 w-4" />
                                        <AlertTitle>Sin Novedades</AlertTitle>
                                        <AlertDescription>
                                            No se identificaron riesgos climáticos significativos para los próximos días.
                                        </AlertDescription>
                                    </Alert>
                                ) : (
                                    alerts.map((alert, index) => (
                                        <Alert key={index} variant={alert.urgency === 'Alta' ? 'destructive' : 'default'}>
                                            <AlertCircle className="h-4 w-4" />
                                            <AlertTitle className="flex justify-between items-center">
                                                {alert.risk}
                                                <Badge variant={getUrgencyBadgeVariant(alert.urgency)}>{alert.urgency}</Badge>
                                            </AlertTitle>
                                            <AlertDescription>
                                                {alert.recommendation}
                                            </AlertDescription>
                                        </Alert>
                                    ))
                                )}
                                {alerts.length > 0 && (
                                    <Button onClick={handleSaveChanges} disabled={isSaving || alertsSaved}>
                                        <Save className="mr-2 h-4 w-4" />
                                        {isSaving ? "Guardando..." : alertsSaved ? "Guardado" : "Guardar Alertas en Bitácora"}
                                    </Button>
                                )}
                            </div>
                        )}
                    </CardFooter>
                </form>
            </Form>
        </Card>
    )
}


const LAYER_OPTIONS: { id: MapLayerMode; label: string }[] = [
    { id: 'status', label: 'Estado Operativo' },
    { id: 'yield', label: 'Rendimiento (kg)' },
    { id: 'phenology', label: 'Fenología' },
    { id: 'alerts', label: 'Sanidad y Tareas' },
];

const formatHarvestDateLabel = (dateStr: string) => {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    if (isToday(d)) return 'Hoy';
    if (isYesterday(d)) return 'Ayer';
    return format(d, 'dd/MM/yyyy', { locale: es });
};

export default function MapPage() {
    const { establishmentData, batches, harvests, agronomistLogs, phenologyLogs, tasks } = useContext(AppDataContext);
    const [layerMode, setLayerMode] = useState<MapLayerMode>('status');
    const [onlyActiveHotspots, setOnlyActiveHotspots] = useState<boolean>(true);
    const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
    const mapCardRef = useRef<HTMLDivElement>(null);

    const parsedGeoJson = useMemo(() => {
        try {
            return establishmentData?.geoJsonData ? JSON.parse(establishmentData.geoJsonData) : null;
        } catch {
            return null;
        }
    }, [establishmentData?.geoJsonData]);

    const { lots, summary } = useMemo(
        () =>
            computeMapLotAnalytics({
                geoJsonData: parsedGeoJson,
                batches: batches || [],
                harvests: harvests || [],
                agronomistLogs: agronomistLogs || [],
                phenologyLogs: phenologyLogs || [],
                tasks: tasks || [],
            }),
        [parsedGeoJson, batches, harvests, agronomistLogs, phenologyLogs, tasks]
    );

    const mapCenter = useMemo(() => {
        if (establishmentData?.location?.coordinates) {
            const [lat, lng] = establishmentData.location.coordinates.split(',').map(s => parseFloat(s.trim()));
            if (!isNaN(lat) && !isNaN(lng)) {
                return { lat, lng };
            }
        }

        if (parsedGeoJson && parsedGeoJson.features && parsedGeoJson.features.length > 0) {
            const firstFeature = parsedGeoJson.features[0];
            if (firstFeature.geometry) {
                if (firstFeature.geometry.type === 'Point') {
                    const [lng, lat] = firstFeature.geometry.coordinates;
                    return { lat, lng };
                }
                if (firstFeature.geometry.type === 'Polygon') {
                    const coords = firstFeature.geometry.coordinates[0];
                    if (!coords || coords.length === 0) return { lat: -31.953363, lng: -60.9346299 }; // Fallback

                    let lat = 0, lng = 0;
                    coords.forEach(([coordLng, coordLat]: [number, number]) => {
                        lat += coordLat;
                        lng += coordLng;
                    });
                    return { lat: lat / coords.length, lng: lng / coords.length };
                }
            }
        }
        return { lat: -31.953363, lng: -60.9346299 }; // Default center Coronda
    }, [parsedGeoJson, establishmentData?.location?.coordinates]);

    const establishmentCoords = useMemo(() => {
        if (establishmentData?.location.coordinates) {
            const [lat, lng] = establishmentData.location.coordinates.split(',').map(s => parseFloat(s.trim()));
            if (!isNaN(lat) && !isNaN(lng)) {
                return { lat, lng };
            }
        }
        return mapCenter;
    }, [establishmentData, mapCenter]);

    const [windyCoords, setWindyCoords] = useState({ lat: establishmentCoords.lat, lng: establishmentCoords.lng });

    useEffect(() => {
        setWindyCoords({ lat: establishmentCoords.lat, lng: establishmentCoords.lng });
    }, [establishmentCoords]);

    const resetWindyMap = () => {
        setWindyCoords({ lat: -31.953363, lng: -60.9346299 });
    };

    const handleSelectLotFromTable = (lotId: string) => {
        const nextId = selectedLotId === lotId ? null : lotId;
        setSelectedLotId(nextId);
        if (nextId && mapCardRef.current) {
            mapCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    return (
        <>
            <PageHeader
                title="Mapa del Establecimiento"
                description="Inteligencia geoespacial de lotes, rendimiento, sanidad, fenología y clima."
            />

            <div className="flex flex-col w-full min-w-0 gap-5 mt-3 items-stretch">
                {/* 1. Franja de KPIs Operativos de la Finca */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-card p-3.5 sm:p-4">
                        <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                            Lotes Habilitados
                        </p>
                        <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-foreground mt-1">
                            {summary.enabledLots} <span className="text-sm font-normal text-muted-foreground">/ {summary.totalLots}</span>
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                            {summary.phiBlockedLots > 0
                                ? `${summary.phiBlockedLots} en carencia PHI`
                                : 'Todos habilitados para cosecha'}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-card p-3.5 sm:p-4">
                        <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                            Focos Activos
                        </p>
                        <p className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 ${summary.activeSanityCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-foreground'}`}>
                            {summary.activeSanityCount}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                            {summary.activeSanityCount > 0 ? 'Sin resolver en sanidad' : 'Sin alertas sanitarias activas'}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-card p-3.5 sm:p-4">
                        <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                            Tareas en Lotes
                        </p>
                        <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-foreground mt-1">
                            {summary.pendingLotTasksCount}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                            {summary.pendingLotTasksCount === 1 ? 'Pendiente asignada' : 'Pendientes asignadas'}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-card p-3.5 sm:p-4">
                        <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                            Cosecha Acumulada
                        </p>
                        <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-foreground mt-1 truncate">
                            {summary.totalKilos.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate font-mono tabular-nums">
                            {summary.totalKilosLast7Days.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg últimos 7 días
                        </p>
                    </div>
                </div>

                {/* 2. Mapa Interactivo con Selector de Capas y Filtro de Focos */}
                <Card ref={mapCardRef} className="w-full rounded-2xl border border-stone-200/80 dark:border-stone-800 shadow-none overflow-hidden scroll-mt-20">
                    <CardHeader className="px-4 py-3 sm:px-5 sm:py-3 bg-stone-50/60 dark:bg-stone-900/40 border-b border-stone-100 dark:border-stone-800/80">
                        <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="p-1.5 rounded-lg bg-emerald-950/5 dark:bg-emerald-950/40 text-[#0D2618] dark:text-emerald-400 border border-stone-200/60 dark:border-emerald-900/40 shrink-0">
                                    <MapIcon className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                    <CardTitle className="text-sm sm:text-base font-semibold tracking-tight truncate">
                                        Mapa Interactivo de Lotes
                                    </CardTitle>
                                    <CardDescription className="text-[11px] sm:text-xs mt-0.5 truncate">
                                        Elegí una capa temática o hacé clic en un lote para inspeccionarlo.
                                    </CardDescription>
                                </div>
                            </div>

                            {/* Selector de Capas + Toggle de Focos Activos */}
                            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto max-w-full min-w-0">
                                <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 sm:gap-0.5 p-1 rounded-xl bg-stone-100/90 dark:bg-stone-800/80 border border-stone-200/80 dark:border-stone-700 w-full sm:w-auto">
                                    {LAYER_OPTIONS.map((layer) => {
                                        const isActive = layerMode === layer.id;
                                        return (
                                            <button
                                                key={layer.id}
                                                type="button"
                                                onClick={() => setLayerMode(layer.id)}
                                                className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-[11px] font-medium whitespace-nowrap text-center transition-all ${
                                                    isActive
                                                        ? 'bg-[#0D2618] text-white shadow-2xs'
                                                        : 'text-stone-600 dark:text-stone-300 hover:text-foreground hover:bg-white/60 dark:hover:bg-stone-700/60'
                                                }`}
                                            >
                                                {layer.label}
                                            </button>
                                        );
                                    })}
                                </div>

                                <label className="inline-flex items-center justify-between sm:justify-start gap-2 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-xl bg-background border border-stone-200/80 dark:border-stone-700 cursor-pointer shrink-0 select-none">
                                    <span className="text-[11px] font-medium text-stone-700 dark:text-stone-300 whitespace-nowrap">Solo focos activos</span>
                                    <Switch
                                        checked={onlyActiveHotspots}
                                        onCheckedChange={setOnlyActiveHotspots}
                                        className="data-[state=checked]:bg-[#0D2618] dark:data-[state=checked]:bg-emerald-600 scale-90"
                                    />
                                </label>
                            </div>
                        </div>
                    </CardHeader>

                    <CardContent className="p-0">
                        <div className="h-[460px] sm:h-[490px] lg:h-[clamp(420px,calc(100vh-190px),530px)] w-full overflow-hidden z-0 bg-muted">
                            <MapComponent
                                center={mapCenter}
                                geoJsonData={parsedGeoJson}
                                layerMode={layerMode}
                                onlyActiveHotspots={onlyActiveHotspots}
                                selectedLotId={selectedLotId}
                                onSelectLot={setSelectedLotId}
                                showLegend
                                showQuickActions
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* 3. Tabla Comparativa de Lotes Sincronizada con el Mapa */}
                {lots.length > 0 && (
                    <Card className="w-full rounded-2xl border border-stone-200/80 dark:border-stone-800 shadow-none overflow-hidden">
                        <CardHeader className="p-4 sm:p-5 pb-3 bg-stone-50/60 dark:bg-stone-900/40 border-b border-stone-100 dark:border-stone-800/80">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-1.5 rounded-lg bg-emerald-950/5 dark:bg-emerald-950/40 text-[#0D2618] dark:text-emerald-400 border border-stone-200/60 dark:border-emerald-900/40 shrink-0">
                                        <Layers className="h-4 w-4" />
                                    </div>
                                    <div>
                                        <CardTitle className="text-sm sm:text-base font-semibold tracking-tight">
                                            Comparativa de Lotes
                                        </CardTitle>
                                        <CardDescription className="text-xs mt-0.5">
                                            Seleccioná un lote de la tabla para enfocarlo y resaltarlo en el mapa.
                                        </CardDescription>
                                    </div>
                                </div>
                                {selectedLotId && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setSelectedLotId(null)}
                                        className="h-7 text-xs gap-1.5 border-stone-300 dark:border-stone-700 self-start sm:self-auto"
                                    >
                                        <Crosshair className="h-3.5 w-3.5" />
                                        Ver todos los lotes
                                    </Button>
                                )}
                            </div>
                        </CardHeader>

                        <CardContent className="p-0">
                            {/* Vista PC / Escritorio */}
                            <div className="hidden md:block overflow-x-auto">
                                <Table>
                                    <TableHeader className="bg-stone-50/80 dark:bg-stone-900/50 border-b border-border/60">
                                        <TableRow className="hover:bg-transparent">
                                            <TableHead className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">Lote / Variedad</TableHead>
                                            <TableHead className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 text-right">Superficie</TableHead>
                                            <TableHead className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 text-right">Rendimiento</TableHead>
                                            <TableHead className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">Última Cosecha</TableHead>
                                            <TableHead className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">Fenología</TableHead>
                                            <TableHead className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 text-center">Estado PHI</TableHead>
                                            <TableHead className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 text-right">Pendientes</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody className="divide-y divide-border/50">
                                        {lots.map((lot) => {
                                            const isSelected = selectedLotId === lot.id;
                                            const activeAlerts = lot.activeSanityLogs.length;
                                            const pendingTasks = lot.pendingTasks.length;

                                            return (
                                                <TableRow
                                                    key={lot.id}
                                                    onClick={() => handleSelectLotFromTable(lot.id)}
                                                    className={`cursor-pointer transition-colors ${
                                                        isSelected
                                                            ? 'bg-amber-50/80 hover:bg-amber-50 dark:bg-amber-950/25 dark:hover:bg-amber-950/35'
                                                            : 'hover:bg-stone-50/70 dark:hover:bg-stone-900/40'
                                                    }`}
                                                >
                                                    <TableCell className="py-3">
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className={`h-2 w-2 rounded-full shrink-0 ${
                                                                    isSelected
                                                                        ? 'bg-amber-500'
                                                                        : lot.phiStatus.isBlocked
                                                                            ? 'bg-red-500'
                                                                            : 'bg-emerald-600'
                                                                }`}
                                                            />
                                                            <span className="font-semibold text-xs text-foreground">{lot.label}</span>
                                                            <span className="text-xs text-muted-foreground">•</span>
                                                            <span className="text-xs text-stone-600 dark:text-stone-400 truncate max-w-[180px]">
                                                                {lot.variety}
                                                            </span>
                                                        </div>
                                                    </TableCell>

                                                    <TableCell className="py-3 text-xs font-mono tabular-nums text-right text-stone-700 dark:text-stone-300 whitespace-nowrap">
                                                        {lot.areaHa > 0 ? `${lot.areaHa.toLocaleString('es-AR', { maximumFractionDigits: 2 })} ha` : '—'}
                                                    </TableCell>

                                                    <TableCell className="py-3 text-right whitespace-nowrap">
                                                        <p className="text-xs font-mono tabular-nums font-semibold text-foreground">
                                                            {lot.totalKilos.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg
                                                        </p>
                                                        {lot.gramsPerPlant !== null ? (
                                                            <p className="text-[10.5px] font-mono tabular-nums text-muted-foreground">
                                                                {lot.gramsPerPlant.toLocaleString('es-AR')} g/planta
                                                            </p>
                                                        ) : lot.harvestCount > 0 ? (
                                                            <p className="text-[10.5px] font-mono tabular-nums text-muted-foreground">
                                                                {lot.harvestCount} {lot.harvestCount === 1 ? 'cosecha' : 'cosechas'}
                                                            </p>
                                                        ) : null}
                                                    </TableCell>

                                                    <TableCell className="py-3 text-xs text-stone-700 dark:text-stone-300 whitespace-nowrap font-mono tabular-nums">
                                                        {lot.lastHarvest
                                                            ? `${formatHarvestDateLabel(lot.lastHarvest.date)} (${lot.lastHarvest.kilograms.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg)`
                                                            : <span className="font-sans text-muted-foreground">Sin cosechas</span>}
                                                    </TableCell>

                                                    <TableCell className="py-3 text-xs text-stone-700 dark:text-stone-300 max-w-[160px] truncate">
                                                        {lot.latestPhenology
                                                            ? lot.latestPhenology.developmentState
                                                            : <span className="text-muted-foreground">Sin registro</span>}
                                                    </TableCell>

                                                    <TableCell className="py-3 text-center whitespace-nowrap">
                                                        {lot.phiStatus.isBlocked ? (
                                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900">
                                                                PHI hasta {lot.phiStatus.unlockDate ? format(lot.phiStatus.unlockDate, 'dd/MM') : '—'}
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/80">
                                                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                                                Habilitado
                                                            </span>
                                                        )}
                                                    </TableCell>

                                                    <TableCell className="py-3 text-xs text-right whitespace-nowrap">
                                                        {activeAlerts > 0 || pendingTasks > 0 ? (
                                                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                                                                {activeAlerts > 0 && (
                                                                    <span className="text-[11px] font-medium text-red-700 dark:text-red-400">
                                                                        {activeAlerts} {activeAlerts === 1 ? 'foco' : 'focos'}
                                                                    </span>
                                                                )}
                                                                {activeAlerts > 0 && pendingTasks > 0 && (
                                                                    <span className="text-stone-300">•</span>
                                                                )}
                                                                {pendingTasks > 0 && (
                                                                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                                                        {pendingTasks} {pendingTasks === 1 ? 'tarea' : 'tareas'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-[11px] text-muted-foreground">Sin alertas</span>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>

                            {/* Vista Móvil Compacta */}
                            <div className="block md:hidden divide-y divide-border/60">
                                {lots.map((lot) => {
                                    const isSelected = selectedLotId === lot.id;
                                    return (
                                        <div
                                            key={lot.id}
                                            onClick={() => handleSelectLotFromTable(lot.id)}
                                            className={`p-3.5 cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                                                isSelected ? 'bg-amber-50/80 dark:bg-amber-950/25' : 'hover:bg-stone-50/50 dark:hover:bg-stone-900/30'
                                            }`}
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span
                                                        className={`h-2 w-2 rounded-full shrink-0 ${
                                                            isSelected ? 'bg-amber-500' : lot.phiStatus.isBlocked ? 'bg-red-500' : 'bg-emerald-600'
                                                        }`}
                                                    />
                                                    <span className="font-semibold text-xs text-foreground">{lot.label}</span>
                                                    <span className="text-[11px] text-muted-foreground truncate">• {lot.variety}</span>
                                                </div>
                                                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                                                    {lot.latestPhenology ? lot.latestPhenology.developmentState : 'Sin fenología'}
                                                    {lot.pendingTasks.length > 0 ? ` • ${lot.pendingTasks.length} tareas` : ''}
                                                    {lot.activeSanityLogs.length > 0 ? ` • ${lot.activeSanityLogs.length} focos` : ''}
                                                </p>
                                            </div>

                                            <div className="text-right shrink-0">
                                                <p className="text-xs font-mono tabular-nums font-semibold text-foreground">
                                                    {lot.totalKilos.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg
                                                </p>
                                                <p className={`text-[10px] font-medium mt-0.5 ${lot.phiStatus.isBlocked ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                                                    {lot.phiStatus.isBlocked ? 'PHI bloqueado' : 'Habilitado'}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </CardContent>
                    </Card>
                )}

                <Card className="w-full rounded-2xl border border-stone-200/80 dark:border-stone-800 shadow-none overflow-hidden">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            Mapa del Clima
                        </CardTitle>
                        <CardDescription>
                            Mapa meteorológico proporcionado por Windy.com.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="h-[520px] sm:h-[600px] w-full rounded-xl overflow-hidden z-0 bg-muted relative border border-border/60">
                            <WindyMapEmbed lat={windyCoords.lat} lng={windyCoords.lng} />
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            className="absolute top-2 right-2 z-10 bg-background/70 backdrop-blur-sm"
                                            onClick={resetWindyMap}
                                        >
                                            <Milestone className="h-4 w-4" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p>Volver a la ubicación de Coronda</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </div>
                    </CardContent>
                </Card>
                <AIAlertsPanel mapCenter={establishmentCoords} onCoordsChange={setWindyCoords} />
            </div>
        </>
    );
}
