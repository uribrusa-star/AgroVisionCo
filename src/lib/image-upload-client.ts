'use client';

/**
 * Compresión rápida en el cliente (1280px, calidad 0.72) para reducir fotos de campo
 * de 4-8 MB a ~120-220 KB, acelerando la subida en conexiones rurales sin perder nitidez.
 */
export async function compressImageClient(
  file: File,
  maxWidth = 1280,
  maxHeight = 1280,
  quality = 0.72
): Promise<{ blob: Blob; isJpeg: boolean }> {
  return new Promise((resolve) => {
    const isStandardRaster = file.type.match(/^image\/(jpeg|jpg|png|webp)$/i);
    const isHeic = /\.(heic|heif)$/i.test(file.name) || file.type === 'image/heic' || file.type === 'image/heif';

    if (!isStandardRaster && !isHeic) {
      resolve({ blob: file, isJpeg: false });
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();

    img.onload = () => {
      try {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ blob: file, isJpeg: false });
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob && (isHeic || blob.size < file.size)) {
              resolve({ blob, isJpeg: true });
            } else {
              resolve({ blob: file, isJpeg: false });
            }
          },
          'image/jpeg',
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ blob: file, isJpeg: false });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, isJpeg: false });
    };

    img.src = objectUrl;
  });
}

export async function uploadImageFile(file: File): Promise<string> {
  const { blob, isJpeg } = await compressImageClient(file);
  const cleanFileName = isJpeg
    ? file.name.replace(/\.[^/.]+$/, '') + '.jpg'
    : file.name;

  const uploadFile = new File([blob], cleanFileName, {
    type: isJpeg ? 'image/jpeg' : file.type || 'image/heic',
  });

  const formData = new FormData();
  formData.append('file', uploadFile);

  const response = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.success || !data.url) {
    throw new Error(data.error || `Error al subir ${file.name} (código ${response.status}).`);
  }

  return data.url as string;
}

export function isValidImageFile(file: File): { valid: boolean; reason?: string } {
  const isImage = file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name);
  if (!isImage) {
    return {
      valid: false,
      reason: `El archivo ${file.name} no es una imagen compatible (JPG, PNG, WebP, HEIC).`,
    };
  }
  if (file.size > 32 * 1024 * 1024) {
    return {
      valid: false,
      reason: `El archivo ${file.name} supera los 32 MB.`,
    };
  }
  return { valid: true };
}
