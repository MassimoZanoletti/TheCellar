export type WineType = 'rosso' | 'bianco' | 'rosa';
export type WineCategory = 'fermo' | 'spumante' | 'passito';
export type Zone = 'rossi' | 'rosa' | 'bianchi' | 'spumanti' | 'passiti';
export type WineStatus = 'cellar' | 'drunk';

export interface WineInput {
  purchase_date: string | null;
  tasting_date: string | null;
  producer: string;
  name: string;
  vintage: string | null;
  type: WineType;
  category: WineCategory;
  denomination: string | null;
  denomination_name: string | null;
  alcohol: number | string | null;
  specifications: string[];
  grapes: string | null;
  awards: string | null;
  notes: string | null;
}

export interface Wine extends WineInput {
  id: number;
  zone: Zone;
  has_photo: boolean;
  updated_at: string;
}

export interface CellarStats {
  zones: Record<Zone, number>;
  total: number;
  drunk: number;
}

export const ZONES: { id: Zone; label: string }[] = [
  { id: 'rossi', label: 'Rossi' },
  { id: 'rosa', label: 'Rosa' },
  { id: 'bianchi', label: 'Bianchi' },
  { id: 'spumanti', label: 'Spumanti' },
  { id: 'passiti', label: 'Passiti' }
];

export const DENOMINATIONS = ['Da tavola', 'IGT', 'DOC', 'DOCG', 'IGP', 'DOP'];
export const SPECIFICATIONS = [
  'classico', 'riserva', 'superiore', 'orange', 'nature', 'extra brut', 'brut', 'extra dry', 'dry',
  'demisec', 'abboccato', 'amabile', 'dolce'
];

/** Testo mostrato per una specifica; il valore salvato nel database non cambia. */
export function specificationLabel(value: string): string {
  return value === 'nature' ? 'Nature/Pas Dosé' : value;
}

export function zoneLabel(zone: string | null): string {
  return ZONES.find(z => z.id === zone)?.label ?? 'Tutti';
}

/** Data locale in formato yyyy-mm-dd (toISOString userebbe UTC). */
export function today(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}
