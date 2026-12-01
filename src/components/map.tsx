'use client';

import React, { useContext, useState, useEffect } from 'react';
import { GoogleMap, useJsApiLoader, Polygon, Marker, InfoWindow, Circle, OverlayView } from '@react-google-maps/api';
import { AppDataContext } from '@/context/app-data-context';
import { Leaf, Notebook, Weight, AlertTriangle, Activity, Thermometer, FlaskConical, X } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { WifiOff } from 'lucide-react';
import { getBatchPhiStatus } from '@/lib/phi-utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';

type MapProps = {
    center: {
        lat: number;
        lng: number;
    };
    geoJsonData?: any;
    compact?: boolean;
};

const libraries: ("drawing" | "geometry")[] = ["drawing", "geometry"];

const MapComponent = ({ center, geoJsonData, compact = false }: MapProps) => {
    const isOnline = useOnlineStatus();
    const { isLoaded, loadError } = useJsApiLoader({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
        libraries,
    });
    
    const { harvests, agronomistLogs, phenologyLogs, batches } = useContext(AppDataContext);
    const [activeInfoWindow, setActiveInfoWindow] = useState<string | null>(null);
    const [mapInstance, setMapInstance] = useState<google.maps.Map | null>(null);

    const getFeaturePolygonId = React.useCallback((feature: any, index: number) => {
        const properties = feature.properties || {};
        return (
            Object.keys(properties).find(k => k.startsWith('L')) ||
            properties.name ||
            properties.id ||
            `polygon-${index}`
        );
    }, []);

    const fitMapToBounds = React.useCallback(() => {
        if (!mapInstance || !geoJsonData || !geoJsonData.features || geoJsonData.features.length === 0) return;

        let hasPolygonBounds = false;
        const bounds = new window.google.maps.LatLngBounds();

        // Priorizamos los polígonos (lotes) para centrar y acercar exactamente sobre las parcelas
        geoJsonData.features.forEach((feature: any) => {
            if (feature.geometry && feature.geometry.type === 'Polygon') {
                const paths = feature.geometry.coordinates[0];
                paths.forEach((coord: [number, number]) => {
                    bounds.extend({ lat: coord[1], lng: coord[0] });
                    hasPolygonBounds = true;
                });
            }
        });

        let hasBounds = hasPolygonBounds;
        if (!hasPolygonBounds) {
            geoJsonData.features.forEach((feature: any) => {
                if (feature.geometry && feature.geometry.type === 'Point') {
                    bounds.extend({ lat: feature.geometry.coordinates[1], lng: feature.geometry.coordinates[0] });
                    hasBounds = true;
                }
            });
        }

        if (hasBounds) {
            const isMobile = window.innerWidth < 640;
            const padding = compact
                ? { top: 20, bottom: 54, left: 20, right: 20 }
                : isMobile
                    ? { top: 32, bottom: 32, left: 20, right: 20 }
                    : { top: 40, bottom: 40, left: 40, right: 40 };

            mapInstance.fitBounds(bounds, padding);

            window.google.maps.event.addListenerOnce(mapInstance, 'idle', () => {
                const currentZoom = mapInstance.getZoom();
                if (currentZoom && currentZoom > 19) {
                    mapInstance.setZoom(19);
                }
            });
        }
    }, [geoJsonData, mapInstance, compact]);

    const focusOnPolygon = React.useCallback((paths: { lat: number; lng: number }[]) => {
        if (!mapInstance || !paths.length) return;

        const lotBounds = new window.google.maps.LatLngBounds();
        paths.forEach((p) => lotBounds.extend(p));

        const mapDiv = mapInstance.getDiv();
        const width = mapDiv?.clientWidth || window.innerWidth;
        const isMobile = width < 640;

        // Padding moderado para las tarjetas informativas sin perder el foco del lote seleccionado
        const padding = isMobile
            ? { top: 140, bottom: 95, left: 24, right: 24 }
            : width >= 900
                ? {
                    top: 48,
                    bottom: 48,
                    left: Math.min(260, Math.round(width * 0.22)),
                    right: Math.min(260, Math.round(width * 0.22)),
                }
                : {
                    top: 32,
                    bottom: 32,
                    left: Math.min(175, Math.round(width * 0.21)),
                    right: Math.min(175, Math.round(width * 0.21)),
                };

        mapInstance.fitBounds(lotBounds, padding);

        window.google.maps.event.addListenerOnce(mapInstance, 'idle', () => {
            const currentZoom = mapInstance.getZoom();
            if (currentZoom && currentZoom > 19.3) {
                mapInstance.setZoom(19.3);
            }
        });
    }, [mapInstance]);

    useEffect(() => {
        fitMapToBounds();
    }, [fitMapToBounds]);

    const getHotspotColor = (type: string) => {
        if (type.includes('Plaga')) return "#EF4444"; // Red
        if (type.includes('Enfermedad')) return "#F97316"; // Orange
        if (type.includes('Deficiencia')) return "#EAB308"; // Yellow
        if (type.includes('Exceso')) return "#A855F7"; // Purple
        return "#3B82F6"; // Blue default
    };

    const renderPolygons = () => {
        if (!geoJsonData || !geoJsonData.features) return null;

        return geoJsonData.features
            .filter((feature: any) => feature.geometry && feature.geometry.type === 'Polygon')
            .map((feature: any, index: number) => {
                const paths = feature.geometry.coordinates[0].map((coord: [number, number]) => ({
                    lat: coord[1],
                    lng: coord[0],
                }));
                
                const polygonId = getFeaturePolygonId(feature, index);
                const phiStatus = getBatchPhiStatus(polygonId, agronomistLogs);
                const isSelected = activeInfoWindow === polygonId;

                const fillColor = isSelected
                    ? (phiStatus.isBlocked ? "#DC2626" : "#F59E0B")
                    : (phiStatus.isBlocked ? "#EF4444" : "#4A90E2");

                const strokeColor = isSelected
                    ? (phiStatus.isBlocked ? "#FDE047" : "#FBBF24")
                    : (phiStatus.isBlocked ? "#EF4444" : "#4A90E2");

                const fillOpacity = isSelected
                    ? (phiStatus.isBlocked ? 0.55 : 0.42)
                    : (phiStatus.isBlocked ? 0.35 : 0.16);

                const strokeWeight = isSelected
                    ? (phiStatus.isBlocked ? 4 : 3.5)
                    : (phiStatus.isBlocked ? 2.5 : 2);

                return (
                    <Polygon
                        key={polygonId}
                        paths={paths}
                        options={{
                            fillColor,
                            fillOpacity,
                            strokeColor,
                            strokeOpacity: isSelected ? 1 : 0.9,
                            strokeWeight,
                            zIndex: isSelected ? 10 : (phiStatus.isBlocked ? 2 : 1),
                        }}
                        onClick={() => {
                            setActiveInfoWindow(polygonId);
                            focusOnPolygon(paths);
                        }}
                    />
                );
            });
    };

    const renderHealthHotspots = () => {
        return agronomistLogs
            .filter(log => log.type === 'Sanidad' && log.latitude && log.longitude)
            .map((log, index) => {
                const color = getHotspotColor(log.product || '');
                return (
                    <Circle
                        key={`hotspot-${log.id || index}`}
                        center={{ lat: log.latitude!, lng: log.longitude! }}
                        radius={4}
                        options={{
                            fillColor: color,
                            fillOpacity: 0.6,
                            strokeColor: color,
                            strokeOpacity: 1,
                            strokeWeight: 2,
                        }}
                        onClick={() => setActiveInfoWindow(`hotspot-${log.id || index}`)}
                    />
                );
            });
    };

    const renderBatchLabels = () => {
        if (!geoJsonData || !geoJsonData.features) return null;
        return geoJsonData.features
            .filter((feature: any) => feature.geometry && feature.geometry.type === 'Polygon')
            .map((feature: any, index: number) => {
                const polygonId = getFeaturePolygonId(feature, index);
                const labelText = polygonId.startsWith('polygon-') ? `Lote ${index + 1}` : polygonId;
                const isSelected = activeInfoWindow === polygonId;
                const phiStatus = getBatchPhiStatus(polygonId, agronomistLogs);
                
                const paths = feature.geometry.coordinates[0];
                const centerPoint = paths.reduce(
                    (acc: any, curr: any) => ({ lat: acc.lat + curr[1], lng: acc.lng + curr[0] }), 
                    { lat: 0, lng: 0 }
                );
                centerPoint.lat /= paths.length;
                centerPoint.lng /= paths.length;

                return (
                    <OverlayView
                        key={`label-${polygonId}`}
                        position={centerPoint}
                        mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
                    >
                        <div 
                            className={`backdrop-blur-sm px-2.5 py-1 rounded-md text-[8px] sm:text-[10px] font-extrabold pointer-events-none transform -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-center min-w-[38px] w-max transition-all ${
                                isSelected
                                    ? phiStatus.isBlocked
                                        ? 'bg-red-600 text-white border-2 border-yellow-300 shadow-lg scale-110 z-20'
                                        : 'bg-amber-500 text-stone-950 border-2 border-amber-200 shadow-lg scale-110 z-20'
                                    : 'bg-background/90 dark:bg-slate-900/90 text-foreground shadow-sm border border-border/50'
                            }`}
                        >
                            {labelText}
                        </div>
                    </OverlayView>
                );
            });
    };
    
    
    const renderInfoWindows = () => {
        if (!activeInfoWindow) return null;

        // Case 1: Hotspot InfoWindow
        if (activeInfoWindow.startsWith('hotspot-')) {
            const logId = activeInfoWindow.replace('hotspot-', '');
            const log = agronomistLogs.find(l => (l.id === logId) || (`${agronomistLogs.indexOf(l)}` === logId));
            
            if (!log || !log.latitude || !log.longitude) return null;

            return (
                <InfoWindow
                    position={{ lat: log.latitude, lng: log.longitude }}
                    onCloseClick={() => setActiveInfoWindow(null)}
                >
                    <div className="p-2 max-w-[240px] text-foreground">
                        <div className="flex items-center gap-2 mb-2">
                             <div className="p-1 rounded bg-destructive/10 text-destructive">
                                <AlertTriangle className="h-4 w-4" />
                             </div>
                             <h4 className="font-bold text-sm">Alerta Sanitaria</h4>
                        </div>
                        <div className="space-y-2">
                            <p className="font-bold text-xs uppercase text-muted-foreground">Observación</p>
                            <p className="text-sm font-semibold">{log.product}</p>
                            
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <p className="text-[10px] uppercase text-muted-foreground font-bold">Fecha</p>
                                    <p className="text-xs">{format(new Date(log.date), "dd/MM/yyyy")}</p>
                                </div>
                                {(log.batchIds && log.batchIds.length > 0) ? (
                                    <div>
                                        <p className="text-[10px] uppercase text-muted-foreground font-bold">Lotes</p>
                                        <p className="text-xs">{log.batchIds.join(', ')}</p>
                                    </div>
                                ) : (log.batchId && (
                                    <div>
                                        <p className="text-[10px] uppercase text-muted-foreground font-bold">Lote</p>
                                        <p className="text-xs">{log.batchId}</p>
                                    </div>
                                ))}
                            </div>

                            <p className="text-xs bg-muted p-2 rounded italic">
                                "{log.notes}"
                            </p>
                        </div>
                    </div>
                </InfoWindow>
            );
        }
        return null;
    }

    const renderHUD = () => {
        if (!activeInfoWindow || activeInfoWindow.startsWith('hotspot-')) return null;

        const lotHarvests = harvests.filter(h => h.batchNumber === activeInfoWindow || h.batchNumber.split(',').map(s => s.trim()).includes(activeInfoWindow!));
        const lotAgronomistLogs = agronomistLogs.filter(l => 
          (l.batchIds && l.batchIds.includes(activeInfoWindow)) || (l.batchId === activeInfoWindow)
        );
        const lotSanityLogs = lotAgronomistLogs.filter(l => l.type === 'Sanidad');
        const lotPhenologyLogs = phenologyLogs.filter(p => 
          (p.batchIds && p.batchIds.includes(activeInfoWindow)) || (p.batchId === activeInfoWindow)
        );
        const totalKilos = lotHarvests.reduce((sum, h) => sum + h.kilograms, 0);
        const phiStatus = getBatchPhiStatus(activeInfoWindow!, agronomistLogs);

        let variedad = 'N/A';
        let densidad = 'N/A';
        let hectareas = 'N/A';

        const clean = (val: string) => val ? val.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
        const cleanActive = clean(activeInfoWindow || '');
        const strippedActive = cleanActive.replace(/^l0+/, 'l');

        const activeBatch = (batches || []).find(b => {
            const bId = clean(b.id || '');
            const strippedBId = bId.replace(/^l0+/, 'l');
            return bId === cleanActive || strippedBId === strippedActive || (bId.startsWith('l') && bId.slice(1) === cleanActive);
        });

        if (activeBatch && activeBatch.varieties && activeBatch.varieties.length > 0) {
            variedad = activeBatch.varieties.map(v => v.name).filter(Boolean).join(', ');
            const totalDensidad = activeBatch.varieties.reduce((sum, v) => sum + (v.plantCount || 0), 0);
            densidad = totalDensidad > 0 ? totalDensidad.toLocaleString('es-ES') : 'N/A';
            const totalHectareas = activeBatch.varieties.reduce((sum, v) => sum + (v.area || 0), 0);
            hectareas = totalHectareas > 0 ? totalHectareas.toLocaleString('es-ES') : 'N/A';
        }

        if (variedad === 'N/A' && geoJsonData?.features) {
            const matchingFeature = geoJsonData.features.find((f: any) => {
                const props = f.properties || {};
                return props[activeInfoWindow!] !== undefined || props.name === activeInfoWindow || props.id === activeInfoWindow || Object.keys(props).find(k => k.startsWith('L')) === activeInfoWindow;
            });
            if (matchingFeature?.properties?.variety) {
                variedad = matchingFeature.properties.variety;
            } else if (matchingFeature?.properties?.variedad) {
                variedad = matchingFeature.properties.variedad;
            }
        }

        return (
            <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2 sm:p-4 z-10 overflow-hidden">
                {/* Top Row: Left (Batch Details) & Right (Sanitary/PHI Alerts) */}
                <div className="flex flex-row justify-between items-start w-full gap-2 pointer-events-none">
                    {/* Left Panel: Batch Details */}
                    <div className="w-[52%] max-w-[220px] sm:w-64 sm:max-w-none pointer-events-auto shrink-0">
                        <div className="bg-background/95 dark:bg-slate-900/95 backdrop-blur-md border border-border shadow-xl rounded-xl p-2.5 sm:p-4 transition-all animate-in slide-in-from-left">
                            <div className="flex items-center justify-between mb-2 sm:mb-4 border-b pb-1 sm:pb-2">
                                <h3 className="font-bold text-xs sm:text-lg text-foreground truncate">Lote: {activeInfoWindow}</h3>
                                <button onClick={() => {
                                    setActiveInfoWindow(null);
                                    fitMapToBounds();
                                }} className="p-0.5 sm:p-1 hover:bg-muted rounded-full text-muted-foreground transition-colors shrink-0">
                                    <X className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
                                </button>
                            </div>
                            
                            <div className="space-y-2 sm:space-y-4">
                                <div>
                                    <h4 className="text-[9px] sm:text-xs uppercase text-muted-foreground font-bold mb-1 sm:mb-2">Rendimiento</h4>
                                    <div className="flex items-center gap-1.5 sm:gap-3">
                                        <div className="bg-primary/10 text-primary p-1.5 sm:p-2.5 rounded-lg shrink-0">
                                            <Weight className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="font-bold text-xs sm:text-lg truncate">{totalKilos.toLocaleString('es-ES')} kg</p>
                                            <p className="text-[9px] sm:text-xs text-muted-foreground truncate">{lotHarvests.length} cosechas</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5 sm:gap-3 pt-1.5 sm:pt-3 border-t border-border/60">
                                    <div className="min-w-0">
                                        <p className="text-[8px] sm:text-[10px] uppercase text-muted-foreground font-bold truncate">Variedad</p>
                                        <p className="text-[10px] sm:text-sm font-semibold truncate">{variedad}</p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[8px] sm:text-[10px] uppercase text-muted-foreground font-bold truncate">Densidad</p>
                                        <p className="text-[10px] sm:text-sm font-semibold truncate">{densidad}</p>
                                    </div>
                                    <div className="col-span-2 min-w-0">
                                        <p className="text-[8px] sm:text-[10px] uppercase text-muted-foreground font-bold truncate">Superficie</p>
                                        <p className="text-[10px] sm:text-sm font-semibold truncate">{hectareas} ha.</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Panel: Sanitary / PHI Alerts */}
                    <div className="w-[45%] max-w-[200px] sm:w-72 sm:max-w-none flex flex-col gap-2 pointer-events-auto max-h-[35vh] sm:max-h-[85vh] overflow-y-auto pr-0.5 scrollbar-hide shrink-0">
                        {phiStatus.isBlocked && (
                            <div className="bg-red-500/95 backdrop-blur-md text-white border border-red-600 shadow-xl rounded-xl p-2.5 sm:p-4 transition-all animate-in slide-in-from-right shrink-0">
                                <div className="flex items-center gap-1 sm:gap-2 font-bold text-[10px] sm:text-sm uppercase mb-1 sm:mb-2">
                                    <AlertTriangle className="h-3.5 w-3.5 sm:h-5 sm:w-5 animate-pulse shrink-0" />
                                    <span className="truncate">PHI BLOQUEADO</span>
                                </div>
                                <p className="text-xs sm:text-sm font-medium truncate">{phiStatus.productName}</p>
                                <p className="text-[9px] sm:text-xs mt-1 sm:mt-2 opacity-90 truncate">
                                    Liberación: <span className="font-bold">{phiStatus.unlockDate?.toLocaleDateString('es-ES')}</span> 
                                </p>
                            </div>
                        )}

                        {lotSanityLogs.length > 0 && (
                            <div className="bg-background/95 dark:bg-slate-900/95 backdrop-blur-md border border-border shadow-xl rounded-xl p-2.5 sm:p-4 transition-all animate-in slide-in-from-right overflow-y-auto max-h-36 sm:max-h-48 shrink-0">
                                <h4 className="text-[9px] sm:text-xs uppercase text-red-600 font-bold mb-1.5 sm:mb-3 flex items-center gap-1">
                                    <AlertTriangle className="h-3 w-3 sm:h-4 sm:w-4 shrink-0" /> <span className="truncate">Alertas Sanitarias</span>
                                </h4>
                                <div className="space-y-1.5 sm:space-y-3">
                                    {lotSanityLogs.map((log, idx) => (
                                        <Dialog key={idx}>
                                            <DialogTrigger asChild>
                                                <div className="bg-red-50/70 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-1.5 sm:p-2 rounded-lg cursor-pointer hover:bg-red-100/50 dark:hover:bg-red-900/40 transition-colors pointer-events-auto">
                                                    <p className="text-[10px] sm:text-xs font-semibold text-red-800 dark:text-red-400 truncate">{log.product}</p>
                                                    <div className="flex justify-between items-center mt-0.5">
                                                        <p className="text-[8px] sm:text-[10px] text-gray-600 dark:text-gray-400 line-clamp-1 flex-1" title={log.notes}>{log.notes}</p>
                                                        <p className="text-[8px] sm:text-[10px] text-red-600/80 dark:text-red-400/80 font-medium ml-1 shrink-0">{format(new Date(log.date), "dd/MM")}</p>
                                                    </div>
                                                </div>
                                            </DialogTrigger>
                                            <DialogContent className="max-w-md pointer-events-auto z-[1000]">
                                                <DialogHeader>
                                                    <DialogTitle className="flex items-center gap-2 text-red-600">
                                                        <AlertTriangle className="h-5 w-5" /> Alerta Sanitaria
                                                    </DialogTitle>
                                                    <DialogDescription>
                                                        Detalles de la observación en el lote.
                                                    </DialogDescription>
                                                </DialogHeader>
                                                <div className="space-y-4 pt-2">
                                                    <div>
                                                        <p className="text-sm font-semibold text-muted-foreground">Problema / Producto</p>
                                                        <p className="text-lg font-bold">{log.product}</p>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div>
                                                            <p className="text-sm font-semibold text-muted-foreground">Fecha</p>
                                                            <p className="text-md">{format(new Date(log.date), "dd/MM/yyyy HH:mm")}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-semibold text-muted-foreground">Ingeniero</p>
                                                            <p className="text-md">{log.agronomistName}</p>
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-semibold text-muted-foreground">Notas</p>
                                                        <p className="text-md bg-muted p-3 rounded-lg whitespace-pre-wrap">{log.notes}</p>
                                                    </div>
                                                </div>
                                            </DialogContent>
                                        </Dialog>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Bottom Row: Right (History Summary Card) */}
                <div className="flex justify-end w-full pointer-events-none mt-auto pt-2">
                    <div className="bg-background/95 dark:bg-slate-900/95 backdrop-blur-md border border-border shadow-xl rounded-xl p-2.5 sm:p-4 transition-all animate-in slide-in-from-bottom pointer-events-auto w-auto max-w-[200px] sm:max-w-xs shrink-0">
                        <h4 className="text-[9px] sm:text-xs uppercase text-muted-foreground font-bold mb-1.5 sm:mb-3">Historial</h4>
                        <div className="space-y-1.5 sm:space-y-3">
                            <div className="flex items-center gap-2 sm:gap-3">
                                <div className="bg-blue-500/10 text-blue-600 p-1 sm:p-2 rounded-lg shrink-0">
                                    <Leaf className="h-3 w-3 sm:h-4 sm:w-4" />
                                </div>
                                <div className="min-w-0">
                                    <p className="font-bold text-[10px] sm:text-sm leading-tight truncate">{lotAgronomistLogs.length} Registros</p>
                                    <p className="text-[8px] sm:text-xs text-muted-foreground truncate hidden sm:block">Actividades Sanitarias</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 sm:gap-3">
                                <div className="bg-green-500/10 text-green-600 p-1 sm:p-2 rounded-lg shrink-0">
                                    <Notebook className="h-3 w-3 sm:h-4 sm:w-4" />
                                </div>
                                <div className="min-w-0">
                                    <p className="font-bold text-[10px] sm:text-sm leading-tight truncate">{lotPhenologyLogs.length} Fases</p>
                                    <p className="text-[8px] sm:text-xs text-muted-foreground truncate hidden sm:block">Estados Fenológicos</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const renderMarkers = () => {
         if (!geoJsonData || !geoJsonData.features) return null;

         return geoJsonData.features
            .filter((feature: any) => feature.geometry && feature.geometry.type === 'Point')
            .map((feature: any, index: number) => {
                const [lng, lat] = feature.geometry.coordinates;
                const title = feature.properties?.name || `Punto de interés ${index + 1}`;
                
                 return (
                    <Marker
                        key={`marker-${index}`}
                        position={{ lat, lng }}
                        title={title}
                    />
                 );
            });
    }

    if (loadError) {
        return <div>Error al cargar el mapa. Verifique la clave de API.</div>;
    }

    if (!isLoaded) {
        return <div>Cargando mapa...</div>;
    }

    return (
        <div className="relative w-full h-full">
            <GoogleMap
                mapContainerStyle={{
                    width: '100%',
                    height: '100%',
                }}
                center={center}
                zoom={16}
                onLoad={(map) => setMapInstance(map)}
                onClick={() => {
                    if (activeInfoWindow) {
                        setActiveInfoWindow(null);
                        fitMapToBounds();
                    }
                }}
                options={{
                    streetViewControl: false,
                    mapTypeControl: false,
                    fullscreenControl: false,
                    mapTypeId: 'satellite',
                    isFractionalZoomEnabled: true,
                }}
            >
                {renderPolygons()}
                {renderBatchLabels()}
                {renderInfoWindows()}
                {renderMarkers()}
                {renderHealthHotspots()}

                {!isOnline && (
                    <div className="absolute inset-x-0 bottom-12 flex justify-center z-[100] pointer-events-none">
                        <div className="bg-background/95 backdrop-blur-md border border-border shadow-2xl px-6 py-4 rounded-2xl flex flex-col items-center gap-2 max-w-[280px] pointer-events-auto">
                            <div className="bg-destructive/10 p-2 rounded-full text-destructive">
                                <WifiOff className="h-6 w-6" />
                            </div>
                            <div className="text-center">
                                <h3 className="font-bold text-sm">Modo Offline</h3>
                                <p className="text-[10px] text-muted-foreground">La capa satelital puede no cargar. Los datos de lotes y hotspots guardados localmente siguen visibles.</p>
                            </div>
                        </div>
                    </div>
                )}
            </GoogleMap>
            {renderHUD()}
        </div>
    );
};

export default MapComponent;
