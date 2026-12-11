
'use client';
import React, { useContext, useState, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import dynamic from "next/dynamic";

import { PageHeader } from "@/components/page-header";
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Droplet, Map, MapPin, Sprout, User, Wind, Briefcase, ChevronRight, Plus, Mountain, TrendingUp, Sun, Ruler, CheckCircle, Pencil, Trash2, Image as ImageIcon, Eye, ExternalLink, Trash, Camera } from 'lucide-react';
import { BatchBuilder, type BatchBuilderData } from '@/components/batch-builder';
import { Skeleton } from "@/components/ui/skeleton";
import { AppDataContext } from "@/context/app-data-context";
import type { EstablishmentData, UserRole } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import { getOptimizedImageUrl } from "@/lib/image-optimizer";
import { ImageUploadButton } from "@/components/ui/image-upload-button";
import { ImageLightbox, type LightboxImageItem } from "@/components/ui/image-lightbox";
import { LabAnalysisPdfSection } from "@/components/lab-analysis-pdf-section";

const MapComponent = dynamic(() => import('@/components/map'), { ssr: false });

const generalSchema = z.object({
  producer: z.string().min(1, "El nombre del productor es requerido."),
  technicalManager: z.string().min(1, "El responsable técnico es requerido."),
  locality: z.string().min(1, "La localidad es requerida."),
  province: z.string().min(1, "La provincia es requerida."),
  coordinates: z.string().min(1, "Las coordenadas son requeridas."),
});

const areaSchema = z.object({
  total: z.coerce.number().min(0, "La superficie debe ser un número positivo."),
  strawberry: z.coerce.number().min(0, "La superficie debe ser un número positivo."),
  system: z.string().min(1, "El sistema productivo es requerido."),
});

const soilSchema = z.object({
  type: z.string().min(1, "El tipo de suelo es requerido."),
  analysis: z.boolean(),
  mulching: z.string().min(1, "El tipo de cobertura es requerido."),
});

const plantingSchema = z.object({
  variety: z.string().min(1, "Las variedades son requeridas."),
  date: z.string().min(1, "La fecha de plantación es requerida."),
  origin: z.string().min(1, "El origen es requerido."),
  density: z.string().min(1, "La densidad es requerida."),
});

const irrigationSchema = z.object({
  system: z.string().min(1, "El sistema de riego es requerido."),
  flowRate: z.string().min(1, "El caudal es requerido."),
  frequency: z.string().min(1, "La frecuencia es requerida."),
  waterAnalysis: z.boolean(),
});

const managementSchema = z.object({
    weeds: z.string().min(1, "El control de malezas es requerido."),
    sanitaryPlan: z.string().min(1, "El plan sanitario es requerido."),
    period: z.string().min(1, "El período de cosecha es requerido."),
    frequency: z.string().min(1, "La frecuencia de cosecha es requerida."),
});

const commercializationSchema = z.object({
    destination: z.string().min(1, "El destino es requerido."),
    objective: z.string().min(1, "El objetivo económico es requerido."),
});

const geoJsonSchema = z.object({
  geoJsonData: z.string().refine(
    (val) => {
      if (!val) return true; // Allow empty string
      try {
        const parsed = JSON.parse(val);
        // Basic GeoJSON validation
        if (parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
          return true;
        }
        return false;
      } catch (e) {
        return false;
      }
    },
    { message: "El texto ingresado debe ser un objeto GeoJSON válido con un 'type': 'FeatureCollection'." }
  ).optional(),
});


const InfoCard = ({ title, icon: Icon, children, onEdit, editableBy, compact = false }: { title: string, icon: React.ElementType, children: React.ReactNode, onEdit?: () => void, editableBy?: UserRole[], compact?: boolean }) => {
  const { currentUser } = useContext(AppDataContext);
  if (!currentUser) return null;
  const canEdit = editableBy ? editableBy.includes(currentUser.role) : false;

  return (
    <Card className="h-full flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800 shadow-none hover:border-stone-300 dark:hover:border-stone-700 transition-colors overflow-hidden bg-card">
        <CardHeader className={`flex flex-row items-center justify-between space-y-0 ${
          compact
            ? 'px-4 py-3 pb-2'
            : 'px-5 py-3.5 bg-stone-50/60 dark:bg-stone-900/40 border-b border-stone-100 dark:border-stone-800/80'
        }`}>
            <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 bg-emerald-950/5 dark:bg-emerald-950/40 text-[#0D2618] dark:text-emerald-400 rounded-lg border border-stone-200/60 dark:border-emerald-900/40 shrink-0">
                    <Icon className="h-4 w-4" />
                </div>
                <CardTitle className="text-sm font-semibold tracking-tight text-foreground truncate">{title}</CardTitle>
            </div>
            {canEdit && onEdit && (
                <Button variant="ghost" size="icon" onClick={onEdit} className="h-7 w-7 text-stone-400 hover:text-foreground shrink-0 rounded-lg">
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
            )}
        </CardHeader>
        <CardContent className={`flex-1 ${compact ? 'px-4 pb-3.5 pt-0' : 'px-5 py-1.5'}`}>
            {children}
        </CardContent>
    </Card>
  )
};

const InfoItem = ({
  label,
  value,
  subValue,
  badge,
  icon: Icon,
  compact = false,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  subValue?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ElementType;
  compact?: boolean;
  mono?: boolean;
}) => {
  if (compact) {
    return (
      <div className="flex flex-row items-center justify-between py-2 border-b border-border/50 last:border-0 gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          {Icon && <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
        </div>
        <div className={`text-xs text-right font-semibold text-foreground min-w-0 truncate max-w-[65%] ${mono ? 'font-mono tabular-nums' : ''}`}>
          {value}
        </div>
      </div>
    );
  }

  return (
    <div className="py-3 border-b border-stone-100 dark:border-stone-800/80 last:border-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {Icon && <Icon className="h-3.5 w-3.5 text-stone-400 shrink-0" />}
          <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400 truncate">
            {label}
          </p>
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>
      <div className={`text-[13.5px] font-semibold text-foreground leading-snug mt-1 break-words ${mono ? 'font-mono tabular-nums' : ''}`}>
        {value}
      </div>
      {subValue && (
        <p className="text-[11.5px] text-muted-foreground mt-0.5 leading-snug">
          {subValue}
        </p>
      )}
    </div>
  );
};

const BooleanStatusPill = ({ value }: { value: boolean }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${
      value
        ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/80'
        : 'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800/60 dark:text-stone-400 dark:border-stone-700'
    }`}
  >
    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${value ? 'bg-emerald-600' : 'bg-stone-400'}`} />
    {value ? 'Realizado' : 'No realizado'}
  </span>
);

const EditDialog = ({ open, onOpenChange, title, description, schema, defaultValues, onSubmit, children }: { open: boolean, onOpenChange: (open: boolean) => void, title: string, description: string, schema: any, defaultValues: any, onSubmit: (values: any) => void, children: React.ReactNode }) => {
    const form = useForm({
        resolver: zodResolver(schema),
        defaultValues: defaultValues,
    });
    
    React.useEffect(() => {
        if(open) {
            form.reset(defaultValues);
        }
    }, [open, defaultValues, form]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Editar {title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        {children(form)}
                        <DialogFooter>
                            <DialogClose asChild><Button type="button" variant="secondary">Cancelar</Button></DialogClose>
                            <Button type="submit">Guardar Cambios</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
};


export default function EstablishmentPage() {
  const { loading, establishmentData, updateEstablishmentData, addBatch, deleteBatch, currentUser, batches } = useContext(AppDataContext);
  const { toast } = useToast();
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [isBatchBuilderOpen, setIsBatchBuilderOpen] = useState(false);
  const [lightboxState, setLightboxState] = useState<{ images: LightboxImageItem[]; index: number } | null>(null);

  // Auto-calculate total strawberry surface from all batch areas
  const totalBatchStrawberryArea = React.useMemo(() => {
    if (!batches || batches.length === 0) return null;
    const total = batches.reduce((sum, batch) => {
      const batchArea = (batch.varieties || []).reduce((s, v) => s + (v.area || 0), 0);
      return sum + batchArea;
    }, 0);
    return total > 0 ? parseFloat(total.toFixed(2)) : null;
  }, [batches]);

  // Sync auto-calculated area to Firestore when it changes
  React.useEffect(() => {
    if (totalBatchStrawberryArea !== null && establishmentData && totalBatchStrawberryArea !== establishmentData.area.strawberry) {
      updateEstablishmentData({ area: { ...establishmentData.area, strawberry: totalBatchStrawberryArea } });
    }
  }, [totalBatchStrawberryArea]);

  // Auto-calculate plant density from total plants in batches and strawberry area
  const calculatedDensityInfo = React.useMemo(() => {
    if (!batches || batches.length === 0) return null;
    const totalPlants = batches.reduce((sum, batch) => {
      const varietyPlants = (batch.varieties || []).reduce((s, v) => s + (Number(v.plantCount) || 0), 0);
      const rootPlants = Number((batch as any).plantCount) || 0;
      return sum + (varietyPlants > 0 ? varietyPlants : rootPlants);
    }, 0);

    if (totalPlants <= 0) return null;

    const area = totalBatchStrawberryArea !== null ? totalBatchStrawberryArea : (establishmentData?.area?.strawberry || 0);

    if (area > 0) {
      const density = Math.round(totalPlants / area);
      return {
        densityString: `${density.toLocaleString('es-AR')} plantas/ha`,
        totalPlants,
        area,
        density,
      };
    }

    return {
      densityString: `${totalPlants.toLocaleString('es-AR')} plantas`,
      totalPlants,
      area: 0,
      density: totalPlants,
    };
  }, [batches, totalBatchStrawberryArea, establishmentData?.area?.strawberry]);

  // Sync auto-calculated density to Firestore when it changes
  React.useEffect(() => {
    if (
      calculatedDensityInfo &&
      establishmentData &&
      calculatedDensityInfo.densityString !== establishmentData.planting?.density
    ) {
      updateEstablishmentData({
        planting: { ...establishmentData.planting, density: calculatedDensityInfo.densityString }
      });
    }
  }, [calculatedDensityInfo]);

  // Auto-calculate unique varieties from all loaded batches and map features
  const autoCalculatedVarieties = React.useMemo(() => {
    const foundVarieties = new Set<string>();

    // 1. From batches array
    (batches || []).forEach((batch: any) => {
      if (batch.varieties && Array.isArray(batch.varieties)) {
        batch.varieties.forEach((v: any) => {
          const name = typeof v === 'string' ? v.trim() : v?.name?.trim();
          if (name) foundVarieties.add(name);
        });
      }
      if (batch.variety && typeof batch.variety === 'string' && batch.variety.trim()) {
        foundVarieties.add(batch.variety.trim());
      }
    });

    // 2. From GeoJSON features (lots registered on map)
    if (establishmentData?.geoJsonData) {
      try {
        const parsed = JSON.parse(establishmentData.geoJsonData);
        (parsed.features || []).forEach((feature: any) => {
          const props = feature.properties || {};
          const v = props.variety || props.variedad;
          if (v && typeof v === 'string' && v.trim()) {
            v.split(/[,;/]+/).map((s: string) => s.trim()).filter(Boolean).forEach((s: string) => foundVarieties.add(s));
          }
        });
      } catch (e) {
        // ignore json parse error
      }
    }

    if (foundVarieties.size === 0) return null;

    // Deduplicate case-insensitively while preserving first appearance
    const uniqueList: string[] = [];
    const seen = new Set<string>();
    Array.from(foundVarieties).forEach((variety) => {
      const lower = variety.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        uniqueList.push(variety);
      }
    });

    return uniqueList.length > 0 ? uniqueList.join(', ') : null;
  }, [batches, establishmentData?.geoJsonData]);

  // Sync auto-calculated varieties to Firestore when it changes
  React.useEffect(() => {
    if (
      autoCalculatedVarieties &&
      establishmentData &&
      autoCalculatedVarieties !== establishmentData.planting?.variety
    ) {
      updateEstablishmentData({
        planting: { ...establishmentData.planting, variety: autoCalculatedVarieties }
      });
    }
  }, [autoCalculatedVarieties, establishmentData?.planting?.variety]);

  const geoJsonForm = useForm<z.infer<typeof geoJsonSchema>>({
    resolver: zodResolver(geoJsonSchema),
    defaultValues: {
      geoJsonData: establishmentData?.geoJsonData || "",
    },
  });

  React.useEffect(() => {
    if (editingSection === 'geoJson') {
      geoJsonForm.reset({ geoJsonData: establishmentData?.geoJsonData || "" });
    }
  }, [editingSection, establishmentData, geoJsonForm]);


  const handleEdit = (section: string) => {
    setEditingSection(section);
  }

  const handleCloseDialog = () => {
    setEditingSection(null);
  }

  const handleSubmit = async (section: keyof EstablishmentData | 'general' | 'area' | 'commercialization' | 'management' | 'geoJson', values: any) => {
      if (!establishmentData) return;
      
      let updatedData: Partial<EstablishmentData> = {};
      
      if(section === 'general') {
        updatedData = {
          producer: values.producer,
          technicalManager: values.technicalManager,
          location: {
            ...establishmentData.location,
            locality: values.locality,
            province: values.province,
            coordinates: values.coordinates,
          }
        }
      } else if (section === 'area') {
        updatedData = {
          area: { total: values.total, strawberry: values.strawberry },
          system: values.system
        }
      } else if (section === 'soil') {
        updatedData = {
          soil: { ...establishmentData.soil, type: values.type, analysis: values.analysis },
          planting: {...establishmentData.planting, mulching: values.mulching}
        };
      } else if(section === 'commercialization') {
        updatedData = {
            harvest: { ...establishmentData.harvest, destination: values.destination },
            economics: { ...establishmentData.economics, objective: values.objective }
        }
      } else if (section === 'management') {
         updatedData = {
             management: { weeds: values.weeds, sanitaryPlan: values.sanitaryPlan },
             harvest: { ...establishmentData.harvest, period: values.period, frequency: values.frequency }
         };
      } else if (section === 'irrigation') {
          updatedData = {
            irrigation: {
              ...establishmentData.irrigation,
              ...values,
            },
          };
      } else if (section === 'planting') {
          updatedData = { [section]: values };
      } else if (section === 'geoJson') {
          updatedData = { geoJsonData: values.geoJsonData || '' };
      }

      try {
        await updateEstablishmentData(updatedData);
        toast({ title: "¡Éxito!", description: "Los datos del establecimiento han sido actualizados."});
        handleCloseDialog();
      } catch (error) {
        toast({ title: "Error", description: "No se pudo actualizar los datos.", variant: "destructive"});
      }
  };
  
  const handleBatchBuilderSave = async (points: {lat: number, lng: number}[], batchData: BatchBuilderData) => {
      if (!establishmentData) return;
      try {
          const currentGeoJson = parsedGeoJson || { type: "FeatureCollection", features: [] };
          const newFeature = {
              type: "Feature",
              properties: { 
                [batchData.name]: `Lote ${batchData.name}`,
                variety: batchData.variety || undefined,
                area: batchData.area || undefined,
                plantCount: batchData.plantCount || undefined,
              },
              geometry: {
                  type: "Polygon",
                  coordinates: [ points.map(p => [p.lng, p.lat]) ]
              }
          };
          
          const updatedGeoJson = {
              ...currentGeoJson,
              features: [...(currentGeoJson.features || []), newFeature]
          };
          
          await updateEstablishmentData({ geoJsonData: JSON.stringify(updatedGeoJson) });
          
          // Formatear fecha de plantación si existe
          const safePlantingDate = batchData.plantingDate 
            ? (batchData.plantingDate.length === 10 ? `${batchData.plantingDate}T12:00:00.000Z` : batchData.plantingDate)
            : undefined;

          // Registrar el lote en la base de datos de lotes
          const hasAnyDetails = Boolean(batchData.variety || batchData.area !== undefined || batchData.plantCount !== undefined || safePlantingDate);
          addBatch({ 
             id: batchData.name, 
             status: (batchData.variety && batchData.plantCount) ? 'completed' : 'pending',
             varieties: hasAnyDetails ? [{ 
               name: batchData.variety || '', 
               area: batchData.area, 
               plantCount: batchData.plantCount, 
               plantingDate: safePlantingDate 
             }] : []
          });
          
          const detailParts = [];
          if (batchData.area !== undefined) detailParts.push(`${batchData.area} ha`);
          if (batchData.variety) detailParts.push(batchData.variety);
          if (batchData.plantCount !== undefined) detailParts.push(`${batchData.plantCount.toLocaleString('es-AR')} plantas`);

          const desc = detailParts.length > 0
            ? `El lote ${batchData.name} ha sido guardado exitosamente (${detailParts.join(' • ')}).`
            : `El lote ${batchData.name} ha sido guardado en el mapa exitosamente.`;

          toast({ title: "¡Lote Creado!", description: desc });
      } catch (error) {
          console.error("Error al guardar lote desde el constructor:", error);
          toast({ title: "Error", description: "No se pudo guardar el lote.", variant: "destructive"});
      }
  };

  const handleDeleteBatch = async (batchName: string) => {
      if (!establishmentData || !parsedGeoJson) return;
      
      if (!confirm(`¿Está seguro que desea eliminar el lote ${batchName}?`)) return;

      try {
          const updatedFeatures = parsedGeoJson.features.filter((f: any) => {
             const props = f.properties || {};
             const name = props.name || props.id || Object.keys(props).find(k => k.startsWith('L')) || Object.keys(props).find(k => !['variety', 'variedad', 'area', 'plantcount'].includes(k.toLowerCase()));
             return name !== batchName;
          });
          
          const updatedGeoJson = {
              ...parsedGeoJson,
              features: updatedFeatures
          };
          
          await updateEstablishmentData({ geoJsonData: JSON.stringify(updatedGeoJson) });
          
          // Remove from data entry
          deleteBatch(batchName);
          
          toast({ title: "Lote Eliminado", description: `El lote ${batchName} ha sido eliminado.`});
      } catch (error) {
          toast({ title: "Error", description: "No se pudo eliminar el lote.", variant: "destructive"});
      }
  };
  
  const parsedGeoJson = useMemo(() => {
      try {
          return establishmentData?.geoJsonData ? JSON.parse(establishmentData.geoJsonData) : null;
      } catch {
          return null;
      }
  }, [establishmentData?.geoJsonData]);

  const mapCenter = useMemo(() => {
    if (parsedGeoJson && parsedGeoJson.features && parsedGeoJson.features.length > 0) {
      const firstFeature = parsedGeoJson.features[0];
      if (firstFeature.geometry) {
        if (firstFeature.geometry.type === 'Point') {
          const [lng, lat] = firstFeature.geometry.coordinates;
          return { lat, lng };
        }
        if (firstFeature.geometry.type === 'Polygon') {
          const coords = firstFeature.geometry.coordinates[0];
          if (!coords || coords.length === 0) return { lat: -31.953363, lng: -60.9346299 }; // Fallback
          
          let lat = 0, lng = 0;
          coords.forEach(([coordLng, coordLat]: [number, number]) => {
            lat += coordLat;
            lng += coordLng;
          });
          return { lat: lat / coords.length, lng: lng / coords.length };
        }
      }
    }
    // Fallback to location coordinates or default
    if (establishmentData?.location?.coordinates) {
      const [lat, lng] = establishmentData.location.coordinates.split(',').map(s => parseFloat(s.trim()));
      if (!isNaN(lat) && !isNaN(lng)) {
        return { lat, lng };
      }
    }
    return { lat: -31.953363, lng: -60.9346299 }; // Default center Coronda
  }, [parsedGeoJson, establishmentData?.location?.coordinates]);


  if (loading || !establishmentData) {
    return (
        <>
            <PageHeader
                title="Perfil del Establecimiento"
                description="Información detallada sobre la finca, el cultivo y las prácticas de manejo."
            />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="space-y-6"><Skeleton className="h-64 w-full" /><Skeleton className="h-64 w-full" /></div>
                <div className="space-y-6"><Skeleton className="h-64 w-full" /><Skeleton className="h-64 w-full" /></div>
                <div className="space-y-6"><Skeleton className="h-64 w-full" /><Skeleton className="h-64 w-full" /></div>
            </div>
        </>
    );
  }
  
  const producerAccess: UserRole[] = ['Productor'];
  const agronomistAccess: UserRole[] = ['Productor', 'Ingeniero Agronomo'];
  const isProducer = currentUser?.role === 'Productor' || currentUser?.role === 'SuperAdmin';

  return (
    <>
      <PageHeader
        title="Perfil del Establecimiento"
        description="Información detallada sobre la finca, el cultivo y las prácticas de manejo."
      />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 items-start">
        
        {/* Mapa ocupando 2 columnas al principio */}
        <div className="md:col-span-2 lg:col-span-2">
            <InfoCard title="Mapa del Establecimiento" icon={Map} onEdit={() => handleEdit('geoJson')} editableBy={agronomistAccess} compact>
                <div className="h-[290px] sm:h-[310px] w-full rounded-xl overflow-hidden z-0 bg-muted/30 border relative">
                   <MapComponent center={mapCenter} geoJsonData={parsedGeoJson} compact />
                   {agronomistAccess.includes(currentUser?.role as UserRole) && (
                     <Button 
                        size="sm"
                        onClick={() => setIsBatchBuilderOpen(true)} 
                        className="absolute bottom-3 left-1/2 transform -translate-x-1/2 z-10 shadow-lg h-8 text-xs"
                     >
                       <Plus className="h-3.5 w-3.5 mr-1.5" /> Añadir Nuevo Lote
                     </Button>
                   )}
                </div>
                {parsedGeoJson?.features?.length > 0 && (
                  <div className="mt-3.5 space-y-2">
                    <h4 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Lotes Registrados en el Mapa</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {parsedGeoJson.features.map((feature: any, idx: number) => {
                        if (feature.geometry?.type !== 'Polygon') return null;

                        const props = feature.properties || {};
                        const name = props.name || props.id || Object.keys(props).find(k => k.startsWith('L')) || Object.keys(props).find(k => !['variety', 'variedad', 'area', 'plantcount'].includes(k.toLowerCase())) || `Lote ${idx + 1}`;

                        // Determinar la variedad del lote
                        const getBatchVariety = () => {
                          if (props.variety && typeof props.variety === 'string' && props.variety.trim()) {
                            return props.variety.trim();
                          }
                          if (props.variedad && typeof props.variedad === 'string' && props.variedad.trim()) {
                            return props.variedad.trim();
                          }

                          const clean = (val: string) => val ? val.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
                          const cleanName = clean(name);
                          const strippedName = cleanName.replace(/^l0+/, 'l');

                          const matchedBatch = (batches || []).find((b: any) => {
                            const bId = clean(b.id || '');
                            const strippedBId = bId.replace(/^l0+/, 'l');
                            return bId === cleanName || strippedBId === strippedName || (bId.startsWith('l') && bId.slice(1) === cleanName);
                          });

                          if (matchedBatch) {
                            if (matchedBatch.varieties && matchedBatch.varieties.length > 0) {
                              const vNames = matchedBatch.varieties.map((v: any) => v.name?.trim()).filter(Boolean);
                              if (vNames.length > 0) return vNames.join(', ');
                            }
                            if (matchedBatch.variety && typeof matchedBatch.variety === 'string' && matchedBatch.variety.trim()) {
                              return matchedBatch.variety.trim();
                            }
                          }

                          if (establishmentData?.planting?.variety) {
                            const genVariety = establishmentData.planting.variety.trim();
                            if (genVariety && !genVariety.includes(',') && !genVariety.includes(';') && !genVariety.includes('/')) {
                              return genVariety;
                            }
                          }

                          return null;
                        };

                        const variety = getBatchVariety();

                        return (
                          <div key={name} className="flex items-center gap-2 bg-muted/80 hover:bg-muted px-3 py-1.5 rounded-full text-sm border shadow-xs transition-all hover:shadow-sm">
                             <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                             <span className="font-bold text-foreground">{name}</span>
                             {variety ? (
                               <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                                 {variety}
                               </span>
                             ) : (
                               <span className="text-[11px] text-muted-foreground/70 italic">
                                 Sin variedad
                               </span>
                             )}
                             {agronomistAccess.includes(currentUser?.role as UserRole) && (
                               <Button 
                                 variant="ghost" 
                                 size="icon" 
                                 className="h-6 w-6 -mr-1 text-destructive hover:text-destructive hover:bg-destructive/10 rounded-full" 
                                 onClick={() => handleDeleteBatch(name)}
                                 title={`Eliminar lote ${name}`}
                               >
                                 <Trash2 className="h-3.5 w-3.5" />
                               </Button>
                             )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
            </InfoCard>
        </div>

        {/* Columna Derecha: Datos Generales y Fotos del Establecimiento compactas para verse completas en PC */}
        <div className="space-y-4 lg:col-span-1">
          <InfoCard title="Datos Generales" icon={Briefcase} onEdit={() => handleEdit('general')} editableBy={producerAccess} compact>
              <InfoItem label="Establecimiento" value={establishmentData.producer} icon={User} compact />
              <InfoItem label="Responsable" value={establishmentData.technicalManager} icon={User} compact />
              <InfoItem label="Localidad" value={`${establishmentData.location.locality}, ${establishmentData.location.province}`} icon={MapPin} compact />
              <InfoItem
                  label="Coordenadas"
                  icon={MapPin}
                  compact
                  value={
                  <a
                      href={`https://www.google.com/maps/search/?api=1&query=${establishmentData.location.coordinates}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline font-mono text-[11px]"
                  >
                      {establishmentData.location.coordinates}
                  </a>
                  }
              />
          </InfoCard>

          <InfoCard title="Fotos del Establecimiento" icon={ImageIcon} onEdit={() => handleEdit('gallery')} editableBy={producerAccess} compact>
              <div className="space-y-2.5">
                <p className="text-[11px] leading-snug text-muted-foreground">Imágenes para ficha técnica y trazabilidad pública.</p>
                <div className="grid grid-cols-3 gap-2">
                  {(() => {
                    const galleryUrls =
                      establishmentData.images && establishmentData.images.length > 0
                        ? establishmentData.images
                        : [
                            'https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&w=800&q=80',
                            'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=800&q=80',
                            'https://images.unsplash.com/photo-1589923188900-85dae523342b?auto=format&fit=crop&w=800&q=80',
                          ];
                    return galleryUrls.slice(0, 3).map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setLightboxState({
                            images: galleryUrls.map((u, i) => ({
                              url: u,
                              title: establishmentData.producer || 'Fotos del Establecimiento',
                              subtitle: `Foto ${i + 1} de ${galleryUrls.length}`,
                            })),
                            index: idx,
                          })
                        }
                        className="relative h-16 sm:h-[68px] rounded-md overflow-hidden bg-muted border group cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0D2618]"
                      >
                        <img
                          src={getOptimizedImageUrl(url, { width: 250, quality: 60 })}
                          alt={`Establecimiento ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            if (target.src !== url) target.src = url;
                          }}
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors" />
                      </button>
                    ));
                  })()}
                </div>
                <Button variant="outline" size="sm" onClick={() => handleEdit('gallery')} className="w-full h-8 text-xs font-semibold gap-1.5">
                  {isProducer ? (
                    <>
                      <Pencil className="h-3.5 w-3.5" /> Administrar y Previsualizar ({establishmentData.images?.length || 3})
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" /> Ver Galería de Fotos ({establishmentData.images?.length || 3})
                    </>
                  )}
                </Button>
              </div>
          </InfoCard>
        </div>
      </div>

      {/* Fichas Técnicas del Establecimiento (grilla simétrica y ordenada) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 items-stretch mt-5">
        <InfoCard title="Implantación del Cultivo" icon={Sprout} onEdit={() => handleEdit('planting')} editableBy={agronomistAccess}>
            <InfoItem 
              label="Variedades"
              badge={
                autoCalculatedVarieties ? (
                  <span className="text-[10px] font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 px-2 py-0.5 rounded-full" title="Auto-detectado de los lotes registrados">
                    Auto · {autoCalculatedVarieties.split(',').length}
                  </span>
                ) : undefined
              }
              value={(() => {
                const rawVarieties = autoCalculatedVarieties || establishmentData.planting.variety;
                if (!rawVarieties) return <span className="text-muted-foreground font-normal">No especificadas</span>;
                const list = rawVarieties.split(/[,;/]+/).map(v => v.trim()).filter(Boolean);
                if (list.length <= 1) return rawVarieties;
                return (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {list.map((v) => (
                      <span
                        key={v}
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200/80 dark:border-stone-700"
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                );
              })()}
            />
            <InfoItem
              label="Fecha de Plantación"
              mono
              value={new Date(establishmentData.planting.date).toLocaleDateString('es-ES', { timeZone: 'UTC' })}
            />
            <InfoItem
              label="Origen de Plantas"
              value={establishmentData.planting.origin}
            />
            <InfoItem
              label="Densidad"
              mono
              value={calculatedDensityInfo ? calculatedDensityInfo.densityString : establishmentData.planting.density}
              subValue={
                calculatedDensityInfo
                  ? `${calculatedDensityInfo.totalPlants.toLocaleString('es-AR')} plantas${calculatedDensityInfo.area > 0 ? ` en ${calculatedDensityInfo.area} ha` : ''}`
                  : undefined
              }
            />
        </InfoCard>

        <InfoCard title="Manejo y Cosecha" icon={Wind} onEdit={() => handleEdit('management')} editableBy={agronomistAccess}>
            <InfoItem label="Control de Malezas" value={establishmentData.management.weeds} />
            <InfoItem label="Plan Sanitario" value={establishmentData.management.sanitaryPlan} />
            <InfoItem label="Período de Cosecha" value={establishmentData.harvest.period} />
            <InfoItem label="Frecuencia de Cosecha" value={establishmentData.harvest.frequency} />
        </InfoCard>

        <InfoCard title="Riego y Fertirrigación" icon={Droplet} onEdit={() => handleEdit('irrigation')} editableBy={agronomistAccess}>
            <InfoItem label="Sistema de Riego" value={establishmentData.irrigation.system} />
            <InfoItem label="Caudal por Gotero" value={establishmentData.irrigation.flowRate} />
            <InfoItem label="Frecuencia Base" value={establishmentData.irrigation.frequency} />
            <InfoItem label="Análisis de Agua" value={<BooleanStatusPill value={Boolean(establishmentData.irrigation.waterAnalysis)} />} />
            <LabAnalysisPdfSection type="water" pdf={establishmentData.irrigation.waterAnalysisPdf} mode="card" />
        </InfoCard>

        <InfoCard title="Superficie y Sistema" icon={Ruler} onEdit={() => handleEdit('area')} editableBy={producerAccess}>
            <InfoItem label="Superficie Total" mono value={`${establishmentData.area.total} ha`} />
            <InfoItem
              label="Destinada a Frutilla"
              mono
              badge={
                totalBatchStrawberryArea !== null ? (
                  <span className="text-[10px] font-medium text-stone-600 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 px-2 py-0.5 rounded-full">
                    Suma de lotes
                  </span>
                ) : undefined
              }
              value={`${totalBatchStrawberryArea !== null ? totalBatchStrawberryArea : establishmentData.area.strawberry} ha`}
            />
            <InfoItem label="Sistema Productivo" value={establishmentData.system} />
        </InfoCard>

        <InfoCard title="Suelo y Cobertura" icon={Mountain} onEdit={() => handleEdit('soil')} editableBy={agronomistAccess}>
            <InfoItem label="Tipo de Suelo" value={establishmentData.soil.type} />
            <InfoItem label="Análisis Inicial" value={<BooleanStatusPill value={Boolean(establishmentData.soil.analysis)} />} />
            <InfoItem label="Cobertura (Mulching)" value={establishmentData.planting.mulching} />
            <LabAnalysisPdfSection type="soil" pdf={establishmentData.soil.analysisPdf} mode="card" />
        </InfoCard>

        <InfoCard title="Comercialización" icon={TrendingUp} onEdit={() => handleEdit('commercialization')} editableBy={producerAccess}>
             <InfoItem label="Destino Principal" value={establishmentData.harvest.destination} />
             <InfoItem label="Objetivo Económico" value={establishmentData.economics.objective} />
        </InfoCard>

      </div>

       {/* Edit Modals */}
       <EditDialog
          open={editingSection === 'general'}
          onOpenChange={handleCloseDialog}
          title="Datos Generales"
          description="Actualice la información principal del establecimiento."
          schema={generalSchema}
          defaultValues={{ 
            producer: establishmentData.producer, 
            technicalManager: establishmentData.technicalManager,
            locality: establishmentData.location.locality,
            province: establishmentData.location.province,
            coordinates: establishmentData.location.coordinates,
          }}
          onSubmit={(values) => handleSubmit('general', values)}
      >
          {(form: any) => (
              <>
                  <FormField control={form.control} name="producer" render={({ field }) => ( <FormItem> <FormLabel>Nombre del Establecimiento</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="technicalManager" render={({ field }) => ( <FormItem> <FormLabel>Responsable Técnico</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="locality" render={({ field }) => ( <FormItem> <FormLabel>Localidad</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="province" render={({ field }) => ( <FormItem> <FormLabel>Provincia</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="coordinates" render={({ field }) => ( <FormItem> <FormLabel>Coordenadas</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
              </>
          )}
      </EditDialog>

       <EditDialog
          open={editingSection === 'area'}
          onOpenChange={handleCloseDialog}
          title="Superficie y Sistema"
          description="Defina las hectáreas totales y las dedicadas al cultivo."
          schema={areaSchema}
          defaultValues={{ 
              total: establishmentData.area.total,
              strawberry: establishmentData.area.strawberry,
              system: establishmentData.system
           }}
          onSubmit={(values) => handleSubmit('area', values)}
      >
          {(form: any) => (
              <>
                  <FormField control={form.control} name="total" render={({ field }) => ( <FormItem> <FormLabel>Superficie Total (ha)</FormLabel> <FormControl><Input type="number" {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="strawberry" render={({ field }) => ( <FormItem> <FormLabel>Superficie para Frutilla (ha)</FormLabel> <FormControl><Input type="number" {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="system" render={({ field }) => ( <FormItem> <FormLabel>Sistema Productivo</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
              </>
          )}
      </EditDialog>

      <EditDialog
          open={editingSection === 'soil'}
          onOpenChange={handleCloseDialog}
          title="Suelo y Cobertura"
          description="Especifique las características del suelo y el tipo de mulching."
          schema={soilSchema}
          defaultValues={{ type: establishmentData.soil.type, analysis: establishmentData.soil.analysis, mulching: establishmentData.planting.mulching }}
          onSubmit={(values) => handleSubmit('soil', values)}
      >
          {(form: any) => (
              <>
                  <FormField control={form.control} name="type" render={({ field }) => ( <FormItem> <FormLabel>Tipo de Suelo</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="mulching" render={({ field }) => ( <FormItem> <FormLabel>Cobertura (Mulching)</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="analysis" render={({ field }) => ( <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4"> <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl> <div className="space-y-1 leading-none"><FormLabel>¿Se realizó análisis de suelo inicial?</FormLabel></div> </FormItem> )} />
                  {form.watch('analysis') && (
                    <LabAnalysisPdfSection
                      type="soil"
                      pdf={establishmentData.soil.analysisPdf}
                      mode="editor"
                      onUpdated={(pdf) => {
                        updateEstablishmentData({
                          soil: { ...establishmentData.soil, analysis: true, analysisPdf: pdf },
                        });
                      }}
                    />
                  )}
              </>
          )}
      </EditDialog>
      
       <EditDialog
          open={editingSection === 'planting'}
          onOpenChange={handleCloseDialog}
          title="Implantación del Cultivo"
          description="Detalles sobre la variedad, fecha y densidad de plantación."
          schema={plantingSchema}
          defaultValues={{ 
            ...establishmentData.planting, 
            variety: autoCalculatedVarieties || establishmentData.planting.variety || '',
            date: establishmentData.planting.date.split('T')[0],
            density: calculatedDensityInfo ? calculatedDensityInfo.densityString : establishmentData.planting.density,
          }}
          onSubmit={(values) => handleSubmit('planting', values)}
      >
          {(form: any) => (
              <>
                  <FormField control={form.control} name="variety" render={({ field }) => ( 
                    <FormItem> 
                      <div className="flex items-center justify-between">
                        <FormLabel>Variedades</FormLabel> 
                        {autoCalculatedVarieties && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                            Auto-detectado de los lotes
                          </span>
                        )}
                      </div>
                      <FormControl>
                        <>
                          <Input list="known-varieties" placeholder="Ej: San Andreas, Otra" {...field} />
                          <datalist id="known-varieties">
                            <option value="San Andreas" />
                            <option value="Marisma" />
                            <option value="Cleopatra" />
                            <option value="Camarosa" />
                            <option value="Fronteras" />
                            <option value="Monterey" />
                            <option value="Albion" />
                            <option value="Rociera" />
                            <option value="Rábida" />
                          </datalist>
                        </>
                      </FormControl> 
                      <FormMessage /> 
                    </FormItem> 
                  )} />
                  <FormField control={form.control} name="date" render={({ field }) => ( <FormItem> <FormLabel>Fecha de Plantación</FormLabel> <FormControl><Input type="date" {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="origin" render={({ field }) => ( <FormItem> <FormLabel>Origen de Plantas</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="density" render={({ field }) => ( 
                    <FormItem> 
                      <FormLabel>Densidad</FormLabel> 
                      <FormControl><Input {...field} /></FormControl> 
                      {calculatedDensityInfo && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Calculado según lotes cargados: {calculatedDensityInfo.densityString} ({calculatedDensityInfo.totalPlants.toLocaleString('es-AR')} plantas{calculatedDensityInfo.area > 0 ? ` en ${calculatedDensityInfo.area} ha` : ''}).
                        </p>
                      )}
                      <FormMessage /> 
                    </FormItem> 
                  )} />
              </>
          )}
      </EditDialog>

        <EditDialog
          open={editingSection === 'irrigation'}
          onOpenChange={handleCloseDialog}
          title="Riego y Fertirrigación"
          description="Información sobre el sistema de riego y la calidad del agua."
          schema={irrigationSchema}
          defaultValues={{ ...establishmentData.irrigation }}
          onSubmit={(values) => handleSubmit('irrigation', values)}
        >
          {(form: any) => (
              <>
                  <FormField control={form.control} name="system" render={({ field }) => ( <FormItem> <FormLabel>Sistema de Riego</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="flowRate" render={({ field }) => ( <FormItem> <FormLabel>Caudal por Gotero</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="frequency" render={({ field }) => ( <FormItem> <FormLabel>Frecuencia Base</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="waterAnalysis" render={({ field }) => ( <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4"> <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl> <div className="space-y-1 leading-none"><FormLabel>¿Se realizó análisis de agua?</FormLabel></div> </FormItem> )} />
                  {form.watch('waterAnalysis') && (
                    <LabAnalysisPdfSection
                      type="water"
                      pdf={establishmentData.irrigation.waterAnalysisPdf}
                      mode="editor"
                      onUpdated={(pdf) => {
                        updateEstablishmentData({
                          irrigation: { ...establishmentData.irrigation, waterAnalysis: true, waterAnalysisPdf: pdf },
                        });
                      }}
                    />
                  )}
              </>
          )}
      </EditDialog>
      
        <EditDialog
          open={editingSection === 'management'}
          onOpenChange={handleCloseDialog}
          title="Manejo y Cosecha"
          description="Defina las estrategias de manejo del cultivo y la logística de cosecha."
          schema={managementSchema}
          defaultValues={{ weeds: establishmentData.management.weeds, sanitaryPlan: establishmentData.management.sanitaryPlan, period: establishmentData.harvest.period, frequency: establishmentData.harvest.frequency }}
          onSubmit={(values) => handleSubmit('management', values)}
        >
          {(form: any) => (
              <>
                  <FormField control={form.control} name="weeds" render={({ field }) => ( <FormItem> <FormLabel>Control de Malezas</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="sanitaryPlan" render={({ field }) => ( <FormItem> <FormLabel>Plan Sanitario</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="period" render={({ field }) => ( <FormItem> <FormLabel>Período de Cosecha</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="frequency" render={({ field }) => ( <FormItem> <FormLabel>Frecuencia de Cosecha</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
              </>
          )}
      </EditDialog>

      <EditDialog
          open={editingSection === 'commercialization'}
          onOpenChange={handleCloseDialog}
          title="Comercialización"
          description="Establezca el destino de la producción y los objetivos económicos."
          schema={commercializationSchema}
          defaultValues={{ destination: establishmentData.harvest.destination, objective: establishmentData.economics.objective }}
          onSubmit={(values) => handleSubmit('commercialization', values)}
      >
          {(form: any) => (
              <>
                  <FormField control={form.control} name="destination" render={({ field }) => ( <FormItem> <FormLabel>Destino Principal</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
                  <FormField control={form.control} name="objective" render={({ field }) => ( <FormItem> <FormLabel>Objetivo Económico</FormLabel> <FormControl><Input {...field} /></FormControl> <FormMessage /> </FormItem> )} />
              </>
          )}
      </EditDialog>

      <Dialog open={editingSection === 'geoJson'} onOpenChange={handleCloseDialog}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Datos GeoJSON (Avanzado)</DialogTitle>
            <DialogDescription>
              Edición manual cruda del GeoJSON. Recomendamos usar el botón "Añadir Nuevo Lote" en el mapa para crearlos visualmente.
            </DialogDescription>
          </DialogHeader>
          <Form {...geoJsonForm}>
            <form onSubmit={geoJsonForm.handleSubmit((data) => handleSubmit('geoJson', data))} className="space-y-4">
              <FormField
                control={geoJsonForm.control}
                name="geoJsonData"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contenido GeoJSON</FormLabel>
                    <FormControl>
                      <Textarea
                        className="min-h-[300px] font-mono text-xs"
                        placeholder='{ "type": "FeatureCollection", "features": [ ... ] }'
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <DialogClose asChild><Button type="button" variant="secondary">Cancelar</Button></DialogClose>
                <Button type="submit">Guardar GeoJSON</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <GalleryEditModal
        open={editingSection === 'gallery'}
        onClose={handleCloseDialog}
        isReadOnly={!isProducer}
        initialImages={establishmentData?.images || [
          'https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1589923188900-85dae523342b?auto=format&fit=crop&w=800&q=80'
        ]}
        onSave={async (newImages) => {
          if (!isProducer) {
            toast({ title: "Acceso denegado", description: "Solo el productor puede modificar las fotos.", variant: "destructive" });
            return;
          }
          try {
            await updateEstablishmentData({ images: newImages });
            toast({ title: "¡Galería Actualizada!", description: "Las imágenes del establecimiento han sido guardadas." });
            handleCloseDialog();
          } catch (e) {
            toast({ title: "Error", description: "No se pudieron actualizar las imágenes.", variant: "destructive" });
          }
        }}
        establishmentData={establishmentData}
        varieties={autoCalculatedVarieties || establishmentData?.planting?.variety}
      />

      <BatchBuilder 
        open={isBatchBuilderOpen}
        onOpenChange={setIsBatchBuilderOpen}
        onSave={handleBatchBuilderSave}
        initialCenter={mapCenter}
        existingGeoJson={parsedGeoJson}
      />
      <ImageLightbox
        images={lightboxState?.images || []}
        index={lightboxState?.index ?? null}
        onClose={() => setLightboxState(null)}
        onIndexChange={(nextIndex) =>
          setLightboxState((prev) => (prev ? { ...prev, index: nextIndex } : null))
        }
      />
    </>
  );
}

function GalleryEditModal({
  open,
  onClose,
  initialImages,
  onSave,
  establishmentData,
  varieties,
  isReadOnly = false
}: {
  open: boolean;
  onClose: () => void;
  initialImages: string[];
  onSave: (images: string[]) => Promise<void>;
  establishmentData: any;
  varieties?: string | null;
  isReadOnly?: boolean;
}) {
  const [images, setImages] = useState<string[]>(initialImages);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);

  React.useEffect(() => {
    if (open) {
      setImages(initialImages.length > 0 ? initialImages : []);
      setActivePreviewIdx(0);
    }
  }, [open, initialImages]);

  const handleRemoveUrl = (index: number) => {
    setImages(prev => prev.filter((_, i) => i !== index));
    if (activePreviewIdx >= images.length - 1 && activePreviewIdx > 0) {
      setActivePreviewIdx(activePreviewIdx - 1);
    }
  };

  const handleUpdateUrl = (index: number, val: string) => {
    setImages(prev => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <ImageIcon className="h-5 w-5 text-primary" />
            {isReadOnly ? 'Galería del Establecimiento' : 'Administrar Galería del Establecimiento'}
          </DialogTitle>
          <DialogDescription>
            {isReadOnly 
              ? 'Visualización de las imágenes del establecimiento cargadas para la historia de trazabilidad pública.'
              : 'Suba fotos directamente desde su dispositivo (cámara o galería). Se mostrarán a los clientes en la historia de trazabilidad (hasta 10 fotos).'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 my-2">
          {/* Columna Izquierda: Administración de Fotos */}
          <div className="space-y-4">
            {!isReadOnly && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
                    <Camera className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                    Subir fotos ({images.length}/10)
                  </span>
                  <ImageUploadButton
                    multiple={true}
                    maxFiles={10 - images.length}
                    onImagesUploaded={(newUrls) => {
                      setImages(prev => {
                        const updated = [...prev, ...newUrls].slice(0, 10);
                        setActivePreviewIdx(updated.length - 1);
                        return updated;
                      });
                    }}
                    onImageUploaded={(url) => {
                      setImages(prev => {
                        if (prev.length >= 10) return prev;
                        const updated = [...prev, url];
                        setActivePreviewIdx(updated.length - 1);
                        return updated;
                      });
                    }}
                    disabled={images.length >= 10}
                    label={images.length >= 10 ? 'Límite (10/10)' : 'Elegir / Tomar Fotos'}
                    className="bg-[#0D2618] hover:bg-[#153E26] text-white shrink-0 font-medium text-xs shadow-sm h-8"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Podés seleccionar una o varias fotos a la vez de tu galería o sacarlas con la cámara. Se optimizan y suben automáticamente.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <h4 className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">
                  Fotos Cargadas ({images.length} / 10)
                </h4>
                {!isReadOnly && images.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={() => setImages([])} className="text-xs text-destructive h-6 px-2">
                    Limpiar todas
                  </Button>
                )}
              </div>

              {images.length === 0 ? (
                <div className="text-center p-6 border border-dashed rounded-lg text-muted-foreground text-xs space-y-2">
                  <p>No se han ingresado imágenes aún.</p>
                  {!isReadOnly && (
                    <ImageUploadButton
                      multiple={true}
                      maxFiles={10}
                      onImagesUploaded={(newUrls) => setImages(newUrls.slice(0, 10))}
                      label="Tomar / Subir Fotos"
                      className="bg-[#0D2618] hover:bg-[#153E26] text-white font-medium text-xs shadow-sm h-8"
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
                  {images.map((url, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center gap-2 p-2 rounded-md border transition-all ${
                        activePreviewIdx === idx ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'bg-background hover:bg-muted/40'
                      }`}
                    >
                      <span className="text-xs font-mono font-bold text-muted-foreground w-4 shrink-0">{idx + 1}.</span>
                      
                      {/* Miniatura previa */}
                      <div className="relative w-9 h-9 rounded overflow-hidden bg-muted border shrink-0">
                        <img src={url} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                      </div>

                      <Input
                        value={url}
                        onChange={(e) => handleUpdateUrl(idx, e.target.value)}
                        className="text-xs font-mono h-8 flex-1"
                        disabled={isReadOnly}
                      />

                      {/* Botón cambiar foto directa */}
                      {!isReadOnly && (
                        <ImageUploadButton
                          onImageUploaded={(newUrl) => handleUpdateUrl(idx, newUrl)}
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                          label=""
                          icon="camera"
                        />
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setActivePreviewIdx(idx)}
                        className={`h-8 w-8 shrink-0 ${activePreviewIdx === idx ? 'text-primary' : 'text-muted-foreground'}`}
                        title="Ver en previsualizador"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {!isReadOnly && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveUrl(idx)}
                          className="h-8 w-8 text-destructive hover:bg-destructive/10 shrink-0"
                          title="Eliminar foto"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Columna Derecha: Previsualizador interactivo de Trazabilidad */}
          <div className="space-y-3 bg-gradient-to-b from-muted/20 to-muted/60 p-4 rounded-xl border">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase text-primary tracking-wider flex items-center gap-1.5">
                <Eye className="h-4 w-4" /> Previsualización en Vivo (Trazabilidad QR)
              </h4>
              <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">
                Modo Cliente
              </span>
            </div>

            {/* Simulación Modal Trazabilidad */}
            <div className="bg-background rounded-lg border shadow-sm p-4 space-y-4">
              <div className="space-y-1 border-b pb-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-foreground">{establishmentData?.producer || 'Quinta Las Fresas'}</h3>
                  <span className="text-[10px] bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300 font-semibold px-2 py-0.5 rounded-full">
                    Sello BPA Verificado
                  </span>
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-red-500" />
                  {establishmentData?.location?.locality || 'Coronda'}, {establishmentData?.location?.province || 'Santa Fe'}
                </p>
              </div>

              {/* Visor de Galería estilo trazabilidad */}
              {images.length > 0 ? (
                <div className="space-y-3">
                  <div className="relative aspect-video rounded-lg overflow-hidden border bg-muted group">
                    <img
                      src={getOptimizedImageUrl(images[activePreviewIdx] || images[0], { width: 800, quality: 75 })}
                      alt="Previsualización"
                      className="w-full h-full object-cover transition-all duration-300"
                      loading="eager"
                      decoding="async"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        const rawUrl = images[activePreviewIdx] || images[0];
                        if (target.src !== rawUrl) {
                          target.src = rawUrl;
                        } else {
                          target.src = 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&w=800&q=80';
                        }
                      }}
                    />
                    <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-md text-white text-[10px] px-2 py-1 rounded-md font-mono">
                      {activePreviewIdx + 1} / {images.length}
                    </div>
                  </div>

                  {/* Miniaturas de selección */}
                  {images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {images.map((img, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setActivePreviewIdx(i)}
                          className={`relative h-12 w-16 rounded-md overflow-hidden border-2 shrink-0 transition-all ${
                            activePreviewIdx === i ? 'border-primary ring-2 ring-primary/20 scale-105' : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                        >
                          <img 
                            src={getOptimizedImageUrl(img, { width: 150, quality: 60 })} 
                            alt={`thumb-${i}`} 
                            className="w-full h-full object-cover" 
                            loading="lazy" 
                            decoding="async" 
                            onError={(e) => {
                              const target = e.target as HTMLImageElement;
                              if (target.src !== img) {
                                target.src = img;
                              }
                            }}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="aspect-video rounded-lg border border-dashed flex flex-col items-center justify-center p-4 text-center bg-muted/20">
                  <ImageIcon className="h-8 w-8 text-muted-foreground/50 mb-1" />
                  <p className="text-xs font-medium text-muted-foreground">Sin fotos cargadas</p>
                  <p className="text-[10px] text-muted-foreground/80">Se mostrarán las imágenes por defecto del sistema.</p>
                </div>
              )}

              {/* Ficha técnica rápida con datos reales */}
              <div className="grid grid-cols-2 gap-2 text-[11px] bg-muted/40 p-2.5 rounded-md border text-muted-foreground">
                <div><span className="font-semibold text-foreground">Sistema:</span> {establishmentData?.system || 'Bajo túnel'}</div>
                <div><span className="font-semibold text-foreground">Variedades:</span> {varieties || establishmentData?.planting?.variety || 'San Andreas, Camarosa'}</div>
                <div><span className="font-semibold text-foreground">Riego:</span> {establishmentData?.irrigation?.system || 'Riego por goteo'}</div>
                <div><span className="font-semibold text-foreground">Agrónomo:</span> {establishmentData?.technicalManager || 'Ing. Agr. Juan Pérez'}</div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0 mt-4">
          <Button variant="secondary" onClick={onClose}>
            {isReadOnly ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!isReadOnly && (
            <Button onClick={() => onSave(images.filter(Boolean).slice(0, 10))}>
              Guardar Galería de Fotos
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
