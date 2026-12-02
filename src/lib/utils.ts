import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
export function getRoleAvatar(role?: string): string {
  if (role === 'Productor') return 'https://i.imgur.com/IwHcGqs.png';
  if (role === 'Ingeniero Agronomo' || role === 'Ingeniero') return 'https://i.imgur.com/bvntkqI.png';
  if (role === 'Encargado') return 'https://i.imgur.com/23yohTb.png';
  return 'https://i.imgur.com/IwHcGqs.png';
}

/**
 * Obtiene la variedad asociada a un lote a partir del objeto Batch y los datos del establecimiento (GeoJSON o Planting).
 */
export function getBatchVarietyLabel(batch: any, establishmentData?: any): string | null {
  if (!batch) return null;

  // 1. Variedades definidas directamente en el objeto batch
  if (batch.varieties && Array.isArray(batch.varieties) && batch.varieties.length > 0) {
    const vNames = batch.varieties
      .map((v: any) => (typeof v === 'string' ? v : v.name)?.trim())
      .filter(Boolean);
    if (vNames.length > 0) return vNames.join(', ');
  }

  if (batch.variety && typeof batch.variety === 'string' && batch.variety.trim()) {
    return batch.variety.trim();
  }

  // 2. Buscar en las propiedades del GeoJSON del mapa si está disponible
  if (establishmentData?.geoJsonData) {
    try {
      const geo = typeof establishmentData.geoJsonData === 'string' 
        ? JSON.parse(establishmentData.geoJsonData) 
        : establishmentData.geoJsonData;

      const clean = (val: string) => val ? val.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
      const bId = clean(batch.id || '');
      const strippedBId = bId.replace(/^l0+/, 'l');

      const feature = geo.features?.find((f: any) => {
        const props = f.properties || {};
        const fName = clean(props.name || props.id || '');
        const strippedFName = fName.replace(/^l0+/, 'l');
        return fName === bId || 
               strippedFName === strippedBId || 
               (fName.startsWith('l') && fName.slice(1) === bId) ||
               (bId.startsWith('l') && bId.slice(1) === fName);
      });

      if (feature?.properties?.variety && typeof feature.properties.variety === 'string' && feature.properties.variety.trim()) {
        return feature.properties.variety.trim();
      }
      if (feature?.properties?.variedad && typeof feature.properties.variedad === 'string' && feature.properties.variedad.trim()) {
        return feature.properties.variedad.trim();
      }
    } catch {
      // Ignorar si el GeoJSON no parsea
    }
  }

  // 3. Fallback a la variedad general de plantación del establecimiento (si es monocultivo sin múltiples comas)
  if (establishmentData?.planting?.variety && typeof establishmentData.planting.variety === 'string') {
    const genVariety = establishmentData.planting.variety.trim();
    if (genVariety && !genVariety.includes(',') && !genVariety.includes(';') && !genVariety.includes('/')) {
      return genVariety;
    }
  }

  return null;
}

/**
 * Formatea un identificador de lote incluyendo su variedad si está disponible:
 * ej. "L001 - San Andreas" (o "L001" si no tiene variedad cargada).
 */
export function formatBatchLabel(
  batchOrId: string | { id: string; [key: string]: any } | null | undefined,
  batches?: { id: string; [key: string]: any }[],
  establishmentData?: any
): string {
  if (!batchOrId) return '';

  const isObj = typeof batchOrId === 'object';
  const rawId = isObj ? batchOrId.id : String(batchOrId).trim();
  if (!rawId) return '';

  let batchObj: any = isObj ? batchOrId : null;
  if (!batchObj && batches && batches.length > 0) {
    const clean = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
    const target = clean(rawId);
    const targetStripped = target.replace(/^l0+/, 'l');
    batchObj = batches.find((b) => {
      const c = clean(b.id || '');
      const cs = c.replace(/^l0+/, 'l');
      return c === target || cs === targetStripped;
    });
  }

  const variety = getBatchVarietyLabel(batchObj || { id: rawId }, establishmentData);
  return variety ? `${rawId} - ${variety}` : rawId;
}

/**
 * Formatea una lista o cadena de lotes (ej. ["L001", "L002"] o "L001, L002")
 * devolviendo "L001 - San Andreas, L002 - Fronteras".
 */
export function formatBatchIdList(
  batchIds: string[] | string | null | undefined,
  batches?: { id: string; [key: string]: any }[],
  establishmentData?: any
): string {
  if (!batchIds) return 'General';
  const list = Array.isArray(batchIds)
    ? batchIds.filter(Boolean)
    : String(batchIds)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  if (list.length === 0) return 'General';
  return list.map((id) => formatBatchLabel(id, batches, establishmentData)).join(', ');
}


