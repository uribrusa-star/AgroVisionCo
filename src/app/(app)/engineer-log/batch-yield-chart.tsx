
'use client';

import React, { useContext } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from '@/components/ui/skeleton';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Bar, BarChart as RechartsBarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';

const chartConfig = {
  kilograms: {
    label: "Kilogramos",
    color: "hsl(var(--chart-1))",
  },
};

function BatchYieldChartComponent() {
  const { loading, harvests } = useContext(AppDataContext);

  const harvestedBatchIds = [...new Set(harvests.flatMap(h => h.batchNumber.split(',').map(s => s.trim())))];
  
  // We want to show latest harvested batches, so we need to find the latest harvest date for each batch
  const batchLastHarvestDates = harvestedBatchIds.map(batchId => {
      const dates = harvests.filter(h => h.batchNumber === batchId || h.batchNumber.split(',').map(s => s.trim()).includes(batchId)).map(h => new Date(h.date).getTime());
      return { batchId, lastDate: Math.max(...dates) };
  })
  .sort((a,b) => b.lastDate - a.lastDate)
  .slice(0,10);

  const chartData = batchLastHarvestDates.map(batchInfo => {
    const batchHarvests = harvests.filter(h => h.batchNumber === batchInfo.batchId || h.batchNumber.split(',').map(s => s.trim()).includes(batchInfo.batchId));
    const totalKilos = batchHarvests.reduce((sum, h) => sum + h.kilograms, 0);
    return {
      batch: batchInfo.batchId,
      kilograms: Math.round(totalKilos * 10) / 10,
    };
  }).reverse(); // reverse to show chronologically

  if (loading) {
    return <Skeleton className="h-[220px] sm:h-[240px] w-full" />;
  }

  return (
    <Card className="hover:shadow-md transition-shadow duration-300">
      <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-2">
        <CardTitle className="text-sm sm:text-base font-semibold">Rendimiento por Lote</CardTitle>
        <CardDescription className="text-xs text-muted-foreground">Kilogramos cosechados de los últimos 10 lotes con actividad.</CardDescription>
      </CardHeader>
      <CardContent className="p-3.5 sm:p-4 pt-0 sm:pt-0">
         {chartData.length > 0 ? (
           <ChartContainer config={chartConfig} className="h-[200px] sm:h-[220px] w-full">
            <RechartsBarChart data={chartData} accessibilityLayer margin={{ top: 14, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="batch"
                tickLine={false}
                tickMargin={8}
                axisLine={false}
                tick={{ fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                width={74}
                tick={{ fontSize: 11 }}
                tickFormatter={(value) => {
                  const num = Number(value);
                  if (num >= 10000) return `${(num / 1000).toFixed(1)}k\u00A0kg`;
                  return `${num.toLocaleString('es-AR')}\u00A0kg`;
                }}
              />
              <ChartTooltip
                cursor={false}
                content={<ChartTooltipContent indicator="dot" />}
              />
              <Bar dataKey="kilograms" fill="var(--color-kilograms)" radius={4} />
            </RechartsBarChart>
          </ChartContainer>
         ) : (
          <div className="flex h-[200px] sm:h-[220px] w-full items-center justify-center">
            <p className="text-muted-foreground text-xs">No hay datos de lotes cosechados para mostrar.</p>
          </div>
         )}
      </CardContent>
    </Card>
  )
}
export const BatchYieldChart = React.memo(BatchYieldChartComponent);
