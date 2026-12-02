import type { AgronomistLog, Batch, Harvest, PhenologyLog, Task } from '@/lib/types';
import { getSanitaryStatus } from '@/lib/types';
import { getBatchPhiStatus } from '@/lib/phi-utils';

export type MapLayerMode = 'status' | 'yield' | 'phenology' | 'alerts';

export interface LotAnalytics {
  id: string;
  label: string;
  variety: string;
  areaHa: number;
  plantCount: number;
  totalKilos: number;
  harvestCount: number;
  kilosLast7Days: number;
  kgPerHa: number | null;
  gramsPerPlant: number | null;
  lastHarvest: { date: string; kilograms: number } | null;
  phiStatus: ReturnType<typeof getBatchPhiStatus>;
  activeSanityLogs: AgronomistLog[];
  allSanityLogs: AgronomistLog[];
  agronomistLogsCount: number;
  phenologyCount: number;
  latestPhenology: {
    developmentState: string;
    date: string;
    flowerCount?: number;
    fruitCount?: number;
  } | null;
  lastIrrigationOrApp: {
    date: string;
    type: string;
    product?: string;
  } | null;
  pendingTasks: Task[];
  paths: { lat: number; lng: number }[];
}

export interface FarmMapSummary {
  totalLots: number;
  enabledLots: number;
  phiBlockedLots: number;
  activeSanityCount: number;
  pendingLotTasksCount: number;
  avgKgPerHa: number | null;
  totalKilosLast7Days: number;
  totalKilos: number;
  minKgPerHa: number;
  maxKgPerHa: number;
  maxTotalKilos: number;
}

const cleanBatchId = (val: string) =>
  val ? val.toLowerCase().replace(/[^a-z0-9]/g, '') : '';

export function matchesBatchIdentifier(candidate: string | undefined, targetLotId: string): boolean {
  if (!candidate || !targetLotId) return false;
  const targetClean = cleanBatchId(targetLotId);
  const targetStripped = targetClean.replace(/^l0+/, 'l');

  const parts = String(candidate)
    .split(/[,;/]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return parts.some((part) => {
    const partClean = cleanBatchId(part);
    const partStripped = partClean.replace(/^l0+/, 'l');
    return (
      partClean === targetClean ||
      partStripped === targetStripped ||
      (partClean.startsWith('l') && partClean.slice(1) === targetClean) ||
      (targetClean.startsWith('l') && targetClean.slice(1) === partClean)
    );
  });
}

export function extractGeoJsonLotId(feature: any, index: number): string {
  const properties = feature?.properties || {};
  return (
    Object.keys(properties).find((k) => k.startsWith('L')) ||
    properties.name ||
    properties.id ||
    `polygon-${index}`
  );
}

export function computeMapLotAnalytics(params: {
  geoJsonData: any;
  batches: Batch[];
  harvests: Harvest[];
  agronomistLogs: AgronomistLog[];
  phenologyLogs: PhenologyLog[];
  tasks: Task[];
}): { lots: LotAnalytics[]; summary: FarmMapSummary } {
  const { geoJsonData, batches = [], harvests = [], agronomistLogs = [], phenologyLogs = [], tasks = [] } = params;

  const polygonFeatures = (geoJsonData?.features || []).filter(
    (f: any) => f?.geometry && f.geometry.type === 'Polygon'
  );

  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const lots: LotAnalytics[] = polygonFeatures.map((feature: any, index: number) => {
    const id = extractGeoJsonLotId(feature, index);
    const label = id.startsWith('polygon-') ? `Lote ${index + 1}` : id;
    const props = feature.properties || {};
    const paths = (feature.geometry.coordinates[0] || []).map((coord: [number, number]) => ({
      lat: coord[1],
      lng: coord[0],
    }));

    // Match batch metadata
    const matchedBatch = batches.find((b) => matchesBatchIdentifier(b.id, id));
    let variety = 'Sin especificar';
    let areaHa = 0;
    let plantCount = 0;

    if (matchedBatch?.varieties && matchedBatch.varieties.length > 0) {
      const names = matchedBatch.varieties.map((v) => v.name?.trim()).filter(Boolean);
      if (names.length > 0) variety = names.join(', ');
      areaHa = matchedBatch.varieties.reduce((sum, v) => sum + (Number(v.area) || 0), 0);
      plantCount = matchedBatch.varieties.reduce((sum, v) => sum + (Number(v.plantCount) || 0), 0);
    }

    if (variety === 'Sin especificar') {
      const fallbackVar = props.variety || props.variedad || (matchedBatch as any)?.variety;
      if (fallbackVar && typeof fallbackVar === 'string' && fallbackVar.trim()) {
        variety = fallbackVar.trim();
      }
    }
    if (areaHa <= 0 && props.area) {
      areaHa = Number(props.area) || 0;
    }
    if (plantCount <= 0 && (props.plantCount || (matchedBatch as any)?.plantCount)) {
      plantCount = Number(props.plantCount || (matchedBatch as any)?.plantCount) || 0;
    }

    // Harvests for this lot
    const lotHarvests = harvests
      .filter((h) => matchesBatchIdentifier(h.batchNumber, id))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const totalKilos = lotHarvests.reduce((sum, h) => sum + (Number(h.kilograms) || 0), 0);
    const kilosLast7Days = lotHarvests
      .filter((h) => {
        const ts = new Date(h.date).getTime();
        return !isNaN(ts) && now - ts <= sevenDaysMs;
      })
      .reduce((sum, h) => sum + (Number(h.kilograms) || 0), 0);

    const lastHarvest = lotHarvests.length > 0
      ? { date: lotHarvests[0].date, kilograms: Number(lotHarvests[0].kilograms) || 0 }
      : null;

    const kgPerHa = areaHa > 0 ? Math.round(totalKilos / areaHa) : null;
    const gramsPerPlant = plantCount > 0 ? Math.round((totalKilos * 1000) / plantCount) : null;

    // Agronomist logs
    const lotAgroLogs = agronomistLogs
      .filter((l) => {
        const listMatch = l.batchIds?.some((bid) => matchesBatchIdentifier(bid, id));
        const singleMatch = matchesBatchIdentifier((l as any).batchId, id);
        return Boolean(listMatch || singleMatch);
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const allSanityLogs = lotAgroLogs.filter((l) => l.type === 'Sanidad');
    const activeSanityLogs = allSanityLogs.filter((l) => getSanitaryStatus(l) !== 'resolved');

    const lastIrrigOrAppLog = lotAgroLogs.find(
      (l) => l.type === 'Riego' || l.type === 'Fumigación' || l.type === 'Fertilización'
    );
    const lastIrrigationOrApp = lastIrrigOrAppLog
      ? { date: lastIrrigOrAppLog.date, type: lastIrrigOrAppLog.type, product: lastIrrigOrAppLog.product }
      : null;

    const phiStatus = getBatchPhiStatus(id, agronomistLogs);

    // Phenology logs
    const lotPhenoLogs = phenologyLogs
      .filter((p) => {
        const listMatch = p.batchIds?.some((bid) => matchesBatchIdentifier(bid, id));
        const singleMatch = matchesBatchIdentifier((p as any).batchId, id);
        return Boolean(listMatch || singleMatch);
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const latestPhenology = lotPhenoLogs.length > 0
      ? {
          developmentState: lotPhenoLogs[0].developmentState,
          date: lotPhenoLogs[0].date,
          flowerCount: lotPhenoLogs[0].flowerCount,
          fruitCount: lotPhenoLogs[0].fruitCount,
        }
      : null;

    // Pending tasks
    const pendingTasks = tasks.filter((t) => {
      if (t.status === 'completed') return false;
      const listMatch = t.batchIds?.some((bid) => matchesBatchIdentifier(bid, id));
      const singleMatch = matchesBatchIdentifier(t.batchId, id);
      return Boolean(listMatch || singleMatch);
    });

    return {
      id,
      label,
      variety,
      areaHa: Math.round(areaHa * 100) / 100,
      plantCount,
      totalKilos: Math.round(totalKilos * 10) / 10,
      harvestCount: lotHarvests.length,
      kilosLast7Days: Math.round(kilosLast7Days * 10) / 10,
      kgPerHa,
      gramsPerPlant,
      lastHarvest,
      phiStatus,
      activeSanityLogs,
      allSanityLogs,
      agronomistLogsCount: lotAgroLogs.length,
      phenologyCount: lotPhenoLogs.length,
      latestPhenology,
      lastIrrigationOrApp,
      pendingTasks,
      paths,
    };
  });

  // Sort lots naturally by name/number (L001, L002, L003, L004)
  lots.sort((a, b) => a.label.localeCompare(b.label, 'es', { numeric: true }));

  const phiBlockedLots = lots.filter((l) => l.phiStatus.isBlocked).length;
  const enabledLots = lots.length - phiBlockedLots;

  // Farm-wide unresolved sanity logs (both active and monitoring)
  const activeSanityCount = agronomistLogs.filter(
    (l) => l.type === 'Sanidad' && getSanitaryStatus(l) !== 'resolved'
  ).length;

  // Deduplicated pending tasks linked to at least one lot
  const pendingTaskIds = new Set<string>();
  lots.forEach((l) => l.pendingTasks.forEach((t) => pendingTaskIds.add(t.id)));

  const lotsWithArea = lots.filter((l) => l.areaHa > 0);
  const totalAreaWithYield = lotsWithArea.reduce((s, l) => s + l.areaHa, 0);
  const totalKilosWithArea = lotsWithArea.reduce((s, l) => s + l.totalKilos, 0);
  const avgKgPerHa = totalAreaWithYield > 0 ? Math.round(totalKilosWithArea / totalAreaWithYield) : null;

  const kgPerHaValues = lots.map((l) => l.kgPerHa).filter((v): v is number => v !== null && v > 0);
  const minKgPerHa = kgPerHaValues.length > 0 ? Math.min(...kgPerHaValues) : 0;
  const maxKgPerHa = kgPerHaValues.length > 0 ? Math.max(...kgPerHaValues) : 0;
  const maxTotalKilos = lots.reduce((max, l) => Math.max(max, l.totalKilos), 0);

  // Sumar directamente desde harvests (igual que Cosecha Total en Panel de Control)
  // para evitar duplicar cosechas asignadas a múltiples lotes o excluir lotes sin polígono.
  const totalKilos =
    Math.round(harvests.reduce((s, h) => s + (Number(h.kilograms) || 0), 0) * 10) / 10;
  const totalKilosLast7Days =
    Math.round(
      harvests
        .filter((h) => {
          const ts = new Date(h.date).getTime();
          return !isNaN(ts) && now - ts <= sevenDaysMs;
        })
        .reduce((s, h) => s + (Number(h.kilograms) || 0), 0) * 10
    ) / 10;

  return {
    lots,
    summary: {
      totalLots: lots.length,
      enabledLots,
      phiBlockedLots,
      activeSanityCount,
      pendingLotTasksCount: pendingTaskIds.size,
      avgKgPerHa,
      totalKilosLast7Days,
      totalKilos,
      minKgPerHa,
      maxKgPerHa,
      maxTotalKilos,
    },
  };
}

export function getPolygonStyleForLayer(
  lot: LotAnalytics | undefined,
  layerMode: MapLayerMode,
  summary: FarmMapSummary,
  isSelected: boolean
): {
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeOpacity: number;
  strokeWeight: number;
  zIndex: number;
} {
  const isBlocked = Boolean(lot?.phiStatus.isBlocked);

  // Selected state always stands out unmistakably
  if (isSelected) {
    if (isBlocked) {
      return {
        fillColor: '#DC2626',
        fillOpacity: 0.55,
        strokeColor: '#FDE047',
        strokeOpacity: 1,
        strokeWeight: 4,
        zIndex: 10,
      };
    }
    return {
      fillColor: '#F59E0B',
      fillOpacity: 0.44,
      strokeColor: '#FBBF24',
      strokeOpacity: 1,
      strokeWeight: 3.5,
      zIndex: 10,
    };
  }

  if (!lot) {
    return {
      fillColor: '#4A90E2',
      fillOpacity: 0.16,
      strokeColor: '#4A90E2',
      strokeOpacity: 0.9,
      strokeWeight: 2,
      zIndex: 1,
    };
  }

  if (layerMode === 'yield') {
    const metric = lot.totalKilos;
    const maxVal = summary.maxTotalKilos;

    if (metric <= 0 || maxVal <= 0) {
      return {
        fillColor: '#94A3B8',
        fillOpacity: 0.22,
        strokeColor: '#CBD5E1',
        strokeOpacity: 0.9,
        strokeWeight: 2,
        zIndex: 1,
      };
    }

    const ratio = metric / maxVal;
    if (ratio >= 0.78) {
      return { fillColor: '#065F46', fillOpacity: 0.48, strokeColor: '#34D399', strokeOpacity: 0.95, strokeWeight: 2.5, zIndex: 2 };
    }
    if (ratio >= 0.5) {
      return { fillColor: '#059669', fillOpacity: 0.38, strokeColor: '#6EE7B7', strokeOpacity: 0.95, strokeWeight: 2, zIndex: 2 };
    }
    if (ratio >= 0.25) {
      return { fillColor: '#34D399', fillOpacity: 0.3, strokeColor: '#A7F3D0', strokeOpacity: 0.9, strokeWeight: 2, zIndex: 1 };
    }
    return { fillColor: '#A7F3D0', fillOpacity: 0.24, strokeColor: '#D1FAE5', strokeOpacity: 0.9, strokeWeight: 2, zIndex: 1 };
  }

  if (layerMode === 'phenology') {
    const state = (lot.latestPhenology?.developmentState || '').toLowerCase();
    if (!state) {
      return { fillColor: '#94A3B8', fillOpacity: 0.2, strokeColor: '#CBD5E1', strokeOpacity: 0.9, strokeWeight: 2, zIndex: 1 };
    }
    if (state.includes('madur') || state.includes('vire') || state.includes('color')) {
      return { fillColor: '#E11D48', fillOpacity: 0.38, strokeColor: '#FDA4AF', strokeOpacity: 0.95, strokeWeight: 2.5, zIndex: 2 };
    }
    if (state.includes('fruto') || state.includes('fructif')) {
      return { fillColor: '#0284C7', fillOpacity: 0.34, strokeColor: '#7DD3FC', strokeOpacity: 0.95, strokeWeight: 2, zIndex: 2 };
    }
    if (state.includes('flor') || state.includes('petalo')) {
      return { fillColor: '#EAB308', fillOpacity: 0.34, strokeColor: '#FEF08A', strokeOpacity: 0.95, strokeWeight: 2, zIndex: 2 };
    }
    return { fillColor: '#65A30D', fillOpacity: 0.32, strokeColor: '#BEF264', strokeOpacity: 0.95, strokeWeight: 2, zIndex: 1 };
  }

  if (layerMode === 'alerts') {
    if (isBlocked || lot.activeSanityLogs.length > 0) {
      return { fillColor: '#EF4444', fillOpacity: 0.4, strokeColor: '#FCA5A5', strokeOpacity: 0.95, strokeWeight: 2.5, zIndex: 3 };
    }
    if (lot.pendingTasks.length > 0) {
      return { fillColor: '#F59E0B', fillOpacity: 0.32, strokeColor: '#FCD34D', strokeOpacity: 0.95, strokeWeight: 2.5, zIndex: 2 };
    }
    return { fillColor: '#10B981', fillOpacity: 0.22, strokeColor: '#6EE7B7', strokeOpacity: 0.9, strokeWeight: 2, zIndex: 1 };
  }

  // Default 'status' layer
  if (isBlocked) {
    return {
      fillColor: '#EF4444',
      fillOpacity: 0.38,
      strokeColor: '#EF4444',
      strokeOpacity: 0.95,
      strokeWeight: 2.5,
      zIndex: 2,
    };
  }
  return {
    fillColor: '#4A90E2',
    fillOpacity: 0.16,
    strokeColor: '#4A90E2',
    strokeOpacity: 0.9,
    strokeWeight: 2,
    zIndex: 1,
  };
}
