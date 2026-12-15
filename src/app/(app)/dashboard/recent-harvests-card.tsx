'use client';

import React, { useContext, useMemo, useState } from 'react';
import { Sprout } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';

function RecentHarvestsCardComponent() {
  const { loading, harvests, batches, collectorPaymentLogs } = useContext(AppDataContext);
  const [selectedLot, setSelectedLot] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState<number>(4);

  const sortedHarvests = useMemo(
    () => [...(harvests || [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [harvests]
  );

  // Lotes únicos presentes en cosechas
  const availableLots = useMemo(() => {
    const set = new Set<string>();
    sortedHarvests.forEach((h) => {
      (h.batchNumber || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((lot) => set.add(lot));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  }, [sortedHarvests]);

  // Mapa rápido de lote -> variedad
  const lotVarietyMap = useMemo(() => {
    const map = new Map<string, string>();
    (batches || []).forEach((b: any) => {
      const fromVarieties = (b.varieties || [])
        .map((v: any) => v?.name)
        .filter(Boolean)
        .join(', ');
      const variety = fromVarieties || b.variety || b.cropVariety || '';
      if (!variety) return;
      if (b.id) map.set(String(b.id).trim(), variety);
      if (b.batchNumber) map.set(String(b.batchNumber).trim(), variety);
      if (b.name) map.set(String(b.name).trim(), variety);
    });
    return map;
  }, [batches]);

  // Mapa rápido de harvestId -> horas trabajadas
  const harvestHoursMap = useMemo(() => {
    const map = new Map<string, number>();
    (collectorPaymentLogs || []).forEach((log) => {
      if (log.harvestId && log.hours > 0) {
        map.set(log.harvestId, log.hours);
      }
    });
    return map;
  }, [collectorPaymentLogs]);

  const filteredHarvests = useMemo(() => {
    if (selectedLot === 'all') return sortedHarvests;
    return sortedHarvests.filter((h) =>
      (h.batchNumber || '')
        .split(',')
        .map((s) => s.trim())
        .includes(selectedLot)
    );
  }, [sortedHarvests, selectedLot]);

  const displayedHarvests = useMemo(
    () => filteredHarvests.slice(0, visibleCount),
    [filteredHarvests, visibleCount]
  );

  const displayedSummary = useMemo(() => {
    let totalKg = 0;
    let maxKg = 0;
    for (const h of displayedHarvests) {
      const kg = Number(h.kilograms) || 0;
      totalKg += kg;
      if (kg > maxKg) maxKg = kg;
    }
    return { totalKg, maxKg, count: displayedHarvests.length };
  }, [displayedHarvests]);

  const formatShortDayMonth = (iso: string) =>
    new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' }).replace('.', '');

  return (
    <Card className="w-full shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
      <CardHeader className="px-4 sm:px-5 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-3">
        <div className="space-y-1">
          <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight flex items-center gap-2">
            <Sprout className="w-5 h-5 text-[#0D2618] dark:text-primary shrink-0" />
            <span className="truncate">Cosechas Recientes</span>
          </CardTitle>
          <div className="flex items-center justify-between gap-2">
            <CardDescription className="text-sm min-w-0">
              Últimas entradas registradas por lote.
            </CardDescription>
            {!loading && displayedSummary.count > 0 && (
              <span className="shrink-0 text-[11px] font-mono tabular-nums font-semibold px-2.5 py-1 rounded-full bg-[#FAF9F6] dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 text-[#0D2618] dark:text-stone-200">
                {displayedSummary.totalKg.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg · últ. {displayedSummary.count}
              </span>
            )}
          </div>
        </div>

        {/* Píldoras de filtro por lote */}
        {availableLots.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <button
              type="button"
              onClick={() => {
                setSelectedLot('all');
                setVisibleCount(4);
              }}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                selectedLot === 'all'
                  ? 'bg-[#0D2618] text-white border-[#0D2618] dark:bg-primary dark:border-primary shadow-2xs'
                  : 'bg-[#FAF9F6] text-stone-600 border-stone-200/90 hover:border-stone-300 dark:bg-stone-900 dark:text-stone-300 dark:border-stone-800'
              }`}
            >
              Todos
            </button>
            {availableLots.map((lot) => (
              <button
                key={lot}
                type="button"
                onClick={() => {
                  setSelectedLot(lot);
                  setVisibleCount(4);
                }}
                className={`shrink-0 px-3 py-1 rounded-full text-xs font-mono font-semibold transition-all cursor-pointer border ${
                  selectedLot === lot
                    ? 'bg-[#0D2618] text-white border-[#0D2618] dark:bg-primary dark:border-primary shadow-2xs'
                    : 'bg-[#FAF9F6] text-stone-600 border-stone-200/90 hover:border-stone-300 dark:bg-stone-900 dark:text-stone-300 dark:border-stone-800'
                }`}
              >
                {lot}
              </button>
            ))}
          </div>
        )}
      </CardHeader>

      <CardContent className="p-3 sm:p-4 space-y-2.5">
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[74px] w-full rounded-xl" />
            ))}
          </div>
        ) : displayedHarvests.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-8 px-4 bg-[#FAF9F6] dark:bg-stone-900/40 rounded-xl border border-dashed border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
            <Sprout className="h-6 w-6 mb-2 opacity-40" />
            <p className="text-sm font-medium">No hay cosechas recientes para mostrar.</p>
          </div>
        ) : (
          <>
            <div className="space-y-2.5">
              {displayedHarvests.map((harvest) => {
                const lotCodes = (harvest.batchNumber || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                const firstVariety = lotCodes.map((c) => lotVarietyMap.get(c)).find(Boolean);
                const hours = harvestHoursMap.get(harvest.id) || 0;
                const kgPerHour = hours > 0 ? harvest.kilograms / hours : null;
                const fillPct =
                  displayedSummary.maxKg > 0
                    ? Math.max(8, Math.min(100, Math.round((harvest.kilograms / displayedSummary.maxKg) * 100)))
                    : 0;

                return (
                  <div
                    key={harvest.id}
                    className="w-full max-w-full overflow-hidden rounded-xl border border-stone-200/85 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/50 px-3.5 py-3 space-y-2 transition-colors hover:border-[#0D2618]/30"
                  >
                    {/* Línea 1: Chips de Lote (+ variedad) y Kilos destacados */}
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        {lotCodes.length > 0 ? (
                          lotCodes.map((code) => (
                            <span
                              key={code}
                              className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#0D2618] dark:bg-primary text-white text-[10px] font-mono font-semibold tracking-tight shrink-0"
                            >
                              {code}
                            </span>
                          ))
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-[10px] font-mono font-semibold shrink-0">
                            Sin lote
                          </span>
                        )}
                        {firstVariety && (
                          <span className="text-xs text-stone-500 dark:text-stone-400 truncate">
                            · {firstVariety}
                          </span>
                        )}
                      </div>

                      <span className="shrink-0 font-mono tabular-nums font-bold text-sm sm:text-base text-[#0D2618] dark:text-stone-100">
                        {harvest.kilograms.toLocaleString('es-AR', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}{' '}
                        kg
                      </span>
                    </div>

                    {/* Línea 2: Recolector + Fecha y Rendimiento (kg/h) */}
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <p className="text-xs text-stone-600 dark:text-stone-400 truncate min-w-0">
                        {harvest.collector?.name || 'Recolector'} ·{' '}
                        <span className="font-mono tabular-nums">{formatShortDayMonth(harvest.date)}</span>
                      </p>

                      {kgPerHour !== null && (
                        <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-900/60 text-[11px] font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-300">
                          {kgPerHour.toLocaleString('es-AR', {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          })}{' '}
                          kg/h
                        </span>
                      )}
                    </div>

                    {/* Barra de proporción relativa */}
                    <div className="h-1.5 w-full rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0D2618] dark:bg-emerald-500 transition-all duration-300"
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredHarvests.length > visibleCount && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVisibleCount((prev) => prev + 6)}
                className="w-full h-9 text-xs font-semibold border-stone-200/90 bg-[#FAF9F6] hover:bg-stone-100 text-[#0D2618] dark:bg-stone-900 dark:text-stone-200 dark:border-stone-800 rounded-xl"
              >
                Ver más cosechas ({filteredHarvests.length - visibleCount} restantes)
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export const RecentHarvestsCard = React.memo(RecentHarvestsCardComponent);
