'use client';

import React from 'react';
import QRCode from 'react-qr-code';

export interface TraceabilityLabelCardProps {
  establishmentName?: string;
  locality?: string;
  batchNumber?: string | number;
  date: string | Date;
  traceabilityId: string;
  qrValue: string;
}

const BRAND_DARK_GREEN = '#0F2A14';

export const TraceabilityLabelCard = React.forwardRef<HTMLDivElement, TraceabilityLabelCardProps>(
  ({ establishmentName, locality, batchNumber, date, traceabilityId, qrValue }, ref) => {
    const displayName = establishmentName?.trim() || 'AgroVista';
    const displayLocality = locality?.trim() || 'Coronda';
    const displayBatch = batchNumber !== undefined && batchNumber !== null && String(batchNumber).trim() !== ''
      ? String(batchNumber)
      : 'N/A';

    const parsedDate = date instanceof Date ? date : new Date(date);
    const formattedDate = !isNaN(parsedDate.getTime())
      ? parsedDate.toLocaleDateString('es-ES')
      : String(date || '');

    // Ajuste tipográfico para nombres de establecimientos extensos sin perder proporción
    const establishmentNameSizeClass =
      displayName.length > 22
        ? 'text-[22px]'
        : displayName.length > 15
          ? 'text-[26px]'
          : 'text-[31px]';

    return (
      <div
        ref={ref}
        id="traceability-label"
        className="relative overflow-hidden px-6 py-5 rounded-md border border-stone-300 shadow-md flex shrink-0 bg-white"
        style={{
          width: '500px',
          minWidth: '500px',
          height: '340px',
          minHeight: '340px',
          color: '#262626',
        }}
      >
        {/* Fondo botánico de frutillas y hojas en gris suave (img estándar para compatibilidad html2canvas/iOS) */}
        <img
          src="/botanical-strawberry.png"
          alt=""
          className="absolute right-[-10%] top-0 h-full w-[68%] object-contain opacity-25 pointer-events-none z-0"
          crossOrigin="anonymous"
        />

        {/* Columna Izquierda: Encabezado, Establecimiento, CTA y Datos de Trazabilidad */}
        <div className="flex-1 min-w-0 flex flex-col justify-between z-10 pr-4">
          <div>
            {/* 1. Encabezado superior izquierdo (sin localidad debajo) */}
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.png"
                alt="AgroVista"
                className="w-9 h-9 object-contain shrink-0"
                crossOrigin="anonymous"
              />
              <h2
                className="text-[22px] font-bold tracking-tight leading-none"
                style={{ fontFamily: "'Inter', sans-serif", color: BRAND_DARK_GREEN }}
              >
                AgroVista
              </h2>
            </div>

            {/* 2. Establecimiento */}
            <div className="mt-3">
              <p
                className="text-[14px] text-stone-600 leading-tight"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Establecimiento:
              </p>
              <h3
                className={`${establishmentNameSizeClass} font-bold leading-[1.08] mt-0.5 truncate`}
                style={{ fontFamily: "'Playfair Display', Georgia, serif", color: BRAND_DARK_GREEN }}
              >
                {displayName}
              </h3>
            </div>

            {/* 3. Llamado a la acción + texto explicativo */}
            <div className="mt-3" style={{ fontFamily: "'Inter', sans-serif" }}>
              <p
                className="text-[12.5px] font-bold uppercase tracking-[0.04em] leading-[1.25]"
                style={{ color: BRAND_DARK_GREEN }}
              >
                CONOZCA LA HISTORIA DE SU FRUTILLA
              </p>
              <p className="text-[11.5px] font-normal text-stone-700 leading-[1.35] mt-1">
                Escaneá para descubrir el origen y el cuidado de este cultivo en {displayLocality}.
              </p>
            </div>
          </div>

          {/* 4. Datos de trazabilidad con peso visual secundario */}
          <div className="pt-2 space-y-0.5" style={{ fontFamily: "'Inter', sans-serif" }}>
            <p className="text-[12px] text-stone-600 leading-snug truncate">
              Lote:{' '}
              <span className="font-semibold text-stone-800">{displayBatch}</span>
            </p>
            <p className="text-[12px] text-stone-600 leading-snug">
              Fecha:{' '}
              <span className="font-semibold text-stone-800">{formattedDate}</span>
            </p>
            <p className="text-[9.5px] text-stone-400 font-mono tracking-tight leading-tight pt-0.5 truncate">
              {traceabilityId}
            </p>
          </div>
        </div>

        {/* Columna Derecha: Código QR grande en verde oscuro de marca con detalles angulares */}
        <div className="w-[184px] shrink-0 flex flex-col items-center justify-center z-10">
          <div
            className="p-2.5 rounded-[3px] relative bg-white/95 shadow-xs"
            style={{ border: `1.5px solid rgba(15, 42, 20, 0.28)` }}
          >
            {/* Detalles angulares en verde oscuro alrededor del QR */}
            <div
              className="absolute top-0 left-0 w-3.5 h-3.5 -translate-x-[3px] -translate-y-[3px]"
              style={{ borderTop: `2.5px solid ${BRAND_DARK_GREEN}`, borderLeft: `2.5px solid ${BRAND_DARK_GREEN}` }}
            />
            <div
              className="absolute top-0 right-0 w-3.5 h-3.5 translate-x-[3px] -translate-y-[3px]"
              style={{ borderTop: `2.5px solid ${BRAND_DARK_GREEN}`, borderRight: `2.5px solid ${BRAND_DARK_GREEN}` }}
            />
            <div
              className="absolute bottom-0 left-0 w-3.5 h-3.5 -translate-x-[3px] translate-y-[3px]"
              style={{ borderBottom: `2.5px solid ${BRAND_DARK_GREEN}`, borderLeft: `2.5px solid ${BRAND_DARK_GREEN}` }}
            />
            <div
              className="absolute bottom-0 right-0 w-3.5 h-3.5 translate-x-[3px] translate-y-[3px]"
              style={{ borderBottom: `2.5px solid ${BRAND_DARK_GREEN}`, borderRight: `2.5px solid ${BRAND_DARK_GREEN}` }}
            />

            <QRCode
              value={qrValue}
              size={142}
              fgColor={BRAND_DARK_GREEN}
              bgColor="#FFFFFF"
              level="M"
            />
          </div>
        </div>
      </div>
    );
  }
);

TraceabilityLabelCard.displayName = 'TraceabilityLabelCard';
