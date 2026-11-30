import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.IMGBB_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'La clave de API de ImgBB (IMGBB_API_KEY) no está configurada en el servidor.' },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const base64Image = formData.get('image') as string | null;

    if (!file && !base64Image) {
      return NextResponse.json(
        { error: 'No se recibió ningún archivo de imagen para subir.' },
        { status: 400 }
      );
    }

    // Preparar FormData para ImgBB
    const imgbbForm = new FormData();
    imgbbForm.append('key', apiKey);

    if (file) {
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const base64 = buffer.toString('base64');
      imgbbForm.append('image', base64);
      if (file.name) {
        const cleanName = file.name.replace(/\.[^/.]+$/, '').substring(0, 50);
        imgbbForm.append('name', cleanName);
      }
    } else if (base64Image) {
      const cleanBase64 = base64Image.replace(/^data:image\/[a-z]+;base64,/, '');
      imgbbForm.append('image', cleanBase64);
    }

    const response = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      body: imgbbForm,
      headers: {
        'Accept': 'application/json',
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
      console.error('ImgBB API error response:', data);
      const errMsg = data?.error?.message || 'Error al procesar la imagen en ImgBB.';
      return NextResponse.json(
        { error: errMsg, details: data?.error },
        { status: response.status || 400 }
      );
    }

    // Retornar la URL directa y la URL de visualización
    return NextResponse.json({
      success: true,
      url: data.data.url || data.data.display_url,
      display_url: data.data.display_url,
      thumb_url: data.data.thumb?.url,
      delete_url: data.data.delete_url,
      width: data.data.width,
      height: data.data.height,
    });
  } catch (error: any) {
    console.error('Error interno en /api/upload:', error);
    return NextResponse.json(
      { error: error.message || 'Error interno al subir la imagen.' },
      { status: 500 }
    );
  }
}
