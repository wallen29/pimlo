import type { CatalogEntry, ExtraItem, PantryItem, PantryState, PlanEntry, Recipe } from './types';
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
  /** Ingredient key, for recipe and cupboard lines. */
  key?: string;
  /** State in the cupboard when the line comes from there (bientôt fini, plus rien). */
  pantry?: PantryState;
}

export interface Shopping {
  sections: ShoppingSection[];
  /** Needed by a recipe but already in the cupboard: shown apart, in case. */
  atHome: ShoppingLine[];
  /** Basics in stock left out of the list. */
  staplesHidden: number;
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
  return buildShopping(plan, recipes, catalog, extras, aisleOrder).sections;
}

/**
 * Same as buildShoppingList, with the cupboard taken into account:
 * - an ingredient in stock goes to "atHome" (a basic in stock is left out altogether),
 * - a product "bientôt fini" or "plus rien" is added even if no recipe needs it,
 * - a line already checked stays on the list, even though checking it put the product back in stock.
 */
export function buildShopping(
  plan: PlanEntry[],
  recipes: Recipe[],
  catalog: CatalogEntry[],
  extras: ExtraItem[],
  aisleOrder: string[],
  pantry: PantryItem[] = [],
  checked: Set<string> = new Set(),
): Shopping {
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

  const pantryByKey = new Map(pantry.map((p) => [p.key, p]));
  const atHome: ShoppingLine[] = [];
  let staplesHidden = 0;
  const lines: ShoppingLine[] = [];
  for (const [key, acc] of items) {
    const line: ShoppingLine = {
      id: `ing:${key}`,
      key,
      label: acc.label,
      aisle: acc.aisle,
      amounts: [...acc.sums.entries()].map(([k, base]) => formatAmount(base, k)),
      recipes: [...acc.recipes],
      extra: false,
    };
    const inPantry = pantryByKey.get(key);
    if (inPantry && inPantry.state !== 'stock') line.pantry = inPantry.state;
    if (inPantry?.state === 'stock' && !checked.has(line.id)) {
      if (inPantry.staple) staplesHidden++;
      else atHome.push(line);
    } else lines.push(line);
  }

  // Cupboard products running out that no recipe needs this week.
  for (const p of pantry) {
    if (items.has(p.key)) continue;
    const id = `ing:${p.key}`;
    if (p.state === 'stock' && !checked.has(id)) continue;
    lines.push({
      id,
      key: p.key,
      label: p.label,
      aisle: p.aisle || FALLBACK_AISLE,
      amounts: [],
      recipes: [],
      extra: false,
      pantry: p.state === 'stock' ? p.before : p.state,
    });
  }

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

  return {
    sections: [...sections.entries()]
      .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b, 'fr'))
      .map(([aisle, ls]) => ({ aisle, lines: ls.sort((a, b) => a.label.localeCompare(b.label, 'fr')) })),
    atHome: atHome.sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    staplesHidden,
  };
}
