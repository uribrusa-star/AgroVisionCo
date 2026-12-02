'use client';

import React, { useContext, useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { GoogleMap, useJsApiLoader, Polygon, Marker, InfoWindow, Circle, OverlayView } from '@react-google-maps/api';
import { AppDataContext } from '@/context/app-data-context';
import { Leaf, Notebook, AlertTriangle, X, WifiOff, ClipboardList, Sprout, Calendar, CheckCircle2, MapPin, ArrowUpRight, Clock, ChevronRight, User } from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';
import { es } from 'date-fns/locale';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { getOptimizedImageUrl } from '@/lib/image-optimizer';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { getSanitaryStatus, type SanitaryStatus } from '@/lib/types';
import { SanitaryStatusControl } from '@/components/sanitary-status-control';
import {
  computeMapLotAnalytics,
  extractGeoJsonLotId,
  getPolygonStyleForLayer,
  type MapLayerMode,
} from '@/lib/map-lot-analytics';

type MapProps = {
  center: {
    lat: number;
    lng: number;
  };
  geoJsonData?: any;
  compact?: boolean;
  layerMode?: MapLayerMode;
  onlyActiveHotspots?: boolean;
  selectedLotId?: string | null;
  onSelectLot?: (lotId: string | null) => void;
  showLegend?: boolean;
  showQuickActions?: boolean;
};

const libraries: ('drawing' | 'geometry')[] = ['drawing', 'geometry'];

const formatShortRelativeDate = (dateStr: string) => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'N/A';
  if (isToday(d)) return 'Hoy';
  if (isYesterday(d)) return 'Ayer';
  return format(d, 'dd/MM', { locale: es });
};

const MapComponent = ({
  center,
  geoJsonData,
  compact = false,
  layerMode = 'status',
  onlyActiveHotspots = true,
  selectedLotId,
  onSelectLot,
  showLegend = false,
  showQuickActions = false,
}: MapProps) => {
  const isOnline = useOnlineStatus();
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  const { harvests, agronomistLogs, phenologyLogs, batches, tasks, currentUser } = useContext(AppDataContext);
  const [activeInfoWindow, setActiveInfoWindow] = useState<string | null>(selectedLotId ?? null);
  const [mapInstance, setMapInstance] = useState<google.maps.Map | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string; date: string } | null>(null);

  const { lots, summary } = useMemo(
    () =>
      computeMapLotAnalytics({
        geoJsonData,
        batches: batches || [],
        harvests: harvests || [],
        agronomistLogs: agronomistLogs || [],
        phenologyLogs: phenologyLogs || [],
        tasks: tasks || [],
      }),
    [geoJsonData, batches, harvests, agronomistLogs, phenologyLogs, tasks]
  );

  const lotMapById = useMemo(() => {
    const map = new Map<string, (typeof lots)[number]>();
    lots.forEach((l) => map.set(l.id, l));
    return map;
  }, [lots]);

  const fitMapToBounds = React.useCallback(() => {
    if (!mapInstance || !geoJsonData || !geoJsonData.features || geoJsonData.features.length === 0) return;

    let hasPolygonBounds = false;
    const bounds = new window.google.maps.LatLngBounds();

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
          : { top: 40, bottom: 48, left: 40, right: 40 };

      mapInstance.fitBounds(bounds, padding);

      window.google.maps.event.addListenerOnce(mapInstance, 'idle', () => {
        const currentZoom = mapInstance.getZoom();
        if (currentZoom && currentZoom > 19) {
          mapInstance.setZoom(19);
        }
      });
    }
  }, [geoJsonData, mapInstance, compact]);

  const focusOnPolygon = React.useCallback(
    (paths: { lat: number; lng: number }[]) => {
      if (!mapInstance || !paths.length) return;

      const mapDiv = mapInstance.getDiv();
      const width = mapDiv?.clientWidth || window.innerWidth;
      const isMobile = width < 640;

      // En celular encuadramos todos los lotes a la derecha de la tarjeta izquierda
      // para poder cambiar entre cualquier lote con un toque sin cerrar la tarjeta.
      const targetBounds = new window.google.maps.LatLngBounds();
      if (isMobile && geoJsonData?.features?.length) {
        let addedAny = false;
        geoJsonData.features.forEach((feature: any) => {
          if (feature.geometry?.type === 'Polygon') {
            feature.geometry.coordinates[0].forEach((coord: [number, number]) => {
              targetBounds.extend({ lat: coord[1], lng: coord[0] });
              addedAny = true;
            });
          }
        });
        if (!addedAny) {
          paths.forEach((p) => targetBounds.extend(p));
        }
      } else {
        paths.forEach((p) => targetBounds.extend(p));
      }

      const padding = isMobile
        ? {
            top: 130,
            bottom: 68,
            left: Math.min(238, Math.round(width * 0.59)),
            right: 8,
          }
        : width >= 900
          ? {
              top: 48,
              bottom: 56,
              left: Math.min(275, Math.round(width * 0.24)),
              right: Math.min(260, Math.round(width * 0.22)),
            }
          : {
              top: 32,
              bottom: 44,
              left: Math.min(185, Math.round(width * 0.22)),
              right: Math.min(175, Math.round(width * 0.21)),
            };

      mapInstance.fitBounds(targetBounds, padding);

      const maxZoom = isMobile ? 18 : 19.3;
      window.google.maps.event.addListenerOnce(mapInstance, 'idle', () => {
        const currentZoom = mapInstance.getZoom();
        if (currentZoom && currentZoom > maxZoom) {
          mapInstance.setZoom(maxZoom);
        }
      });
    },
    [mapInstance, geoJsonData]
  );

  // Encuadre inicial cuando carga el mapa o cambian los polígonos
  useEffect(() => {
    fitMapToBounds();
  }, [fitMapToBounds]);

  // Sincronización cuando se selecciona un lote desde la tabla comparativa externa
  useEffect(() => {
    if (selectedLotId === undefined) return;
    setActiveInfoWindow(selectedLotId);

    if (!mapInstance) return;
    if (selectedLotId) {
      const targetLot = lotMapById.get(selectedLotId);
      if (targetLot?.paths?.length) {
        focusOnPolygon(targetLot.paths);
      }
    } else {
      fitMapToBounds();
    }
  }, [selectedLotId, mapInstance, lotMapById, focusOnPolygon, fitMapToBounds]);

  const handleSelectLotInternal = (lotId: string | null) => {
    setActiveInfoWindow(lotId);
    if (onSelectLot) {
      onSelectLot(lotId);
    }
  };

  const getHotspotColor = (type: string, status: SanitaryStatus) => {
    if (status === 'resolved') return '#FFFFFF';
    if (status === 'monitoring') return '#F59E0B';
    if (type.includes('Plaga')) return '#EF4444';
    if (type.includes('Enfermedad')) return '#F97316';
    if (type.includes('Deficiencia')) return '#EAB308';
    if (type.includes('Exceso')) return '#A855F7';
    return '#DC2626';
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

        const polygonId = extractGeoJsonLotId(feature, index);
        const lotData = lotMapById.get(polygonId);
        const isSelected = activeInfoWindow === polygonId;
        const polyStyle = getPolygonStyleForLayer(lotData, layerMode, summary, isSelected);

        return (
          <Polygon
            key={polygonId}
            paths={paths}
            options={polyStyle}
            onClick={() => {
              handleSelectLotInternal(polygonId);
              focusOnPolygon(paths);
            }}
          />
        );
      });
  };

  const renderHealthHotspots = () => {
    return (agronomistLogs || [])
      .filter((log) => {
        if (log.type !== 'Sanidad' || !log.latitude || !log.longitude) return false;
        const status = getSanitaryStatus(log);
        if (onlyActiveHotspots && status === 'resolved') return false;
        return true;
      })
      .map((log, index) => {
        const status = getSanitaryStatus(log);
        const color = getHotspotColor(log.product || '', status);
        const isResolved = status === 'resolved';
        const isMonitoring = status === 'monitoring';
        return (
          <Circle
            key={`hotspot-${log.id || index}`}
            center={{ lat: log.latitude!, lng: log.longitude! }}
            radius={isResolved ? 4 : isMonitoring ? 4.5 : 4.8}
            options={{
              fillColor: color,
              fillOpacity: isResolved ? 0.88 : isMonitoring ? 0.85 : 0.78,
              strokeColor: isResolved ? '#10B981' : '#FFFFFF',
              strokeOpacity: 1,
              strokeWeight: isResolved ? 2.2 : 1.75,
              zIndex: isResolved ? 5 : isMonitoring ? 7 : 9,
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
        const polygonId = extractGeoJsonLotId(feature, index);
        const labelText = polygonId.startsWith('polygon-') ? `Lote ${index + 1}` : polygonId;
        const isSelected = activeInfoWindow === polygonId;
        const lotData = lotMapById.get(polygonId);
        const isBlocked = Boolean(lotData?.phiStatus.isBlocked);

        const paths = feature.geometry.coordinates[0];
        const centerPoint = paths.reduce(
          (acc: { lat: number; lng: number }, curr: [number, number]) => ({
            lat: acc.lat + curr[1],
            lng: acc.lng + curr[0],
          }),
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
                  ? isBlocked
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
    if (!activeInfoWindow || !activeInfoWindow.startsWith('hotspot-')) return null;

    const logId = activeInfoWindow.replace('hotspot-', '');
    const log = agronomistLogs.find((l) => l.id === logId || `${agronomistLogs.indexOf(l)}` === logId);

    if (!log || !log.latitude || !log.longitude) return null;

    const legacyBatchId = (log as any).batchId as string | undefined;
    const status = getSanitaryStatus(log);
    const isResolved = status === 'resolved';
    const isMonitoring = status === 'monitoring';

    return (
      <InfoWindow
        position={{ lat: log.latitude, lng: log.longitude }}
        onCloseClick={() => setActiveInfoWindow(null)}
      >
        <div className="p-1.5 min-w-[215px] max-w-[260px] text-stone-900">
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-stone-200">
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className={`p-1 rounded-md shrink-0 ${
                  isResolved
                    ? 'bg-emerald-50 text-emerald-700'
                    : isMonitoring
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-red-50 text-red-600'
                }`}
              >
                {isResolved ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : isMonitoring ? (
                  <Clock className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
              </div>
              <h4 className="font-bold text-xs text-[#0D2618] truncate">
                {isResolved ? 'Foco Solucionado' : isMonitoring ? 'En Evaluación' : 'Foco Sanitario Activo'}
              </h4>
            </div>
            <span
              className={`text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-full border shrink-0 ${
                isResolved
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : isMonitoring
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {isResolved ? 'Solucionado' : isMonitoring ? 'Evaluando' : 'Activo'}
            </span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-stone-900 leading-snug">
              {log.product || 'Observación sanitaria'}
            </p>
            <div className="grid grid-cols-2 gap-2 bg-stone-50 p-2 rounded-lg border border-stone-200/80">
              <div>
                <p className="text-[9px] uppercase tracking-wider text-stone-500 font-semibold">Fecha</p>
                <p className="text-[11px] font-mono tabular-nums font-medium text-stone-800">
                  {format(new Date(log.date), 'dd/MM/yyyy')}
                </p>
              </div>
              {(log.batchIds && log.batchIds.length > 0) ? (
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-stone-500 font-semibold">Lotes</p>
                  <p className="text-[11px] font-semibold text-stone-800 truncate">{log.batchIds.join(', ')}</p>
                </div>
              ) : legacyBatchId ? (
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-stone-500 font-semibold">Lote</p>
                  <p className="text-[11px] font-semibold text-stone-800 truncate">{legacyBatchId}</p>
                </div>
              ) : null}
            </div>
            {log.notes && (
              <p className="text-[11px] text-stone-600 bg-stone-50 border border-stone-200/70 p-2 rounded-lg leading-snug">
                {log.notes}
              </p>
            )}
            {log.resolutionNotes && (
              <div className="bg-emerald-50/70 border border-emerald-200/80 p-2 rounded-lg">
                <p className="text-[9px] uppercase tracking-wider text-emerald-800 font-semibold">Seguimiento</p>
                <p className="text-[11px] text-emerald-950 leading-snug mt-0.5">{log.resolutionNotes}</p>
              </div>
            )}
          </div>
        </div>
      </InfoWindow>
    );
  };

  const renderLegend = () => {
    if (!showLegend) return null;

    return (
      <div className="absolute bottom-3 left-3 z-10 pointer-events-auto">
        <div className="bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-stone-200/90 dark:border-stone-700/80 rounded-xl px-3 py-2 shadow-sm text-[10px] sm:text-[11px]">
          <p className="font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider text-[9px] mb-1.5">
            Leyenda
          </p>

          {layerMode === 'yield' && (
            <div className="w-36 sm:w-44">
              <div
                className="h-2 w-full rounded-full"
                style={{ background: 'linear-gradient(90deg, #A7F3D0 0%, #34D399 35%, #059669 70%, #065F46 100%)' }}
              />
              <div className="flex justify-between text-[9px] text-stone-600 dark:text-stone-300 mt-1 font-medium">
                <span>Bajo</span>
                <span>Óptimo (kg/ha)</span>
              </div>
            </div>
          )}

          {layerMode === 'status' && (
            <div className="flex items-center gap-3 flex-wrap text-stone-700 dark:text-stone-300 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#4A90E2]" /> Habilitado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" /> Carencia PHI
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" /> Seleccionado
              </span>
            </div>
          )}

          {layerMode === 'phenology' && (
            <div className="flex items-center gap-2.5 flex-wrap text-stone-700 dark:text-stone-300 font-medium">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#65A30D]" /> Vegetativo
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#EAB308]" /> Floración
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#0284C7]" /> Fruto verde
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#E11D48]" /> Maduración
              </span>
            </div>
          )}

          {layerMode === 'alerts' && (
            <div className="flex items-center gap-3 flex-wrap text-stone-700 dark:text-stone-300 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" /> Al día
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" /> Tareas pendientes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" /> Foco / PHI
              </span>
            </div>
          )}

          {!onlyActiveHotspots && (
            <div className="flex items-center gap-2.5 flex-wrap pt-1.5 mt-1.5 border-t border-stone-200/80 dark:border-stone-700/80 text-[10px] text-stone-600 dark:text-stone-300 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500 border border-white shadow-2xs" /> Activo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500 border border-white shadow-2xs" /> En evaluación
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-white border-2 border-emerald-500" /> Solucionado
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHUD = () => {
    if (!activeInfoWindow || activeInfoWindow.startsWith('hotspot-')) return null;

    const lot = lotMapById.get(activeInfoWindow);
    if (!lot) return null;

    const sanityToDisplay = onlyActiveHotspots ? lot.activeSanityLogs : lot.allSanityLogs;
    const canLogHarvest = currentUser?.role === 'Productor' || currentUser?.role === 'Encargado' || currentUser?.role === 'SuperAdmin';

    return (
      <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2 sm:p-4 z-10 overflow-hidden">
        {/* Top Row: Left (Enriched Lot Card) & Right (PHI / Sanitary Alerts) */}
        <div className="flex flex-row justify-between items-start w-full gap-2 pointer-events-none">
          {/* Left Panel: Batch Intelligence Card */}
          <div className="w-[58%] max-w-[235px] sm:w-72 sm:max-w-none pointer-events-auto shrink-0">
            <div className="bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-stone-200 dark:border-stone-700 shadow-lg rounded-xl p-3 sm:p-4 transition-all animate-in slide-in-from-left">
              <div className="flex items-center justify-between mb-2 sm:mb-3 border-b border-stone-100 dark:border-stone-800 pb-1.5 sm:pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500 shrink-0" />
                  <h3 className="font-bold text-xs sm:text-base text-foreground truncate">
                    Lote: {lot.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectLotInternal(null);
                    fitMapToBounds();
                  }}
                  className="p-0.5 sm:p-1 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-md text-stone-400 hover:text-foreground transition-colors shrink-0"
                  title="Cerrar detalle"
                >
                  <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </button>
              </div>

              <div className="space-y-2.5 sm:space-y-3">
                {/* Rendimiento principal */}
                <div>
                  <p className="text-[9px] sm:text-[10px] uppercase tracking-wider text-stone-500 font-semibold">
                    Rendimiento Acumulado
                  </p>
                  <p className="font-bold font-mono tabular-nums text-base sm:text-xl text-foreground leading-tight mt-0.5">
                    {lot.totalKilos.toLocaleString('es-AR')} kg
                  </p>
                  <p className="text-[10px] sm:text-xs font-mono tabular-nums text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                    {lot.kgPerHa !== null ? `${lot.kgPerHa.toLocaleString('es-AR')} kg/ha` : `${lot.harvestCount} cosechas`}
                    {lot.gramsPerPlant !== null ? ` · ${lot.gramsPerPlant} g/pl` : ''}
                  </p>
                </div>

                {/* Grid 2x2 de datos clave */}
                <div className="grid grid-cols-2 gap-x-2 gap-y-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                  <div className="min-w-0">
                    <p className="text-[8.5px] sm:text-[10px] uppercase tracking-wider text-stone-400 font-semibold truncate">
                      Variedad
                    </p>
                    <p className="text-[10.5px] sm:text-xs font-semibold text-foreground truncate mt-0.5">
                      {lot.variety}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[8.5px] sm:text-[10px] uppercase tracking-wider text-stone-400 font-semibold truncate">
                      Superficie
                    </p>
                    <p className="text-[10.5px] sm:text-xs font-semibold font-mono tabular-nums text-foreground truncate mt-0.5">
                      {lot.areaHa > 0 ? `${lot.areaHa.toLocaleString('es-AR', { maximumFractionDigits: 2 })} ha` : 'N/A'}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[8.5px] sm:text-[10px] uppercase tracking-wider text-stone-400 font-semibold truncate">
                      Fenología
                    </p>
                    <p className="text-[10.5px] sm:text-xs font-semibold text-foreground truncate mt-0.5" title={lot.latestPhenology?.developmentState || 'Sin registros'}>
                      {lot.latestPhenology ? lot.latestPhenology.developmentState : 'Sin registros'}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[8.5px] sm:text-[10px] uppercase tracking-wider text-stone-400 font-semibold truncate">
                      Última Cosecha
                    </p>
                    <p className="text-[10.5px] sm:text-xs font-semibold font-mono tabular-nums text-foreground truncate mt-0.5">
                      {lot.lastHarvest
                        ? `${formatShortRelativeDate(lot.lastHarvest.date)} · ${lot.lastHarvest.kilograms.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`
                        : 'Sin datos'}
                    </p>
                  </div>
                </div>

                {/* Pill interactivo de Tareas Pendientes */}
                <div className="pt-1.5 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
                  {lot.pendingTasks.length > 0 ? (
                    <Dialog>
                      <DialogTrigger asChild>
                        <button
                          type="button"
                          className="w-full inline-flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-lg font-semibold border bg-amber-50 hover:bg-amber-100/80 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 transition-colors cursor-pointer pointer-events-auto"
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <ClipboardList className="h-3 w-3 shrink-0 text-amber-700 dark:text-amber-400" />
                            <span className="truncate">
                              {lot.pendingTasks.length}{' '}
                              {lot.pendingTasks.length === 1 ? 'tarea pendiente' : 'tareas pendientes'}
                            </span>
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        </button>
                      </DialogTrigger>
                      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[85vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl pointer-events-auto z-[1000] flex flex-col gap-0 [&>button]:text-white/80 [&>button]:hover:text-white">
                        <DialogHeader className="p-4 sm:px-5 sm:py-3.5 pr-12 bg-[#0D2618] text-white space-y-0 text-left shrink-0">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 border border-white/15 text-white flex items-center justify-center shrink-0">
                              <ClipboardList className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1 text-left">
                              <div className="flex items-center gap-2 flex-wrap">
                                <DialogTitle className="text-sm sm:text-base font-semibold tracking-tight text-white">
                                  Tareas Pendientes
                                </DialogTitle>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/40 font-mono tabular-nums">
                                  {lot.pendingTasks.length}
                                </span>
                              </div>
                              <DialogDescription className="text-[11px] text-stone-300 mt-0.5 truncate text-left">
                                Lote {lot.label} • {lot.variety}
                              </DialogDescription>
                            </div>
                          </div>
                        </DialogHeader>

                        <div className="p-4 sm:p-5 space-y-2.5 bg-white dark:bg-stone-950 overflow-y-auto flex-1">
                          {lot.pendingTasks.map((task) => {
                            const priorityClass =
                              task.priority === 'alta'
                                ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900'
                                : task.priority === 'media'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                  : 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700';

                            const statusLabel = task.status === 'in-progress' ? 'En curso' : 'Pendiente';

                            return (
                              <div
                                key={task.id}
                                className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-xs sm:text-sm font-bold text-foreground leading-snug">
                                    {task.title}
                                  </p>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <span
                                      className={`text-[9.5px] font-semibold uppercase px-1.5 py-0.5 rounded-full border ${priorityClass}`}
                                    >
                                      {task.priority}
                                    </span>
                                    <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full border bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700">
                                      {statusLabel}
                                    </span>
                                  </div>
                                </div>

                                {task.description && (
                                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed whitespace-pre-wrap">
                                    {task.description}
                                  </p>
                                )}

                                <div className="flex items-center flex-wrap gap-x-3 gap-y-1 pt-1.5 border-t border-stone-200/70 dark:border-stone-800 text-[10.5px] text-stone-500 dark:text-stone-400">
                                  {task.assignedTo?.name && (
                                    <span className="inline-flex items-center gap-1">
                                      <User className="h-3 w-3 shrink-0" />
                                      <span>{task.assignedTo.name}</span>
                                    </span>
                                  )}
                                  {task.dueDate && (
                                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                      <Calendar className="h-3 w-3 shrink-0" />
                                      <span>Vence: {format(new Date(task.dueDate), 'dd/MM/yyyy')}</span>
                                    </span>
                                  )}
                                </div>

                                {task.materials && task.materials.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-1">
                                    {task.materials.map((m, i) => (
                                      <span
                                        key={i}
                                        className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300"
                                      >
                                        {m.name} · {m.quantity}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="px-4 sm:px-5 py-3 bg-stone-50/80 dark:bg-stone-900/60 border-t border-stone-200/80 dark:border-stone-800 flex items-center justify-between gap-2 shrink-0">
                          <span className="text-[11px] text-stone-500 dark:text-stone-400">
                            Gestioná o completá tareas en el panel
                          </span>
                          <Link
                            href="/tasks"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white transition-colors shrink-0"
                          >
                            <span>Ir a Tareas</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </DialogContent>
                    </Dialog>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-medium border bg-stone-50 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-400 dark:border-stone-700">
                      <ClipboardList className="h-3 w-3 shrink-0" />
                      Sin tareas pendientes
                    </span>
                  )}
                </div>

                {/* Accesos rápidos (solo en vista Mapa dedicada) */}
                {showQuickActions && (
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {canLogHarvest && (
                      <Link
                        href="/data-entry"
                        className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-[10.5px] font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white transition-colors"
                      >
                        <Sprout className="h-3 w-3 shrink-0" />
                        <span className="truncate">Cargar cosecha</span>
                      </Link>
                    )}
                    <Link
                      href="/engineer-log"
                      className={`inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-[10.5px] font-semibold border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors ${
                        !canLogHarvest ? 'col-span-2' : ''
                      }`}
                    >
                      <Notebook className="h-3 w-3 shrink-0" />
                      <span className="truncate">Bitácora</span>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Panel: Sanitary / PHI Alerts */}
          <div className="w-[40%] max-w-[195px] sm:w-68 flex flex-col gap-2 pointer-events-auto max-h-[38vh] sm:max-h-[75vh] overflow-y-auto pr-0.5 scrollbar-hide shrink-0">
            {lot.phiStatus.isBlocked && (
              <div className="bg-red-600/95 backdrop-blur-md text-white border border-red-700 shadow-lg rounded-xl p-2.5 sm:p-3.5 transition-all animate-in slide-in-from-right shrink-0">
                <div className="flex items-center gap-1.5 font-bold text-[10px] sm:text-xs uppercase mb-1">
                  <AlertTriangle className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                  <span className="truncate">Carencia PHI Activa</span>
                </div>
                <p className="text-[11px] sm:text-xs font-medium truncate">{lot.phiStatus.productName}</p>
                <p className="text-[9.5px] sm:text-[11px] mt-1 opacity-90 truncate font-mono">
                  Libera: <span className="font-bold">{lot.phiStatus.unlockDate?.toLocaleDateString('es-ES')}</span>
                </p>
              </div>
            )}

            {sanityToDisplay.length > 0 && (
              <div className="bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-stone-200 dark:border-stone-700 shadow-lg rounded-xl p-2.5 sm:p-3.5 transition-all animate-in slide-in-from-right overflow-y-auto max-h-36 sm:max-h-48 shrink-0">
                <h4 className="text-[9.5px] sm:text-[11px] uppercase tracking-wider text-stone-700 dark:text-stone-300 font-bold mb-1.5 sm:mb-2.5 flex items-center gap-1.5">
                  <AlertTriangle className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-red-600 shrink-0" />
                  <span className="truncate">
                    {onlyActiveHotspots ? 'Focos Activos' : 'Historial Sanitario'} ({sanityToDisplay.length})
                  </span>
                </h4>
                <div className="space-y-1.5">
                  {sanityToDisplay.map((log, idx) => {
                    const status = getSanitaryStatus(log);
                    const isResolved = status === 'resolved';
                    const isMonitoring = status === 'monitoring';

                    return (
                      <Dialog key={log.id || idx}>
                        <DialogTrigger asChild>
                          <div
                            className={`p-2 rounded-lg cursor-pointer transition-colors pointer-events-auto border ${
                              isResolved
                                ? 'bg-stone-50/90 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 hover:bg-stone-100/80 dark:hover:bg-stone-800'
                                : isMonitoring
                                  ? 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-200/90 dark:border-amber-800/70 hover:bg-amber-100/60 dark:hover:bg-amber-950/50'
                                  : 'bg-red-50/75 dark:bg-red-950/35 border-red-200/80 dark:border-red-900/60 hover:bg-red-100/60 dark:hover:bg-red-950/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <p
                                className={`text-[10px] sm:text-xs font-semibold truncate ${
                                  isResolved
                                    ? 'text-stone-800 dark:text-stone-200'
                                    : isMonitoring
                                      ? 'text-amber-900 dark:text-amber-300'
                                      : 'text-red-900 dark:text-red-300'
                                }`}
                              >
                                {log.product || 'Observación'}
                              </p>
                              {isResolved && (
                                <span className="text-[8.5px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.2 rounded-full shrink-0">
                                  Solucionado
                                </span>
                              )}
                              {isMonitoring && (
                                <span className="text-[8.5px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-1.5 py-0.2 rounded-full shrink-0">
                                  Evaluando
                                </span>
                              )}
                            </div>
                            <div className="flex justify-between items-center mt-0.5 gap-1">
                              <p className="text-[8.5px] sm:text-[10px] text-stone-600 dark:text-stone-400 line-clamp-1 flex-1" title={log.notes}>
                                {log.notes}
                              </p>
                              <p className="text-[8.5px] sm:text-[10px] text-stone-500 dark:text-stone-400 font-mono tabular-nums shrink-0">
                                {format(new Date(log.date), 'dd/MM')}
                              </p>
                            </div>
                          </div>
                        </DialogTrigger>
                        <DialogContent className="w-[95vw] sm:max-w-xl max-h-[88vh] p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl pointer-events-auto z-[1000] flex flex-col gap-0 [&>button]:text-white/80 [&>button]:hover:text-white">
                          {/* Cabecera formal AgTech B2B (fija arriba) */}
                          <DialogHeader className="p-4 sm:px-5 sm:py-3.5 pr-12 bg-[#0D2618] text-white space-y-0 text-left shrink-0">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/10 border border-white/15 text-white flex items-center justify-center shrink-0">
                                {isResolved ? (
                                  <CheckCircle2 className="h-4 w-4" />
                                ) : isMonitoring ? (
                                  <Clock className="h-4 w-4" />
                                ) : (
                                  <AlertTriangle className="h-4 w-4" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1 text-left">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <DialogTitle className="text-sm sm:text-base font-semibold tracking-tight text-white">
                                    {isResolved
                                      ? 'Foco Sanitario Solucionado'
                                      : isMonitoring
                                        ? 'Foco Sanitario en Evaluación'
                                        : 'Alerta Sanitaria Activa'}
                                  </DialogTitle>
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      isResolved
                                        ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                                        : isMonitoring
                                          ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                                          : 'bg-red-500/20 text-red-200 border-red-400/40'
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        isResolved ? 'bg-emerald-400' : isMonitoring ? 'bg-amber-400' : 'bg-red-400'
                                      }`}
                                    />
                                    {isResolved ? 'Solucionado' : isMonitoring ? 'En evaluación' : 'Activo'}
                                  </span>
                                </div>
                                <DialogDescription className="text-[11px] text-stone-300 mt-0.5 truncate text-left">
                                  Lote {lot.label} • {lot.variety}
                                </DialogDescription>
                              </div>
                            </div>
                          </DialogHeader>

                          {/* Cuerpo estructurado con scroll interno limpio */}
                          <div className="p-4 sm:p-5 space-y-3 bg-white dark:bg-stone-950 overflow-y-auto flex-1">
                            {/* Diagnóstico + Fecha + Seguimiento en fila superior compacta */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                              <div className="sm:col-span-6 p-3 rounded-xl bg-[#FAF9F6] dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                  Observación Detectada
                                </p>
                                <p className="text-sm font-bold text-foreground mt-1 leading-snug">
                                  {log.product || 'Observación sanitaria'}
                                </p>
                              </div>

                              <div className="sm:col-span-3 p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                  Registro
                                </p>
                                <p className="text-xs font-mono tabular-nums font-semibold text-foreground mt-1">
                                  {format(new Date(log.date), 'dd/MM/yyyy')}
                                </p>
                                <p className="text-[10px] font-mono tabular-nums text-stone-500 mt-0.5">
                                  {format(new Date(log.date), 'HH:mm')} hs
                                </p>
                              </div>

                              <div className="sm:col-span-3 p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                  Seguimiento
                                </p>
                                <div className="mt-1">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                                      isResolved
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                        : isMonitoring
                                          ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                          : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900'
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        isResolved ? 'bg-emerald-600' : isMonitoring ? 'bg-amber-500' : 'bg-red-600'
                                      }`}
                                    />
                                    {isResolved ? 'Solucionado' : isMonitoring ? 'Evaluando' : 'Activo'}
                                  </span>
                                </div>
                                {isResolved && log.resolvedAt && (
                                  <p className="text-[9.5px] font-mono tabular-nums text-stone-500 mt-1">
                                    {format(new Date(log.resolvedAt), 'dd/MM/yy')}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Notas técnicas */}
                            {log.notes && (
                              <div className="p-3 rounded-xl bg-stone-50/70 dark:bg-stone-900/60 border border-stone-200/70 dark:border-stone-800">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                  Detalle e Incidencia
                                </p>
                                <p className="text-xs sm:text-[13px] text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-wrap mt-1">
                                  {log.notes}
                                </p>
                              </div>
                            )}

                            {/* Evidencia fotográfica si existe */}
                            {log.images && log.images.length > 0 && (
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5">
                                  Evidencia Fotográfica
                                </p>
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                  {log.images.slice(0, 4).map((img, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() =>
                                        setLightboxImage({
                                          url: img.url,
                                          title: log.product || `Evidencia — Lote ${lot.label}`,
                                          date: format(new Date(log.date), 'dd/MM/yyyy HH:mm'),
                                        })
                                      }
                                      className="relative h-20 sm:h-24 rounded-lg overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-100 block group cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0D2618]"
                                    >
                                      <img
                                        src={getOptimizedImageUrl(img.url, { width: 320, quality: 75 })}
                                        alt={`Evidencia ${i + 1}`}
                                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                        loading="lazy"
                                        onError={(e) => {
                                          const target = e.target as HTMLImageElement;
                                          if (target.src !== img.url) target.src = img.url;
                                        }}
                                      />
                                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                        <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white text-[10px] font-medium px-2 py-0.5 rounded">
                                          Ampliar
                                        </span>
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Control de estado y seguimiento sanitario (Ingeniero Agrónomo y Productor) */}
                            <SanitaryStatusControl log={log} />
                          </div>

                        {/* Pie fijo abajo con coordenadas GPS y acceso a Bitácora */}
                        <div className="px-4 sm:px-5 py-3 bg-stone-50/80 dark:bg-stone-900/60 border-t border-stone-200/80 dark:border-stone-800 flex items-center justify-between gap-2 shrink-0">
                          {log.latitude && log.longitude ? (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${log.latitude},${log.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-stone-500 hover:text-foreground transition-colors truncate"
                            >
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              <span>{log.latitude.toFixed(5)}, {log.longitude.toFixed(5)}</span>
                            </a>
                          ) : (
                            <span className="text-[11px] text-stone-400">Sin coordenadas GPS</span>
                          )}

                          <Link
                            href="/engineer-log"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0D2618] hover:bg-[#153e27] text-white transition-colors shrink-0"
                          >
                            <span>Ir a Bitácora</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </DialogContent>
                    </Dialog>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Row: Right compact history pill */}
        <div className="flex justify-end w-full pointer-events-none mt-auto pt-2">
          <div className="hidden sm:flex items-center gap-3 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-stone-200 dark:border-stone-700 shadow-md rounded-xl px-3 py-2 pointer-events-auto text-xs">
            <span className="inline-flex items-center gap-1.5 text-stone-700 dark:text-stone-300 font-medium">
              <Leaf className="h-3.5 w-3.5 text-stone-500" />
              <strong className="font-mono tabular-nums">{lot.agronomistLogsCount}</strong> registros agronómicos
            </span>
            <span className="text-stone-300 dark:text-stone-700">•</span>
            <span className="inline-flex items-center gap-1.5 text-stone-700 dark:text-stone-300 font-medium">
              <Calendar className="h-3.5 w-3.5 text-stone-500" />
              <strong className="font-mono tabular-nums">{lot.phenologyCount}</strong> fenologías
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderMarkers = () => {
    if (!geoJsonData || !geoJsonData.features) return null;

    return geoJsonData.features
      .filter((feature: any) => feature.geometry && feature.geometry.type === 'Point')
      .map((feature: any, index: number) => {
        const [lng, lat] = feature.geometry.coordinates;
        const title = feature.properties?.name || `Punto de interés ${index + 1}`;

        return <Marker key={`marker-${index}`} position={{ lat, lng }} title={title} />;
      });
  };

  if (loadError) {
    return <div className="p-4 text-xs text-muted-foreground">Error al cargar el mapa. Verifique la clave de API.</div>;
  }

  if (!isLoaded) {
    return <div className="p-4 text-xs text-muted-foreground">Cargando mapa...</div>;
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
            handleSelectLotInternal(null);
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
                <p className="text-[10px] text-muted-foreground">
                  La capa satelital puede no cargar. Los datos de lotes y hotspots guardados localmente siguen visibles.
                </p>
              </div>
            </div>
          </div>
        )}
      </GoogleMap>

      {renderHUD()}
      {renderLegend()}

      {/* Visor de Evidencia Fotográfica estilo Lightbox (fondo oscuro igual a Historia de tu Frutilla) */}
      <Dialog open={!!lightboxImage} onOpenChange={(open) => !open && setLightboxImage(null)}>
        <DialogContent className="max-w-4xl w-[95vw] p-0 overflow-hidden bg-black/95 border-none shadow-2xl z-[1100] [&>button]:z-[1200] [&>button]:text-white [&>button]:bg-white/20 [&>button]:hover:bg-white/40">
          <DialogHeader className="absolute top-0 left-0 right-14 z-10 p-4 bg-gradient-to-b from-black/70 to-transparent text-white pointer-events-none">
            <DialogTitle className="text-sm sm:text-base font-semibold flex items-center gap-2 flex-wrap">
              <span>{lightboxImage?.title}</span>
              {lightboxImage?.date && (
                <span className="text-xs font-normal font-mono opacity-80">— {lightboxImage.date}</span>
              )}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Vista ampliada de la evidencia fotográfica sanitaria.
            </DialogDescription>
          </DialogHeader>
          <div className="relative w-full h-[80vh] flex items-center justify-center p-2 sm:p-4">
            {lightboxImage && (
              <img
                src={getOptimizedImageUrl(lightboxImage.url, { width: 1200, quality: 82 })}
                alt={lightboxImage.title}
                className="max-w-full max-h-[78vh] object-contain rounded-lg"
                loading="eager"
                decoding="async"
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  if (target.src !== lightboxImage.url) target.src = lightboxImage.url;
                }}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MapComponent;
