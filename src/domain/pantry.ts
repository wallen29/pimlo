import { ingredientKey } from './normalize';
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

export interface Cookable {
  recipe: Recipe;
  /** Ingredient names the cupboard doesn't have (or has run out of). */
  missing: string[];
}

/**
 * Recipes sorted by how few ingredients are missing from the cupboard.
 * A product "bientôt fini" still counts as there; "plus rien" doesn't.
 */
export function whatCanICook(recipes: Recipe[], pantry: PantryItem[]): Cookable[] {
  const have = new Set(pantry.filter((p) => p.state !== 'out').map((p) => p.key));
  return recipes
    .filter((r) => r.ingredients.length > 0)
    .map((recipe) => ({
      recipe,
      missing: [...new Set(recipe.ingredients.filter((i) => !have.has(ingredientKey(i.name))).map((i) => i.name))],
    }))
    .sort((a, b) => a.missing.length - b.missing.length || a.recipe.title.localeCompare(b.recipe.title, 'fr'));
}
