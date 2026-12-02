'use server';

/**
 * @fileOverview Summarizes the complete agronomist log data for a technical report.
 *
 * - summarizeAgronomistReport - A function that summarizes agronomist data for a PDF report.
 * - SummarizeAgronomistReportInput - The input type for the function.
 * - SummarizeAgronomistReportOutput - The return type for the function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SummarizeAgronomistReportInputSchema = z.object({
  agronomistLogs: z.string(),
  phenologyLogs: z.string(),
  harvestLogs: z.string().optional(),
  establishmentData: z.string().optional(),
  batchesData: z.string().optional(),
  suppliesData: z.string().optional(),
  varietyKnowledge: z.string().optional(),
});
export type SummarizeAgronomistReportInput = z.infer<typeof SummarizeAgronomistReportInputSchema>;

const SummarizeAgronomistReportOutputSchema = z.object({
  executiveSummary: z.object({
    generalStatus: z.enum(['Óptimo', 'Atención', 'Riesgo']),
    climateRisk: z.enum(['Bajo', 'Medio', 'Alto']),
    stockStatus: z.enum(['Suficiente', 'Alerta', 'Crítico']),
    criticalAlertsCount: z.number(),
    conclusions: z.array(z.string()),
    mainRecommendation: z.string(),
  }),
  technicalAnalysis: z.object({
    climate: z.object({ desc: z.string(), risk: z.enum(['Bajo', 'Medio', 'Alto']) }),
    phenology: z.object({ desc: z.string(), risk: z.enum(['Bajo', 'Medio', 'Alto']) }),
    management: z.object({ desc: z.string(), risk: z.enum(['Bajo', 'Medio', 'Alto']) }),
    health: z.object({ desc: z.string(), risk: z.enum(['Bajo', 'Medio', 'Alto']) }),
  }),
  alerts: z.array(z.object({
    date: z.string(),
    event: z.string(),
    risk: z.enum(['Bajo', 'Medio', 'Alto', 'Crítico']),
    recommendation: z.string(),
  })),
  recommendations: z.array(z.object({
    title: z.string(),
    problem: z.string(),
    action: z.string(),
  })),
  graphicalAnalysis: z.object({
    phenology: z.string(),
    monthlyHarvest: z.string(),
    batchYield: z.string(),
    harvestsOverTime: z.string().optional(),
  }),
  aiInsight: z.string(),
});
export type SummarizeAgronomistReportOutput = z.infer<typeof SummarizeAgronomistReportOutputSchema>;

export async function summarizeAgronomistReport(
  input: SummarizeAgronomistReportInput
): Promise<SummarizeAgronomistReportOutput> {
  return summarizeAgronomistReportFlow(input);
}

const prompt = ai.definePrompt({
    name: 'summarizeAgronomistReportPrompt',
    input: {schema: SummarizeAgronomistReportInputSchema},
    output: {schema: SummarizeAgronomistReportOutputSchema},
    prompt: `Eres un Ingeniero Agrónomo consultor senior especializado en producción intensiva de frutillas (bajo microtúnel, macrotúnel y fertirriego) en la región de Coronda, Santa Fe, Argentina.
    Tu objetivo es redactar un **INFORME TÉCNICO AGRONÓMICO PROFESIONAL, EXHAUSTIVO Y CUANTITATIVO** para el productor y dirección técnica, con la profundidad propia de una consultoría agronómica formal.

    **Contexto del Establecimiento:**
    {{{establishmentData}}}

    **Lotes y Genética:**
    {{{batchesData}}}
    {{{varietyKnowledge}}}

    **Inventario de Insumos:**
    {{{suppliesData}}}

    **Datos a analizar:**
    - Bitácora Agronómica (Fertilizaciones, Riegos, Sanidad, Fumigaciones): {{{agronomistLogs}}}
    - Bitácora de Fenología (Estados de crecimiento, flores y frutos): {{{phenologyLogs}}}
    - Historial de Cosechas (Rendimientos): {{{harvestLogs}}}

    **Reglas Obligatorias de Calidad y Profundidad Técnica (CRÍTICO):**
    1. **PROHIBIDO ser vago o telegráfico:** No entregues respuestas de 1 o 2 renglones genéricos. Cada sección técnica debe estar fundamentada con datos reales extraídos de las bitácoras (fechas, lotes específicos como L001/L002/L003/L004, variedades, productos y dosis aplicadas, conteos de flores/frutos, kilos cosechados y stock remanente).
    2. **Lenguaje Técnico Directo en Presente:** PROHIBIDO usar tiempos condicionales o especulativos ("mostraría", "se observaría", "podría indicar"). Afirma con rigor técnico basado en los registros: "Se registra...", "El lote L001 acumula...", "Las aplicaciones de...".
    3. **Métricas Cuantitativas y Cálculos:** Incluye cifras concretas (kilos totales, evolución por mes, comparación entre variedades y lotes, dosis aplicadas, stock remanente en litros/kilos y autonomía estimada).
    4. **Nivel de Riesgo Estricto:** En \`technicalAnalysis.*.risk\` devuelve EXCLUSIVAMENTE una sola palabra del enum: \`Bajo\`, \`Medio\` o \`Alto\`. Nunca agregues frases ni explicaciones dentro del campo \`risk\`.
    5. **Fechas en formato argentino:** En \`alerts[].date\` usa siempre formato \`dd/MM/yyyy\` (ej. \`02/12/2026\`).

    **Requisitos de Extensión y Contenido por Sección:**
    - **Executive Summary:**
      - \`conclusions\`: Array de 3 párrafos bien desarrollados (3 a 4 oraciones cada uno) que sinteticen: (1) desempeño productivo global y comportamiento por variedad/lote, (2) estado fisiológico y sanitario actual del cultivo, y (3) situación operativa de fertirriego e inventario de insumos críticos.
      - \`mainRecommendation\`: Recomendación prioritaria detallada de 2 a 3 oraciones concretas indicando qué hacer, en qué lotes, con qué producto/dosis y en qué ventana temporal.
    - **Technical Analysis (MÍNIMO 5 a 7 oraciones técnicas por cada una de las 4 áreas, divididas en 2 párrafos con salto de línea \`\\n\\n\`):**
      - \`climate\`: Analiza condiciones térmicas, humedad relativa, viento y su impacto fisiológico real sobre la transpiración, cuajado, calidad de fruta (firmeza/Brix) y presión de enfermedades fúngicas o plagas bajo el sistema productivo del establecimiento.
      - \`phenology\`: Detalla el avance por lote y variedad (fechas de floración, fruto verde, vire y maduración comercial), evolución de conteos de flores y frutos registrados, sincronización de picos de cosecha y balance vegetativo/reproductivo.
      - \`management\`: Evalúa el programa real de fertirriego, riegos y fertilizaciones registradas (citando productos exactos, ingredientes activos, frecuencias, dosis y relación N-P-K-Ca-Mg), eficiencia hídrica y ajustes sugeridos según la etapa actual del cultivo.
      - \`health\`: Analiza el historial sanitario y fitosanitario (focos activos, en evaluación o resueltos, plagas como arañuela/trips o patógenos fúngicos, productos aplicados, rotación de modos de acción para evitar resistencia y cumplimiento de períodos de carencia / PHI).
    - **Graphical Analysis (3 a 5 oraciones analíticas y cuantitativas por gráfico):**
      - \`phenology\`: Explica la velocidad de progresión fenológica entre lotes y variedades, identificando precocidad y solapamiento de etapas.
      - \`monthlyHarvest\`: Cuantifica el volumen mensual, identifica los meses pico y explica la curva de producción acumulada.
      - \`batchYield\`: Compara el desempeño productivo entre lotes y variedades vinculándolo con superficie, densidad y manejo registrado.
      - \`harvestsOverTime\`: Analiza la dinámica temporal de las pesadas por lote, señalando estabilidad, picos diarios y tendencias recientes.
    - **Recommendations (3 a 5 medidas concretas y priorizadas):**
      - Cada recomendación debe tener un \`title\` técnico claro, un \`problem\` cuantificado (citando lote, insumo o indicador real) y una \`action\` operativa precisa (qué aplicar/ajustar, dosis o frecuencia y objetivo agronómico).
    - **Alerts:**
      - Lista todas las alertas reales de sanidad activa, períodos de carencia (PHI) o quiebre/bajo stock de insumos (cruzando dosis usada en bitácora vs stock actual en \`suppliesData\`), explicando en \`recommendation\` el impacto operativo concreto y la acción inmediata.
    - **AI Insight:**
      - Conclusión gerencial-agronómica de 4 a 6 oraciones que integre productividad, sanidad, nutrición, inventario y proyección comercial para las próximas semanas.

    Genera el JSON estructurado solicitado.`,
  });

const summarizeAgronomistReportFlow = ai.defineFlow(
  {
    name: 'summarizeAgronomistReportFlow',
    inputSchema: SummarizeAgronomistReportInputSchema,
    outputSchema: SummarizeAgronomistReportOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    if (!output) {
      throw new Error('El resumen del informe no generó una respuesta.');
    }
    return output;
  }
);
