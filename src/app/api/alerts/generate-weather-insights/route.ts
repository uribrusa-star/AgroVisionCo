import { NextResponse } from 'next/server';
import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { sessionOptions } from '@/lib/session';
import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const WeatherAlertSchema = z.object({
  title: z.string().describe('Título corto y claro para notificación push (máx. 75 caracteres, sin emojis raros).'),
  risk: z.string().describe('Nombre corto de la condición climática o alerta (ej: Riesgo de Tormenta y Botrytis, Semana Óptima de Maduración, Calor Intenso y Demanda de Riego).'),
  eventDate: z.string().describe('Día o rango de días clave con el dato real (ej: Jueves (35.2 mm) o Lun a Jue (16°C–27°C)).'),
  recommendation: z.string().describe('Mensaje listo para notificación push a productores de frutilla: concreto, útil, con datos reales de temperatura/mm/viento y recomendación práctica. Máximo 255 caracteres.'),
  urgency: z.enum(['Alta', 'Media', 'Baja']).describe('Alta para heladas/tormentas severas/calor extremo; Media para lluvias moderadas/viento/calor elevado; Baja para clima óptimo o informativo.'),
  category: z.enum(['frost', 'rain', 'heat', 'wind', 'optimal']).describe('Categoría visual de la tarjeta.'),
});

const WeatherInsightsOutputSchema = z.object({
  summary: z.string().describe('Resumen breve de 1 línea del panorama climático de los próximos 7 días.'),
  alerts: z.array(WeatherAlertSchema).min(1).max(3).describe('Entre 1 y 3 avisos accionables y variados (incluyendo aviso positivo si la semana presenta condiciones óptimas o cálidas favorables).'),
});

export type WeatherInsightAlert = z.infer<typeof WeatherAlertSchema>;

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function buildFallbackInsights(days: Array<{
  dayName: string;
  date: string;
  minT: number;
  maxT: number;
  rain: number;
  rainProb: number;
  wind: number;
  humidity: number;
}>) {
  const alerts: WeatherInsightAlert[] = [];

  const coldest = days.reduce((a, b) => (b.minT < a.minT ? b : a), days[0]);
  const hottest = days.reduce((a, b) => (b.maxT > a.maxT ? b : a), days[0]);
  const rainiest = days.reduce((a, b) => (b.rain > a.rain ? b : a), days[0]);
  const windiest = days.reduce((a, b) => (b.wind > a.wind ? b : a), days[0]);
  const avgMax = Math.round(days.reduce((s, d) => s + d.maxT, 0) / days.length);
  const avgMin = Math.round(days.reduce((s, d) => s + d.minT, 0) / days.length);
  const totalRain = Number(days.reduce((s, d) => s + d.rain, 0).toFixed(1));

  if (coldest.minT <= 4) {
    alerts.push({
      title: `Alerta de Helada en Coronda (${coldest.dayName})`,
      risk: 'Riesgo de Helada Tardía',
      eventDate: `Madrugada del ${coldest.dayName} (${coldest.minT.toFixed(1)}°C)`,
      recommendation: `Mínima prevista de ${coldest.minT.toFixed(1)}°C el ${coldest.dayName}. Revisá el sistema de riego antihelada y prepará mantas térmicas o cierre de microtúneles antes del anochecer.`,
      urgency: coldest.minT <= 2 ? 'Alta' : 'Media',
      category: 'frost',
    });
  }

  if (rainiest.rain >= 12) {
    alerts.push({
      title: `Lluvias y Riesgo de Botrytis (${rainiest.dayName})`,
      risk: 'Riesgo de Lluvia y Botrytis',
      eventDate: `${rainiest.dayName} (${rainiest.rain.toFixed(1)} mm)`,
      recommendation: `Se esperan ${rainiest.rain.toFixed(1)} mm el ${rainiest.dayName} (acumulado semanal ${totalRain} mm). Aprovechá antes de la lluvia para cosechar fruta madura y ventilar microtúneles al despejar.`,
      urgency: rainiest.rain >= 30 ? 'Alta' : 'Media',
      category: 'rain',
    });
  }

  if (hottest.maxT >= 32) {
    alerts.push({
      title: `Calor Intenso y Riego (${hottest.dayName})`,
      risk: 'Estrés Térmico y Arañuela Roja',
      eventDate: `${hottest.dayName} (máx. ${hottest.maxT.toFixed(1)}°C)`,
      recommendation: `Picos de ${hottest.maxT.toFixed(1)}°C el ${hottest.dayName}. Reforzá pulsos cortos de riego al mediodía, cosechá bien temprano y monitoreá el envés de las hojas por arañuela roja.`,
      urgency: hottest.maxT >= 35 ? 'Alta' : 'Media',
      category: 'heat',
    });
  }

  if (windiest.wind >= 35 && alerts.length < 3) {
    alerts.push({
      title: `Viento Fuerte en Coronda (${windiest.dayName})`,
      risk: 'Ráfagas de Viento',
      eventDate: `${windiest.dayName} (${Math.round(windiest.wind)} km/h)`,
      recommendation: `Se prevén vientos de hasta ${Math.round(windiest.wind)} km/h el ${windiest.dayName}. Revisá anclajes de microtúneles y evitá pulverizaciones en horas de mayor intensidad.`,
      urgency: 'Media',
      category: 'wind',
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      title: `Clima Óptimo en Coronda (${avgMin}°C a ${avgMax}°C)`,
      risk: 'Semana Óptima para Frutilla',
      eventDate: `Próximos 7 días (${avgMin}°C–${avgMax}°C)`,
      recommendation: `Semana estable y templada-cálida (${avgMin}°C a ${avgMax}°C, lluvias ${totalRain} mm). Condiciones ideales para buena maduración, cosecha de calidad y tareas preventivas programadas.`,
      urgency: 'Baja',
      category: 'optimal',
    });
  } else if (alerts.length < 2 && totalRain < 10 && hottest.maxT >= 22 && hottest.maxT <= 31 && coldest.minT >= 8) {
    alerts.push({
      title: `Ventana Favorable de Cosecha (${avgMin}°C–${avgMax}°C)`,
      risk: 'Condiciones Favorables de Cultivo',
      eventDate: `Semana estable (prom. ${avgMin}°C–${avgMax}°C)`,
      recommendation: `Temperaturas cálidas y equilibradas (${avgMin}°C–${avgMax}°C). Buen ritmo de maduración: mantené cosechas frecuentes y monitoreo preventivo habitual.`,
      urgency: 'Baja',
      category: 'optimal',
    });
  }

  const summary = alerts.some(a => a.urgency === 'Alta' || a.urgency === 'Media')
    ? `Panorama semanal Coronda: mín. ${coldest.minT.toFixed(1)}°C (${coldest.dayName}), máx. ${hottest.maxT.toFixed(1)}°C (${hottest.dayName}), lluvia acumulada ${totalRain} mm.`
    : `Clima óptimo y estable para los próximos 7 días en Coronda (${avgMin}°C a ${avgMax}°C, lluvia ${totalRain} mm).`;

  return { summary, alerts };
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession(cookieStore, sessionOptions);
    if (!session.user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const regenerate = Boolean(body?.regenerate);

    // Pronóstico 7 días en vivo de Coronda (-31.97, -60.92)
    const apiUrl =
      'https://api.open-meteo.com/v1/forecast?latitude=-31.97&longitude=-60.92&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean&timezone=auto&forecast_days=7';
    const weatherRes = await fetch(apiUrl, { cache: 'no-store' });
    if (!weatherRes.ok) {
      return NextResponse.json({ error: 'No se pudo obtener el pronóstico meteorológico.' }, { status: 502 });
    }

    const weatherData = await weatherRes.json();
    const daily = weatherData.daily;

    const days = (daily.time as string[]).map((dateStr: string, i: number) => {
      const dateObj = new Date(dateStr + 'T12:00:00');
      return {
        date: dateStr,
        dayName: DAY_NAMES[dateObj.getDay()],
        minT: Number(daily.temperature_2m_min?.[i] ?? 0),
        maxT: Number(daily.temperature_2m_max?.[i] ?? 0),
        rain: Number(daily.precipitation_sum?.[i] ?? 0),
        rainProb: Number(daily.precipitation_probability_max?.[i] ?? 0),
        wind: Number(daily.wind_speed_10m_max?.[i] ?? 0),
        humidity: Number(daily.relative_humidity_2m_mean?.[i] ?? 0),
      };
    });

    const forecastTable = days
      .map(
        (d) =>
          `- ${d.dayName} (${d.date}): mín ${d.minT.toFixed(1)}°C, máx ${d.maxT.toFixed(1)}°C, lluvia ${d.rain.toFixed(1)} mm (prob ${d.rainProb}%), viento máx ${Math.round(d.wind)} km/h, humedad media ${Math.round(d.humidity)}%`
      )
      .join('\n');

    const variationToken = regenerate
      ? `Variación solicitada #${Math.floor(Math.random() * 9000) + 1000}: redactá los avisos con un enfoque y redacción frescos, evitando frases repetitivas.`
      : `Usá un estilo natural, variado y directo en español rioplatense (vos/revisá/aprovechá/monitoreá).`;

    try {
      const response = await ai.generate({
        prompt: `Sos un ingeniero agrónomo especialista en cultivo de frutilla en Coronda, Santa Fe (Argentina), redactando avisos climáticos semanales para enviar por notificación push desde AgroVista a productores frutilleros.

Pronóstico real de los próximos 7 días en Coronda:
${forecastTable}

Reglas estrictas:
1. Generá entre 1 y 3 tarjetas de avisos climáticos precisos, útiles y variados según los datos reales de arriba.
2. Evaluá TODAS las variables relevantes para frutilla:
   - Helada o frío intenso (mínimas <= 4°C) -> category: "frost"
   - Lluvias, tormentas o alta humedad sostenida (riesgo de Botrytis, calidad de fruta, ventilación de microtúneles) -> category: "rain"
   - Calor fuerte o amplitud térmica alta (máximas >= 31°C: estrés térmico, demanda de riego, floración, arañuela roja) -> category: "heat"
   - Viento fuerte (>= 35 km/h: anclaje de microtúneles, deriva en aplicaciones) -> category: "wind"
   - **MUY IMPORTANTE:** Si la semana presenta temperaturas agradables, cálidas pero óptimas, o varios días secos y favorables entre riesgos, generá también (o como aviso principal si no hay alertas graves) un aviso **positivo e informativo** (urgency: "Baja", category: "optimal") destacando las buenas condiciones para maduración, cosecha, ventilación o labores preventivas, mencionando los rangos reales de temperatura.
3. Cada "recommendation" debe ser un mensaje listo para push: concreto, práctico, con cifras reales del pronóstico (día, °C, mm o km/h) y **máximo 255 caracteres** (nunca superar 260).
4. Cada "title" debe ser claro y atractivo (máximo 70 caracteres), sin emojis ni caracteres raros al inicio.
5. ${variationToken}`,
        output: { schema: WeatherInsightsOutputSchema },
        config: {
          temperature: regenerate ? 0.85 : 0.65,
        },
      });

      if (response.output && response.output.alerts?.length > 0) {
        return NextResponse.json({
          success: true,
          source: 'ai',
          summary: response.output.summary,
          alerts: response.output.alerts,
          days,
        });
      }
    } catch (aiErr) {
      console.warn('Fallback en generate-weather-insights (Gemini no respondió):', aiErr);
    }

    const fallback = buildFallbackInsights(days);
    return NextResponse.json({
      success: true,
      source: 'rules',
      summary: fallback.summary,
      alerts: fallback.alerts,
      days,
    });
  } catch (error: any) {
    console.error('Error en /api/alerts/generate-weather-insights:', error);
    return NextResponse.json(
      { error: error.message || 'Error al generar alertas climáticas' },
      { status: 500 }
    );
  }
}
