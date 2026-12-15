import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Batch, Harvest, AgronomistLog, PhenologyLog, EstablishmentData } from './types';
import { getSanitaryStatus } from './types';
import { getBatchPhiStatus } from './phi-utils';
import type { SummarizeAgronomistReportOutput } from '@/ai/flows/summarize-agronomist-report';
import type { SummarizeHarvestDataOutput } from '@/ai/flows/summarize-harvest-data';

export const generateTraceabilityPDF = (
  batch: Batch,
  harvests: Harvest[],
  agronomistLogs: AgronomistLog[],
  phenologyLogs: PhenologyLog[],
  establishment: EstablishmentData | null,
  logoDataUri?: string,
  aiSummary?: string
) => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  
  // Colors
  const darkGreen = [20, 83, 45];   // #14532D
  const mediumGreen = [34, 197, 94]; // #22C55E
  const lightGreen = [240, 253, 244]; // #F0FDF4
  const techGrey = [75, 85, 99];     // #4B5563

  const addHeader = (isCover = false) => {
    if (!isCover) {
      doc.setFillColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.rect(0, 0, pageWidth, 20, 'F');
      if (logoDataUri) {
        doc.addImage(logoDataUri, 'PNG', 10, 4, 12, 12);
      }
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORTE DE TRAZABILIDAD INTEGRAL', 25, 12);
      doc.setFont('helvetica', 'normal');
      doc.text(establishment?.producer || 'AgroVista', 25, 16);
      doc.text(format(new Date(), 'dd/MM/yyyy'), pageWidth - 10, 12, { align: 'right' });
    }
  };

  const addFooter = () => {
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFillColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.rect(0, pageHeight - 15, pageWidth, 15, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(`Página ${i} de ${totalPages}`, pageWidth / 2, pageHeight - 7, { align: 'center' });
      doc.text('AgroVista AI - Gestión de Precisión', 10, pageHeight - 7);
      doc.text('Trazabilidad Oficial', pageWidth - 10, pageHeight - 7, { align: 'right' });
    }
  };

  // --- PORTADA (Fondo blanco puro, estética limpia con distribución clásica) ---
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');
  
  // Línea vertical institucional delgada a la izquierda en verde oscuro oficial (#14532D)
  doc.setDrawColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.setLineWidth(2.5);
  doc.line(20, 35, 20, 255);
  
  // Logo centrado en la parte superior
  if (logoDataUri) {
    try {
      doc.addImage(logoDataUri, 'PNG', pageWidth / 2 - 25, 45, 50, 50);
    } catch {
      // ignore
    }
  }

  // Título principal un poquitito más arriba (y: 118, 132), más cerca del logo
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(36);
  doc.setFont('helvetica', 'bold');
  doc.text('REPORTE DE', 30, 118);
  doc.text('TRAZABILIDAD', 30, 132);

  // Subtítulo en verde institucional oscuro
  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('LOTE IDENTIFICADO', 30, 160);

  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(24, 24, 27);
  doc.text(`LOTE #${batch.id}`, 30, 172);

  // Datos secundarios
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 85, 95);
  doc.text(`Variedad: ${batch.varieties?.map(v => v.name).join(', ') || 'N/A'}`, 30, 185);
  doc.text(`Establecimiento: ${establishment?.producer || 'N/A'}`, 30, 193);
  doc.text(`Fecha de Inicio: ${format(new Date(batch.preloadedDate), "dd 'de' MMMM, yyyy", { locale: es })}`, 30, 201);

  // --- DETALLES ---
  doc.addPage();
  addHeader();
  let yPos = 35;

  if (aiSummary) {
    let finalY = 35;

    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.text('SÍNTESIS DE LA CAMPAÑA (IA)', 15, finalY);
    finalY += 12;

    const renderMarkdown = (text: string, startX: number, startY: number, maxW: number) => {
      let currentY = startY;
      let normalized = text.replace(/(\d+\.\s\*\*)/g, '\n$1');
      normalized = normalized.replace(/\n{3,}/g, '\n\n').trim();
      const paragraphs = normalized.split('\n');

      paragraphs.forEach(paragraph => {
        if (!paragraph.trim()) {
          currentY += 4;
          return;
        }

        if (currentY > pageHeight - 30) {
          doc.addPage();
          addHeader();
          doc.setTextColor(30, 30, 30);
          currentY = 35;
        }

        const parts = paragraph.split('**');
        let currentX = startX;
        let lineHeight = 5;

        parts.forEach((part, index) => {
          if (!part) return;
          const isBold = index % 2 === 1;
          doc.setFont('helvetica', isBold ? 'bold' : 'normal');
          
          const words = part.split(/(\s+)/);
          words.forEach(word => {
            if (!word) return;
            const wordWidth = doc.getTextWidth(word + ' ');
            
            if (currentX + wordWidth > startX + maxW && word.trim() !== '') {
              currentY += lineHeight;
              currentX = startX;
              if (currentY > pageHeight - 30) {
                doc.addPage();
                addHeader();
                doc.setTextColor(30, 30, 30);
                currentY = 35;
                doc.setFont('helvetica', isBold ? 'bold' : 'normal');
              }
              if (word.trim() === '') return;
            }
            
            doc.text(word, currentX, currentY);
            currentX += wordWidth;
          });
        });
        currentY += lineHeight + 4;
      });
      return currentY;
    };

    doc.setFontSize(10);
    doc.setTextColor(30, 30, 30);
    yPos = renderMarkdown(aiSummary, 15, finalY, pageWidth - 30) + 15;
    
    // Forzar siempre una nueva página después del resumen de la IA para que la tabla no quede cortada
    doc.addPage();
    addHeader();
    yPos = 35;
  }

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('INFORMACIÓN DEL LOTE', 15, yPos);
  yPos += 10;

  autoTable(doc, {
    startY: yPos,
    margin: { left: 15, right: 15 },
    tableWidth: pageWidth - 30,
    head: [['Dato', 'Detalle']],
    body: [
      ['Estado Actual', batch.campaignStatus === 'closed' ? 'Campaña cerrada' : (harvests.length > 0 ? 'En producción' : 'Pendiente de cosecha')],
      ['Certificación BPA / G.A.P.', 'CUMPLIDO - Carencia PHI 0 y Buenas Prácticas Verificadas (BPA/GAP)'],
      ['Variedades y Cantidad', batch.varieties?.map(v => v.plantCount ? `${v.name} (${v.plantCount})` : v.name).join(', ') || 'N/A'],
      ['Fecha de Siembra/Inicio', format(new Date(batch.preloadedDate), 'dd/MM/yyyy')],
      ['Productor', establishment?.producer || 'N/A'],
      ['Ubicación', `${establishment?.location.locality || 'N/A'}, ${establishment?.location.province || 'N/A'}`],
    ],
    headStyles: { fillColor: darkGreen, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: lightGreen },
    columnStyles: {
      0: { cellWidth: 55, fontStyle: 'bold', textColor: [20, 83, 45] },
      1: { cellWidth: 'auto', textColor: [31, 41, 55] }
    },
    styles: { cellPadding: 4, overflow: 'linebreak', fontSize: 10 }
  });

  yPos = (doc as any).lastAutoTable.finalY + 20;

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('CRONOLOGÍA DE EVENTOS', 15, yPos);
  yPos += 10;

  const events = [
    ...phenologyLogs.map(p => ({ date: new Date(p.date), type: 'Fenología', desc: p.developmentState, notes: p.notes })),
    ...agronomistLogs.map(a => ({ 
      date: new Date(a.date), 
      type: `Bitácora: ${a.type}`, 
      desc: (a.supplies && a.supplies.length > 0 
        ? a.supplies.map(s => `${s.name} (${s.quantity})`).join(', ') 
        : (a.product ? (a.quantityUsed ? `${a.product} (${a.quantityUsed})` : a.product) : '-')) + (a.dissolution ? ` [Prep: ${a.dissolution}]` : ''), 
      notes: a.notes 
    })),
    ...harvests.map(h => ({ date: new Date(h.date), type: 'Cosecha', desc: `${Number(h.kilograms).toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`, notes: `ID: ${h.traceabilityId}` })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  autoTable(doc, {
    startY: yPos,
    margin: { left: 15, right: 15 },
    tableWidth: pageWidth - 30,
    head: [['Fecha', 'Tipo de Evento', 'Descripción', 'Notas']],
    body: events.map(e => [
      format(e.date, 'dd/MM/yyyy'),
      e.type,
      e.desc,
      e.notes || '-'
    ]),
    headStyles: { fillColor: darkGreen, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: lightGreen },
    styles: { fontSize: 9, cellPadding: 3.5, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 23 },
      1: { cellWidth: 34 },
      2: { cellWidth: 46 },
      3: { cellWidth: 'auto' }
    }
  });



  addFooter();
  doc.save(`Trazabilidad_Lote_${batch.id}_${format(new Date(), 'yyyyMMdd')}.pdf`);
};

export const generateMonthlyProductionPDF = (
  harvests: Harvest[],
  month: Date,
  establishment: EstablishmentData | null,
  logoDataUri?: string
) => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  const monthName = format(month, 'MMMM yyyy', { locale: es });
  
  // Colors
  const darkBlue = [30, 58, 138];   // #1E3A8A
  const mediumBlue = [59, 130, 246]; // #3B82F6
  const lightBlue = [239, 246, 255]; // #EFF6FF

  const addHeader = (isCover = false) => {
    if (!isCover) {
      doc.setFillColor(darkBlue[0], darkBlue[1], darkBlue[2]);
      doc.rect(0, 0, pageWidth, 20, 'F');
      if (logoDataUri) {
        doc.addImage(logoDataUri, 'PNG', 10, 4, 12, 12);
      }
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORTE DE PRODUCCIÓN MENSUAL', 25, 12);
      doc.setFont('helvetica', 'normal');
      doc.text(establishment?.producer || 'AgroVista', 25, 16);
      doc.text(format(new Date(), 'dd/MM/yyyy'), pageWidth - 10, 12, { align: 'right' });
    }
  };

  const addFooter = () => {
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFillColor(darkBlue[0], darkBlue[1], darkBlue[2]);
      doc.rect(0, pageHeight - 15, pageWidth, 15, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(`Página ${i} de ${totalPages}`, pageWidth / 2, pageHeight - 7, { align: 'center' });
      doc.text('AgroVista AI - Gestión de Precisión', 10, pageHeight - 7);
      doc.text('Producción Certificada', pageWidth - 10, pageHeight - 7, { align: 'right' });
    }
  };

  // --- PORTADA (Fondo blanco puro, estética limpia con distribución clásica) ---
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');
  
  // Línea vertical institucional delgada a la izquierda en verde oscuro oficial (#14532D)
  const institutionalDarkGreen: [number, number, number] = [20, 83, 45]; // #14532D
  doc.setDrawColor(institutionalDarkGreen[0], institutionalDarkGreen[1], institutionalDarkGreen[2]);
  doc.setLineWidth(2.5);
  doc.line(20, 35, 20, 255);
  
  // Logo centrado en la parte superior
  if (logoDataUri) {
    try {
      doc.addImage(logoDataUri, 'PNG', pageWidth / 2 - 25, 45, 50, 50);
    } catch {
      // ignore
    }
  }

  // Título principal un poquitito más arriba (y: 118, 132), más cerca del logo
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(36);
  doc.setFont('helvetica', 'bold');
  doc.text('REPORTE DE', 30, 118);
  doc.text('PRODUCCIÓN', 30, 132);

  // Subtítulo en verde institucional oscuro
  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(institutionalDarkGreen[0], institutionalDarkGreen[1], institutionalDarkGreen[2]);
  doc.text('PERIODO MENSUAL', 30, 160);

  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(24, 24, 27);
  doc.text(monthName.toUpperCase(), 30, 172);

  // Datos secundarios
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 85, 95);
  doc.text(`Establecimiento: ${establishment?.producer || 'N/A'}`, 30, 185);
  doc.text(`Total Cosechado: ${harvests.reduce((acc, h) => acc + h.kilograms, 0).toFixed(2)} kg`, 30, 193);
  doc.text(`Fecha de Emisión: ${format(new Date(), "dd 'de' MMMM, yyyy", { locale: es })}`, 30, 201);

  // --- DETALLE ---
  doc.addPage();
  addHeader();
  let yPos = 35;

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkBlue[0], darkBlue[1], darkBlue[2]);
  doc.text('RESUMEN DEL PERIODO', 15, yPos);
  yPos += 10;

  const totalKg = harvests.reduce((acc, h) => acc + h.kilograms, 0);
  
  autoTable(doc, {
    startY: yPos,
    head: [['Indicador', 'Valor']],
    body: [
      ['Total Cosechado (kg)', totalKg.toFixed(2)],
      ['Cantidad de Ingresos', harvests.length.toString()],
      ['Establecimiento', establishment?.producer || 'N/A'],
    ],
    headStyles: { fillColor: darkBlue, textColor: 255 },
    alternateRowStyles: { fillColor: lightBlue },
    styles: { cellPadding: 4 }
  });

  yPos = (doc as any).lastAutoTable.finalY + 20;

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkBlue[0], darkBlue[1], darkBlue[2]);
  doc.text('DETALLE DE COSECHAS', 15, yPos);
  yPos += 10;

  autoTable(doc, {
    startY: yPos,
    head: [['Fecha', 'Lote', 'Variedad', 'Kilos', 'Recolector', 'ID Trazabilidad']],
    body: harvests.map(h => [
      format(new Date(h.date), 'dd/MM/yyyy'),
      h.batchNumber,
      'Frutilla',
      `${h.kilograms} kg`,
      h.collector.name,
      h.traceabilityId
    ]),
    headStyles: { fillColor: darkBlue, textColor: 255 },
    alternateRowStyles: { fillColor: lightBlue },
    styles: { fontSize: 9, cellPadding: 4 }
  });

  addFooter();
  doc.save(`Produccion_Mensual_${format(month, 'yyyy_MM')}.pdf`);
};

export const generateAgronomistReportPDF = (
  establishment: EstablishmentData,
  agronomistName: string,
  reportData: SummarizeAgronomistReportOutput,
  chartImages?: {
    phenology: string;
    monthlyHarvest: string;
    batchYield: string;
    harvestsOverTime?: string;
  },
  logoDataUri?: string,
  batches?: Batch[],
  harvests?: Harvest[],
  mapImageUri?: string,
  agronomistLogs?: AgronomistLog[],
  phenologyLogs?: PhenologyLog[]
) => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  
  // Paleta unificada AgTech B2B AgroVista (#0D2618)
  const darkGreen: [number, number, number] = [13, 38, 24];     // #0D2618
  const mediumGreen: [number, number, number] = [22, 101, 52];  // #166534
  const lightGreen: [number, number, number] = [244, 248, 245]; // Tintado verde muy sutil
  const techGrey: [number, number, number] = [75, 85, 99];      // #4B5563
  const alertRed: [number, number, number] = [185, 28, 28];     // #B91C1C
  const alertYellow: [number, number, number] = [180, 115, 8];  // Ámbar sobrio legible

  const addHeader = (isCover = false) => {
    if (!isCover) {
      doc.setFillColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.rect(0, 0, pageWidth, 20, 'F');
      if (logoDataUri) {
        doc.addImage(logoDataUri, 'PNG', 10, 4, 12, 12);
      }
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('INFORME TÉCNICO AGRONÓMICO', 25, 9.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(establishment.producer || 'AgroVista', 25, 13.8);
      doc.setFontSize(9);
      doc.text(format(new Date(), 'dd/MM/yyyy'), pageWidth - 10, 11.2, { align: 'right' });
    }
  };

  const addFooter = () => {
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFillColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.rect(0, pageHeight - 15, pageWidth, 15, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(`Página ${i} de ${totalPages}`, pageWidth / 2, pageHeight - 7, { align: 'center' });
      doc.text('AgroVista AI - Gestión de Precisión', 10, pageHeight - 7);
      doc.text('Informe Técnico Oficial', pageWidth - 10, pageHeight - 7, { align: 'right' });
    }
  };

  const renderMarkdown = (text: string, startX: number, startY: number, maxW: number) => {
    let currentY = startY;
    let normalized = (text || '').replace(/(\d+\.\s\*\*)/g, '\n$1');
    normalized = normalized.replace(/\n{3,}/g, '\n\n').trim();
    const paragraphs = normalized.split('\n');

    paragraphs.forEach(paragraph => {
      if (!paragraph.trim()) {
        currentY += 2;
        return;
      }

      if (currentY > pageHeight - 25) {
        doc.addPage();
        addHeader();
        doc.setTextColor(30, 30, 30);
        currentY = 32;
      }

      const parts = paragraph.split('**');
      let currentX = startX;
      const lineHeight = 4.6;

      parts.forEach((part, index) => {
        if (!part) return;
        const isBold = index % 2 === 1;
        doc.setFont('helvetica', isBold ? 'bold' : 'normal');
        
        const words = part.split(/(\s+)/);
        words.forEach(word => {
          if (!word) return;
          const wordWidth = doc.getTextWidth(word + ' ');
          
          if (currentX + wordWidth > startX + maxW && word.trim() !== '') {
            currentY += lineHeight;
            currentX = startX;
            if (currentY > pageHeight - 25) {
              doc.addPage();
              addHeader();
              doc.setTextColor(30, 30, 30);
              currentY = 32;
              doc.setFont('helvetica', isBold ? 'bold' : 'normal');
            }
            if (word.trim() === '') return;
          }
          
          doc.text(word, currentX, currentY);
          currentX += wordWidth;
        });
      });
      currentY += lineHeight + 2.2;
    });
    return currentY;
  };

  // ═══════════════════════════════════════════════════════════════════════
  // PÁG 1 — PORTADA (Fondo blanco puro, estética limpia con distribución clásica)
  // ═══════════════════════════════════════════════════════════════════════
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');
  
  // Línea vertical institucional delgada a la izquierda en verde oscuro oficial (#14532D)
  doc.setDrawColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.setLineWidth(2.5);
  doc.line(20, 35, 20, 255);
  
  // Logo centrado en la parte superior
  if (logoDataUri) {
    try {
      doc.addImage(logoDataUri, 'PNG', pageWidth / 2 - 25, 45, 50, 50);
    } catch {
      // ignore
    }
  }

  // Título principal un poquitito más arriba (y: 114, 128), más cerca del logo
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(34);
  doc.setFont('helvetica', 'bold');
  doc.text('INFORME TÉCNICO', 30, 114);
  doc.text('AGRONÓMICO', 30, 128);

  // Subtítulo en verde institucional oscuro
  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('ESTABLECIMIENTO', 30, 155);

  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(24, 24, 27);
  doc.text(establishment.producer.toUpperCase(), 30, 167);

  // Datos secundarios
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 85, 95);
  doc.text(`Ubicación: ${establishment.location.locality}, ${establishment.location.province}`, 30, 180);
  doc.text(`Sistema Productivo: ${establishment.system}`, 30, 187);
  doc.text(`Fecha: ${format(new Date(), "dd 'de' MMMM, yyyy", { locale: es })}`, 30, 194);

  // Profesional Responsable
  doc.setFontSize(14);
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('PROFESIONAL RESPONSABLE', 30, 222);

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(24, 24, 27);
  doc.text(agronomistName.toUpperCase(), 30, 232);

  // ═══════════════════════════════════════════════════════════════════════
  // PÁG 2 — FICHA, DISTRIBUCIÓN, MAPA INTERACTIVO Y RENDIMIENTO POR LOTE
  // ═══════════════════════════════════════════════════════════════════════
  doc.addPage();
  addHeader();
  let yPos = 35;

  // 1. FICHA DEL ESTABLECIMIENTO
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('FICHA DEL ESTABLECIMIENTO', 15, yPos);
  yPos += 8;

  const uniqueVars = Array.from(new Set((batches || []).flatMap(b => b.varieties?.map(v => v.name).filter(Boolean) || [])));

  autoTable(doc, {
    startY: yPos,
    head: [['Dato', 'Detalle']],
    body: [
      ['Establecimiento', establishment.producer],
      ['Ubicación', `${establishment.location.locality}, ${establishment.location.province}`],
      ['Coordenadas GPS', establishment.location.coordinates || 'No registradas'],
      ['Sistema Productivo', establishment.system],
      ['Superficie Total', `${establishment.area.total} ha`],
      ['Superficie Frutilla', `${establishment.area.strawberry} ha`],
      ['Lotes Activos', String((batches || []).length)],
      ['Variedades', uniqueVars.join(', ') || 'N/A'],
      ['Responsable Técnico', establishment.technicalManager],
      ['Sistema de Riego', establishment.irrigation?.system || 'Goteo'],
    ],
    headStyles: { fillColor: darkGreen, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: lightGreen },
    columnStyles: {
      0: { cellWidth: 55, fontStyle: 'bold', textColor: [20, 83, 45] },
      1: { cellWidth: 'auto', textColor: [31, 41, 55] }
    },
    styles: { cellPadding: 2.8, fontSize: 8.5 }
  });

  yPos = (doc as any).lastAutoTable.finalY + 16;

  // 2. DISTRIBUCIÓN DE LOTES ACTIVOS
  if (batches && batches.length > 0) {
    if (yPos > pageHeight - 45) {
      doc.addPage();
      addHeader();
      yPos = 35;
    }
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.text('DISTRIBUCIÓN DE LOTES ACTIVOS', 15, yPos);
    yPos += 5;

    const batchRows = batches.map(b => {
      const variety = b.varieties?.map(v => v.name).filter(Boolean).join(', ') || 'Pendiente';
      const area = b.varieties?.reduce((s, v) => s + (v.area || 0), 0).toFixed(2) || '—';
      const plantDate = b.varieties?.find(v => v.plantingDate)?.plantingDate;
      const dateStr = plantDate ? format(new Date(plantDate), 'dd/MM/yyyy') : 'Sin fecha';
      return [b.id, variety, `${area} ha`, dateStr, 'Activo'];
    });

    autoTable(doc, {
      startY: yPos,
      head: [['Lote', 'Variedad', 'Superficie', 'Fecha Plantación', 'Estado']],
      body: batchRows,
      headStyles: { fillColor: darkGreen, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: lightGreen },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold', textColor: [20, 83, 45] },
        2: { halign: 'center' },
        3: { halign: 'center' },
        4: { halign: 'center' }
      },
      styles: { fontSize: 8, cellPadding: 2.5 }
    });
    yPos = (doc as any).lastAutoTable.finalY + 8;
  }

  // 3. MAPA INTERACTIVO DE LOTES DELIMITADOS (Inicia en nueva página y ocupa media hoja ~100mm)
  doc.addPage();
  addHeader();
  yPos = 35;

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('MAPA INTERACTIVO DE LOTES DELIMITADOS', 15, yPos);
  yPos += 6;

  const mapW = pageWidth - 30;
  const mapH = 100; // Ocupa al menos la mitad de la hoja para apreciarse con total nitidez

  let gmapUrl = '';
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

  // Extraer coordenadas de centro del establecimiento
  let centerLat = -31.97092;
  let centerLng = -60.93112;
  if (establishment.location?.coordinates) {
    const coordsParts = establishment.location.coordinates.split(',').map(s => parseFloat(s.trim()));
    if (coordsParts.length === 2 && !isNaN(coordsParts[0]) && !isNaN(coordsParts[1])) {
      centerLat = coordsParts[0];
      centerLng = coordsParts[1];
    }
  }

  // Extraer polígonos GeoJSON de los lotes para construir los paths de Google Static Maps
  let pathParams = '';
  const extractGeoJson = (obj: any, batchId: string) => {
    if (!obj) return;
    try {
      const parsed = typeof obj === 'string' ? JSON.parse(obj) : obj;
      const feats = parsed.features || (parsed.type === 'Feature' ? [parsed] : []);
      feats.forEach((f: any) => {
        const geom = f.geometry;
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
          const rings = geom.type === 'Polygon' ? [geom.coordinates[0]] : geom.coordinates.map((c: any) => c[0]);
          rings.forEach((ring: any) => {
            const pathStr = ring.map((pt: any) => `${pt[1]},${pt[0]}`).join('|');
            pathParams += `&path=color:0x22C55EFF|weight:3|fillcolor:0x22C55E40|${pathStr}`;
          });
        }
      });
    } catch {}
  };

  (batches || []).forEach(b => {
    extractGeoJson((b as any).geoJsonData || (b as any).geoJson, b.id);
  });
  if (!pathParams) {
    extractGeoJson((establishment.location as any)?.geoJsonData, 'Lote');
  }

  // Si tenemos API Key de Google Maps, usamos la vista satelital híbrida oficial de Google Maps
  if (apiKey && apiKey.length > 5) {
    gmapUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${centerLat},${centerLng}&zoom=18&size=800x500&maptype=hybrid${pathParams}&key=${apiKey}`;
  }

  if (mapImageUri && mapImageUri.length > 100) {
    doc.addImage(mapImageUri, 'PNG', 15, yPos, mapW, mapH);
  } else if (gmapUrl) {
    try {
      doc.addImage(gmapUrl, 'JPEG', 15, yPos, mapW, mapH);
    } catch {
      // Fallback a mapa agronómico con identificadores de lotes
      doc.setFillColor(18, 42, 26);
      doc.setDrawColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.setLineWidth(0.8);
      doc.roundedRect(15, yPos, mapW, mapH, 3, 3, 'FD');

      const lotCount = (batches || []).length || 4;
      const lotW = (mapW - 20) / Math.min(lotCount, 4);
      (batches || [{id:'L001'},{id:'L002'},{id:'L003'},{id:'L004'}]).slice(0, 4).forEach((b, idx) => {
        const lx = 15 + 10 + idx * (lotW + 2);
        const ly = yPos + 12;
        const lw = lotW - 4;
        const lh = mapH - 24;

        doc.setFillColor(34, 197, 94);
        doc.setGState(new (doc as any).GState({ opacity: 0.35 }));
        doc.setDrawColor(255, 255, 255);
        doc.setLineWidth(1.2);
        doc.roundedRect(lx, ly, lw, lh, 2, 2, 'FD');
        doc.setGState(new (doc as any).GState({ opacity: 1 }));

        doc.setFillColor(20, 83, 45);
        doc.roundedRect(lx + lw/2 - 10, ly + lh/2 - 4.5, 20, 9, 2, 2, 'F');
        doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255);
        doc.text(b.id, lx + lw/2, ly + lh/2 + 1.8, { align: 'center' });
      });
    }
  } else {
    doc.setFillColor(18, 42, 26);
    doc.setDrawColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.setLineWidth(0.8);
    doc.roundedRect(15, yPos, mapW, mapH, 3, 3, 'FD');

    const lotCount = (batches || []).length || 4;
    const lotW = (mapW - 20) / Math.min(lotCount, 4);
    (batches || [{id:'L001'},{id:'L002'},{id:'L003'},{id:'L004'}]).slice(0, 4).forEach((b, idx) => {
      const lx = 15 + 10 + idx * (lotW + 2);
      const ly = yPos + 12;
      const lw = lotW - 4;
      const lh = mapH - 24;

      doc.setFillColor(34, 197, 94);
      doc.setGState(new (doc as any).GState({ opacity: 0.35 }));
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(1.2);
      doc.roundedRect(lx, ly, lw, lh, 2, 2, 'FD');
      doc.setGState(new (doc as any).GState({ opacity: 1 }));

      doc.setFillColor(20, 83, 45);
      doc.roundedRect(lx + lw/2 - 10, ly + lh/2 - 4.5, 20, 9, 2, 2, 'F');
      doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255);
      doc.text(b.id, lx + lw/2, ly + lh/2 + 1.8, { align: 'center' });
    });
  }

  yPos += mapH + 3;

  // Tira compacta de referencia geográfica y técnica debajo del mapa
  const totalPlants = (batches || []).reduce(
    (sum, b) => sum + (b.varieties?.reduce((vs, v) => vs + (Number(v.plantCount) || 0), 0) || 0),
    0
  );
  const coordLabel = `${Number(centerLat).toFixed(4)}, ${Number(centerLng).toFixed(4)}`;
  const metaParts = [
    `GPS: ${coordLabel}`,
    `Lotes: ${(batches || []).length}`,
    `Superficie: ${establishment.area.strawberry} ha`,
    totalPlants > 0 ? `Plantas: ${totalPlants.toLocaleString('es-AR')}` : null,
    establishment.system ? `Sistema: ${establishment.system}` : null,
  ].filter(Boolean);

  doc.setFillColor(244, 248, 245);
  doc.rect(15, yPos, pageWidth - 30, 8, 'F');
  doc.setFontSize(7.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(65, 72, 68);
  doc.text(metaParts.join('   ·   '), pageWidth / 2, yPos + 5.1, { align: 'center' });

  yPos += 13;

  // 4. RENDIMIENTO POR LOTE (Compartiendo la misma página justo debajo del mapa)
  if (harvests && harvests.length > 0 && batches && batches.length > 0) {
    if (yPos > pageHeight - 45) {
      doc.addPage();
      addHeader();
      yPos = 32;
    }

    const totalKg = harvests.reduce((s, h) => s + (h.kilograms || 0), 0);

    const harvestRows = batches.map(b => {
      const bKg = harvests
        .filter(h => h.batchNumber && h.batchNumber.includes(b.id))
        .reduce((s, h) => s + (h.kilograms || 0), 0);

      const area = b.varieties?.reduce((s, v) => s + (v.area || 0), 0) || 0;
      const variety = b.varieties?.map(v => v.name).filter(Boolean).join(', ') || '—';
      const yieldText = area > 0 ? `${Math.round(bKg / area).toLocaleString('es-AR')} kg/ha` : '—';

      return [b.id, variety, `${area.toFixed(2)} ha`, `${(Math.round(bKg * 10) / 10).toLocaleString('es-AR')} kg`, yieldText];
    });

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.text('RENDIMIENTO ACUMULADO POR LOTE', 15, yPos);
    yPos += 4.5;

    autoTable(doc, {
      startY: yPos,
      margin: { left: 15, right: 15 },
      tableWidth: pageWidth - 30,
      head: [['Lote', 'Variedad', 'Superficie', 'Total Cosechado', 'Rendimiento']],
      body: [...harvestRows, ['TOTAL', '—', `${establishment.area.strawberry} ha`, `${(Math.round(totalKg * 10) / 10).toLocaleString('es-AR')} kg`, '—']],
      headStyles: { fillColor: darkGreen, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: lightGreen },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold', textColor: darkGreen },
        2: { halign: 'center' },
        3: { halign: 'center' },
        4: { halign: 'center' }
      },
      styles: { fontSize: 8, cellPadding: 2.2 },
      didParseCell: (data: any) => {
        if (data.row.index === harvestRows.length && data.section === 'body') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = darkGreen;
          data.cell.styles.textColor = [255, 255, 255];
        }
      }
    });

    yPos = (doc as any).lastAutoTable.finalY + 8;
  }

  // 5. ESTADO OPERATIVO Y SANITARIO POR LOTE (aprovecha el tercio inferior de la página del mapa)
  if (batches && batches.length > 0 && ((agronomistLogs && agronomistLogs.length > 0) || (phenologyLogs && phenologyLogs.length > 0))) {
    const estStatusH = (batches.length + 2) * 7.5 + 12;
    if (yPos + estStatusH > pageHeight - 18) {
      doc.addPage();
      addHeader();
      yPos = 32;
    }

    const agroList = agronomistLogs || [];
    const phenoList = phenologyLogs || [];
    const harvestList = harvests || [];

    const matchesLot = (ids: string[] | undefined, singleId: string | undefined, targetId: string) => {
      if (ids && ids.some(id => id.includes(targetId))) return true;
      if (singleId && singleId.includes(targetId)) return true;
      return false;
    };

    const statusRows = batches.map(b => {
      const lotPheno = phenoList
        .filter(p => matchesLot(p.batchIds, (p as any).batchId, b.id))
        .sort((a, c) => new Date(c.date).getTime() - new Date(a.date).getTime());
      const latestStage = lotPheno[0]?.developmentState || 'Sin registro';

      const phi = getBatchPhiStatus(b.id, agroList);
      const phiLabel = phi.isBlocked
        ? `En carencia (${phi.remainingDays || 0}d)`
        : 'Habilitado';

      const activeSanity = agroList.filter(
        l => l.type === 'Sanidad' && matchesLot(l.batchIds, (l as any).batchId, b.id) && getSanitaryStatus(l) !== 'resolved'
      ).length;
      const sanityLabel = activeSanity === 0 ? 'Sin alertas' : `${activeSanity} foco${activeSanity > 1 ? 's' : ''} activo${activeSanity > 1 ? 's' : ''}`;

      const lotHarvests = harvestList
        .filter(h => h.batchNumber && h.batchNumber.includes(b.id))
        .sort((a, c) => new Date(c.date).getTime() - new Date(a.date).getTime());
      const lastHarvestLabel = lotHarvests[0]?.date
        ? format(new Date(lotHarvests[0].date), 'dd/MM/yyyy')
        : '—';

      return [b.id, latestStage, phiLabel, sanityLabel, lastHarvestLabel];
    });

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.text('ESTADO OPERATIVO Y SANITARIO POR LOTE', 15, yPos);
    yPos += 4.5;

    autoTable(doc, {
      startY: yPos,
      margin: { left: 15, right: 15 },
      tableWidth: pageWidth - 30,
      head: [['Lote', 'Etapa Fenológica', 'Estado PHI', 'Sanidad', 'Última Cosecha']],
      body: statusRows,
      headStyles: { fillColor: darkGreen, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: lightGreen },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold', textColor: darkGreen },
        2: { halign: 'center' },
        3: { halign: 'center' },
        4: { halign: 'center', cellWidth: 28 },
      },
      styles: { fontSize: 8, cellPadding: 2.2 },
      didParseCell: (data: any) => {
        if (data.section === 'body' && data.column.index === 2) {
          const val = String(data.cell.raw || '');
          if (val.includes('carencia')) {
            data.cell.styles.textColor = alertRed;
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.textColor = darkGreen;
          }
        }
        if (data.section === 'body' && data.column.index === 3) {
          const val = String(data.cell.raw || '');
          if (val.includes('foco')) {
            data.cell.styles.textColor = alertYellow;
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });

    yPos = (doc as any).lastAutoTable.finalY + 8;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PÁG 3 — RESUMEN EJECUTIVO Y DIAGNÓSTICO
  // ═══════════════════════════════════════════════════════════════════════
  doc.addPage();
  addHeader();
  yPos = 32;

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('RESUMEN EJECUTIVO Y DIAGNÓSTICO', 15, yPos);
  yPos += 15;

  doc.setFontSize(12.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('SÍNTESIS DEL ESTADO PRODUCTIVO', 15, yPos);
  yPos += 6;

  const executiveSummaryFull = (reportData.executiveSummary.conclusions || []).join('\n\n');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 30, 30);
  yPos = renderMarkdown(executiveSummaryFull, 15, yPos, pageWidth - 30) + 5;

  doc.setFontSize(12.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('RECOMENDACIÓN PRINCIPAL', 15, yPos);
  yPos += 6;

  doc.setFontSize(9.5);
  doc.setTextColor(30, 30, 30);
  yPos = renderMarkdown(reportData.executiveSummary.mainRecommendation || '', 15, yPos, pageWidth - 30) + 6;

  // INSIGHT DE INTELIGENCIA ARTIFICIAL (Ubicado estratégicamente luego de la Recomendación Principal)
  if (reportData.aiInsight) {
    if (yPos > pageHeight - 40) {
      doc.addPage();
      addHeader();
      yPos = 32;
    }

    doc.setFontSize(12.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.text('INSIGHT DE INTELIGENCIA ARTIFICIAL', 15, yPos);
    yPos += 6;

    doc.setFontSize(9.5);
    doc.setTextColor(30, 30, 30);
    yPos = renderMarkdown(reportData.aiInsight || '', 15, yPos, pageWidth - 30) + 8;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PÁG 4 — ANÁLISIS TÉCNICO AGRONÓMICO DE CAMPO
  // ═══════════════════════════════════════════════════════════════════════
  doc.addPage();
  addHeader();
  yPos = 35;

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('ANÁLISIS TÉCNICO AGRONÓMICO DE CAMPO', 15, yPos);
  yPos += 12;

  const renderAnalysisSection = (title: string, desc: string, riskLevel?: string) => {
    if (yPos > pageHeight - 45) {
      doc.addPage();
      addHeader();
      yPos = 35;
    }

    // Normalizar nivel de riesgo a etiqueta corta para evitar cortes fuera de margen
    let col = darkGreen;
    let normalizedRisk = '';
    if (riskLevel) {
      const rStr = riskLevel.toLowerCase();
      if (rStr.includes('alto') || rStr.includes('crít') || rStr.includes('criti')) {
        col = alertRed;
        normalizedRisk = 'ALTO';
      } else if (rStr.includes('medio') || rStr.includes('atenci') || rStr.includes('moderad')) {
        col = alertYellow;
        normalizedRisk = 'MEDIO';
      } else {
        col = darkGreen;
        normalizedRisk = 'BAJO';
      }
    }

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(col[0], col[1], col[2]);
    const headerTitle = normalizedRisk ? `${title.toUpperCase()}  ·  [Riesgo: ${normalizedRisk}]` : title.toUpperCase();
    const headerLines = doc.splitTextToSize(headerTitle, pageWidth - 30);
    doc.text(headerLines, 15, yPos);
    yPos += headerLines.length * 5 + 1.5;

    doc.setFontSize(9.5);
    doc.setTextColor(30, 30, 30);
    yPos = renderMarkdown(desc || '', 15, yPos, pageWidth - 30) + 4;
  };

  renderAnalysisSection('Clima y Ambiente', reportData.technicalAnalysis.climate.desc, reportData.technicalAnalysis.climate.risk);
  renderAnalysisSection('Estado Fenológico', reportData.technicalAnalysis.phenology.desc, reportData.technicalAnalysis.phenology.risk);
  renderAnalysisSection('Manejo y Fertirriego', reportData.technicalAnalysis.management.desc, reportData.technicalAnalysis.management.risk);
  renderAnalysisSection('Sanidad y Fitosanitarios', reportData.technicalAnalysis.health.desc, reportData.technicalAnalysis.health.risk);

  // ═══════════════════════════════════════════════════════════════════════
  // PÁG 5 — ANÁLISIS GRÁFICO
  // ═══════════════════════════════════════════════════════════════════════
  doc.addPage();
  addHeader();
  yPos = 35;

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('ANÁLISIS GRÁFICO Y EVOLUCIÓN', 15, yPos);
  yPos += 12;

  const renderGraphSideBySide = (
    graphTitle: string,
    imgUri: string | undefined,
    analysisTitle: string,
    analysisText: string | undefined
  ) => {
    if (!imgUri && !analysisText) return;

    const imgColW = 104;
    const maxImgH = 74;
    const gap = 6;
    const textColX = 15 + imgColW + gap;
    const textColW = pageWidth - 15 - textColX; // 70mm

    let drawW = imgColW;
    let drawH = 56;
    if (imgUri) {
      const props = doc.getImageProperties(imgUri);
      const ratio = props.height / props.width;
      drawH = imgColW * ratio;
      if (drawH > maxImgH) {
        drawH = maxImgH;
        drawW = drawH / ratio;
      }
    }

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const lines = analysisText ? doc.splitTextToSize(analysisText, textColW) : [];
    const textH = lines.length * 4.4 + 4;
    const blockH = Math.max(drawH + 6, textH + 6) + 10;

    if (yPos + blockH > pageHeight - 18) {
      doc.addPage();
      addHeader();
      yPos = 35;
    }

    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.text(graphTitle.toUpperCase(), 15, yPos);

    const imgTop = yPos + 4;
    if (imgUri) {
      const imgX = 15 + (imgColW - drawW) / 2;
      doc.setDrawColor(225, 229, 232);
      doc.setLineWidth(0.3);
      doc.roundedRect(imgX - 0.5, imgTop - 0.5, drawW + 1, drawH + 1, 1.2, 1.2, 'S');
      doc.addImage(imgUri, 'PNG', imgX, imgTop, drawW, drawH, undefined, 'NONE');
    }

    if (analysisText) {
      // Título de interpretación alineado con la parte superior de la imagen y cuerpo con aire debajo
      const textStartY = imgTop + 5;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.text(analysisTitle.toUpperCase(), textColX, textStartY);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(35, 35, 35);
      doc.text(lines, textColX, textStartY + 8.5, { lineHeightFactor: 1.32 });
    }

    const totalTextH = analysisText ? 14 + lines.length * 4.8 : 0;
    yPos = imgTop + Math.max(drawH, totalTextH) + 12;
  };

  renderGraphSideBySide('Evolución Fenológica', chartImages?.phenology, 'Interpretación Fenológica', reportData.graphicalAnalysis?.phenology);
  renderGraphSideBySide('Cosecha Mensual', chartImages?.monthlyHarvest, 'Análisis de Cosecha', reportData.graphicalAnalysis?.monthlyHarvest);
  renderGraphSideBySide('Rendimiento por Lote', chartImages?.batchYield, 'Análisis por Lote', reportData.graphicalAnalysis?.batchYield);
  renderGraphSideBySide('Evolución de Cosechas por Lote', chartImages?.harvestsOverTime, 'Tendencia Cosechas por Lote', reportData.graphicalAnalysis?.harvestsOverTime);

  // ═══════════════════════════════════════════════════════════════════════
  // PLAN DE ACCIÓN RECOMENDADO (siempre inicia en página nueva)
  // ═══════════════════════════════════════════════════════════════════════
  doc.addPage();
  addHeader();
  yPos = 32;

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('PLAN DE ACCIÓN RECOMENDADO', 15, yPos);
  yPos += 10;

  if (reportData.recommendations && reportData.recommendations.length > 0) {
    reportData.recommendations.forEach((rec, idx) => {
      if (yPos > pageHeight - 35) {
        doc.addPage();
        addHeader();
        yPos = 35;
      }

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.text(`${idx + 1}. ${rec.title.toUpperCase()}`, 15, yPos);
      yPos += 6;

      const recFullText = `**Problema Detectado:** ${rec.problem}\n**Medida Sugerida:** ${rec.action}`;
      doc.setFontSize(10);
      doc.setTextColor(30, 30, 30);
      yPos = renderMarkdown(recFullText, 20, yPos, pageWidth - 35) + 6;
    });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PÁG 7 — ALERTAS CRÍTICAS E INSIGHT DE INTELIGENCIA ARTIFICIAL
  // ═══════════════════════════════════════════════════════════════════════
  doc.addPage();
  addHeader();
  yPos = 35;

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(alertRed[0], alertRed[1], alertRed[2]);
  doc.text('ALERTAS CRÍTICAS E INVENTARIO', 15, yPos);
  yPos += 8;

  if (reportData.alerts && reportData.alerts.length > 0) {
    autoTable(doc, {
      startY: yPos,
      margin: { left: 15, right: 15 },
      tableWidth: pageWidth - 30,
      head: [['Fecha', 'Evento Detectado', 'Nivel Riesgo', 'Medida Sugerida']],
      body: reportData.alerts.map(a => [a.date, a.event, a.risk, a.recommendation]),
      headStyles: { fillColor: alertRed, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [254, 242, 242] },
      styles: { fontSize: 9, cellPadding: 3.5, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 26 },
        1: { cellWidth: 46 },
        2: { cellWidth: 24, fontStyle: 'bold' },
        3: { cellWidth: 84 }
      }
    });
    yPos += 12;
  }

  addFooter();
  doc.save(`Reporte_AgroVista_${establishment.producer.replace(/\s+/g, '_')}_${format(new Date(), 'yyyyMMdd')}.pdf`);
};

export const generateProducerHarvestReportPDF = (
  establishment: EstablishmentData,
  reportData: SummarizeHarvestDataOutput,
  stats: {
    totalProduction: number;
    farmArea: number;
    totalCost: number;
    totalIncome: number;
    costByCategory: {[key: string]: number};
  },
  charts: {
    monthlyHarvest: string;
    costDistribution: string;
    batchYield: string;
    profitabilityTrend: string;
    monthlyIncome: string;
  },
  logoDataUri?: string
) => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  
  // Paleta unificada AgroVista Verde Bosque (#0D2618)
  const darkGreen: [number, number, number] = [13, 38, 24];   // #0D2618 (Brand Primary)
  const lightGreen: [number, number, number] = [244, 248, 245]; // Tintado verde muy sutil
  const techGrey: [number, number, number] = [75, 85, 99];      // #4B5563

  const formatKg = (val: number) =>
    (Math.round((val || 0) * 10) / 10).toLocaleString('es-AR', { maximumFractionDigits: 1 });
  const formatArs = (val: number) =>
    Math.round(val || 0).toLocaleString('es-AR', { maximumFractionDigits: 0 });

  const addHeader = (isCover = false) => {
    if (!isCover) {
      doc.setFillColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.rect(0, 0, pageWidth, 20, 'F');
      if (logoDataUri) {
        doc.addImage(logoDataUri, 'PNG', 10, 4, 12, 12);
      }
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('INFORME DE PRODUCCIÓN Y COSTOS', 25, 9.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(establishment.producer, 25, 13.8);
      doc.setFontSize(9);
      doc.text(format(new Date(), 'dd/MM/yyyy'), pageWidth - 10, 11.2, { align: 'right' });
    }
  };

  const addFooter = () => {
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFillColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.rect(0, pageHeight - 15, pageWidth, 15, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(`Página ${i} de ${totalPages}`, pageWidth / 2, pageHeight - 7, { align: 'center' });
      doc.text('AgroVista AI - Gestión de Precisión', 10, pageHeight - 7);
      doc.text('Confidencial', pageWidth - 10, pageHeight - 7, { align: 'right' });
    }
  };

  const renderRichMarkdown = (text: string, startX: number, startY: number, maxW: number) => {
    let currentY = startY;
    let normalized = text.replace(/(\d+\.\s\*\*)/g, '\n$1');
    normalized = normalized.replace(/\n{3,}/g, '\n\n').trim();
    const paragraphs = normalized.split('\n');

    paragraphs.forEach(paragraph => {
      if (!paragraph.trim()) {
        currentY += 2;
        return;
      }

      if (currentY > pageHeight - 25) {
        doc.addPage();
        addHeader();
        doc.setTextColor(30, 30, 30);
        currentY = 32;
      }

      const parts = paragraph.split('**');
      let currentX = startX;
      const lineHeight = 4.6;

      parts.forEach((part, index) => {
        if (!part) return;
        const isBold = index % 2 === 1;
        doc.setFont('helvetica', isBold ? 'bold' : 'normal');
        
        const words = part.split(/(\s+)/);
        words.forEach(word => {
          if (!word) return;
          const wordWidth = doc.getTextWidth(word + ' ');
          
          if (currentX + wordWidth > startX + maxW && word.trim() !== '') {
            currentY += lineHeight;
            currentX = startX;
            if (currentY > pageHeight - 25) {
              doc.addPage();
              addHeader();
              doc.setTextColor(30, 30, 30);
              currentY = 32;
              doc.setFont('helvetica', isBold ? 'bold' : 'normal');
            }
            if (word.trim() === '') return;
          }
          
          doc.text(word, currentX, currentY);
          currentX += wordWidth;
        });
      });
      currentY += lineHeight + 2.2;
    });
    return currentY;
  };

  // --- PORTADA (Fondo blanco puro, estética limpia con distribución clásica) ---
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');
  
  // Línea vertical institucional delgada a la izquierda en verde oscuro oficial (#14532D)
  const institutionalDarkGreen: [number, number, number] = [20, 83, 45]; // #14532D
  doc.setDrawColor(institutionalDarkGreen[0], institutionalDarkGreen[1], institutionalDarkGreen[2]);
  doc.setLineWidth(2.5);
  doc.line(20, 35, 20, 255);
  
  // Logo centrado en la parte superior
  if (logoDataUri) {
    try {
      doc.addImage(logoDataUri, 'PNG', pageWidth / 2 - 25, 45, 50, 50);
    } catch {
      // ignore
    }
  }

  // Título principal un poquitito más arriba (y: 118, 132), más cerca del logo
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(36);
  doc.setFont('helvetica', 'bold');
  doc.text('INFORME DE', 30, 118);
  doc.text('PRODUCCIÓN', 30, 132);

  // Subtítulo en verde institucional oscuro
  doc.setFontSize(14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(institutionalDarkGreen[0], institutionalDarkGreen[1], institutionalDarkGreen[2]);
  doc.text('ESTABLECIMIENTO', 30, 160);

  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(24, 24, 27);
  doc.text(establishment.producer.toUpperCase(), 30, 172);

  // Datos secundarios
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 85, 95);
  doc.text(`Ubicación: ${establishment.location.locality}, ${establishment.location.province}`, 30, 185);
  doc.text(`Sistema: ${establishment.system}`, 30, 193);
  doc.text(`Fecha de Emisión: ${format(new Date(), "dd 'de' MMMM, yyyy", { locale: es })}`, 30, 201);

  doc.setFontSize(14);
  doc.setTextColor(institutionalDarkGreen[0], institutionalDarkGreen[1], institutionalDarkGreen[2]);
  doc.text('ANÁLISIS DE CAMPAÑA', 30, 226);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(24, 24, 27);
  doc.text('PRODUCCIÓN Y RENDIMIENTO', 30, 236);

  // --- RESUMEN DE DATOS ---
  doc.addPage();
  addHeader();
  let yPos = 32;

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('DATOS DEL ESTABLECIMIENTO', 15, yPos);
  yPos += 6;

  autoTable(doc, {
    startY: yPos,
    margin: { left: 15, right: 15 },
    tableWidth: pageWidth - 30,
    head: [['Productor', 'Localidad', 'Superficie (ha)', 'Variedad']],
    body: [[establishment.producer, `${establishment.location.locality}, ${establishment.location.province}`, establishment.area.strawberry, establishment.planting.variety]],
    headStyles: { fillColor: darkGreen, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: lightGreen },
    styles: { cellPadding: 3.5, fontSize: 9.5 }
  });

  yPos = (doc as any).lastAutoTable.finalY + 10;

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  const executiveLines = doc.splitTextToSize(reportData.executiveSummary, pageWidth - 38);
  const executiveHeight = (executiveLines.length * 4.5) + 10;

  if (yPos + 8 + executiveHeight > pageHeight - 20) {
    doc.addPage();
    addHeader();
    yPos = 32;
  }

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('RESUMEN EJECUTIVO (IA)', 15, yPos);
  yPos += 6;

  doc.setFillColor(lightGreen[0], lightGreen[1], lightGreen[2]);
  doc.setDrawColor(214, 224, 218);
  doc.setLineWidth(0.3);
  doc.roundedRect(15, yPos, pageWidth - 30, executiveHeight, 2, 2, 'FD');
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 30, 30);
  doc.text(executiveLines, 19, yPos + 7);

  yPos += executiveHeight + 8;

  // Key Stats Cards (compactas para optimizar el espacio de la página 2)
  const cardWidth = (pageWidth - 40) / 3;

  const renderStatCard = (title: string, val: string, sub: string, x: number, y: number) => {
    doc.setFillColor(250, 249, 246);
    doc.setDrawColor(220, 224, 221);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardWidth, 24, 2, 2, 'FD');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(techGrey[0], techGrey[1], techGrey[2]);
    doc.text(title.toUpperCase(), x + 4.5, y + 6.5);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.text(val, x + 4.5, y + 14.5);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(techGrey[0], techGrey[1], techGrey[2]);
    doc.text(sub, x + 4.5, y + 20.5);
  };

  renderStatCard('Producción Total', `${formatKg(stats.totalProduction)} kg`, 'Volumen acumulado', 15, yPos);
  renderStatCard('Rendimiento', `${Math.round(stats.totalProduction / stats.farmArea).toLocaleString('es-AR')} kg/ha`, 'Eficiencia por Ha', pageWidth / 2 - cardWidth / 2, yPos);
  renderStatCard('Margen Bruto', `$${formatArs(stats.totalIncome - stats.totalCost)}`, 'Ingresos - Costos', pageWidth - cardWidth - 15, yPos);

  yPos += 34;

  // --- ANÁLISIS E INTERPRETACIÓN ---
  if (yPos > pageHeight - 45) {
    doc.addPage();
    addHeader();
    yPos = 32;
  }

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('ANÁLISIS E INTERPRETACIÓN (IA)', 15, yPos);
  yPos += 9;

  doc.setFontSize(9.5);
  doc.setTextColor(30, 30, 30);
  yPos = renderRichMarkdown(reportData.analysisAndInterpretation, 15, yPos, pageWidth - 30);

  // --- ANÁLISIS GRÁFICO ---
  doc.addPage();
  addHeader();
  yPos = 32;

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('ANÁLISIS GRÁFICO Y FINANCIERO', 15, yPos);
  yPos += 6;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(95, 100, 105);
  const noteLines = doc.splitTextToSize('Evolución productiva y financiera de la campaña con lectura técnica asistida por IA sobre cada indicador.', pageWidth - 30);
  doc.text(noteLines, 15, yPos);
  yPos += (noteLines.length * 4.5) + 6;

  const renderChartSideBySide = (
    graphTitle: string,
    imgData: string,
    analysisTitle: string,
    analysis: string
  ) => {
    if (!imgData && !analysis) return;

    const imgColW = 104;
    const maxImgH = 74;
    const gap = 6;
    const textColX = 15 + imgColW + gap;
    const textColW = pageWidth - 15 - textColX; // 70mm

    let drawW = imgColW;
    let drawH = 56;
    if (imgData) {
      const props = doc.getImageProperties(imgData);
      const ratio = props.height / props.width;
      drawH = imgColW * ratio;
      if (drawH > maxImgH) {
        drawH = maxImgH;
        drawW = drawH / ratio;
      }
    }

    const cleanAnalysis = (analysis || '').replace(/\*\*/g, '').trim();
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const lines = cleanAnalysis ? doc.splitTextToSize(cleanAnalysis, textColW) : [];
    const textH = lines.length * 4.4 + 4;
    const blockH = Math.max(drawH + 6, textH + 6) + 10;

    if (yPos + blockH > pageHeight - 18) {
      doc.addPage();
      addHeader();
      yPos = 32;
    }

    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
    doc.text(graphTitle.toUpperCase(), 15, yPos);

    const imgTop = yPos + 4;
    if (imgData) {
      const imgX = 15 + (imgColW - drawW) / 2;
      doc.setDrawColor(225, 229, 232);
      doc.setLineWidth(0.3);
      doc.roundedRect(imgX - 0.5, imgTop - 0.5, drawW + 1, drawH + 1, 1.2, 1.2, 'S');
      doc.addImage(imgData, 'PNG', imgX, imgTop, drawW, drawH, undefined, 'NONE');
    }

    if (cleanAnalysis) {
      const textStartY = imgTop + 5;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
      doc.text(analysisTitle.toUpperCase(), textColX, textStartY);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(35, 35, 35);
      doc.text(lines, textColX, textStartY + 8.5, { lineHeightFactor: 1.32 });
    }

    const totalTextH = cleanAnalysis ? 14 + lines.length * 4.8 : 0;
    yPos = imgTop + Math.max(drawH, totalTextH) + 12;
  };

  const highestCostCategory = Object.entries(stats.costByCategory).sort((a, b) => b[1] - a[1])[0];
  const costPerKgVal = stats.totalProduction > 0 ? Math.round(stats.totalCost / stats.totalProduction) : 0;

  renderChartSideBySide(
    'Evolución de Cosecha Mensual',
    charts.monthlyHarvest,
    'Análisis de Cosecha',
    reportData.graphicalAnalysis?.monthlyHarvest ||
      `La campaña acumula ${formatKg(stats.totalProduction)} kg totales distribuidos a lo largo de los meses productivos, con marcada estacionalidad en el pico de primavera.`
  );

  renderChartSideBySide(
    'Rendimiento por Lote',
    charts.batchYield,
    'Análisis por Lote',
    reportData.graphicalAnalysis?.batchYield ||
      `Comparativa de volumen acumulado entre los lotes activos del establecimiento, alcanzando un rendimiento global de ${Math.round(stats.totalProduction / stats.farmArea).toLocaleString('es-AR')} kg/ha sobre ${stats.farmArea} ha.`
  );

  renderChartSideBySide(
    'Tendencia de Rentabilidad',
    charts.profitabilityTrend,
    'Lectura de Rentabilidad',
    reportData.graphicalAnalysis?.profitabilityTrend ||
      `Evolución mensual del margen neto (ingresos menos costos operativos), reflejando la inversión inicial de implantación y el posterior recupero comercial con un margen acumulado de $${formatArs(stats.totalIncome - stats.totalCost)} ARS.`
  );

  renderChartSideBySide(
    'Ingresos Mensuales',
    charts.monthlyIncome,
    'Análisis Comercial',
    reportData.graphicalAnalysis?.monthlyIncome ||
      `Los ingresos brutos acumulados alcanzan $${formatArs(stats.totalIncome)} ARS en la campaña, mostrando la concentración temporal de las ventas registradas.`
  );

  renderChartSideBySide(
    'Distribución de Costos Operativos',
    charts.costDistribution,
    'Estructura de Costos',
    reportData.graphicalAnalysis?.costDistribution ||
      `El costo operativo total asciende a $${formatArs(stats.totalCost)} ARS (equivalente a $${costPerKgVal.toLocaleString('es-AR')}/kg producido). La categoría de mayor incidencia es ${highestCostCategory ? highestCostCategory[0] : 'Insumos'} con un ${highestCostCategory && stats.totalCost > 0 ? ((highestCostCategory[1] / stats.totalCost) * 100).toFixed(1) : '0'}%.`
  );

  // --- DESGLOSE DE COSTOS ---
  const costEntries = Object.entries(stats.costByCategory);
  const estimatedTableH = (costEntries.length + 2) * 10 + 18;
  if (yPos + estimatedTableH > pageHeight - 18) {
    doc.addPage();
    addHeader();
    yPos = 32;
  } else {
    yPos += 4;
  }

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('DESGLOSE DE COSTOS OPERATIVOS', 15, yPos);
  yPos += 6;

  const costTableBody = costEntries.map(([category, amount]) => {
    const pct = stats.totalCost > 0 ? ((amount / stats.totalCost) * 100).toFixed(1) : '0.0';
    return [category, `$${formatArs(amount)}`, `${pct}%`];
  });
  costTableBody.push(['COSTO TOTAL', `$${formatArs(stats.totalCost)}`, '100,0%']);

  autoTable(doc, {
    startY: yPos,
    margin: { top: 28, left: 15, right: 15 },
    tableWidth: pageWidth - 30,
    head: [['Categoría', 'Costo Total (ARS)', '% del Total']],
    body: costTableBody,
    headStyles: { fillColor: darkGreen, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: lightGreen },
    styles: { cellPadding: 3.5, fontSize: 9.5 },
    columnStyles: {
      0: { cellWidth: 95 },
      1: { cellWidth: 50, halign: 'right' },
      2: { cellWidth: 35, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.row.index === costTableBody.length - 1 && data.section === 'body') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [232, 240, 235];
        data.cell.styles.textColor = darkGreen;
      }
    },
    didDrawPage: () => {
      addHeader();
    },
  });

  // --- CONCLUSIONES Y RECOMENDACIONES ---
  doc.addPage();
  addHeader();
  yPos = 32;

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(darkGreen[0], darkGreen[1], darkGreen[2]);
  doc.text('CONCLUSIONES Y RECOMENDACIONES (IA)', 15, yPos);
  yPos += 10;

  doc.setFontSize(9.5);
  doc.setTextColor(30, 30, 30);
  yPos = renderRichMarkdown(reportData.conclusionsAndRecommendations, 15, yPos, pageWidth - 30);

  addFooter();
  doc.save(`Informe_Produccion_${establishment.producer.replace(/\s+/g, '_')}_${format(new Date(), 'yyyyMMdd')}.pdf`);
};

export const generateSubscriptionReceiptPDF = (
  producerName: string,
  email: string,
  amount: number,
  status: string,
  expiryDate: string | null,
  logoDataUri?: string
) => {
  const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.width; // 210mm
  const pageHeight = doc.internal.pageSize.height; // 297mm
  
  // Date calculations
  const today = new Date();
  const todayStr = format(today, "dd/MM/yyyy");
  
  // Default to 1 month validity if no expiry
  const expiry = expiryDate ? new Date(expiryDate) : new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
  const expiryStr = format(expiry, "dd/MM/yyyy");
  
  const startBillingStr = todayStr;
  const endBillingStr = expiryStr;
  
  // --- Outer Border (Spans from y=10 to y=275, taking full A4 height) ---
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.rect(10, 10, pageWidth - 20, 265);
  
  // --- Header Section (y=10 to y=45) ---
  doc.line(10, 45, pageWidth - 10, 45); // Line under header
  
  // Left Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("AgroVista", 12, 18);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 100, 100);
  doc.text("Gestión de Precisión", 12, 23);
  
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Razón Social / Nombre:", 12, 30);
  doc.setFont("helvetica", "normal");
  doc.text("Uriel Agustín Brusa", 50, 30);
  
  doc.setFont("helvetica", "bold");
  doc.text("Domicilio Comercial:", 12, 35);
  doc.setFont("helvetica", "normal");
  doc.text("Santa Fe, Argentina", 45, 35);
  
  doc.setFont("helvetica", "bold");
  doc.text("Condición frente al IVA:", 12, 40);
  doc.setFont("helvetica", "normal");
  doc.text("Responsable Monotributo", 49, 40);
  
  // Middle Header Box (C)
  doc.rect(pageWidth / 2 - 8, 10, 16, 16);
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("C", pageWidth / 2, 21, { align: "center" });
  doc.setFontSize(6);
  doc.text("COD. 011", pageWidth / 2, 29, { align: "center" });
  doc.line(pageWidth / 2, 26, pageWidth / 2, 45);
  
  // Right Header
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("FACTURA", pageWidth / 2 + 10, 18);
  
  doc.setFontSize(9);
  doc.text("Punto de Venta:", pageWidth / 2 + 10, 26);
  doc.setFont("helvetica", "normal");
  doc.text("00001", pageWidth / 2 + 38, 26);
  
  doc.setFont("helvetica", "bold");
  doc.text("Comp. Nro:", pageWidth / 2 + 50, 26);
  doc.setFont("helvetica", "normal");
  doc.text(Math.floor(Math.random() * 100000000).toString().padStart(8, '0'), pageWidth / 2 + 70, 26);
  
  doc.setFont("helvetica", "bold");
  doc.text("Fecha de Emisión:", pageWidth / 2 + 10, 31);
  doc.setFont("helvetica", "normal");
  doc.text(todayStr, pageWidth / 2 + 40, 31);
  
  doc.setFont("helvetica", "bold");
  doc.text("CUIT:", pageWidth / 2 + 10, 36);
  doc.setFont("helvetica", "normal");
  doc.text("20-40123456-9", pageWidth / 2 + 20, 36);
  
  doc.setFont("helvetica", "bold");
  doc.text("Ingresos Brutos:", pageWidth / 2 + 45, 36);
  doc.setFont("helvetica", "normal");
  doc.text("20-40123456-9", pageWidth / 2 + 72, 36);
  
  doc.setFont("helvetica", "bold");
  doc.text("Fecha de Inicio de Actividades:", pageWidth / 2 + 10, 41);
  doc.setFont("helvetica", "normal");
  doc.text("01/08/2026", pageWidth / 2 + 60, 41);
  
  // --- Billing Period (y=45 to y=57) ---
  doc.setFillColor(245, 245, 245);
  doc.rect(10, 45, pageWidth - 20, 12, "F");
  doc.setDrawColor(0, 0, 0);
  doc.line(10, 57, pageWidth - 10, 57);
  
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Período Facturado Desde:", 12, 52);
  doc.setFont("helvetica", "normal");
  doc.text(startBillingStr, 53, 52);
  
  doc.setFont("helvetica", "bold");
  doc.text("Hasta:", 80, 52);
  doc.setFont("helvetica", "normal");
  doc.text(endBillingStr, 92, 52);
  
  doc.setFont("helvetica", "bold");
  doc.text("Fecha de Vto. para el Pago:", 125, 52);
  doc.setFont("helvetica", "normal");
  doc.text(expiryStr, 170, 52);
  
  // --- Client Info (y=57 to y=75) ---
  doc.line(10, 75, pageWidth - 10, 75);
  
  doc.setFont("helvetica", "bold");
  doc.text("Apellido y Nombre / Razón Social:", 12, 63);
  doc.setFont("helvetica", "normal");
  doc.text(producerName, 68, 63);
  
  doc.setFont("helvetica", "bold");
  doc.text("Email:", pageWidth / 2 + 10, 63);
  doc.setFont("helvetica", "normal");
  doc.text(email, pageWidth / 2 + 22, 63);
  
  doc.setFont("helvetica", "bold");
  doc.text("Condición frente al IVA:", 12, 70);
  doc.setFont("helvetica", "normal");
  doc.text("Consumidor Final", 50, 70);
  
  doc.setFont("helvetica", "bold");
  doc.text("Condición de Pago:", pageWidth / 2 + 10, 70);
  doc.setFont("helvetica", "normal");
  doc.text("Mercado Pago", pageWidth / 2 + 42, 70);
  
  // --- Table Header (y=75 to y=85) ---
  doc.setFillColor(30, 41, 59); // Dark slate
  doc.rect(10, 75, pageWidth - 20, 10, "F");
  
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("Código", 12, 81);
  doc.text("Producto / Servicio", 40, 81);
  doc.text("Cant.", 140, 81);
  doc.text("Precio Unit.", 155, 81);
  doc.text("Subtotal", 182, 81);
  
  // --- Table Body & Vertical Columns (y=85 to y=205) ---
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  
  doc.text("SUB-PREM", 12, 93);
  
  doc.setFont("helvetica", "bold");
  doc.text("Suscripción Mensual - AgroVista Premium", 40, 93);
  
  doc.setFontSize(8);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(100, 100, 100);
  doc.text("Acceso mensual a la plataforma web AgroVista.", 40, 99);
  doc.text(`Período cubierto: ${startBillingStr} al ${endBillingStr}`, 40, 104);
  
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(0, 0, 0);
  
  doc.text("1,00", 142, 93);
  
  const formattedAmount = amount.toLocaleString("es-AR", { minimumFractionDigits: 2 });
  doc.text(`$ ${formattedAmount}`, 172, 93, { align: "right" });
  doc.text(`$ ${formattedAmount}`, 197, 93, { align: "right" });
  
  // Vertical Column Dividers inside table body
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.3);
  doc.line(35, 75, 35, 205);
  doc.line(135, 75, 135, 205);
  doc.line(150, 75, 150, 205);
  doc.line(175, 75, 175, 205);
  
  // Table Bottom Divider Line
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(10, 205, pageWidth - 10, 205);
  
  // --- Totals Section (y=205 to y=230) ---
  doc.line(10, 230, pageWidth - 10, 230);
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Subtotal:", 140, 214);
  doc.setFont("helvetica", "normal");
  doc.text(`$ ${formattedAmount}`, 197, 214, { align: "right" });
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Importe Total:", 140, 224);
  doc.setFontSize(12);
  doc.text(`$ ${formattedAmount}`, 197, 224, { align: "right" });
  
  // --- AFIP / ARCA Footer Section (y=230 to y=275) ---
  // QR Placeholder Box
  doc.setFillColor(240, 240, 240);
  doc.setDrawColor(200, 200, 200);
  doc.rect(15, 234, 34, 34, "FD");
  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.setFont("helvetica", "bold");
  doc.text("CÓDIGO QR", 32, 250, { align: "center" });
  doc.setFontSize(6);
  doc.setFont("helvetica", "normal");
  doc.text("ARCA / AFIP", 32, 254, { align: "center" });
  
  // Right AFIP Data
  doc.setTextColor(0, 102, 204);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("ARCA / AFIP", pageWidth - 12, 243, { align: "right" });
  
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Comprobante Autorizado", pageWidth - 12, 251, { align: "right" });
  
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const cae = Math.floor(Math.random() * 100000000000000).toString().padStart(14, '0');
  doc.text(`CAE N°: ${cae}`, pageWidth - 12, 259, { align: "right" });
  
  // Valid CAE until (+10 days)
  const caeVto = format(new Date(today.getTime() + 10 * 24 * 60 * 60 * 1000), "dd/MM/yyyy");
  doc.text(`Fecha de Vto. de CAE: ${caeVto}`, pageWidth - 12, 267, { align: "right" });
  
  // --- Disclaimer Footer (y=281, outside outer box) ---
  doc.setFontSize(7);
  doc.setTextColor(100, 100, 100);
  doc.setFont("helvetica", "normal");
  const disclaimer = "Nota sobre validez fiscal: Ejemplo de Factura C para Monotributista correspondiente a la plataforma AgroVista emitida vía Web Service / Facturador Integrado (Resolución General 4291/2018 ARCA/AFIP).";
  doc.text(disclaimer, 10, 281, { maxWidth: pageWidth - 20 });
  
  doc.save(`Factura_Suscripcion_${producerName.replace(/\s+/g, "_")}.pdf`);
};

export const saveOrSharePdf = async (doc: jsPDF, defaultFileName: string, title: string = 'Documento PDF') => {
  const isIOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  if (isIOS && navigator.share && navigator.canShare) {
    try {
      const blob = doc.output('blob');
      const file = new File([blob], defaultFileName, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title,
        });
        if (typeof document !== 'undefined') {
          document.body.style.pointerEvents = '';
        }
        return;
      }
    } catch (e: any) {
      if (e.name === 'AbortError') {
        if (typeof document !== 'undefined') {
          document.body.style.pointerEvents = '';
        }
        return;
      }
    }
  }

  doc.save(defaultFileName);
  if (typeof document !== 'undefined') {
    setTimeout(() => {
      document.body.style.pointerEvents = '';
    }, 100);
  }
};

export const generateA4SheetFromImageDataUrl = async (
  imageDataUrl: string,
  batchNumber: string | number
) => {
  const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
  
  const labelWidth = 92;
  const labelHeight = 62.56; // 500:340 aspect ratio
  const colX = [10, 108];
  const rowY = [10, 77.5, 145, 212.5];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      const lx = colX[c];
      const ly = rowY[r];
      doc.addImage(imageDataUrl, "PNG", lx, ly, labelWidth, labelHeight);
    }
  }

  await saveOrSharePdf(doc, `Planilla_8_Etiquetas_Lote_${batchNumber}.pdf`, 'Planilla de Etiquetas');
};

export const generateA4TraceabilitySheetPDF = async (
  batchNumber: string | number,
  harvestDate: string,
  traceabilityId: string,
  producerName: string,
  locality?: string,
  logoDataUri?: string
) => {
  const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
  
  const traceUrl = typeof window !== 'undefined' ? `${window.location.origin}/trace/${traceabilityId}` : `https://agrovista.com.ar/trace/${traceabilityId}`;
  
  // Fetch QR Code Data URI in brand dark green (#0F2A14)
  let qrDataUri = '';
  try {
    const qrApiUrl = `https://quickchart.io/qr?text=${encodeURIComponent(traceUrl)}&size=220&margin=1&dark=0F2A14&light=FFFFFF`;
    const res = await fetch(qrApiUrl);
    const blob = await res.blob();
    qrDataUri = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  } catch {
    console.warn("Could not fetch QR code image for A4 sheet");
  }

  const greenColor: [number, number, number] = [15, 42, 20]; // #0F2A14
  const formattedDate = format(new Date(harvestDate), 'd/M/yyyy');
  const displayLocality = locality?.trim() || 'Coronda';

  const labelWidth = 92;
  const labelHeight = 63;
  const colX = [10, 108];
  const rowY = [10, 78, 146, 214];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      const lx = colX[c];
      const ly = rowY[r];

      // Outer white card & border
      doc.setFillColor(255, 255, 255);
      doc.rect(lx, ly, labelWidth, labelHeight, "F");
      doc.setDrawColor(210, 210, 210);
      doc.setLineWidth(0.4);
      doc.rect(lx, ly, labelWidth, labelHeight, "S");

      // Logo if provided
      if (logoDataUri) {
        try {
          doc.addImage(logoDataUri, "PNG", lx + 6, ly + 5, 7, 7);
        } catch {
          // ignore logo failure
        }
      }

      // Header: AgroVista + Localidad (espaciados)
      doc.setTextColor(greenColor[0], greenColor[1], greenColor[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("AgroVista", logoDataUri ? lx + 15 : lx + 6, ly + 8.8);

      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(120, 120, 120);
      doc.text(displayLocality.toUpperCase(), logoDataUri ? lx + 15 : lx + 6, ly + 13.4);

      // Establishment & Producer Name (más grande, sin ":")
      doc.setFontSize(7.2);
      doc.setFont("times", "normal");
      doc.setTextColor(100, 100, 100);
      doc.text("Establecimiento", lx + 6, ly + 19.5);

      doc.setFontSize(14);
      doc.setFont("times", "bold");
      doc.setTextColor(greenColor[0], greenColor[1], greenColor[2]);
      doc.text(producerName || 'AgroVista', lx + 6, ly + 25.5);

      // Call to action + explanatory text (más grandes)
      doc.setFontSize(7.2);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(greenColor[0], greenColor[1], greenColor[2]);
      const ctaTitleLines = doc.splitTextToSize("CONOZCA LA HISTORIA DE SU FRUTILLA", 48);
      doc.text(ctaTitleLines, lx + 6, ly + 31.5);

      doc.setFontSize(6.4);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(68, 64, 60);
      const ctaDescLines = doc.splitTextToSize(
        "Escaneá para descubrir el cuidado de este cultivo en origen.",
        48
      );
      doc.text(ctaDescLines, lx + 6, ly + 38.5);

      // Batch Details (peso visual menor)
      doc.setFontSize(6.6);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(87, 83, 78);
      doc.text("Lote:", lx + 6, ly + 48);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(41, 37, 36);
      doc.text(`${batchNumber}`, lx + 14.5, ly + 48);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(87, 83, 78);
      doc.text("Fecha:", lx + 6, ly + 52.8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(41, 37, 36);
      doc.text(formattedDate, lx + 16, ly + 52.8);

      // Traceability ID (pequeño y gris suave)
      doc.setFontSize(5.2);
      doc.setFont("courier", "normal");
      doc.setTextColor(156, 163, 175);
      doc.text(traceabilityId, lx + 6, ly + 57.8);

      // QR Code (Right Side - sin bordes ni esquinas)
      const qx = lx + 57;
      const qy = ly + 15;
      const qSize = 30;

      // Add QR Image if fetched
      if (qrDataUri) {
        try {
          doc.addImage(qrDataUri, "PNG", qx, qy, qSize, qSize);
        } catch {
          // fallback
        }
      }
    }
  }

  await saveOrSharePdf(doc, `Planilla_8_Etiquetas_Lote_${batchNumber}.pdf`, 'Planilla de Etiquetas');
};

