
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BarChart as BarChartIcon, CalendarDays, DollarSign, Trophy, Weight, Tractor, QrCode } from "lucide-react";
import { format } from "date-fns";
import { AppDataContext } from '@/context/app-data-context.tsx';
import type { Harvest, CollectorPaymentLog, PackagingLog, CulturalPracticeLog } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { MonthlyHarvestChart } from '@/app/(app)/monthly-harvest-chart';
import { CostDistributionChart } from './cost-distribution-chart';
import { ProductionPaymentHistory } from '../production-payment-history';
import { PackagingHistory } from '../data-entry/packaging-history';
import { BatchYieldChart } from '../engineer-log/batch-yield-chart';
import { PushNotificationBanner } from '@/components/push-notification-banner';
import { HarvestsOverTimeChart } from './harvests-over-time-chart';
import { RecentHarvestsCard } from './recent-harvests-card';
import { WeatherCard } from '@/components/weather-card';
import { UserCredentialDialog } from '@/components/user-credential-dialog';
import { canUserManageAttendance } from '@/lib/types';


export default function DashboardPage() {
  const { loading, harvests, collectors, collectorPaymentLogs, packagingLogs, culturalPracticeLogs, currentUser } = React.useContext(AppDataContext);

  const calculateDashboardStats = (harvests: Harvest[], paymentLogs: CollectorPaymentLog[], packagingLogs: PackagingLog[], culturalPracticeLogs: CulturalPracticeLog[]) => {
    if (!harvests || harvests.length === 0) {
      return {
        totalHarvest: 0,
        averageYield: 0,
        peakDay: null,
        totalLaborCost: 0,
      };
    }

    const totalHarvest = harvests.reduce((acc, h) => acc + h.kilograms, 0);
    const totalHarvestLaborCost = (paymentLogs || []).reduce((acc, p) => acc + p.payment, 0);
    const totalPackagingLaborCost = (packagingLogs || []).reduce((acc, p) => acc + p.payment, 0);
    const totalCulturalPracticeCost = (culturalPracticeLogs || []).reduce((acc, p) => acc + p.payment, 0);
    const totalLaborCost = totalHarvestLaborCost + totalPackagingLaborCost + totalCulturalPracticeCost;
    
    const harvestsByBatch = harvests.reduce((acc, h) => {
        const batches = h.batchNumber.split(',').map(s => s.trim());
        batches.forEach(b => {
            if (!acc[b]) {
                acc[b] = 0;
            }
            acc[b] += h.kilograms;
        });
        return acc;
    }, {} as {[key: string]: number});

    const numberOfBatches = Object.keys(harvestsByBatch).length;
    const averageYield = numberOfBatches > 0 ? totalHarvest / numberOfBatches : 0;

    const dailyHarvests: { [key: string]: number } = harvests.reduce((acc, h) => {
      const date = new Date(h.date).toLocaleDateString('es-ES');
      if (!acc[date]) {
        acc[date] = 0;
      }
      acc[date] += h.kilograms;
      return acc;
    }, {} as { [key: string]: number });

    const peakDay = Object.keys(dailyHarvests).length > 0
        ? Object.keys(dailyHarvests).reduce((a, b) => dailyHarvests[a] > dailyHarvests[b] ? a : b)
        : null;


    return {
      totalHarvest,
      averageYield,
      peakDay,
      totalLaborCost,
    };
  };
  

  const dashboardStats = calculateDashboardStats(harvests, collectorPaymentLogs, packagingLogs, culturalPracticeLogs);
  const sortedHarvests = [...(harvests || [])].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  
  const collectorsWithDynamicStats = (collectors || []).map(collector => {
    const collectorHarvests = (harvests || []).filter(h => h.collector.id === collector.id);
    const collectorLogs = (collectorPaymentLogs || []).filter(l => l.collectorId === collector.id);
    
    const calculatedTotalHarvested = collectorHarvests.length > 0
      ? collectorHarvests.reduce((sum, h) => sum + h.kilograms, 0)
      : collector.totalHarvested;
      
    const calculatedHoursWorked = collectorLogs.length > 0
      ? collectorLogs.reduce((sum, l) => sum + l.hours, 0)
      : collector.hoursWorked;
      
    const calculatedProductivity = calculatedHoursWorked > 0
      ? calculatedTotalHarvested / calculatedHoursWorked
      : (collector.productivity || 0);

    return {
      ...collector,
      productivity: calculatedProductivity,
      totalHarvested: calculatedTotalHarvested,
      hoursWorked: calculatedHoursWorked
    };
  });

  const sortedCollectors = collectorsWithDynamicStats.sort((a,b) => b.productivity - a.productivity);

  return (
    <>
      <div className="mb-3 sm:mb-4">
        <div className="flex flex-row items-center justify-between gap-2 sm:gap-3 mb-1.5">
          <h1 className="text-base sm:text-xl md:text-2xl font-bold text-foreground min-w-0 leading-tight">
            Panel de Control
          </h1>
          <WeatherCard compact />
        </div>
        <p className="text-muted-foreground text-xs sm:text-sm">
          Estadísticas clave y actividad reciente.
        </p>
      </div>
      <PushNotificationBanner />

      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4 mb-3.5 sm:mb-5">
        <Card className="hover:shadow-md transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1 sm:px-4 sm:pt-3.5 sm:pb-1.5">
            <CardTitle className="text-xs sm:text-sm font-medium">Cosecha Total</CardTitle>
            <Weight className="h-4 w-4 text-primary shrink-0" />
          </CardHeader>
          <CardContent className="p-3 pt-0 pb-3 sm:px-4 sm:pb-3.5 sm:pt-0">
            <div className="text-lg sm:text-xl font-bold tracking-tight">
              {loading ? <Skeleton className="h-6 sm:h-7 w-20 sm:w-24" /> : `${dashboardStats.totalHarvest.toLocaleString('es-ES', { maximumFractionDigits: 0 })} kg`}
            </div>
            <p className="text-[10px] sm:text-xs text-muted-foreground truncate mt-0.5" title="Acumulado de la temporada">
              Acumulado temporada
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1 sm:px-4 sm:pt-3.5 sm:pb-1.5">
            <CardTitle className="text-xs sm:text-sm font-medium truncate" title="Costo Mano de Obra">
              <span className="hidden sm:inline">Costo de Mano de Obra</span>
              <span className="sm:hidden">Costo Mano Obra</span>
            </CardTitle>
            <DollarSign className="h-4 w-4 text-primary shrink-0" />
          </CardHeader>
          <CardContent className="p-3 pt-0 pb-3 sm:px-4 sm:pb-3.5 sm:pt-0">
            <div className="text-lg sm:text-xl font-bold tracking-tight">
              {loading ? <Skeleton className="h-6 sm:h-7 w-20 sm:w-24" /> : `$${dashboardStats.totalLaborCost.toLocaleString('es-ES', { maximumFractionDigits: 0 })}`}
            </div>
            <p className="text-[10px] sm:text-xs text-muted-foreground truncate mt-0.5" title="Cosecha + Embalaje + Labores">
              Cosecha + Embalaje...
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1 sm:px-4 sm:pt-3.5 sm:pb-1.5">
            <CardTitle className="text-xs sm:text-sm font-medium truncate" title="Rendimiento Promedio">
              <span className="hidden sm:inline">Rendimiento Promedio</span>
              <span className="sm:hidden">Rend. Promedio</span>
            </CardTitle>
            <BarChartIcon className="h-4 w-4 text-primary shrink-0" />
          </CardHeader>
          <CardContent className="p-3 pt-0 pb-3 sm:px-4 sm:pb-3.5 sm:pt-0">
            <div className="text-lg sm:text-xl font-bold tracking-tight">
              {loading ? <Skeleton className="h-6 sm:h-7 w-20 sm:w-24" /> : `${dashboardStats.averageYield.toLocaleString('es-ES', { maximumFractionDigits: 1 })} kg/lote`}
            </div>
            <p className="text-[10px] sm:text-xs text-muted-foreground truncate mt-0.5" title="Promedio por lote cosechado">
              Promedio por lote
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1 sm:px-4 sm:pt-3.5 sm:pb-1.5">
            <CardTitle className="text-xs sm:text-sm font-medium truncate" title="Día Pico de Cosecha">
              <span className="hidden sm:inline">Día Pico de Cosecha</span>
              <span className="sm:hidden">Día Pico</span>
            </CardTitle>
            <CalendarDays className="h-4 w-4 text-primary shrink-0" />
          </CardHeader>
          <CardContent className="p-3 pt-0 pb-3 sm:px-4 sm:pb-3.5 sm:pt-0">
            <div className="text-lg sm:text-xl font-bold tracking-tight">
              {loading ? <Skeleton className="h-6 sm:h-7 w-20 sm:w-24" /> : (dashboardStats.peakDay || 'N/A')}
            </div>
            <p className="text-[10px] sm:text-xs text-muted-foreground truncate mt-0.5" title="El día más productivo">
              El día más productivo
            </p>
          </CardContent>
        </Card>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-5">
        <div className="md:col-span-2 xl:col-span-2">
          <MonthlyHarvestChart harvests={harvests} />
        </div>
        <div className="md:col-span-1">
          <CostDistributionChart />
        </div>
        <div className="md:col-span-2 xl:col-span-3">
          <HarvestsOverTimeChart harvests={harvests} />
        </div>
        <div className="md:col-span-2 xl:col-span-2">
          <RecentHarvestsCard />
        </div>
        <div className="md:col-span-1 xl:col-span-1">
            <Card>
                <CardHeader className="p-3 pb-1 sm:p-4 sm:pb-2">
                    <CardTitle className="text-sm sm:text-base font-semibold">Ranking de Productividad</CardTitle>
                    <CardDescription className="text-xs text-muted-foreground">Rendimiento de cada recolector ordenado de mayor a menor.</CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0 max-h-[250px] overflow-auto">
                    <Table>
                        <TableHeader>
                        <TableRow>
                            <TableHead className="py-2 text-xs">Recolector</TableHead>
                            <TableHead className="text-right py-2 text-xs">kg/hr</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {loading && Array.from({ length: 3 }).map((_,i) => (
                           <TableRow key={i}>
                            <TableCell colSpan={2}><Skeleton className="h-7 w-full" /></TableCell>
                           </TableRow>
                        ))}
                        {!loading && sortedCollectors.map((collector, index) => (
                            <TableRow key={collector.id}>
                            <TableCell className="font-medium flex items-center gap-1.5 py-2 text-xs sm:text-sm">
                                {index === 0 && <Trophy className="h-3.5 w-3.5 text-amber-500" />}
                                {collector.name}
                            </TableCell>
                            <TableCell className="text-right font-bold py-2 text-xs sm:text-sm">{collector.productivity.toFixed(2)}</TableCell>
                            </TableRow>
                        ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
        <div className="md:col-span-2 xl:col-span-3">
          <BatchYieldChart />
        </div>
      </div>
       <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 sm:gap-5 mt-3.5 sm:mt-5">
        <ProductionPaymentHistory />
        <PackagingHistory />
      </div>
    </>
  );
}
