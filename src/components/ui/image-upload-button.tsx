'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, Camera, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ImageUploadButtonProps {
  onImageUploaded: (url: string) => void;
  disabled?: boolean;
  className?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  label?: string;
  icon?: 'camera' | 'upload';
}

// Compresión en el cliente para evitar el error 413 (Content Too Large) de Nginx/servidor
// y hacer que la subida sea instantánea incluso en conexiones rurales lentas.
async function compressImageClient(
  file: File,
  maxWidth = 1920,
  maxHeight = 1920,
  quality = 0.82
): Promise<{ blob: Blob; isJpeg: boolean }> {
  return new Promise((resolve) => {
    const isStandardRaster = file.type.match(/^image\/(jpeg|jpg|png|webp)$/i);
    const isHeic = /\.(heic|heif)$/i.test(file.name) || file.type === 'image/heic' || file.type === 'image/heif';

    // Si no es un formato raster común ni HEIC, retornar archivo original
    if (!isStandardRaster && !isHeic) {
      resolve({ blob: file, isJpeg: false });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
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
          resolve({ blob: file, isJpeg: false });
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob && (isHeic || blob.size < file.size)) {
              resolve({ blob, isJpeg: true });
            } else {
              resolve({ blob: file, isJpeg: false });
            }
          },
          'image/jpeg',
          quality
        );
      };
      // Si el navegador no puede decodificarlo directamente (ej. HEIC en Chrome Windows), enviar archivo original
      img.onerror = () => resolve({ blob: file, isJpeg: false });
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve({ blob: file, isJpeg: false });
    reader.readAsDataURL(file);
  });
}

export function ImageUploadButton({
  onImageUploaded,
  disabled = false,
  className = '',
  variant = 'outline',
  size = 'sm',
  label = 'Subir Foto',
  icon = 'camera',
}: ImageUploadButtonProps) {
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleButtonClick = () => {
    if (disabled || isUploading) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name);
    if (!isImage) {
      toast({
        title: 'Formato inválido',
        description: 'Por favor seleccione un archivo de imagen válido (JPG, PNG, WebP, HEIC).',
        variant: 'destructive',
      });
      return;
    }

    // Límite de 32 MB
    if (file.size > 32 * 1024 * 1024) {
      toast({
        title: 'Archivo demasiado pesado',
        description: 'La imagen no debe superar los 32 MB.',
        variant: 'destructive',
      });
      return;
    }

    setIsUploading(true);

    try {
      // Comprimir la imagen antes de enviarla (reduce de 4-8 MB a ~200 KB)
      // Evita el error 413 de Nginx y asegura subida inmediata
      const { blob, isJpeg } = await compressImageClient(file);
      const cleanFileName = isJpeg
        ? file.name.replace(/\.[^/.]+$/, '') + '.jpg'
        : file.name;

      const uploadFile = new File([blob], cleanFileName, {
        type: isJpeg ? 'image/jpeg' : (file.type || 'image/heic'),
      });

      const formData = new FormData();
      formData.append('file', uploadFile);

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'No se pudo subir la imagen.');
      }

      toast({
        title: '¡Imagen subida con éxito!',
        description: 'La foto se ha cargado correctamente.',
      });

      onImageUploaded(data.url);
    } catch (error: any) {
      console.error('Error al subir imagen:', error);
      toast({
        title: 'Error al subir la imagen',
        description: error.message || 'Verifique su conexión o intente nuevamente.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
      // Limpiar input para permitir seleccionar la misma foto si se desea
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif,.HEIC,.HEIF"
        className="hidden"
        onChange={handleFileChange}
        disabled={disabled || isUploading}
      />
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={handleButtonClick}
        disabled={disabled || isUploading}
        className={className}
      >
        {isUploading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
            <span>Subiendo...</span>
          </>
        ) : (
          <>
            {icon === 'camera' ? (
              <Camera className="mr-1.5 h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <Upload className="mr-1.5 h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            )}
            <span>{label}</span>
          </>
        )}
      </Button>
    </>
  );
}
