'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const WHATSAPP_NUMBER = '5493424276932';
const WHATSAPP_MESSAGE = '¡Hola! Quiero consultar por la prueba gratuita de AgroVista.';
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;

const SHOW_DELAY_MS = 20_000; // Aparece a los 20 segundos
const VISIBLE_DURATION_MS = 30_000; // Dura 30 segundos si se abrió automáticamente

function WhatsAppIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16c0 2.353.615 4.65 1.784 6.673L2.667 29.333l6.835-1.792A13.27 13.27 0 0 0 16.004 29.333C23.368 29.333 29.333 23.36 29.333 16S23.368 2.667 16.004 2.667zm0 24.444a11.06 11.06 0 0 1-5.643-1.545l-.405-.24-4.056 1.063 1.083-3.953-.264-.42A11.055 11.055 0 0 1 4.89 16c0-6.128 4.986-11.111 11.114-11.111 6.127 0 11.11 4.983 11.11 11.111 0 6.127-4.983 11.111-11.11 11.111zm6.094-8.32c-.334-.167-1.976-.975-2.282-1.087-.306-.111-.529-.167-.752.167-.222.334-.863 1.087-1.058 1.31-.195.222-.39.25-.724.083-.334-.167-1.41-.52-2.686-1.658-.993-.886-1.664-1.98-1.858-2.314-.195-.334-.021-.515.146-.681.15-.15.334-.39.501-.585.167-.195.223-.334.334-.557.111-.222.056-.417-.028-.584-.083-.167-.752-1.812-1.03-2.48-.271-.651-.547-.563-.752-.573-.195-.01-.417-.012-.64-.012s-.585.083-.891.417c-.306.334-1.169 1.142-1.169 2.785s1.197 3.23 1.364 3.453c.167.222 2.355 3.596 5.706 5.043.797.344 1.42.55 1.905.704.8.254 1.529.218 2.104.132.642-.096 1.976-.808 2.255-1.588.278-.78.278-1.448.195-1.588-.084-.139-.306-.222-.64-.389z" />
    </svg>
  );
}

export function WhatsAppFloatingButton() {
  const [showBubble, setShowBubble] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (showTimerRef.current) {
      clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  useEffect(() => {
    showTimerRef.current = setTimeout(() => {
      setShowBubble(true);
      hideTimerRef.current = setTimeout(() => {
        setShowBubble(false);
      }, VISIBLE_DURATION_MS);
    }, SHOW_DELAY_MS);

    return () => {
      clearTimers();
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 80);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleToggleBubble = () => {
    clearTimers();
    setShowBubble((prev) => !prev);
  };

  const handleCloseBubble = () => {
    clearTimers();
    setShowBubble(false);
  };

  return (
    <div className="fixed bottom-5 right-0 z-50 flex flex-col items-end gap-2.5 pointer-events-none">
      {/* Diálogo desplegable (automático a los 20s o al presionar el botón) */}
      {showBubble && (
        <div
          role="dialog"
          aria-label="Solicitar prueba gratuita por WhatsApp"
          className="pointer-events-auto relative mr-4 max-w-[270px] sm:max-w-[300px] rounded-2xl bg-white dark:bg-stone-900 border border-[#0D2618]/20 dark:border-emerald-900/60 shadow-xl p-3.5 pr-8 animate-in fade-in slide-in-from-right-4 duration-300"
        >
          <button
            type="button"
            onClick={handleCloseBubble}
            aria-label="Cerrar mensaje"
            className="absolute top-2 right-2 p-1 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleCloseBubble}
            className="block group text-left"
          >
            <div className="flex items-center gap-1.5 mb-1">
              <span className="h-2 w-2 rounded-full bg-[#25D366] shrink-0" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D2618] dark:text-emerald-300">
                Prueba Gratuita
              </span>
            </div>
            <p className="text-xs sm:text-[13px] text-stone-700 dark:text-stone-200 leading-snug">
              ¿Querés probar <strong className="text-[#0D2618] dark:text-white">AgroVista</strong> en tu campo? Escribinos por WhatsApp y solicitá tu prueba gratuita.
            </p>
            <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 group-hover:underline">
              Ir a WhatsApp →
            </span>
          </a>
        </div>
      )}

      {/* Botón flotante semi-oculto en el borde derecho; se desliza hacia adentro al abrirse o pasar el cursor */}
      <button
        type="button"
        onClick={handleToggleBubble}
        aria-expanded={showBubble}
        aria-label={showBubble ? 'Cerrar diálogo de WhatsApp' : 'Abrir diálogo de prueba gratuita por WhatsApp'}
        title="Prueba gratuita por WhatsApp"
        className={`pointer-events-auto flex items-center justify-center w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white shadow-lg hover:shadow-xl active:scale-95 transition-all duration-300 ring-4 ring-white/80 dark:ring-stone-900/80 ${
          showBubble
            ? '-translate-x-4 opacity-100'
            : `translate-x-6 hover:-translate-x-3 ${isScrolled ? 'opacity-65 hover:opacity-100' : 'opacity-90 hover:opacity-100'}`
        }`}
      >
        <WhatsAppIcon className="w-7 h-7" />
      </button>
    </div>
  );
}
