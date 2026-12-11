'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Send, User, RefreshCcw, Info, BookOpen, X, FileText, ChevronLeft, Eye, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { expertChat } from '@/ai/flows/expert-chat';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { getRelevantKnowledge, strawberryKnowledgeBase } from '@/ai/knowledge/strawberry-knowledge';

interface Message {
  role: 'user' | 'model';
  content: string;
}

interface PreviewDocument {
  title: string;
  subtitle: string;
  content: string;
}

export function StrawberryExpertChat() {
  const { currentUser, establishmentData, harvests, agronomistLogs, phenologyLogs, batches, supplies, expertChatHistory, setExpertChatHistory, knowledgeBase } = React.useContext(AppDataContext);
  const [isKnowledgeOpen, setIsKnowledgeOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<PreviewDocument | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const userProfileName = currentUser?.name?.trim() || '';
  const userFirstName = userProfileName ? userProfileName.split(/\s+/)[0] : '';

  useEffect(() => {
    const location = establishmentData?.location?.locality;
    const varieties = establishmentData?.planting?.variety?.trim();
    const greetingName = userFirstName ? ` ${userFirstName}` : '';
    const locationPart = location ? ` para ${location}` : '';
    const varietiesPart = varieties ? `tus variedades ${varieties}` : 'tu cultivo';
    const welcomeText = `¡Hola${greetingName}! Soy tu consultor experto en frutilla${locationPart}. ¿En qué puedo ayudarte hoy con ${varietiesPart}?`;

    if (expertChatHistory.length === 0) {
      setExpertChatHistory([{ role: 'model', content: welcomeText }]);
    } else if (
      expertChatHistory.length === 1 &&
      expertChatHistory[0].role === 'model' &&
      expertChatHistory[0].content.startsWith('¡Hola') &&
      expertChatHistory[0].content !== welcomeText
    ) {
      setExpertChatHistory([{ role: 'model', content: welcomeText }]);
    }
  }, [expertChatHistory, setExpertChatHistory, establishmentData, userFirstName]);

  useEffect(() => {
    if (scrollAreaRef.current) {
        const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]');
        if (scrollContainer) {
            scrollContainer.scrollTop = scrollContainer.scrollHeight;
        }
    }
  }, [expertChatHistory]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    const newMessages = [...expertChatHistory, { role: 'user', content: userMessage } as Message];
    setExpertChatHistory(newMessages);
    setIsLoading(true);

    // Generate context summary
    const generateContext = async () => {
        let weatherText = "Datos Climáticos Activos: [Falló la conexión o clave de OpenWeather ausente]";
        try {
            const locationString = establishmentData?.location?.locality || 'Coronda';
            const apiKey = process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY;
            if (apiKey) {
                const wRes = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${locationString},ar&appid=${apiKey}&units=metric&lang=es`);
                if (wRes.ok) {
                    const wData = await wRes.json();
                    weatherText = `🌤️ CONDICIONES CLIMÁTICAS EN TIEMPO REAL (${locationString}):
- Temperatura Actual: ${wData.main.temp}°C (Sensación Térmica: ${wData.main.feels_like}°C)
- Humedad Relativa: ${wData.main.humidity}%
- Estado Atmosférico: ${wData.weather[0].description}
- Viento: ${wData.wind.speed} m/s`;
                }
            }
        } catch (e) {
            console.warn("No se pudo obtener el clima para el chat", e);
        }

        if (!establishmentData) return weatherText;

        const varieties = establishmentData.planting.variety.split(',').map(v => v.trim());
        const specializedKnowledge = getRelevantKnowledge(varieties);

        // Include user-uploaded knowledge
        let userKnowledge = "";
        if (knowledgeBase.length > 0) {
            userKnowledge = "\nCONOCIMIENTO ADICIONAL CARGADO POR EL USUARIO:\n" + 
                knowledgeBase.map(item => `--- ${item.title} ---\n${item.content}`).join('\n\n');
        }

        const totalKg = harvests.reduce((sum, h) => sum + h.kilograms, 0);
        const totalArea = batches.reduce((sum, b) => {
            const batchArea = b.varieties?.reduce((vSum, v) => vSum + (v.area || 0), 0) || 0;
            return sum + batchArea;
        }, 0);
        const avgYieldPerHa = totalArea > 0 ? (totalKg / totalArea).toFixed(2) : 'N/A';

        const waterPdf = establishmentData.irrigation?.waterAnalysisPdf;
        const soilPdf = establishmentData.soil?.analysisPdf;
        const labAnalysesBlock = [
            waterPdf?.extractedSummary
                ? `🧪 ANÁLISIS DE AGUA DE LABORATORIO (${waterPdf.fileName}, cargado el ${new Date(waterPdf.uploadedAt).toLocaleDateString('es-AR')}):\n${waterPdf.extractedSummary}`
                : null,
            soilPdf?.extractedSummary
                ? `🌱 ANÁLISIS DE SUELO DE LABORATORIO (${soilPdf.fileName}, cargado el ${new Date(soilPdf.uploadedAt).toLocaleDateString('es-AR')}):\n${soilPdf.extractedSummary}`
                : null,
        ].filter(Boolean).join('\n\n');

        let context = `${specializedKnowledge}
${userKnowledge}

${weatherText}

Usuario en conversación:
- Nombre (desde Mi Perfil): ${userProfileName || 'No especificado'}
- Rol: ${currentUser?.role || 'Productor'}

Datos del Establecimiento:
- Nombre del Establecimiento / Quinta: ${establishmentData.producer}
- Ubicación: ${establishmentData.location.locality}, ${establishmentData.location.province}
- Sistema: ${establishmentData.system}
- Tipo de Suelo: ${establishmentData.soil?.type || 'No especificado'} | Mulching: ${establishmentData.planting?.mulching || 'No especificado'}
- Riego: ${establishmentData.irrigation?.system || 'No especificado'} (Caudal: ${establishmentData.irrigation?.flowRate || 'N/A'}, Frecuencia: ${establishmentData.irrigation?.frequency || 'N/A'})
- Superficie Total Frutilla (Declarada): ${establishmentData.area.strawberry} ha
- Superficie Plantada (Calculada por lotes): ${totalArea.toFixed(2)} ha
${labAnalysesBlock ? `\n${labAnalysesBlock}\n` : ''}

Estado Actual de los Lotes:
${batches.map(b => {
    const bArea = b.varieties?.reduce((sum, v) => sum + (v.area || 0), 0) || 0;
    return `- Lote ${b.id} (${bArea > 0 ? bArea.toFixed(2) + ' ha' : 'área desconocida'}): Variedades: ${b.varieties?.map(v => `${v.name} (${v.area ? v.area.toFixed(2) + 'ha' : 'N/A'})`).join(', ') || 'Sin variedades'}, Estado: ${b.status}`;
}).join('\n')}

Inventario de Insumos (Disponible en el Establecimiento):
${supplies.length > 0 
    ? supplies.map(s => `- ${s.name} (${s.type}): Composición: ${s.info.activeIngredient}, Stock: ${s.stock !== undefined ? s.stock.toFixed(2) : 'N/A'} kg/L, Dosis recomendada: ${s.info.dose}`).join('\n')
    : 'No hay insumos registrados en el inventario.'}

Resumen de Cosechas (Campaña Actual):
- Producción Total Acumulada: ${totalKg.toFixed(2)} kg
- Rendimiento Promedio: ${avgYieldPerHa} kg/ha
Últimas 5 recolecciones:
${harvests.slice(0, 5).map(h => `  * ${new Date(h.date).toLocaleDateString()}: ${h.kilograms}kg en Lote ${h.batchNumber}`).join('\n')}

${agronomistLogs.slice(0, 10).map(l => {
    const products = l.supplies && l.supplies.length > 0 
        ? l.supplies.map(s => `${s.name} (${s.quantity})`).join(', ')
        : (l.product ? `${l.product} (${l.quantityUsed})` : 'Sin especificar');
    const prep = l.dissolution ? ` [Preparación: ${l.dissolution}]` : '';
    return `- ${new Date(l.date).toLocaleDateString()}: ${l.type} en Lote ${l.batchId || 'General'}. Productos: ${products}.${prep} Notas: ${l.notes}`;
}).join('\n')}

Estado Fenológico:
${phenologyLogs.slice(0, 5).map(p => `- ${new Date(p.date).toLocaleDateString()}: Lote ${p.batchId} en etapa ${p.developmentState}`).join('\n')}
`;
        return context;
    };

    try {
      const liveContext = await generateContext();
      
      const response = await expertChat({
        messages: newMessages,
        context: liveContext,
      });

      if (response && response.text) {
        setExpertChatHistory([...newMessages, { role: 'model', content: response.text }]);
      } else {
        throw new Error('Sin respuesta del experto');
      }
    } catch (error) {
      console.error('Error in expert chat:', error);
      toast({
        title: 'Error de conexión',
        description: 'El experto no pudo responder en este momento. Intente de nuevo.',
        variant: 'destructive'
      });
      // Remove the last user message if it failed significantly? No, keep it and let user retry.
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    const location = establishmentData?.location?.locality || 'Coronda';
    const greetingName = userFirstName ? ` ${userFirstName}` : '';
    setExpertChatHistory([
        {
          role: 'model',
          content: `Chat reiniciado.${greetingName ? ` ¡Listo${greetingName}!` : ''} Estoy disponible para tus nuevas consultas sobre el cultivo en ${location}.`
        }
    ]);
  };

  const officialKnowledgeDocs: PreviewDocument[] = React.useMemo(() => {
    const varietiesSummary = Object.entries(strawberryKnowledgeBase.varieties)
      .map(
        ([name, info]) =>
          `• ${name}\n  Descripción: ${info.description}\n  Manejo: ${info.management}\n  Fortalezas: ${info.strengths}\n  Puntos de atención: ${info.weaknesses}`
      )
      .join('\n\n');

    const coronda = strawberryKnowledgeBase.regionalContext.Coronda;
    const params = strawberryKnowledgeBase.technicalParameters;
    const regionalSummary = [
      `REGIÓN: Coronda, Santa Fe`,
      `• Suelo: ${coronda.soil}`,
      `• Clima: ${coronda.climate}`,
      `• Plagas clave: ${coronda.pests.join(', ')}`,
      `• Enfermedades frecuentes: ${coronda.diseases.join(', ')}`,
      ``,
      `PARÁMETROS TÉCNICOS DE REFERENCIA`,
      `• Riego: ${params.irrigation.method} ${params.irrigation.frequency}`,
      `• Calidad de agua: ${params.irrigation.water_quality}`,
      `• Fertilización base: ${params.fertilization.base}`,
      `• Fertirriego: ${params.fertilization.fertigation}`,
    ].join('\n');

    return [
      {
        title: 'Guía Oficial de Variedades de Frutilla',
        subtitle: 'Base técnica oficial AgroVista • San Andreas, Marisma, Cleopatra',
        content: varietiesSummary,
      },
      {
        title: 'Contexto Regional y Parámetros Técnicos (Coronda)',
        subtitle: 'Base técnica oficial AgroVista • Suelo, clima, sanidad y fertirriego',
        content: regionalSummary,
      },
    ];
  }, []);

  return (
    <Card className="flex flex-col h-[460px] lg:h-[calc(100vh-235px)] min-h-[360px] max-h-[540px] border-primary/20 bg-gradient-to-b from-background to-primary/5 overflow-hidden rounded-xl shadow-sm">
      <CardHeader className="py-3 px-4 border-b bg-card/50 backdrop-blur-sm rounded-t-xl">
        <div className="flex justify-between items-center">
            <div className="flex items-center gap-2.5">
                <div className="relative w-10 h-10 rounded-full overflow-hidden border border-[#0D2618]/25 bg-[#FAF9F6] shrink-0 shadow-2xs">
                    <img
                        src="/expert-strawberry-avatar.jpg"
                        alt="Consultor Experto AgroVista"
                        className="w-full h-full object-cover scale-[1.28]"
                    />
                </div>
                <div>
                    <CardTitle className="text-base sm:text-lg leading-tight">Chat Experto</CardTitle>
                    <CardDescription className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-primary/30 text-primary bg-primary/5">IA</Badge>
                        <span className="text-xs">Especialista en Frutilla</span>
                    </CardDescription>
                </div>
            </div>
            <div className="flex items-center gap-1">
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                        setIsKnowledgeOpen(!isKnowledgeOpen);
                        setSelectedDoc(null);
                    }}
                    title="Ver Biblioteca Técnica de la IA"
                >
                    <BookOpen className={`h-4 w-4 ${isKnowledgeOpen ? 'text-primary' : 'text-muted-foreground'}`} />
                </Button>
                <Button variant="ghost" size="icon" onClick={handleReset} title="Limpiar chat">
                    <RefreshCcw className="h-4 w-4 text-muted-foreground" />
                </Button>
            </div>
        </div>
      </CardHeader>
      
      <CardContent className="flex-1 p-0 overflow-hidden relative">
        {isKnowledgeOpen && (
            <div className="absolute inset-0 bg-background/98 backdrop-blur-md z-20 p-4 flex flex-col animate-in slide-in-from-top-4">
                <div className="flex justify-between items-center pb-3 border-b border-stone-200/80 dark:border-stone-800 shrink-0">
                    {selectedDoc ? (
                        <button
                            type="button"
                            onClick={() => setSelectedDoc(null)}
                            className="flex items-center gap-1.5 text-xs font-semibold text-[#0D2618] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                            <ChevronLeft className="h-4 w-4" />
                            Volver a la Biblioteca
                        </button>
                    ) : (
                        <div className="min-w-0">
                            <h3 className="font-bold text-sm flex items-center gap-2 text-[#0D2618] dark:text-foreground">
                                <BookOpen className="h-4 w-4 shrink-0" />
                                Biblioteca Técnica de la IA ({officialKnowledgeDocs.length + knowledgeBase.length})
                            </h3>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                Documentación oficial de consulta que respalda las respuestas del experto (solo lectura).
                            </p>
                        </div>
                    )}
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={() => {
                            setIsKnowledgeOpen(false);
                            setSelectedDoc(null);
                        }}
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>

                {selectedDoc ? (
                    <div className="flex-1 overflow-hidden flex flex-col pt-3">
                        <div className="pb-2.5 mb-2.5 border-b border-stone-100 dark:border-stone-800 shrink-0">
                            <p className="font-bold text-sm text-[#0D2618] dark:text-foreground">{selectedDoc.title}</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">{selectedDoc.subtitle}</p>
                        </div>
                        <ScrollArea className="flex-1 pr-2">
                            <div className="rounded-xl bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 p-3.5 text-xs leading-relaxed text-stone-700 dark:text-stone-300 whitespace-pre-wrap">
                                {selectedDoc.content}
                            </div>
                        </ScrollArea>
                    </div>
                ) : (
                    <ScrollArea className="flex-1 pt-3 pr-1">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                                    <ShieldCheck className="h-3.5 w-3.5 text-[#0D2618] dark:text-emerald-400" />
                                    Base Oficial AgroVista
                                </p>
                                {officialKnowledgeDocs.map((doc) => (
                                    <button
                                        key={doc.title}
                                        type="button"
                                        onClick={() => setSelectedDoc(doc)}
                                        className="w-full text-left flex items-center justify-between gap-2 bg-[#FAF9F6] dark:bg-stone-900/60 hover:bg-stone-100 dark:hover:bg-stone-900 p-2.5 rounded-xl border border-stone-200/80 dark:border-stone-800 transition-colors cursor-pointer"
                                    >
                                        <div className="flex items-start gap-2.5 min-w-0">
                                            <FileText className="h-4 w-4 text-[#0D2618] dark:text-emerald-400 shrink-0 mt-0.5" />
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold text-[#0D2618] dark:text-stone-100 truncate">{doc.title}</p>
                                                <p className="text-[10px] text-muted-foreground truncate mt-0.5">{doc.subtitle}</p>
                                            </div>
                                        </div>
                                        <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold text-[#0D2618] dark:text-emerald-400 px-2 py-0.5 rounded bg-white dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800">
                                            <Eye className="h-3 w-3" /> Ver
                                        </span>
                                    </button>
                                ))}
                            </div>

                            {knowledgeBase.length > 0 && (
                                <div className="space-y-2">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                                        Manuales PDF Indexados ({knowledgeBase.length})
                                    </p>
                                    {knowledgeBase.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() =>
                                                setSelectedDoc({
                                                    title: item.title,
                                                    subtitle: `Documento PDF indexado • ${item.date ? new Date(item.date).toLocaleDateString('es-AR') : 'Referencia técnica'}`,
                                                    content: item.content || 'Sin texto extraído disponible.',
                                                })
                                            }
                                            className="w-full text-left flex items-center justify-between gap-2 bg-[#FAF9F6] dark:bg-stone-900/60 hover:bg-stone-100 dark:hover:bg-stone-900 p-2.5 rounded-xl border border-stone-200/80 dark:border-stone-800 transition-colors cursor-pointer"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <FileText className="h-4 w-4 text-stone-500 shrink-0" />
                                                <span className="text-xs truncate font-semibold text-stone-800 dark:text-stone-200">
                                                    {item.title}
                                                </span>
                                            </div>
                                            <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold text-[#0D2618] dark:text-emerald-400 px-2 py-0.5 rounded bg-white dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800">
                                                <Eye className="h-3 w-3" /> Ver
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                )}
            </div>
        )}
        <ScrollArea className="h-full px-4 py-6" ref={scrollAreaRef}>
          <div className="space-y-4">
            {expertChatHistory.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start hover:bg-black/5 dark:hover:bg-white/5 transition-colors p-1 rounded-lg'}`}>
                <div className={`flex gap-3 max-w-[85%] ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <Avatar className={`h-8 w-8 mt-1 border ${m.role === 'user' ? 'border-primary/20' : 'border-secondary/20'}`}>
                    {m.role === 'user' ? (
                      <>
                        <AvatarFallback><User className="h-4 w-4" /></AvatarFallback>
                      </>
                    ) : (
                      <>
                        <div className="bg-[#FAF9F6] h-full w-full flex items-center justify-center overflow-hidden">
                            <img
                                src="/expert-strawberry-avatar.jpg"
                                alt="Experto AgroVista"
                                className="w-full h-full object-cover scale-[1.28]"
                            />
                        </div>
                      </>
                    )}
                  </Avatar>
                  <div className={`rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    m.role === 'user' 
                      ? 'bg-primary text-primary-foreground rounded-tr-none' 
                      : 'bg-card border border-border/50 rounded-tl-none whitespace-pre-wrap leading-relaxed'}`}>
                    {m.content}
                  </div>
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex justify-start">
                <div className="flex gap-3 max-w-[85%]">
                   <Avatar className="h-8 w-8 border border-[#0D2618]/20 animate-pulse">
                        <div className="bg-[#FAF9F6] h-full w-full flex items-center justify-center overflow-hidden">
                            <img
                                src="/expert-strawberry-avatar.jpg"
                                alt="Experto pensando"
                                className="w-full h-full object-cover scale-[1.28]"
                            />
                        </div>
                   </Avatar>
                   <div className="bg-muted/50 rounded-2xl rounded-tl-none px-4 py-2.5 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                      <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                      <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce"></span>
                   </div>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>

      <CardFooter className="p-3 border-t bg-card/50">
        <form 
          onSubmit={(e) => { e.preventDefault(); handleSend(); }}
          className="flex w-full items-center space-x-2"
        >
          <Input
            placeholder="Escribe tu consulta agronómica..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="flex-1 bg-background"
            disabled={isLoading}
          />
          <Button type="submit" size="icon" disabled={isLoading || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </CardFooter>
      <div className="px-4 pb-2 flex items-center gap-1 text-[10px] text-muted-foreground">
        <Info className="h-3 w-3" />
        Respuestas generadas por IA basadas en agronomía regional. Valide con su ingeniero de campo.
      </div>
    </Card>
  );
}
