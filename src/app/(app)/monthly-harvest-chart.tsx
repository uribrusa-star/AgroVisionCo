
"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import type { Harvest } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import React, { useEffect, useState } from "react";

const chartConfig = {
  total: {
    label: "Total (kg)",
    color: "hsl(var(--chart-1))",
  },
};

const processHarvestsForChart = (harvests: Harvest[]) => {
    const monthlyData: { [key: string]: number } = {};
    const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

    harvests.forEach(harvest => {
        const monthIndex = new Date(harvest.date).getMonth();
        const monthName = monthNames[monthIndex];
        if (!monthlyData[monthName]) {
            monthlyData[monthName] = 0;
        }
        monthlyData[monthName] += harvest.kilograms;
    });

    return monthNames.map(month => ({
        month,
        total: Math.round((monthlyData[month] || 0) * 10) / 10,
    })).filter(d => d.total > 0);
};


function MonthlyHarvestChartComponent({ harvests, isForPdf = false }: { harvests: Harvest[]; isForPdf?: boolean }) {
  const [isClient, setIsClient] = useState(false);
  
  useEffect(() => {
    setIsClient(true);
  }, []);

  const chartData = processHarvestsForChart(harvests);
  
  if (!isClient) {
    return (
      <Card>
        <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-2">
          <CardTitle className="text-sm sm:text-base font-semibold">Cosecha Mensual</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">Total de kilogramos cosechados por mes.</CardDescription>
        </CardHeader>
        <CardContent className="p-3.5 sm:p-4 pt-0 sm:pt-0">
           <Skeleton className="h-[200px] sm:h-[220px] w-full" />
        </CardContent>
      </Card>
    )
  }

  if(chartData.length === 0) {
    return (
      <Card>
        <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-2">
          <CardTitle className="text-sm sm:text-base font-semibold">Cosecha Mensual</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">Total de kilogramos cosechados por mes.</CardDescription>
        </CardHeader>
        <CardContent className="flex h-[200px] sm:h-[220px] w-full items-center justify-center p-3.5 sm:p-4 pt-0 sm:pt-0">
            <p className="text-muted-foreground text-xs">No hay datos de cosecha para mostrar.</p>
        </CardContent>
      </Card>
    )
  }

  if (isForPdf) {
    return (
      <Card className="bg-white text-stone-900 border border-stone-200 shadow-none">
        <CardHeader className="p-3 pb-1 space-y-0.5">
          <CardTitle className="text-base font-bold text-[#0D2618]">Cosecha Mensual</CardTitle>
          <CardDescription className="text-xs text-stone-500">Total de kilogramos cosechados por mes.</CardDescription>
        </CardHeader>
        <CardContent className="p-3 pt-1">
          <ChartContainer config={chartConfig} className="aspect-auto h-[230px] w-full">
            <BarChart data={chartData} accessibilityLayer margin={{ top: 12, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickLine={false} tickMargin={8} axisLine={false} tick={{ fontSize: 11 }} />
              <YAxis tickLine={false} axisLine={false} tickMargin={8} tick={{ fontSize: 11 }} tickFormatter={(value) => `${value / 1000}k`} />
              <Bar dataKey="total" fill="#0D2618" radius={4} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col hover:shadow-md transition-shadow duration-300">
      <CardHeader className="p-4 pb-2 space-y-1">
        <CardTitle className="text-xl sm:text-2xl font-bold text-[#0D2618] dark:text-foreground tracking-tight">Cosecha Mensual</CardTitle>
        <CardDescription className="text-sm text-muted-foreground">Total de kilogramos cosechados por mes.</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col p-3 pt-1 sm:p-4 sm:pt-1">
        <ChartContainer config={chartConfig} className="aspect-auto flex-1 min-h-[220px] h-[220px] md:h-full w-full">
          <BarChart data={chartData} accessibilityLayer margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              tickMargin={10}
              axisLine={false}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              tickFormatter={(value) => `${value / 1000}k`}
            />
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent indicator="dot" />}
            />
            <Bar dataKey="total" fill="var(--color-total)" radius={4} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

export const MonthlyHarvestChart = React.memo(MonthlyHarvestChartComponent);
