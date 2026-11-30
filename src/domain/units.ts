export type Unit =
  | ''
  | 'g'
  | 'kg'
  | 'ml'
  | 'cl'
  | 'l'
  | 'cac'
  | 'cas'
  | 'piece'
  | 'gousse'
  | 'pincee'
  | 'botte'
  | 'sachet'
  | 'boite'
  | 'tranche';

/** Units in the same family can be added together, after conversion to the family's base unit. */
export type Family = 'mass' | 'volume' | 'spoon' | 'count' | 'other';

interface UnitInfo {
  family: Family;
  /** Factor to the family's base unit (g, ml, c. à café, pièce). */
  toBase: number;
  singular: string;
  plural: string;
}

export const UNITS: Record<Exclude<Unit, ''>, UnitInfo> = {
  g: { family: 'mass', toBase: 1, singular: 'g', plural: 'g' },
  kg: { family: 'mass', toBase: 1000, singular: 'kg', plural: 'kg' },
  ml: { family: 'volume', toBase: 1, singular: 'ml', plural: 'ml' },
  cl: { family: 'volume', toBase: 10, singular: 'cl', plural: 'cl' },
  l: { family: 'volume', toBase: 1000, singular: 'l', plural: 'l' },
  cac: { family: 'spoon', toBase: 1, singular: 'c. à café', plural: 'c. à café' },
  cas: { family: 'spoon', toBase: 3, singular: 'c. à soupe', plural: 'c. à soupe' },
  piece: { family: 'count', toBase: 1, singular: '', plural: '' },
  gousse: { family: 'other', toBase: 1, singular: 'gousse', plural: 'gousses' },
  pincee: { family: 'other', toBase: 1, singular: 'pincée', plural: 'pincées' },
  botte: { family: 'other', toBase: 1, singular: 'botte', plural: 'bottes' },
  sachet: { family: 'other', toBase: 1, singular: 'sachet', plural: 'sachets' },
  boite: { family: 'other', toBase: 1, singular: 'boîte', plural: 'boîtes' },
  tranche: { family: 'other', toBase: 1, singular: 'tranche', plural: 'tranches' },
};

/** Options shown in the unit picker, in a sensible order. */
export const UNIT_CHOICES: { value: Unit; label: string }[] = [
  { value: 'piece', label: 'pièce(s)' },
  { value: 'g', label: 'g' },
  { value: 'kg', label: 'kg' },
  { value: 'ml', label: 'ml' },
  { value: 'cl', label: 'cl' },
  { value: 'l', label: 'l' },
  { value: 'cac', label: 'c. à café' },
  { value: 'cas', label: 'c. à soupe' },
  { value: 'gousse', label: 'gousse(s)' },
  { value: 'pincee', label: 'pincée(s)' },
  { value: 'botte', label: 'botte(s)' },
  { value: 'sachet', label: 'sachet(s)' },
  { value: 'boite', label: 'boîte(s)' },
  { value: 'tranche', label: 'tranche(s)' },
  { value: '', label: '(sans quantité)' },
];

export function familyOf(unit: Unit): Family {
  return unit === '' ? 'count' : UNITS[unit].family;
}

/**
 * Key that decides which amounts can be summed: mass with mass, volume with volume,
 * but a gousse is only summed with other gousses.
 */
export function sumKey(unit: Unit): string {
  const family = familyOf(unit);
  return family === 'other' ? `other:${unit}` : family;
}

export function toBase(quantity: number, unit: Unit): number {
  return unit === '' ? quantity : quantity * UNITS[unit].toBase;
}

const EPSILON = 1e-9;

/** French number formatting with at most `decimals` decimals, trailing zeros removed. */
export function formatNumber(n: number, decimals = 2): string {
  const rounded = Math.round(n * 10 ** decimals) / 10 ** decimals;
  return rounded.toLocaleString('fr-FR', { maximumFractionDigits: decimals });
}

function ceilCount(n: number): number {
  return Math.ceil(n - EPSILON);
}

/**
 * Turn a summed amount (in the family's base unit) into a readable string.
 * Count-like units always round up: you can't buy 1.5 eggs.
 */
export function formatAmount(base: number, key: string): string {
  if (key === 'mass') {
    if (base >= 1000) return `${formatNumber(base / 1000)} kg`;
    return `${formatNumber(base < 10 ? base : Math.round(base), 1)} g`;
  }
  if (key === 'volume') {
    if (base >= 1000) return `${formatNumber(base / 1000)} l`;
    if (base >= 10 && Math.abs(base / 10 - Math.round(base / 10)) < EPSILON) return `${formatNumber(base / 10)} cl`;
    return `${formatNumber(base, 1)} ml`;
  }
  if (key === 'spoon') {
    if (base >= 3 && Math.abs(base / 3 - Math.round(base / 3)) < 1e-6) return `${formatNumber(base / 3)} c. à soupe`;
    return `${formatNumber(base, 1)} c. à café`;
  }
  if (key === 'count') {
    return `${ceilCount(base)}`;
  }
  const unit = key.slice('other:'.length) as Exclude<Unit, ''>;
  const info = UNITS[unit];
  const n = ceilCount(base);
  return `${n} ${n > 1 ? info.plural : info.singular}`;
}

/** Display a single recipe ingredient amount, e.g. "200 g", "2 gousses", "1,5 c. à soupe". */
export function formatIngredientAmount(quantity: number | undefined, unit: Unit): string {
  if (quantity === undefined) return '';
  if (unit === '' || unit === 'piece') return formatNumber(quantity);
  const info = UNITS[unit];
  return `${formatNumber(quantity)} ${quantity > 1 && info.family === 'other' ? info.plural : info.singular}`;
}
