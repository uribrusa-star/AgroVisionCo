'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, Camera, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface ImageUploadButtonProps {
  onImageUploaded?: (url: string) => void;
  onImagesUploaded?: (urls: string[]) => void;
  disabled?: boolean;
  className?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  label?: string;
  icon?: 'camera' | 'upload';
  multiple?: boolean;
  maxFiles?: number;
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
  onImagesUploaded,
  disabled = false,
  className = '',
  variant,
  size = 'sm',
  label = 'Tomar / Subir Foto',
  icon = 'camera',
  multiple = false,
  maxFiles = 10,
}: ImageUploadButtonProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleButtonClick = () => {
    if (disabled || isUploading) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length === 0) return;

    const filesToProcess = rawFiles.slice(0, multiple ? maxFiles : 1);

    // Validar tipo de cada archivo
    const validFiles: File[] = [];
    for (const file of filesToProcess) {
      const isImage = file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name);
      if (!isImage) {
        toast({
          title: 'Formato inválido',
          description: `El archivo ${file.name} no es una imagen compatible (JPG, PNG, WebP, HEIC).`,
          variant: 'destructive',
        });
        continue;
      }
      if (file.size > 32 * 1024 * 1024) {
        toast({
          title: 'Archivo demasiado pesado',
          description: `El archivo ${file.name} supera los 32 MB.`,
          variant: 'destructive',
        });
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    setIsUploading(true);
    const uploadedUrls: string[] = [];

    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        if (validFiles.length > 1) {
          setUploadProgress(`Subiendo (${i + 1}/${validFiles.length})...`);
        }

        // Comprimir en cliente para evitar error 413 de Nginx y acelerar subida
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
          throw new Error(data.error || `No se pudo subir ${file.name}.`);
        }

        const url = data.url;
        uploadedUrls.push(url);
        if (onImageUploaded) {
          onImageUploaded(url);
        }
      }

      if (onImagesUploaded && uploadedUrls.length > 0) {
        onImagesUploaded(uploadedUrls);
      }

      toast({
        title: uploadedUrls.length > 1 ? '¡Fotos subidas con éxito!' : '¡Imagen subida con éxito!',
        description: uploadedUrls.length > 1 
          ? `Se cargaron ${uploadedUrls.length} imágenes correctamente.` 
          : 'La foto se ha cargado correctamente.',
      });
    } catch (error: any) {
      console.error('Error al subir imagen:', error);
      toast({
        title: 'Error al subir imagen',
        description: error.message || 'Verifique su conexión o intente nuevamente.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const showLabel = size !== 'icon' && Boolean(label);

  // Si no es un botón de icono o secundario explícito, usar verde bosque corporativo por defecto
  const isCustomOrIcon = size === 'icon' || variant === 'ghost' || variant === 'outline';
  const defaultDarkForestClass = "bg-[#0D2618] hover:bg-[#153E26] text-white font-medium text-xs shadow-sm h-8 border-0";
  const finalClassName = cn(
    !isCustomOrIcon && defaultDarkForestClass,
    className
  );
  const isDarkForest = finalClassName.includes('bg-[#0D2618]');

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple={multiple}
        accept="image/*,.heic,.heif,.HEIC,.HEIF"
        className="hidden"
        onChange={handleFileChange}
        disabled={disabled || isUploading}
      />
      <Button
        type="button"
        variant={variant || (isCustomOrIcon ? 'outline' : 'default')}
        size={size}
        onClick={handleButtonClick}
        disabled={disabled || isUploading}
        className={finalClassName}
        title={label || 'Subir foto'}
      >
        {isUploading ? (
          <>
            <Loader2 className={cn("h-4 w-4 animate-spin", isDarkForest ? "text-white" : "text-primary", showLabel && "mr-1.5")} />
            {showLabel && <span>{uploadProgress || 'Subiendo...'}</span>}
          </>
        ) : (
          <>
            {icon === 'camera' ? (
              <Camera className={cn("h-4 w-4", isDarkForest ? "text-white" : "text-emerald-700 dark:text-emerald-400", showLabel && "mr-1.5")} />
            ) : (
              <Upload className={cn("h-4 w-4", isDarkForest ? "text-white" : "text-emerald-700 dark:text-emerald-400", showLabel && "mr-1.5")} />
            )}
            {showLabel && <span>{label}</span>}
          </>
        )}
      </Button>
    </>
  );
}
