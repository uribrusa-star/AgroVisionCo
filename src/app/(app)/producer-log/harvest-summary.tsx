
'use client';

import React, { useContext, useTransition, useMemo, useRef } from 'react';
import Image from 'next/image';


import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { summarizeHarvestData } from '@/ai/flows/summarize-harvest-data';
import { useToast } from '@/hooks/use-toast';
import { FileDown, Loader2 } from 'lucide-react';
import { MonthlyHarvestChart } from '@/app/(app)/monthly-harvest-chart';
import { BatchYieldChart } from '@/app/(app)/engineer-log/batch-yield-chart';
import { CostDistributionChart } from '../dashboard/cost-distribution-chart';
import { ProfitabilityTrendChart } from './profitability-trend-chart';
import { IncomeChart } from './income-chart';


export function HarvestSummary() {
  const [isPending, startTransition] = useTransition();
  const isGeneratingRef = useRef(false);
  const { harvests, transactions, agronomistLogs, currentUser, establishmentData, collectorPaymentLogs, packagingLogs, culturalPracticeLogs } = useContext(AppDataContext);
  const { toast } = useToast();

  if (!currentUser) return null; // Guard clause
  const canManage = currentUser.role === 'Productor' || currentUser.role === 'Ingeniero Agronomo';

  const monthlyChartRef = useRef<HTMLDivElement>(null);
  const costChartRef = useRef<HTMLDivElement>(null);
  const batchYieldChartRef = useRef<HTMLDivElement>(null);
  const profitabilityChartRef = useRef<HTMLDivElement>(null);
  const incomeChartRef = useRef<HTMLDivElement>(null);

  const totalProduction = useMemo(() => harvests.reduce((acc, h) => acc + h.kilograms, 0), [harvests]);
  
  const totalHarvestLaborCost = useMemo(() => collectorPaymentLogs.reduce((acc, p) => acc + p.payment, 0), [collectorPaymentLogs]);
  const totalPackagingLaborCost = useMemo(() => packagingLogs.reduce((acc, p) => acc + p.payment, 0), [packagingLogs]);
  const totalCulturalPracticeCost = useMemo(() => culturalPracticeLogs.reduce((acc, p) => acc + p.payment, 0), [culturalPracticeLogs]);
  
  const otherExpenses = useMemo(() => transactions.filter(t => t.type === 'Gasto'), [transactions]);

  const costByCategory = useMemo(() => {
    const costs: {[key: string]: number} = { 
      'Cosecha': totalHarvestLaborCost,
      'Embalaje': totalPackagingLaborCost,
      'Mano de Obra': totalCulturalPracticeCost,
    };
    
    otherExpenses.forEach(transaction => {
        const { category, amount } = transaction;
        if (!costs[category]) {
            costs[category] = 0;
        }
        costs[category] += amount;
    });

    return costs;
  }, [otherExpenses, totalHarvestLaborCost, totalPackagingLaborCost, totalCulturalPracticeCost]);
  
  const totalCost = useMemo(() => Object.values(costByCategory).reduce((acc, amount) => acc + amount, 0), [costByCategory]);
  const totalIncome = useMemo(() => transactions.filter(t => t.type === 'Ingreso').reduce((acc, t) => acc + t.amount, 0), [transactions]);
  
  // Use establishment data for calculations, with fallbacks
  const farmArea = establishmentData?.area.strawberry || 1; // Default to 1ha to avoid division by zero
  

  const handleGeneratePdf = (e?: React.MouseEvent) => {
    if (e) { (e.currentTarget as HTMLElement)?.blur(); }
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;
    setTimeout(() => { isGeneratingRef.current = false; }, 3000);
    startTransition(async () => {
      if (!establishmentData) {
        toast({
            title: 'Datos no disponibles',
            description: 'No se pueden cargar los datos del establecimiento para generar el informe.',
            variant: 'destructive',
        });
        return;
      }
      if (harvests.length === 0) {
        toast({
            title: 'No hay datos',
            description: 'No se puede generar un informe sin datos de cosecha.',
            variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'Generando Informe',
        description: 'Por favor espere, estamos compilando los datos y el análisis de IA...',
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

        const captureChart = async (ref: React.RefObject<HTMLDivElement>) => {
            if (!ref.current) return '';
            const html2canvas = (await import('html2canvas')).default;
            const canvas = await html2canvas(ref.current, { scale: 3, backgroundColor: '#ffffff' });
            return canvas.toDataURL('image/png');
        };

        const [monthlyHarvestImg, costDistributionImg, batchYieldImg, profitabilityImg, incomeImg] = await Promise.all([
            captureChart(monthlyChartRef),
            captureChart(costChartRef),
            captureChart(batchYieldChartRef),
            captureChart(profitabilityChartRef),
            captureChart(incomeChartRef)
        ]);

        const formattedCostByCategory = Object.fromEntries(
            Object.entries(costByCategory).map(([key, value]) => [key, `$${Math.round(value).toLocaleString('es-AR')}`])
        );

        // Resúmenes mensuales y por lote para que la IA analice cada gráfico con datos reales
        const monthlyHarvestMap: Record<string, number> = {};
        const batchHarvestMap: Record<string, number> = {};
        harvests.forEach(h => {
            const d = new Date(h.date);
            if (!isNaN(d.getTime())) {
                const monthKey = d.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });
                monthlyHarvestMap[monthKey] = Math.round(((monthlyHarvestMap[monthKey] || 0) + h.kilograms) * 10) / 10;
            }
            const batchKey = h.batchNumber || 'Sin lote';
            batchHarvestMap[batchKey] = Math.round(((batchHarvestMap[batchKey] || 0) + h.kilograms) * 10) / 10;
        });

        const monthlyIncomeMap: Record<string, number> = {};
        const monthlyExpenseMap: Record<string, number> = {};
        transactions.forEach(t => {
            const d = new Date(t.date);
            if (isNaN(d.getTime())) return;
            const monthKey = d.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });
            if (t.type === 'Ingreso') {
                monthlyIncomeMap[monthKey] = Math.round((monthlyIncomeMap[monthKey] || 0) + t.amount);
            } else {
                monthlyExpenseMap[monthKey] = Math.round((monthlyExpenseMap[monthKey] || 0) + t.amount);
            }
        });

        const costPerKg = totalProduction > 0 ? Math.round(totalCost / totalProduction) : 0;

        const aiInput = {
            productionData: JSON.stringify({
              "Superficie Cultivada (ha)": farmArea,
              "Producción Total (kg)": Math.round(totalProduction * 10) / 10,
              "Rendimiento (kg/ha)": Math.round(totalProduction / farmArea),
              "Ingresos Totales (ARS)": `$${Math.round(totalIncome).toLocaleString('es-AR')}`,
              "Margen Bruto (ARS)": `$${Math.round(totalIncome - totalCost).toLocaleString('es-AR')}`,
              "Costo Promedio por Kg (ARS/kg)": `$${costPerKg.toLocaleString('es-AR')}`
            }),
            costData: JSON.stringify({
              "Costo Total (ARS)": `$${Math.round(totalCost).toLocaleString('es-AR')}`,
              "Costos por Categoría (ARS)": formattedCostByCategory
            }),
            monthlyAndBatchData: JSON.stringify({
              cosechaMensualKg: monthlyHarvestMap,
              cosechaPorLoteKg: batchHarvestMap,
              ingresosMensualesARS: monthlyIncomeMap,
              gastosMensualesARS: monthlyExpenseMap,
            }),
            agronomistLogs: JSON.stringify(agronomistLogs.slice(0, 15).map(l => ({type: l.type, product: l.product, notes: l.notes}))),
        };
        
        const aiResult = await summarizeHarvestData(aiInput);

        const { generateProducerHarvestReportPDF } = await import('@/lib/pdf-generator');
        
        generateProducerHarvestReportPDF(
            establishmentData,
            aiResult,
            {
                totalProduction,
                farmArea,
                totalCost,
                totalIncome,
                costByCategory
            },
            {
                monthlyHarvest: monthlyHarvestImg,
                costDistribution: costDistributionImg,
                batchYield: batchYieldImg,
                profitabilityTrend: profitabilityImg,
                monthlyIncome: incomeImg
            },
            logoPngDataUri
        );
        
        toast({
            title: '¡Informe Generado!',
            description: 'El archivo PDF profesional se ha descargado exitosamente.',
        });

      } catch (error) {
        console.error("Error generating PDF:", error);
        toast({
          title: 'Error al Generar Informe',
          description: 'No se pudo generar el resumen con IA o compilar el PDF.',
          variant: 'destructive',
        });
      }
    });
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Informe de Cosecha en PDF</CardTitle>
          <CardDescription>Genere un informe de producción profesional con análisis de IA, tablas y gráficos.</CardDescription>
        </CardHeader>
        <CardContent>
            <p className="text-sm text-muted-foreground">
                El informe se compilará en un documento PDF formal, ideal para análisis y archivo.
            </p>
            {/* Hidden elements for rendering and capturing (proporción 4:3 para evitar gráficos aplastados) */}
            <div style={{ position: 'absolute', left: '-9999px', top: '-9999px' }} aria-hidden="true">
              <div ref={costChartRef} className='p-3 bg-white text-stone-900 w-[520px] overflow-visible'>
                 <CostDistributionChart isForPdf={true} />
              </div>
               <div ref={monthlyChartRef} className="p-3 bg-white text-stone-900 w-[460px] overflow-visible">
                   <MonthlyHarvestChart harvests={harvests} isForPdf={true} />
               </div>
               <div ref={batchYieldChartRef} className="p-3 bg-white text-stone-900 w-[460px] overflow-visible">
                    <BatchYieldChart isForPdf={true} />
               </div>
               <div ref={profitabilityChartRef} className="p-3 bg-white text-stone-900 w-[540px] overflow-visible">
                    <ProfitabilityTrendChart />
               </div>
               <div ref={incomeChartRef} className="p-3 bg-white text-stone-900 w-[540px] overflow-visible">
                    <IncomeChart transactions={transactions} />
               </div>
            </div>
        </CardContent>
        <CardFooter>
          <Button 
            onClick={handleGeneratePdf} 
            disabled={isPending || !canManage}
            className="font-semibold transition-all duration-300 shadow-xs"
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-400" />
                <span className="animate-pulse">Analizando Finanzas y Generando PDF...</span>
              </>
            ) : (
              <>
                <FileDown className="mr-2 h-4 w-4" />
                <span>Generar Informe PDF</span>
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </>
  )
}
