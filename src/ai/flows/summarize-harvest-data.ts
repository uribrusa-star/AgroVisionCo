'use server';

/**
 * @fileOverview Summarizes the complete strawberry harvest data for a professional report.
 *
 * - summarizeHarvestData - A function that summarizes harvest data for a PDF report.
 * - SummarizeHarvestDataInput - The input type for the summarizeHarvestData function.
 * - SummarizeHarvestDataOutput - The return type for the summarizeHarvestData function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SummarizeHarvestDataInputSchema = z.object({
  productionData: z
    .string()
    .describe('JSON string con los datos de producción total (kg), rendimiento (kg/ha) y la superficie cultivada (ha).'),
  costData: z
    .string()
    .describe('JSON string con el desglose de costos en Pesos Argentinos (ARS).'),
  agronomistLogs: z
    .string()
    .describe('JSON string con la bitácora del agrónomo (fertilización, fumigación).'),
  monthlyAndBatchData: z
    .string()
    .optional()
    .describe('JSON string con cosecha mensual, cosecha por lote, ingresos mensuales y flujo mensual de costos/márgenes.'),
});
export type SummarizeHarvestDataInput = z.infer<typeof SummarizeHarvestDataInputSchema>;

const SummarizeHarvestDataOutputSchema = z.object({
  executiveSummary: z
    .string()
    .describe('Un párrafo breve y claro que sintetice la información principal.'),
  analysisAndInterpretation: z
    .string()
    .describe(
      'Análisis técnico y objetivo de los datos, interpretando los resultados de producción y costos en ARS.'
    ),
  graphicalAnalysis: z
    .object({
      monthlyHarvest: z.string().describe('Análisis cuantitativo de 3 a 4 oraciones sobre la evolución mensual de cosecha.'),
      batchYield: z.string().describe('Análisis cuantitativo de 3 a 4 oraciones comparando el rendimiento entre lotes.'),
      profitabilityTrend: z.string().describe('Análisis financiero de 3 a 4 oraciones sobre la evolución mensual de rentabilidad.'),
      monthlyIncome: z.string().describe('Análisis comercial de 3 a 4 oraciones sobre los ingresos mensuales.'),
      costDistribution: z.string().describe('Análisis de costos de 3 a 4 oraciones sobre la distribución porcentual y costo por kg.'),
    })
    .optional(),
  conclusionsAndRecommendations: z
    .string()
    .describe(
      'Conclusiones clave y recomendaciones accionables para el productor.'
    ),
});
export type SummarizeHarvestDataOutput = z.infer<typeof SummarizeHarvestDataOutputSchema>;

export async function summarizeHarvestData(
  input: SummarizeHarvestDataInput
): Promise<SummarizeHarvestDataOutput> {
  return summarizeHarvestDataFlow(input);
}

const prompt = ai.definePrompt({
    name: 'summarizeHarvestDataPrompt',
    input: {schema: SummarizeHarvestDataInputSchema},
    output: {schema: SummarizeHarvestDataOutputSchema},
    prompt: `Eres un consultor agrónomo experto en producción de frutillas en Argentina y analista de datos. Tu tarea es generar el contenido para un informe técnico-productivo en español, basado en los datos proporcionados. El informe debe ser profesional, claro y conciso, utilizando Pesos Argentinos (ARS) para todos los análisis financieros.

    **Instrucciones:**
    1.  **Analiza los datos en silencio**: Revisa la información de producción ({{{productionData}}}), que incluye kg totales, kg/ha y la superficie real cultivada. Revisa también la estructura de costos (en ARS) y la bitácora del agrónomo.
    2.  **Redacta las siguientes secciones en español, usando un lenguaje técnico pero comprensible para un productor argentino:**

        *   **Resumen Ejecutivo**: Escribe un único párrafo que sintetice los hallazgos más importantes. Menciona el volumen total de producción, el rendimiento por hectárea y el aspecto más destacado de los costos en ARS (ej. "El costo de mano de obra representa el mayor porcentaje...").

        *   **Análisis e Interpretación**: Redacta un análisis objetivo y detallado en ARS. **Usa formato Markdown con viñetas numéricas o puntos (como '1. **Tema**:' o '- **Tema**:') para estructurar visualmente la lectura y que no sea un bloque de texto plano.**
            *   Comenta sobre la producción ({{{productionData}}}). Es CRUCIAL que consideres la superficie cultivada real. Un alto rendimiento en kg/ha es más impresionante en una superficie grande que en una pequeña. Evalúa si la producción total es coherente con la superficie.
            *   Analiza la estructura de costos ({{{costData}}}). ¿Qué categoría tiene el mayor impacto en el costo total? ¿Son los costos de mano de obra una parte significativa? Utiliza siempre el símbolo '$' para los montos.
            *   Relaciona las actividades de la bitácora del agrónomo ({{{agronomistLogs}}}) con los resultados. ¿Las aplicaciones de insumos se reflejan en los costos? ¿Parecen haber tenido un impacto en la producción?

        *   **Análisis Gráfico (`graphicalAnalysis`) — MUY IMPORTANTE:** Redacta un **verdadero análisis técnico y financiero de 3 a 4 oraciones concretas para CADA uno de los 5 gráficos** usando los datos reales de `monthlyAndBatchData`, `productionData` y `costData` (PROHIBIDO escribir descripciones genéricas de 1 línea):
            *   `monthlyHarvest`: Identifica el mes pico de producción, los volúmenes mensuales clave, la curva de ascenso/caída estacional y qué implica operativamente para la mano de obra y comercialización.
            *   `batchYield`: Compara el volumen cosechado entre los distintos lotes, señala qué lotes lideran o quedan rezagados y vincula el desempeño con la superficie y el rendimiento promedio en kg/ha.
            *   `profitabilityTrend`: Explica la dinámica del margen neto mensual (meses de inversión inicial en negativo, punto de inflexión, meses pico de rentabilidad y estabilidad del flujo de caja).
            *   `monthlyIncome`: Analiza cómo se distribuyen o concentran los ingresos brutos a lo largo de los meses, evaluando el riesgo comercial y la liquidez del establecimiento.
            *   `costDistribution`: Desglosa el peso porcentual de los rubros principales, calcula e interpreta el costo promedio por kilogramo producido (`$/kg`) y señala posibles desvíos o subregistros (por ejemplo, si mano de obra o embalaje figuran muy bajos o en $0).

        *   **Conclusiones y Recomendaciones**: Basado en tu análisis, proporciona de 3 a 4 conclusiones clave y recomendaciones accionables.
            *   Las recomendaciones deben ser específicas, prácticas y relevantes para el contexto argentino, justificadas con cifras concretas de los datos analizados.

    **Datos para el Análisis:**
    -   **Datos de Producción y Rendimiento**: {{{productionData}}}
    -   **Datos de Costos (en ARS)**: {{{costData}}}
    -   **Series Mensuales y por Lote**: {{{monthlyAndBatchData}}}
    -   **Bitácora del Agrónomo**: {{{agronomistLogs}}}

    Genera únicamente el contenido para las secciones solicitadas en el formato de salida JSON especificado.
    `,
  });

const summarizeHarvestDataFlow = ai.defineFlow(
  {
    name: 'summarizeHarvestDataFlow',
    inputSchema: SummarizeHarvestDataInputSchema,
    outputSchema: SummarizeHarvestDataOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    if (!output) {
      throw new Error('El resumen de cosecha no generó una respuesta.');
    }
    return output;
  }
);
