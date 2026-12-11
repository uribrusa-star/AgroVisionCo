import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { sessionOptions, SessionData } from '@/lib/session';
import { adminDb } from '@/lib/firebase-admin';
import { ai } from '@/ai/genkit';
import path from 'path';
import fs from 'fs/promises';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_ROLES = new Set(['Productor', 'Ingeniero Agronomo', 'SuperAdmin']);

type AnalysisType = 'water' | 'soil';

function sanitizeSegment(input: string): string {
  return (input || 'main').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getStorageFilePath(establishmentId: string, type: AnalysisType): string {
  const safeEst = sanitizeSegment(establishmentId);
  return path.join(process.cwd(), 'storage', 'analyses', safeEst, `${type}.pdf`);
}

function parseAnalysisType(raw: string | null): AnalysisType | null {
  if (raw === 'water' || raw === 'soil') return raw;
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(cookieStore, sessionOptions);
    if (!session.user) {
      return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
    }

    const type = parseAnalysisType(req.nextUrl.searchParams.get('type'));
    if (!type) {
      return NextResponse.json({ error: 'Tipo de análisis inválido (water | soil).' }, { status: 400 });
    }

    const estId = session.user.establishmentId || 'main';
    const filePath = getStorageFilePath(estId, type);

    let fileBuffer: Buffer;
    try {
      fileBuffer = await fs.readFile(filePath);
    } catch {
      return NextResponse.json({ error: 'No se encontró el archivo PDF cargado.' }, { status: 404 });
    }

    const docSnap = await adminDb.collection('establishments').doc(estId).get();
    const docData = docSnap.exists ? docSnap.data() : null;
    const savedName =
      type === 'water'
        ? docData?.irrigation?.waterAnalysisPdf?.fileName
        : docData?.soil?.analysisPdf?.fileName;

    const safeFileName = (savedName || `analisis_${type === 'water' ? 'agua' : 'suelo'}.pdf`).replace(/[^\w.\- ()]/g, '_');

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${safeFileName}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error: any) {
    console.error('Error en GET /api/establishment/analysis-pdf:', error);
    return NextResponse.json({ error: 'No se pudo obtener el PDF.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(cookieStore, sessionOptions);
    if (!session.user) {
      return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
    }
    if (!ALLOWED_ROLES.has(session.user.role)) {
      return NextResponse.json({ error: 'No tiene permisos para cargar análisis de laboratorio.' }, { status: 403 });
    }

    const formData = await req.formData();
    const type = parseAnalysisType(String(formData.get('type') || ''));
    const file = formData.get('file') as File | null;

    if (!type) {
      return NextResponse.json({ error: 'Tipo de análisis inválido (water | soil).' }, { status: 400 });
    }
    if (!file) {
      return NextResponse.json({ error: 'No se recibió ningún archivo PDF.' }, { status: 400 });
    }

    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return NextResponse.json({ error: 'Solo se permiten archivos en formato PDF (.pdf).' }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: 'El archivo supera el límite máximo de 5 MB.' }, { status: 400 });
    }

    const estId = session.user.establishmentId || 'main';
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 1. Guardar archivo PDF en almacenamiento local privado del servidor (1 archivo por tipo y establecimiento)
    const filePath = getStorageFilePath(estId, type);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);

    // 2. Extraer parámetros técnicos con Gemini 2.5 Flash (soporta texto nativo y PDFs escaneados)
    const base64Pdf = buffer.toString('base64');
    const extractionPrompt =
      type === 'water'
        ? `Analizá este documento PDF de un análisis de laboratorio de AGUA para riego agrícola (cultivo de frutilla).
Extraé de forma estructurada, concisa y exacta TODOS los valores técnicos presentes en el documento (NO inventes ningún dato que no aparezca):
- Laboratorio y fecha del análisis (si figura)
- pH, Conductividad Eléctrica (CE), Sales Totales Disueltas (STD)
- Cationes y aniones (Na, Ca, Mg, K, Bicarbonatos/CO3H, Cloruros, Sulfatos, Nitratos, Boro)
- RAS / SAR, dureza, clasificación del agua para riego
- Observaciones o recomendaciones clave del laboratorio

Respondé únicamente en español, en formato lista de viñetas limpia y compacta (máximo 2000 caracteres). Si el archivo no contiene datos de análisis de agua, indicalo brevemente.`
        : `Analizá este documento PDF de un análisis de laboratorio de SUELO para agricultura (cultivo de frutilla).
Extraé de forma estructurada, concisa y exacta TODOS los valores técnicos presentes en el documento (NO inventes ningún dato que no aparezca):
- Laboratorio, identificación de muestra/lote y fecha del análisis (si figura)
- Textura (arena/limo/arcilla), pH, Conductividad Eléctrica (CE)
- Materia Orgánica (MO %), Carbono Orgánico, Nitrógeno total / Nitratos
- Macronutrientes y bases (Fósforo P, Potasio K, Calcio Ca, Magnesio Mg, Sodio Na, Azufre, CIC, % saturación de bases)
- Micronutrientes (Fe, Zn, Mn, Cu, B) si figuran
- Observaciones o recomendaciones clave del laboratorio

Respondé únicamente en español, en formato lista de viñetas limpia y compacta (máximo 2000 caracteres). Si el archivo no contiene datos de análisis de suelo, indicalo brevemente.`;

    let extractedSummary = '';
    try {
      const result = await ai.generate({
        prompt: [
          {
            media: {
              url: `data:application/pdf;base64,${base64Pdf}`,
              contentType: 'application/pdf',
            },
          },
          { text: extractionPrompt },
        ],
      });
      extractedSummary = (result.text || '').trim().slice(0, 2600);
    } catch (aiErr) {
      console.error('Error extrayendo análisis PDF con Gemini:', aiErr);
      extractedSummary = 'PDF cargado correctamente. No se pudo extraer el texto automáticamente; revise el archivo adjunto.';
    }

    const pdfMeta = {
      fileName: file.name.slice(0, 140),
      uploadedAt: new Date().toISOString(),
      sizeBytes: file.size,
      extractedSummary,
    };

    // 3. Guardar metadatos y resumen técnico en Firestore
    const estRef = adminDb.collection('establishments').doc(estId);
    if (type === 'water') {
      await estRef.set(
        {
          irrigation: {
            waterAnalysis: true,
            waterAnalysisPdf: pdfMeta,
          },
        },
        { merge: true }
      );
    } else {
      await estRef.set(
        {
          soil: {
            analysis: true,
            analysisPdf: pdfMeta,
          },
        },
        { merge: true }
      );
    }

    return NextResponse.json({ success: true, pdf: pdfMeta });
  } catch (error: any) {
    console.error('Error en POST /api/establishment/analysis-pdf:', error);
    return NextResponse.json(
      { error: error?.message || 'Error al procesar el archivo PDF.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(cookieStore, sessionOptions);
    if (!session.user) {
      return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
    }
    if (!ALLOWED_ROLES.has(session.user.role)) {
      return NextResponse.json({ error: 'No tiene permisos para eliminar análisis.' }, { status: 403 });
    }

    const type = parseAnalysisType(req.nextUrl.searchParams.get('type'));
    if (!type) {
      return NextResponse.json({ error: 'Tipo de análisis inválido (water | soil).' }, { status: 400 });
    }

    const estId = session.user.establishmentId || 'main';
    const filePath = getStorageFilePath(estId, type);

    try {
      await fs.unlink(filePath);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') {
        console.warn('No se pudo eliminar archivo PDF local:', err);
      }
    }

    const estRef = adminDb.collection('establishments').doc(estId);
    if (type === 'water') {
      await estRef.set(
        {
          irrigation: {
            waterAnalysisPdf: null,
          },
        },
        { merge: true }
      );
    } else {
      await estRef.set(
        {
          soil: {
            analysisPdf: null,
          },
        },
        { merge: true }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error en DELETE /api/establishment/analysis-pdf:', error);
    return NextResponse.json({ error: 'No se pudo eliminar el archivo PDF.' }, { status: 500 });
  }
}
