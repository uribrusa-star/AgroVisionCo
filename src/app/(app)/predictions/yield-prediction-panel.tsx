
'use client';

import React, { useContext, useState, useTransition, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Sparkles, BrainCircuit, BarChart, Weight, History } from 'lucide-react';

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { predictYield } from '@/ai/flows/predict-yield';
import { getRelevantKnowledge } from '@/ai/knowledge/strawberry-knowledge';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { getBatchVarietyLabel } from '@/lib/utils';
import type { AgronomistLog, PhenologyLog } from '@/lib/types';

const PredictionRequestSchema = z.object({
  batchId: z.string().min(1, "Debe seleccionar un lote."),
});

type PredictionRequestValues = z.infer<typeof PredictionRequestSchema>;

type PredictionResult = {
  prediction: string;
  confidence: 'Alta' | 'Media' | 'Baja';
}

export function YieldPredictionPanel() {
  const { batches, harvests, agronomistLogs, phenologyLogs, loading: dataLoading, establishmentData, addPredictionLog } = useContext(AppDataContext);
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [predictionResult, setPredictionResult] = useState<PredictionResult | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');

  const harvestedBatches = useMemo(() => {
    const harvestedBatchIds = new Set(harvests.flatMap(h => h.batchNumber.split(',').map(s => s.trim())));
    return batches.filter(b => harvestedBatchIds.has(b.id));
  }, [batches, harvests]);
  
  const selectedBatchStats = useMemo(() => {
    if (!selectedBatchId) return null;
    
    const batchHarvests = harvests.filter(h => h.batchNumber === selectedBatchId || h.batchNumber.split(',').map(s => s.trim()).includes(selectedBatchId));
    if(batchHarvests.length === 0) return null;

    const totalKilos = batchHarvests.reduce((sum, h) => sum + h.kilograms, 0);
    const averageYield = totalKilos / batchHarvests.length;

    const allLogs: (AgronomistLog | PhenologyLog)[] = [...agronomistLogs, ...phenologyLogs];
    const latestLog = allLogs.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];


    return {
        totalKilos,
        averageYield,
        harvestCount: batchHarvests.length,
        latestLog: latestLog ? { 
            date: new Date(latestLog.date).toLocaleDateString('es-ES'),
            description: 'type' in latestLog ? `${latestLog.type}: ${latestLog.product || latestLog.notes}` : `${latestLog.developmentState}: ${latestLog.notes}`
        } : null,
    }
  }, [selectedBatchId, harvests, agronomistLogs, phenologyLogs]);

  const form = useForm<PredictionRequestValues>({
    resolver: zodResolver(PredictionRequestSchema),
    defaultValues: {
      batchId: '',
    },
  });

  const handleBatchChange = (batchId: string) => {
    setSelectedBatchId(batchId);
    form.setValue('batchId', batchId);
    setPredictionResult(null);
  }

  const onSubmit = (values: PredictionRequestValues) => {
    if (!establishmentData) {
        toast({ title: "Error", description: "No se pudieron cargar los datos del establecimiento para obtener la ubicación.", variant: "destructive"});
        return;
    }

    setPredictionResult(null);
    startTransition(async () => {
      try {
        const [lat, lng] = establishmentData.location.coordinates.split(',').map(s => parseFloat(s.trim()));
        
        if (isNaN(lat) || isNaN(lng)) {
            toast({ title: "Error", description: "Las coordenadas del establecimiento no son válidas.", variant: "destructive"});
            return;
        }

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const recentHarvests = harvests.filter(h => (h.batchNumber === values.batchId || h.batchNumber.split(',').map(s => s.trim()).includes(values.batchId)) && new Date(h.date) > thirtyDaysAgo);
        
        const recentAgronomistLogs = agronomistLogs.filter(log => 
            (log.batchId === values.batchId || !log.batchId) && new Date(log.date) > thirtyDaysAgo
        );
        const recentPhenologyLogs = phenologyLogs.filter(log => 
            (log.batchId === values.batchId || !log.batchId) && new Date(log.date) > thirtyDaysAgo
        );

        const recentEnvironmentalLogs = agronomistLogs.filter(log => log.type === 'Condiciones Ambientales' && new Date(log.date) > thirtyDaysAgo);

        const targetBatch = batches.find(b => b.id === values.batchId);
        const batchVarietiesList = targetBatch?.varieties?.map(v => v.name) || [];
        const batchVarietiesStr = batchVarietiesList.length > 0 ? batchVarietiesList.join(', ') : 'Desconocida';
        const batchArea = targetBatch?.varieties?.reduce((sum, v) => sum + (v.area || 0), 0) || 0;
        
        const varietyKnowledge = getRelevantKnowledge(batchVarietiesList);

        const result = await predictYield({
          batchId: values.batchId,
          batchVarieties: batchVarietiesStr,
          batchArea: batchArea,
          varietyKnowledge: varietyKnowledge,
          latitude: lat,
          longitude: lng,
          recentHarvests: JSON.stringify(recentHarvests),
          agronomistLogs: JSON.stringify(recentAgronomistLogs),
          phenologyLogs: JSON.stringify(recentPhenologyLogs),
          environmentalLogs: JSON.stringify(recentEnvironmentalLogs),
        });

        setPredictionResult(result);
        addPredictionLog({
            date: new Date().toISOString(),
            batchId: values.batchId,
            prediction: result.prediction,
            confidence: result.confidence,
        });

      } catch (error) {
        console.error("Error generating prediction:", error);
        toast({
          title: 'Error de IA',
          description: 'No se pudo generar la predicción. Por favor, intente de nuevo.',
          variant: 'destructive',
        });
      }
    });
  };

  const getConfidenceBadgeVariant = (confidence: PredictionResult['confidence']) => {
    switch (confidence) {
        case 'Alta': return 'default';
        case 'Media': return 'secondary';
        case 'Baja': return 'destructive';
        default: return 'outline';
    }
  }

  return (
    <Card className="w-full rounded-2xl border border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary shadow-sm overflow-hidden bg-white dark:bg-card">
      <CardHeader className="pb-4 border-b border-stone-100 dark:border-stone-800/80 bg-[#FAF9F6] dark:bg-stone-900/40">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-[#0D2618]/10 text-[#0D2618] dark:bg-primary/15 dark:text-primary shrink-0 mt-0.5">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-lg sm:text-xl font-bold tracking-tight text-[#0D2618] dark:text-foreground">
              Generar Nueva Predicción
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-1">
              Seleccione un lote para que la IA busque el clima y genere una proyección de rendimiento.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="space-y-5 pt-5">
            <FormField
              control={form.control}
              name="batchId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                    Seleccionar Lote
                  </FormLabel>
                  <Select onValueChange={handleBatchChange} value={field.value} disabled={isPending || dataLoading}>
                    <FormControl>
                      <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800">
                        <SelectValue placeholder="Seleccione un lote cosechado..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {harvestedBatches.length > 0 ? (
                        harvestedBatches.map(b => {
                          const variety = getBatchVarietyLabel(b, establishmentData);
                          return (
                            <SelectItem key={b.id} value={b.id}>
                              {b.id}{variety ? ` (${variety})` : ''}
                            </SelectItem>
                          );
                        })
                      ) : (
                        <SelectItem value="none" disabled>No hay lotes con cosechas registradas</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {selectedBatchStats && (
                <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/40 p-4 space-y-3">
                    <div>
                        <p className="text-sm font-bold text-[#0D2618] dark:text-foreground">Radiografía del Lote {selectedBatchId}</p>
                        <p className="text-xs text-stone-500 dark:text-stone-400">Resumen de los datos históricos clave para este lote.</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        <div className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-card border border-stone-200/60 dark:border-stone-800">
                            <div className="p-2 rounded-lg bg-[#0D2618]/8 text-[#0D2618] dark:bg-primary/15 dark:text-primary shrink-0">
                                <Weight className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="font-bold text-[#0D2618] dark:text-foreground tabular-nums">{selectedBatchStats.totalKilos.toLocaleString('es-ES')} kg</p>
                                <p className="text-xs text-stone-500 dark:text-stone-400">Producción Total</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-card border border-stone-200/60 dark:border-stone-800">
                            <div className="p-2 rounded-lg bg-[#0D2618]/8 text-[#0D2618] dark:bg-primary/15 dark:text-primary shrink-0">
                                <BarChart className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="font-bold text-[#0D2618] dark:text-foreground tabular-nums">{selectedBatchStats.averageYield.toFixed(1)} kg/cosecha</p>
                                <p className="text-xs text-stone-500 dark:text-stone-400">Rendimiento Promedio</p>
                            </div>
                        </div>
                         {selectedBatchStats.latestLog && (
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-white dark:bg-card border border-stone-200/60 dark:border-stone-800 sm:col-span-2">
                                <div className="p-2 rounded-lg bg-[#0D2618]/8 text-[#0D2618] dark:bg-primary/15 dark:text-primary shrink-0">
                                    <History className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                    <p className="font-semibold text-xs sm:text-sm text-foreground line-clamp-2" title={selectedBatchStats.latestLog.description}>{selectedBatchStats.latestLog.description}</p>
                                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Última Actividad ({selectedBatchStats.latestLog.date})</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
          </CardContent>
          <CardFooter className="flex-col items-start gap-5 pt-2 pb-5">
            <Button type="submit" disabled={isPending || dataLoading || !selectedBatchId} className="w-full sm:w-auto h-10 rounded-xl bg-[#0D2618] hover:bg-[#143a25] text-white font-semibold px-5">
              {isPending ? (
                <>
                  <BrainCircuit className="mr-2 h-4 w-4 animate-spin" />
                  Analizando Datos...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" />
                  Generar Predicción
                </>
              )}
            </Button>
            
            {isPending && (
                <div className="w-full space-y-3 p-4 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/40 border border-stone-200/70 dark:border-stone-800">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/3" />
                </div>
            )}

            {predictionResult && (
              <div className="w-full rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                    Proyección de IA
                  </span>
                  <Badge variant={getConfidenceBadgeVariant(predictionResult.confidence)} className="rounded-full text-[11px]">
                    Confianza {predictionResult.confidence}
                  </Badge>
                </div>
                <p className="text-sm sm:text-base font-medium text-foreground leading-relaxed whitespace-pre-wrap">
                  {predictionResult.prediction}
                </p>
              </div>
            )}

          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
