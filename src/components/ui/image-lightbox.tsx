'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface LightboxImageItem {
  url: string;
  fallbackUrl?: string;
  title?: string;
  subtitle?: string;
}

interface ImageLightboxProps {
  /** Imagen única o lista de imágenes a mostrar */
  images: LightboxImageItem[];
  /** Índice actualmente abierto (null = cerrado) */
  index: number | null;
  onClose: () => void;
  onIndexChange?: (nextIndex: number) => void;
}

export function ImageLightbox({
  images,
  index,
  onClose,
  onIndexChange,
}: ImageLightboxProps) {
  const [mounted, setMounted] = useState(false);
  const [internalIndex, setInternalIndex] = useState<number>(index ?? 0);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (index !== null) {
      setInternalIndex(index);
    }
  }, [index]);

  const isOpen = index !== null && images.length > 0;
  const activeIndex = onIndexChange && index !== null ? index : internalIndex;
  const current = isOpen ? images[Math.min(Math.max(activeIndex, 0), images.length - 1)] : null;
  const hasMultiple = images.length > 1;

  const goPrev = () => {
    const next = (activeIndex - 1 + images.length) % images.length;
    if (onIndexChange) onIndexChange(next);
    else setInternalIndex(next);
  };

  const goNext = () => {
    const next = (activeIndex + 1) % images.length;
    if (onIndexChange) onIndexChange(next);
    else setInternalIndex(next);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (hasMultiple && e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (hasMultiple && e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, activeIndex, hasMultiple, images.length]);

  // Evitar que Radix Dialog (debajo del portal) intercepte pointerdown/mousedown y cierre el lightbox al hacer clic en las flechas
  useEffect(() => {
    const el = overlayRef.current;
    if (!isOpen || !el) return;
    const stopNative = (e: Event) => {
      e.stopPropagation();
    };
    el.addEventListener('pointerdown', stopNative);
    el.addEventListener('mousedown', stopNative);
    el.addEventListener('focusin', stopNative);
    return () => {
      el.removeEventListener('pointerdown', stopNative);
      el.removeEventListener('mousedown', stopNative);
      el.removeEventListener('focusin', stopNative);
    };
  }, [isOpen]);

  if (!mounted || !isOpen || !current) return null;

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[1200] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200 pointer-events-auto"
      onPointerDown={(e) => {
        e.stopPropagation();
        e.nativeEvent.stopPropagation();
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
        e.nativeEvent.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={current.title || 'Visor de imagen'}
    >
      {/* Botón Cerrar */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors backdrop-blur-md cursor-pointer"
        aria-label="Cerrar imagen"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Contador si hay múltiples imágenes */}
      {hasMultiple && (
        <div className="absolute top-5 left-4 z-20 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-mono tabular-nums backdrop-blur-md">
          {activeIndex + 1} / {images.length}
        </div>
      )}

      {/* Flecha anterior */}
      {hasMultiple && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors backdrop-blur-md cursor-pointer"
          aria-label="Imagen anterior"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}

      {/* Flecha siguiente */}
      {hasMultiple && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors backdrop-blur-md cursor-pointer"
          aria-label="Imagen siguiente"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      )}

      {/* Imagen + Pie */}
      <div
        className="relative max-w-4xl w-full max-h-[88vh] flex flex-col items-center gap-3 px-6 sm:px-12 touch-pan-y select-none"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          if (!hasMultiple || e.touches.length !== 1) return;
          touchStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
          };
        }}
        onTouchEnd={(e) => {
          if (!hasMultiple || !touchStartRef.current || e.changedTouches.length !== 1) {
            touchStartRef.current = null;
            return;
          }
          const deltaX = e.changedTouches[0].clientX - touchStartRef.current.x;
          const deltaY = e.changedTouches[0].clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY)) {
            if (deltaX < 0) goNext();
            else goPrev();
          }
        }}
      >
        <div className="relative w-full flex items-center justify-center">
          <img
            src={current.url}
            alt={current.title || 'Imagen ampliada'}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={(e) => {
              if (current.fallbackUrl) {
                const target = e.target as HTMLImageElement;
                if (target.src !== current.fallbackUrl) {
                  target.src = current.fallbackUrl;
                }
              }
            }}
            className="max-h-[78vh] max-w-full rounded-xl object-contain shadow-2xl border border-white/10 select-none"
          />
        </div>
        {(current.title || current.subtitle) && (
          <div className="text-center text-white/90 px-4">
            {current.title && <p className="text-sm font-semibold">{current.title}</p>}
            {current.subtitle && (
              <p className="text-xs text-white/60 font-mono tabular-nums mt-0.5">{current.subtitle}</p>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
