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
    const displayBatch =
      batchNumber !== undefined && batchNumber !== null && String(batchNumber).trim() !== ''
        ? String(batchNumber)
        : 'N/A';

    const parsedDate = date instanceof Date ? date : new Date(date);
    const formattedDate = !isNaN(parsedDate.getTime())
      ? parsedDate.toLocaleDateString('es-ES')
      : String(date || '');

    // Ajuste tipográfico para nombres de establecimientos largos sin usar overflow-hidden (evita recorte en html2canvas)
    const establishmentNameSizeClass =
      displayName.length > 22
        ? 'text-[23px]'
        : displayName.length > 15
          ? 'text-[29px]'
          : 'text-[36px]';

    return (
      <div
        ref={ref}
        id="traceability-label"
        className="relative overflow-hidden px-6 py-4 rounded-md border border-stone-300 shadow-md flex shrink-0 bg-white"
        style={{
          width: '500px',
          minWidth: '500px',
          height: '340px',
          minHeight: '340px',
          color: '#262626',
        }}
      >
        {/* Fondo botánico de frutillas y hojas en gris suave, centrado detrás del QR sin pisar el texto */}
        <img
          src="/botanical-strawberry.png"
          alt=""
          className="absolute top-0 h-full object-contain opacity-20 pointer-events-none z-0"
          style={{ width: '276px', left: '248px' }}
          crossOrigin="anonymous"
        />

        {/* Columna Izquierda: acotada para no sobreponerse a la planta de frutilla (sin overflow-hidden en textos) */}
        <div className="w-[264px] shrink-0 flex flex-col justify-between z-10 pr-2">
          <div>
            {/* 1. Encabezado superior izquierdo con logo, AgroVista y localidad */}
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.png"
                alt="AgroVista"
                className="w-10 h-10 object-contain shrink-0"
                crossOrigin="anonymous"
              />
              <div className="flex flex-col justify-center -mt-0.5">
                <h2
                  className="text-[22px] font-bold tracking-tight leading-[1.15]"
                  style={{ fontFamily: "'Inter', sans-serif", color: BRAND_DARK_GREEN }}
                >
                  AgroVista
                </h2>
                <p
                  className="text-[10px] text-stone-500 tracking-[0.22em] uppercase mt-1 leading-tight"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {displayLocality}
                </p>
              </div>
            </div>

            {/* 2. Establecimiento (más grande, sin ":" y sin truncate/overflow-hidden para evitar recorte al descargar) */}
            <div className="mt-2.5">
              <p
                className="text-[15px] text-stone-600 leading-snug"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Establecimiento
              </p>
              <h3
                className={`${establishmentNameSizeClass} font-bold leading-[1.18] mt-0.5 break-words`}
                style={{ fontFamily: "'Playfair Display', Georgia, serif", color: BRAND_DARK_GREEN }}
              >
                {displayName}
              </h3>
            </div>

            {/* 3. Llamado a la acción + texto explicativo ampliados */}
            <div className="mt-2.5" style={{ fontFamily: "'Inter', sans-serif" }}>
              <p
                className="text-[14.5px] font-bold uppercase tracking-[0.03em] leading-[1.24]"
                style={{ color: BRAND_DARK_GREEN }}
              >
                CONOZCA LA HISTORIA DE SU FRUTILLA
              </p>
              <p className="text-[13px] font-normal text-stone-700 leading-[1.32] mt-1">
                Escaneá para descubrir el cuidado de este cultivo en origen.
              </p>
            </div>
          </div>

          {/* 4. Datos de trazabilidad con peso visual menor y sin overflow-hidden */}
          <div className="pt-2 space-y-0.5" style={{ fontFamily: "'Inter', sans-serif" }}>
            <p className="text-[12px] text-stone-600 leading-normal break-words">
              Lote:{' '}
              <span className="font-semibold text-stone-800">{displayBatch}</span>
            </p>
            <p className="text-[12px] text-stone-600 leading-normal">
              Fecha:{' '}
              <span className="font-semibold text-stone-800">{formattedDate}</span>
            </p>
            <p className="text-[9.5px] text-stone-400 font-mono tracking-tight leading-normal break-all">
              {traceabilityId}
            </p>
          </div>
        </div>

        {/* Columna Derecha: Código QR grande en verde oscuro, sin bordes y fondo semitransparente sutil */}
        <div className="flex-1 flex flex-col items-center justify-center z-10 pl-2">
          <div className="p-2 rounded-md bg-white/55">
            <QRCode
              value={qrValue}
              size={156}
              fgColor={BRAND_DARK_GREEN}
              bgColor="transparent"
              level="M"
            />
          </div>
        </div>
      </div>
    );
  }
);

TraceabilityLabelCard.displayName = 'TraceabilityLabelCard';
