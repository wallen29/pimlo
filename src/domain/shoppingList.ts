import type { CatalogEntry, ExtraItem, PlanEntry, Recipe } from './types';
import { FALLBACK_AISLE } from './types';
import { ingredientKey, capitalize } from './normalize';
import { formatAmount, sumKey, toBase } from './units';

export interface ShoppingLine {
  /** Stable id, used to remember which lines are checked. */
  id: string;
  label: string;
  aisle: string;
  /** Readable amounts, one per family that can't be summed together: ["500 g", "2"]. */
  amounts: string[];
  /** Titles of the recipes that need this ingredient. */
  recipes: string[];
  extra: boolean;
}

export interface ShoppingSection {
  aisle: string;
  lines: ShoppingLine[];
}

interface Accumulator {
  label: string;
  aisle: string;
  sums: Map<string, number>;
  recipes: Set<string>;
}

/**
 * Build the shopping list for the week:
 * 1. scale each recipe to the wanted number of people,
 * 2. add up the same ingredient when the units can be converted,
 * 3. format readable amounts (eggs rounded up, 750 ml shown as 75 cl),
 * 4. sort by aisle, in the user's aisle order.
 */
export function buildShoppingList(
  plan: PlanEntry[],
  recipes: Recipe[],
  catalog: CatalogEntry[],
  extras: ExtraItem[],
  aisleOrder: string[],
): ShoppingSection[] {
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const catalogByKey = new Map(catalog.map((c) => [c.key, c]));
  const items = new Map<string, Accumulator>();

  for (const entry of plan) {
    const recipe = recipeById.get(entry.recipeId);
    if (!recipe) continue;
    const factor = recipe.servings > 0 ? entry.servings / recipe.servings : 1;
    for (const ing of recipe.ingredients) {
      const key = ingredientKey(ing.name);
      if (!key) continue;
      let acc = items.get(key);
      if (!acc) {
        const known = catalogByKey.get(key);
        acc = {
          label: known?.label ?? capitalize(ing.name),
          aisle: known?.aisle ?? FALLBACK_AISLE,
          sums: new Map(),
          recipes: new Set(),
        };
        items.set(key, acc);
      }
      acc.recipes.add(recipe.title);
      if (ing.quantity !== undefined && ing.quantity > 0) {
        const k = sumKey(ing.unit);
        acc.sums.set(k, (acc.sums.get(k) ?? 0) + toBase(ing.quantity * factor, ing.unit));
      }
    }
  }

  const lines: ShoppingLine[] = [...items.entries()].map(([key, acc]) => ({
    id: `ing:${key}`,
    label: acc.label,
    aisle: acc.aisle,
    amounts: [...acc.sums.entries()].map(([k, base]) => formatAmount(base, k)),
    recipes: [...acc.recipes],
    extra: false,
  }));

  for (const extra of extras) {
    lines.push({
      id: `extra:${extra.id}`,
      label: capitalize(extra.label),
      aisle: extra.aisle || FALLBACK_AISLE,
      amounts: [],
      recipes: [],
      extra: true,
    });
  }

  const order = (aisle: string) => {
    const i = aisleOrder.indexOf(aisle);
    return i === -1 ? aisleOrder.length : i;
  };

  const sections = new Map<string, ShoppingLine[]>();
  for (const line of lines) {
    const list = sections.get(line.aisle) ?? [];
    list.push(line);
    sections.set(line.aisle, list);
  }

  return [...sections.entries()]
    .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b, 'fr'))
    .map(([aisle, ls]) => ({ aisle, lines: ls.sort((a, b) => a.label.localeCompare(b.label, 'fr')) }));
}
