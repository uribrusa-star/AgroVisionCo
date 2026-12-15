
'use client';

import React, { useState, useTransition, useContext, useMemo, useRef } from 'react';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Sparkles, BrainCircuit, Upload, FlaskConical, AlertTriangle, CheckCircle2, ShieldAlert, Info, Loader2 } from 'lucide-react';

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { diagnosePlant, type DiagnosePlantOutput } from '@/ai/flows/diagnose-plant-health';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogClose } from '@/components/ui/dialog';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { formatBatchLabel } from '@/lib/utils';
import { compressImageClient, uploadImageFile } from '@/lib/image-upload-client';

const DiagnosisRequestSchema = z.object({
  description: z.string().min(10, "La descripción debe tener al menos 10 caracteres."),
  image: z.any().refine(file => file.length > 0, "Se requiere una imagen."),
  batchId: z.string().min(1, "Debe seleccionar un lote."),
});

type DiagnosisRequestValues = z.infer<typeof DiagnosisRequestSchema>;

const CorrectionSchema = z.object({
    correctedDiagnosis: z.string().min(3, 'El diagnóstico es requerido.'),
    correctionNotes: z.string().optional(),
});

export function PlantDiagnosisCard() {
  const { batches, addDiagnosisLog, establishmentData } = useContext(AppDataContext);
  const [isPending, startTransition] = useTransition();
  const [isSaving, setIsSaving] = useState(false);
  const [diagnosisResult, setDiagnosisResult] = useState<DiagnosePlantOutput | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isCorrectionOpen, setIsCorrectionOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { toast } = useToast();

  const form = useForm<DiagnosisRequestValues>({
    resolver: zodResolver(DiagnosisRequestSchema),
    defaultValues: {
      description: '',
      batchId: '',
    },
  });

  const correctionForm = useForm<z.infer<typeof CorrectionSchema>>({
    resolver: zodResolver(CorrectionSchema),
  });

  const availableDiagnoses = useMemo(() => {
    if (!diagnosisResult) return [];
    const names = diagnosisResult.posiblesDiagnosticos.map(d => d.nombre);
    return [...new Set(names)];
  }, [diagnosisResult]);

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 32 * 1024 * 1024) {
      toast({
        title: "Imagen muy grande",
        description: "La imagen supera los 32 MB. Por favor, seleccione otra foto.",
        variant: "destructive",
      });
      return;
    }

    setSelectedFile(file);

    try {
      // Comprimir a máx. 1024px / calidad 0.72 (~120-200 KB) para evitar error HTTP 413 en el servidor y acelerar la IA
      const { blob } = await compressImageClient(file, 1024, 1024, 0.72);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewImage(reader.result as string);
      };
      reader.readAsDataURL(blob);
    } catch {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const persistDiagnosisImage = async (): Promise<string | undefined> => {
    if (selectedFile) {
      try {
        return await uploadImageFile(selectedFile);
      } catch (err) {
        console.warn("No se pudo subir la imagen al servidor, usando copia local comprimida:", err);
      }
    }
    if (previewImage && previewImage.length < 400_000) {
      return previewImage;
    }
    return undefined;
  };

  const resetAfterSave = () => {
    setDiagnosisResult(null);
    setPreviewImage(null);
    setSelectedFile(null);
    form.reset();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const onSubmit = (values: DiagnosisRequestValues) => {
    if (!previewImage) {
      toast({
        title: "Error de Imagen",
        description: "Por favor, seleccione una imagen para analizar.",
        variant: "destructive",
      });
      return;
    }
    
    setDiagnosisResult(null);
    startTransition(async () => {
      try {
        const result = await diagnosePlant({
          photoDataUri: previewImage,
          description: values.description,
        });

        if (result) {
          setDiagnosisResult(result);
          toast({
            title: "Análisis Completo",
            description: "La IA ha procesado la imagen y la descripción.",
          });
        } else {
          throw new Error("El resultado del diagnóstico está vacío.");
        }
      } catch (error) {
        console.error("Error generating diagnosis:", error);
        toast({
          title: "Error de IA",
          description: "No se pudo generar el diagnóstico. Intente de nuevo.",
          variant: "destructive",
        });
      }
    });
  };
  
  const handleValidation = async () => {
    if (!diagnosisResult || isSaving) return;

    setIsSaving(true);
    try {
      const imageUrl = await persistDiagnosisImage();

      addDiagnosisLog({
        date: new Date().toISOString(),
        batchId: form.getValues('batchId'),
        result: diagnosisResult,
        ...(imageUrl ? { imageUrl } : {}),
        ...(form.getValues('description')?.trim() ? { description: form.getValues('description').trim() } : {}),
      });

      toast({
        title: "Diagnóstico Guardado",
        description: imageUrl
          ? "Se registró el diagnóstico junto con su imagen en el historial."
          : "Se ha registrado el diagnóstico en el historial.",
      });

      resetAfterSave();
    } finally {
      setIsSaving(false);
    }
  };
  
  const onCorrectionSubmit = async (values: z.infer<typeof CorrectionSchema>) => {
    if (!diagnosisResult || isSaving) return;

    setIsSaving(true);
    try {
      const imageUrl = await persistDiagnosisImage();

      addDiagnosisLog({
        date: new Date().toISOString(),
        batchId: form.getValues('batchId'),
        result: diagnosisResult,
        userCorrection: `${values.correctedDiagnosis}${values.correctionNotes ? `: ${values.correctionNotes}` : ''}`,
        ...(imageUrl ? { imageUrl } : {}),
        ...(form.getValues('description')?.trim() ? { description: form.getValues('description').trim() } : {}),
      });

      toast({
        title: "Diagnóstico Guardado",
        description: imageUrl
          ? "Se registró la corrección junto con la imagen en el historial."
          : "Se ha registrado la corrección en el historial.",
      });

      setIsCorrectionOpen(false);
      correctionForm.reset();
      resetAfterSave();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <Card className="w-full rounded-2xl border border-[#0D2618]/45 border-t-4 border-t-[#0D2618] dark:border-primary/50 dark:border-t-primary shadow-sm overflow-hidden bg-white dark:bg-card">
        <CardHeader className="pb-4 border-b border-stone-100 dark:border-stone-800/80 bg-[#FAF9F6] dark:bg-stone-900/40">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-[#0D2618]/10 text-[#0D2618] dark:bg-primary/15 dark:text-primary shrink-0 mt-0.5">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-lg sm:text-xl font-bold tracking-tight text-[#0D2618] dark:text-foreground">
                Diagnóstico de Plantas con IA
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 mt-1">
                Suba una imagen de una planta o fruto, seleccione el lote y describa el problema para obtener un análisis.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="space-y-5 pt-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="image"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                        Imagen de la Planta/Fruto
                      </FormLabel>
                      <FormControl>
                        <div className="flex items-center justify-center w-full">
                            <label htmlFor="dropzone-file" className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-stone-300 dark:border-stone-700 rounded-xl cursor-pointer bg-[#FAF9F6] dark:bg-stone-900/40 hover:bg-stone-100/80 dark:hover:bg-stone-900/70 transition-colors overflow-hidden">
                                {previewImage ? (
                                    <Image src={previewImage} alt="Vista previa de la planta" width={180} height={180} className="object-contain h-full w-full p-2" />
                                ) : (
                                    <div className="flex flex-col items-center justify-center pt-5 pb-6 px-4 text-center">
                                        <Upload className="w-7 h-7 mb-3 text-stone-400" />
                                        <p className="mb-1 text-sm text-stone-600 dark:text-stone-300"><span className="font-semibold text-[#0D2618] dark:text-primary">Haga clic para subir</span> o arrastre aquí</p>
                                        <p className="text-xs text-stone-400">PNG, JPG, JPEG</p>
                                    </div>
                                )}
                            </label>
                        </div>
                      </FormControl>
                      <Input ref={fileInputRef} id="dropzone-file" type="file" className="hidden" accept="image/png, image/jpeg, image/jpg" onChange={(e) => { field.onChange(e.target.files); handleImageChange(e); }} disabled={isPending || isSaving} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                 <div className="space-y-4">
                     <FormField
                      control={form.control}
                      name="batchId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                            Lote Afectado
                          </FormLabel>
                          <Select onValueChange={field.onChange} value={field.value} disabled={isPending || isSaving}>
                              <FormControl>
                              <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800">
                                  <SelectValue placeholder="Seleccione un lote" />
                              </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {batches.map(b => (
                                  <SelectItem key={b.id} value={b.id}>{formatBatchLabel(b, batches, establishmentData)}</SelectItem>
                                ))}
                              </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                            Descripción del Problema
                          </FormLabel>
                          <FormControl>
                            <Textarea placeholder="Ej: Hojas amarillentas con manchas marrones..." {...field} disabled={isPending || isSaving} className="h-28 rounded-xl bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                 </div>
              </div>
            </CardContent>
            <CardFooter className="flex-col items-start gap-5 pt-2 pb-5">
              <Button type="submit" disabled={isPending || isSaving} className="w-full sm:w-auto h-10 rounded-xl bg-[#0D2618] hover:bg-[#143a25] text-white font-semibold px-5">
                {isPending ? <><BrainCircuit className="mr-2 h-4 w-4 animate-spin" /> Analizando...</> : <><Sparkles className="mr-2 h-4 w-4" /> Analizar con IA</>}
              </Button>
              
              {isPending && (
                  <div className="w-full space-y-3 p-4 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/40 border border-stone-200/70 dark:border-stone-800">
                      <Skeleton className="h-6 w-3/4" />
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-20 w-full" />
                  </div>
              )}

              {diagnosisResult && (
                <Card className={`w-full rounded-xl border ${
                  diagnosisResult.nivelDeConfianza === 'alto' ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800' :
                  diagnosisResult.nivelDeConfianza === 'medio' ? 'bg-blue-50/50 border-blue-200 dark:bg-blue-950/20 dark:border-blue-800' :
                  'bg-amber-50/50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-800'
                }`}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap justify-between items-start gap-2">
                        <div className="space-y-1">
                            <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                                <span>Resultado del Diagnóstico</span>
                                {diagnosisResult.nivelDeConfianza === 'alto' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> :
                                 diagnosisResult.nivelDeConfianza === 'medio' ? <AlertTriangle className="h-4 w-4 text-blue-600" /> :
                                 <ShieldAlert className="h-4 w-4 text-amber-600" />}
                            </CardTitle>
                            <CardDescription>
                                Confianza del análisis: 
                                <Badge variant="secondary" className={`ml-2 capitalize rounded-full ${
                                    diagnosisResult.nivelDeConfianza === 'alto' ? 'bg-emerald-100 text-emerald-800' :
                                    diagnosisResult.nivelDeConfianza === 'medio' ? 'bg-blue-100 text-blue-800' :
                                    'bg-amber-100 text-amber-800'
                                }`}>
                                    {diagnosisResult.nivelDeConfianza}
                                </Badge>
                            </CardDescription>
                        </div>
                        <Badge className="bg-[#0D2618] text-white text-xs sm:text-sm px-3 py-1 rounded-full">{diagnosisResult.diagnosticoPrincipal}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                      {diagnosisResult.mensajeIA && (
                          <div className="p-3 rounded-lg bg-amber-100/60 border border-amber-200 text-xs text-amber-900 dark:bg-amber-900/30 dark:border-amber-800 dark:text-amber-200 flex gap-2 items-start">
                              <Info className="h-4 w-4 mt-0.5 shrink-0" />
                              <p className="flex-1 italic">{diagnosisResult.mensajeIA}</p>
                          </div>
                      )}

                      <div className="space-y-3">
                        {diagnosisResult.posiblesDiagnosticos.map((diag) => (
                            <div key={diag.nombre} className="bg-white/80 dark:bg-card/80 p-3 rounded-xl border border-stone-200/70 dark:border-stone-800">
                                <div className="flex justify-between items-center mb-1.5">
                                    <p className="font-semibold text-sm">{diag.nombre}</p>
                                    <p className="text-xs font-bold tabular-nums text-stone-600 dark:text-stone-300">{diag.probabilidad}%</p>
                                </div>
                                <Progress value={diag.probabilidad} className="h-1.5" indicatorClassName={diag.probabilidad > 70 ? 'bg-destructive' : diag.probabilidad > 40 ? 'bg-amber-500' : 'bg-[#0D2618]'} />
                                <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{diag.descripcion}</p>
                            </div>
                        ))}
                      </div>

                      <Alert className="bg-white/80 dark:bg-card/80 border-[#0D2618]/20 rounded-xl">
                        <FlaskConical className="h-4 w-4 text-[#0D2618] dark:text-primary" />
                        <AlertTitle className="text-[#0D2618] dark:text-primary font-bold text-sm">Recomendación de Experto</AlertTitle>
                        <AlertDescription className="text-xs sm:text-sm mt-1 leading-relaxed">{diagnosisResult.recomendacionGeneral}</AlertDescription>
                      </Alert>
                  </CardContent>
                   <CardFooter className="flex justify-end gap-2 border-t border-stone-200/60 dark:border-stone-800 pt-4">
                        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setIsCorrectionOpen(true)} disabled={isSaving}>
                            Corregir
                        </Button>
                        <Button type="button" size="sm" className="rounded-xl bg-[#0D2618] hover:bg-[#143a25] text-white" onClick={handleValidation} disabled={isSaving}>
                            {isSaving ? <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Guardando...</> : "Validar y Guardar"}
                        </Button>
                   </CardFooter>
                </Card>
              )}

            </CardFooter>
          </form>
        </Form>
      </Card>
      
      <Dialog open={isCorrectionOpen} onOpenChange={setIsCorrectionOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#0D2618] dark:text-foreground">Corregir Diagnóstico</DialogTitle>
            <DialogDescription>Seleccione el diagnóstico correcto y añada notas si es necesario. Esto ayuda a mejorar la IA.</DialogDescription>
          </DialogHeader>
          <Form {...correctionForm}>
            <form onSubmit={correctionForm.handleSubmit(onCorrectionSubmit)} className="space-y-4">
              <FormField
                control={correctionForm.control}
                name="correctedDiagnosis"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Diagnóstico Correcto</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className="rounded-xl">
                          <SelectValue placeholder="Seleccione el diagnóstico correcto" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableDiagnoses.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                        <SelectItem value="Otro">Otro (especificar en notas)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={correctionForm.control}
                name="correctionNotes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notas de Corrección (Opcional)</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Ej: Es Oídio, pero en una etapa muy temprana." className="rounded-xl" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="gap-2">
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="rounded-xl" disabled={isSaving}>Cancelar</Button>
                </DialogClose>
                <Button type="submit" className="rounded-xl bg-[#0D2618] hover:bg-[#143a25] text-white" disabled={isSaving}>
                  {isSaving ? <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Guardando...</> : "Guardar Corrección"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
