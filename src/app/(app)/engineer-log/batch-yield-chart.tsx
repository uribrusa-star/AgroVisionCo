'use client';

import React, { useContext, useMemo, useState } from 'react';
import { BarChart3, Info } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Bar, BarChart as RechartsBarChart, CartesianGrid, Cell, LabelList, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';

type ViewMode = 'total' | 'perPlant';

type LotMetric = {
  batch: string;
  kilograms: number;
  sharePct: number;
  plantCount: number;
  gramsPerPlant: number | null;
  variety: string;
  value: number;
  isLeader: boolean;
  subLabel: string;
};

const chartConfig = {
  value: {
    label: "Rendimiento",
    color: "#1E4631",
  },
};

function BatchYieldChartComponent({ isForPdf = false }: { isForPdf?: boolean }) {
  const { loading, harvests, batches } = useContext(AppDataContext);
  const [mode, setMode] = useState<ViewMode>('total');

  const { lotsData, hasSharedHarvests, hasAnyPlantCount } = useMemo(() => {
    if (!harvests || harvests.length === 0) {
      return { lotsData: [] as LotMetric[], hasSharedHarvests: false, hasAnyPlantCount: false };
    }

    // Mapa de lote -> plantas y variedad desde Establishment/Batches
    const plantMap = new Map<string, number>();
    const varietyMap = new Map<string, string>();
    (batches || []).forEach((b: any) => {
      const id = String(b.id || '').trim();
      if (!id) return;
      const fromVarieties = (b.varieties || []).reduce(
        (sum: number, v: any) => sum + (Number(v?.plantCount) || 0),
        0
      );
      const plants = fromVarieties > 0 ? fromVarieties : Number(b.plantCount) || 0;
      if (plants > 0) plantMap.set(id, plants);

      const varNames = (b.varieties || [])
        .map((v: any) => v?.name)
        .filter(Boolean)
        .join(', ');
      if (varNames) varietyMap.set(id, varNames);
    });

    const kilosByLot = new Map<string, number>();
    const lastDateByLot = new Map<string, number>();
    let sharedFound = false;

    harvests.forEach((h) => {
      const lotCodes = (h.batchNumber || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (lotCodes.length === 0) return;

      const kg = Number(h.kilograms) || 0;
      const ts = new Date(h.date).getTime() || 0;

      if (lotCodes.length === 1) {
        const lot = lotCodes[0];
        kilosByLot.set(lot, (kilosByLot.get(lot) || 0) + kg);
        lastDateByLot.set(lot, Math.max(lastDateByLot.get(lot) || 0, ts));
      } else {
        sharedFound = true;
        const allHavePlants = lotCodes.every((c) => (plantMap.get(c) || 0) > 0);
        const totalInvolvedPlants = allHavePlants
          ? lotCodes.reduce((sum, c) => sum + (plantMap.get(c) || 0), 0)
          : 0;

        lotCodes.forEach((lot) => {
          const share =
            allHavePlants && totalInvolvedPlants > 0
              ? (plantMap.get(lot) || 0) / totalInvolvedPlants
              : 1 / lotCodes.length;
          kilosByLot.set(lot, (kilosByLot.get(lot) || 0) + kg * share);
          lastDateByLot.set(lot, Math.max(lastDateByLot.get(lot) || 0, ts));
        });
      }
    });

    // Tomar hasta los últimos 10 lotes con actividad y ordenarlos naturalmente (L001, L002...)
    const topLotIds = Array.from(kilosByLot.keys())
      .sort((a, b) => (lastDateByLot.get(b) || 0) - (lastDateByLot.get(a) || 0))
      .slice(0, 10)
      .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));

    const grandTotalKg = topLotIds.reduce((sum, id) => sum + (kilosByLot.get(id) || 0), 0);

    const baseLots = topLotIds.map((id) => {
      const kg = Math.round((kilosByLot.get(id) || 0) * 10) / 10;
      const plantCount = plantMap.get(id) || 0;
      const gramsPerPlant = plantCount > 0 ? Math.round((kg * 1000) / plantCount) : null;
      const sharePct = grandTotalKg > 0 ? Math.round((kg / grandTotalKg) * 100) : 0;
      return {
        batch: id,
        kilograms: kg,
        sharePct,
        plantCount,
        gramsPerPlant,
        variety: varietyMap.get(id) || '',
      };
    });

    const anyPlants = baseLots.some((l) => l.plantCount > 0);
    return { lotsData: baseLots, hasSharedHarvests: sharedFound, hasAnyPlantCount: anyPlants };
  }, [harvests, batches]);

  const { chartData, leader, average } = useMemo(() => {
    const active =
      mode === 'perPlant'
        ? lotsData.filter((l) => l.gramsPerPlant !== null)
        : lotsData;

    if (active.length === 0) {
      return { chartData: [] as LotMetric[], leader: null as LotMetric | null, average: 0 };
    }

    const withValues = active.map((l) => ({
      ...l,
      value: mode === 'perPlant' ? (l.gramsPerPlant || 0) : Math.round(l.kilograms),
      subLabel:
        mode === 'perPlant'
          ? l.plantCount >= 1000
            ? `${(l.plantCount / 1000).toFixed(1)}k pl.`
            : `${l.plantCount} pl.`
          : `${l.sharePct}%`,
      isLeader: false,
    }));

    let maxVal = -1;
    let maxIdx = 0;
    let sumVal = 0;
    withValues.forEach((item, idx) => {
      sumVal += item.value;
      if (item.value > maxVal) {
        maxVal = item.value;
        maxIdx = idx;
      }
    });

    if (withValues.length > 0 && maxVal > 0) {
      withValues[maxIdx].isLeader = true;
    }

    return {
      chartData: withValues,
      leader: withValues[maxIdx] || null,
      average: Math.round(sumVal / withValues.length),
    };
  }, [lotsData, mode]);

  if (loading) {
    return <Skeleton className="h-[300px] sm:h-[320px] w-full rounded-xl" />;
  }

  const renderCustomXAxisTick = (props: any) => {
    const { x, y, payload } = props;
    const item = chartData.find((d) => d.batch === payload.value);
    return (
      <g transform={`translate(${x},${y})`}>
        <text
          x={0}
          y={0}
          dy={14}
          textAnchor="middle"
          className="fill-[#0D2618] dark:fill-stone-100 text-[11px] font-semibold"
        >
          {payload.value}
        </text>
        {item?.subLabel && (
          <text
            x={0}
            y={0}
            dy={28}
            textAnchor="middle"
            className="fill-stone-500 dark:fill-stone-400 text-[10px] font-mono"
          >
            {item.subLabel}
          </text>
        )}
      </g>
    );
  };

  const renderTopValueLabel = (props: any) => {
    const { x, y, width, value, index } = props;
    if (value === undefined || value === null || Number(value) <= 0) return null;
    const item = chartData[index];
    const isLeaderBar = item?.isLeader && chartData.length > 1;
    const formatted =
      mode === 'perPlant'
        ? `${Number(value).toLocaleString('es-AR')} g`
        : `${Number(value).toLocaleString('es-AR')} kg`;

    return (
      <g>
        {isLeaderBar && (
          <circle
            cx={x + width / 2 - (formatted.length * 3.1 + 6)}
            cy={y - 11}
            r={3}
            fill="#10b981"
          />
        )}
        <text
          x={x + width / 2 + (isLeaderBar ? 4 : 0)}
          y={y - 7}
          textAnchor="middle"
          className="fill-[#0D2618] dark:fill-stone-200 text-[10px] sm:text-[11px] font-mono font-semibold"
        >
          {formatted}
        </text>
      </g>
    );
  };

  if (isForPdf) {
    return (
      <Card className="w-full bg-white text-stone-900 border border-stone-200 shadow-none">
        <CardHeader className="p-3 pb-2 space-y-1.5 border-b border-stone-100">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold text-[#0D2618]">Rendimiento por Lote</CardTitle>
              <CardDescription className="text-xs text-stone-500">Comparativa acumulada de la temporada (kg).</CardDescription>
            </div>
            {leader && (
              <span className="shrink-0 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-[#FAF9F6] border border-stone-200 text-[#0D2618]">
                Líder: {leader.batch} ({leader.sharePct}%)
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-3 pt-2">
          {chartData.length > 0 ? (
            <ChartContainer config={chartConfig} className="aspect-auto h-[225px] w-full">
              <RechartsBarChart
                data={chartData}
                accessibilityLayer
                margin={{ top: 22, right: 8, left: 0, bottom: 18 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.5} />
                <XAxis
                  dataKey="batch"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  tick={renderCustomXAxisTick}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={4}
                  width={68}
                  tick={{ fontSize: 10 }}
                  tickFormatter={(value) => {
                    const num = Number(value);
                    if (num >= 10000) return `${(num / 1000).toFixed(1)}k\u00A0kg`;
                    return `${num.toLocaleString('es-AR')}\u00A0kg`;
                  }}
                />
                <Bar dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={64} isAnimationActive={false}>
                  {chartData.map((entry) => (
                    <Cell key={entry.batch} fill={entry.isLeader ? '#0D2618' : '#1E4631'} />
                  ))}
                  <LabelList dataKey="value" content={renderTopValueLabel} />
                </Bar>
              </RechartsBarChart>
            </ChartContainer>
          ) : (
            <div className="flex h-[200px] items-center justify-center text-xs text-stone-500">
              No hay datos de lotes cosechados.
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full shadow-sm border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary bg-white dark:bg-card">
      <CardHeader className="px-4 sm:px-5 py-4 border-b border-stone-100 dark:border-stone-800/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="space-y-1 min-w-0">
            <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#0D2618] dark:text-primary shrink-0" />
              <span className="truncate">Rendimiento por Lote</span>
            </CardTitle>
            <CardDescription className="text-sm">
              Comparativa acumulada de la temporada.
            </CardDescription>
          </div>

          {/* Toggle Total (kg) | g / planta */}
          <div className="grid grid-cols-2 p-0.5 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 h-8 w-full sm:w-48 shrink-0">
            <button
              type="button"
              onClick={() => setMode('total')}
              className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                mode === 'total'
                  ? 'bg-[#0D2618] text-white shadow-2xs dark:bg-primary'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              Total (kg)
            </button>
            <button
              type="button"
              onClick={() => setMode('perPlant')}
              className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                mode === 'perPlant'
                  ? 'bg-[#0D2618] text-white shadow-2xs dark:bg-primary'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              g / planta
            </button>
          </div>
        </div>

        {/* Tira KPI Líder y Promedio */}
        {leader && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 text-xs">
            <span className="font-mono tabular-nums text-stone-700 dark:text-stone-300">
              <span className="font-sans text-[11px] text-stone-500 mr-1.5">Líder:</span>
              <strong className="text-[#0D2618] dark:text-stone-100">{leader.batch}</strong>
              <span className="mx-1.5 text-stone-400">·</span>
              <strong className="text-[#0D2618] dark:text-emerald-400">
                {mode === 'perPlant'
                  ? `${leader.value.toLocaleString('es-AR')} g/pl`
                  : `${leader.value.toLocaleString('es-AR')} kg (${leader.sharePct}%)`}
              </strong>
            </span>
            <span className="text-stone-300 dark:text-stone-700 hidden sm:inline">•</span>
            <span className="font-mono tabular-nums text-stone-700 dark:text-stone-300">
              <span className="font-sans text-[11px] text-stone-500 mr-1.5">Promedio:</span>
              <strong className="text-[#0D2618] dark:text-stone-100">
                {mode === 'perPlant'
                  ? `${average.toLocaleString('es-AR')} g/pl`
                  : `${average.toLocaleString('es-AR')} kg/lote`}
              </strong>
            </span>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-3.5 sm:p-5 space-y-3">
        {chartData.length > 0 ? (
          <ChartContainer config={chartConfig} className="aspect-auto h-[230px] sm:h-[260px] w-full">
            <RechartsBarChart
              data={chartData}
              accessibilityLayer
              margin={{ top: 26, right: 12, left: 0, bottom: 20 }}
            >
              <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.5} />
              <XAxis
                dataKey="batch"
                tickLine={false}
                axisLine={false}
                interval={0}
                tick={renderCustomXAxisTick}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                width={74}
                tick={{ fontSize: 11 }}
                tickFormatter={(value) => {
                  const num = Number(value);
                  if (mode === 'perPlant') return `${num.toLocaleString('es-AR')}\u00A0g`;
                  if (num >= 10000) return `${(num / 1000).toFixed(1)}k\u00A0kg`;
                  return `${num.toLocaleString('es-AR')}\u00A0kg`;
                }}
              />
              <ChartTooltip
                cursor={{ fill: 'rgba(13, 38, 24, 0.05)' }}
                content={
                  <ChartTooltipContent
                    indicator="dot"
                    formatter={(val, _name, item) => {
                      const payload = item?.payload as LotMetric | undefined;
                      const unit = mode === 'perPlant' ? 'g / planta' : 'kg';
                      return (
                        <div className="flex flex-col gap-0.5 text-xs">
                          <span className="font-mono font-bold text-[#0D2618] dark:text-stone-100">
                            {Number(val).toLocaleString('es-AR')} {unit}
                          </span>
                          {payload?.variety && (
                            <span className="text-[11px] text-muted-foreground">{payload.variety}</span>
                          )}
                          {mode === 'total' && payload?.gramsPerPlant !== null && payload?.gramsPerPlant !== undefined && (
                            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                              ~{payload.gramsPerPlant.toLocaleString('es-AR')} g/planta
                            </span>
                          )}
                        </div>
                      );
                    }}
                  />
                }
              />
              <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={76}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.batch}
                    fill={entry.isLeader ? '#0D2618' : '#1E4631'}
                  />
                ))}
                <LabelList dataKey="value" content={renderTopValueLabel} />
              </Bar>
            </RechartsBarChart>
          </ChartContainer>
        ) : (
          <div className="flex flex-col h-[200px] w-full items-center justify-center text-center px-4 bg-[#FAF9F6] dark:bg-stone-900/40 rounded-xl border border-dashed border-stone-200 dark:border-stone-800">
            <BarChart3 className="h-6 w-6 mb-2 text-stone-400" />
            <p className="text-muted-foreground text-xs sm:text-sm font-medium">
              {mode === 'perPlant' && !hasAnyPlantCount
                ? 'Cargá la cantidad de plantas por lote en Establecimiento para ver el rendimiento en g/planta.'
                : 'No hay datos de lotes cosechados para mostrar.'}
            </p>
          </div>
        )}

        {(hasSharedHarvests || mode === 'perPlant') && chartData.length > 0 && (
          <div className="flex items-start gap-2 pt-1 text-[11px] text-stone-500 dark:text-stone-400 leading-snug">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-stone-400" />
            <span>
              Nota: En cosechas registradas en conjunto (ej. L003, L004), los kilos se estiman prorrateando según la cantidad de plantas de cada lote.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export const BatchYieldChart = React.memo(BatchYieldChartComponent);
