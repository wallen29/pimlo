import { ingredientKey } from './normalize';
import { daysBetween, fromIso } from './week';
import type { PantryItem, PantryState, Recipe } from './types';

export const PANTRY_STATES: { value: PantryState; label: string }[] = [
  { value: 'stock', label: 'En stock' },
  { value: 'low', label: 'Bientôt fini' },
  { value: 'out', label: 'Plus rien' },
];

/** One tap on the state pill: en stock → bientôt fini → plus rien → en stock. */
export function nextState(state: PantryState): PantryState {
  return state === 'stock' ? 'low' : state === 'low' ? 'out' : 'stock';
}

/** Basics most kitchens always have, offered when the cupboard is empty. */
export const STAPLES = ['Sel', 'Poivre', "Huile d'olive", 'Huile de tournesol', 'Vinaigre', 'Sucre', 'Farine', 'Moutarde'];

/** Products are flagged this many days before their date. */
export const SOON_DAYS = 3;

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export type ExpiryLevel = 'past' | 'soon' | 'ok';

/** How close a date is: "Périmé", "Aujourd'hui", "J-2", or "12 déc." when there's time. */
export function expiry(expires: string, today: string): { level: ExpiryLevel; label: string; days: number } {
  const days = daysBetween(today, expires);
  if (days < 0) return { level: 'past', label: 'Périmé', days };
  if (days === 0) return { level: 'soon', label: "Aujourd'hui", days };
  if (days <= SOON_DAYS) return { level: 'soon', label: `J-${days}`, days };
  const d = fromIso(expires);
  return { level: 'ok', label: `${d.getDate()} ${MONTHS[d.getMonth()]}`, days };
}

/** Products still there whose date is past or within SOON_DAYS, the most urgent first. */
export function expiringSoon(pantry: PantryItem[], today: string): PantryItem[] {
  return pantry
    .filter((p) => p.expires && p.state !== 'out' && daysBetween(today, p.expires) <= SOON_DAYS)
    .sort((a, b) => a.expires!.localeCompare(b.expires!));
}

export interface Cookable {
  recipe: Recipe;
  /** Ingredient names the cupboard doesn't have (or has run out of). */
  missing: string[];
  /** Products to use up soon that this recipe needs. */
  useUp: PantryItem[];
}

/**
 * Recipes sorted by how few ingredients are missing from the cupboard, the ones that use up
 * products about to expire first. A product "bientôt fini" still counts as there; "plus rien" doesn't.
 */
export function whatCanICook(recipes: Recipe[], pantry: PantryItem[], today?: string): Cookable[] {
  const have = new Set(pantry.filter((p) => p.state !== 'out').map((p) => p.key));
  const urgent = new Map((today ? expiringSoon(pantry, today) : []).map((p) => [p.key, p]));
  return recipes
    .filter((r) => r.ingredients.length > 0)
    .map((recipe) => {
      const keys = new Set(recipe.ingredients.map((i) => ingredientKey(i.name)));
      return {
        recipe,
        missing: [...new Set(recipe.ingredients.filter((i) => !have.has(ingredientKey(i.name))).map((i) => i.name))],
        useUp: [...urgent.values()].filter((p) => keys.has(p.key)),
      };
    })
    .sort(
      (a, b) =>
        Number(b.useUp.length > 0) - Number(a.useUp.length > 0) ||
        a.missing.length - b.missing.length ||
        b.useUp.length - a.useUp.length ||
        a.recipe.title.localeCompare(b.recipe.title, 'fr'),
    );
}
