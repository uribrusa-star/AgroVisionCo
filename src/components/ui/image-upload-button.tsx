'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, Camera, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { isValidImageFile, uploadImageFile } from '@/lib/image-upload-client';

interface ImageUploadButtonProps {
  onImageUploaded?: (url: string) => void;
  onImagesUploaded?: (urls: string[]) => void;
  /**
   * Modo instantáneo para subida en segundo plano: entrega los File validados al instante
   * sin bloquear la UI, para que el formulario guarde el registro y suba las fotos en background.
   */
  onFilesSelected?: (files: File[]) => void;
  disabled?: boolean;
  className?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  label?: string;
  icon?: 'camera' | 'upload';
  multiple?: boolean;
  maxFiles?: number;
}

export function ImageUploadButton({
  onImageUploaded,
  onImagesUploaded,
  onFilesSelected,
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

    const validFiles: File[] = [];
    for (const file of filesToProcess) {
      const check = isValidImageFile(file);
      if (!check.valid) {
        toast({
          title: 'Archivo no válido',
          description: check.reason,
          variant: 'destructive',
        });
        continue;
      }
      validFiles.push(file);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (validFiles.length === 0) return;

    // Modo instantáneo (subida diferida en segundo plano)
    if (onFilesSelected) {
      onFilesSelected(validFiles);
      return;
    }

    // Modo directo (comprimido a 1280px / 0.72 y en paralelo)
    setIsUploading(true);
    setUploadProgress(
      validFiles.length > 1 ? `Subiendo ${validFiles.length} fotos...` : 'Subiendo...'
    );

    try {
      const results = await Promise.allSettled(
        validFiles.map((file) => uploadImageFile(file))
      );

      const uploadedUrls: string[] = [];
      let firstError: string | null = null;

      results.forEach((res) => {
        if (res.status === 'fulfilled') {
          uploadedUrls.push(res.value);
        } else if (!firstError) {
          firstError = res.reason?.message || 'No se pudo subir una imagen.';
        }
      });

      if (uploadedUrls.length > 0) {
        if (onImagesUploaded) {
          onImagesUploaded(uploadedUrls);
        } else if (onImageUploaded) {
          uploadedUrls.forEach((u) => onImageUploaded(u));
        }

        toast({
          title: uploadedUrls.length > 1 ? `¡${uploadedUrls.length} fotos subidas!` : '¡Foto subida!',
          description:
            uploadedUrls.length > 1
              ? `Se adjuntaron ${uploadedUrls.length} imágenes correctamente.`
              : 'La imagen se guardó y adjuntó correctamente.',
        });
      } else if (firstError) {
        throw new Error(firstError);
      }
    } catch (error: any) {
      console.error('Error uploading image:', error);
      toast({
        title: 'Error al subir imagen',
        description: error.message || 'No se pudo subir la imagen. Intente nuevamente.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };

  const IconComponent = icon === 'camera' ? Camera : Upload;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple={multiple}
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
        className={cn('gap-1.5', className)}
      >
        {isUploading ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span className="truncate">{uploadProgress || 'Subiendo...'}</span>
          </>
        ) : (
          <>
            <IconComponent className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </>
        )}
      </Button>
    </>
  );
}
