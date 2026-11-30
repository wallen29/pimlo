import type { Ingredient } from './types';
import type { Unit } from './units';

const UNIT_ALIASES: [RegExp, Unit][] = [
  [/^(kg|kilos?|kilogrammes?)(?=[\s,.;:']|$)/, 'kg'],
  [/^(g|gr|grammes?)(?=[\s,.;:']|$)/, 'g'],
  [/^(ml|millilitres?)(?=[\s,.;:']|$)/, 'ml'],
  [/^(cl|centilitres?)(?=[\s,.;:']|$)/, 'cl'],
  [/^(l|litres?)(?=[\s,.;:']|$)/, 'l'],
  [/^(c\.?\s*à\s*c\.?|cac|càc|c\.?\s*à\s*café|cuill?[eè]res?\s*à\s*caf[eé]|cuill?\.?\s*à\s*caf[eé])(?=\s|$)/, 'cac'],
  [/^(c\.?\s*à\s*s\.?|cas|càs|c\.?\s*à\s*soupe|cuill?[eè]res?\s*à\s*soupe|cuill?\.?\s*à\s*soupe)(?=\s|$)/, 'cas'],
  [/^gousses?(?=[\s,.;:']|$)/, 'gousse'],
  [/^pinc[eé]es?(?=[\s,.;:']|$)/, 'pincee'],
  [/^bottes?(?=[\s,.;:']|$)/, 'botte'],
  [/^sachets?(?=[\s,.;:']|$)/, 'sachet'],
  [/^bo[iî]tes?(?=[\s,.;:']|$)/, 'boite'],
  [/^tranches?(?=[\s,.;:']|$)/, 'tranche'],
  [/^(pi[eè]ces?|pcs?)(?=[\s,.;:']|$)/, 'piece'],
];

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

export function parseQuantity(raw: string): number | undefined {
  const s = raw.trim();
  if (s in FRACTIONS) return FRACTIONS[s];
  const fraction = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const mixed = s.match(/^(\d+)\s*([½¼¾⅓⅔])$/);
  if (mixed) return Number(mixed[1]) + FRACTIONS[mixed[2]];
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Parse a free-text ingredient line such as "200 g de chocolat noir",
 * "1,5 kg pommes de terre", "2 c. à soupe de sucre", "3 œufs" or "sel".
 */
export function parseIngredientLine(line: string): Ingredient | null {
  let rest = line.trim().replace(/^[-•*·]\s*/, '');
  if (!rest) return null;

  const qtyMatch = rest.match(/^(\d+\s*\/\s*\d+|\d+\s*[½¼¾⅓⅔]|[½¼¾⅓⅔]|\d+(?:[.,]\d+)?)\s*/);
  let quantity: number | undefined;
  if (qtyMatch) {
    quantity = parseQuantity(qtyMatch[1]);
    rest = rest.slice(qtyMatch[0].length);
  }

  let unit: Unit = quantity === undefined ? '' : 'piece';
  if (quantity !== undefined) {
    const lower = rest.toLowerCase();
    for (const [re, u] of UNIT_ALIASES) {
      const m = lower.match(re);
      if (m) {
        unit = u;
        rest = rest.slice(m[0].length).trim();
        break;
      }
    }
  }

  rest = rest.replace(/^(de\s+|d['’]\s*)/i, '').trim();
  if (!rest) return null;
  return { name: rest, quantity, unit };
}

export function parseIngredientLines(text: string): Ingredient[] {
  return text
    .split('\n')
    .map(parseIngredientLine)
    .filter((i): i is Ingredient => i !== null);
}
