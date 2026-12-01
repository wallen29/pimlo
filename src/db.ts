import Dexie, { type EntityTable } from 'dexie';
import type { CatalogEntry, ExtraItem, PantryItem, PantryState, PlanEntry, Recipe } from './domain/types';
import { CATEGORIES, DEFAULT_AISLES } from './domain/types';
import { ingredientKey, capitalize } from './domain/normalize';
import type { Meal } from './domain/week';
import { guessAisle } from './domain/guessAisle';
import { parseIngredientLines } from './domain/parseIngredient';

interface Setting {
  key: string;
  value: unknown;
}

interface CheckedLine {
  id: string;
}

/** Everything lives on the phone, in IndexedDB. */
export const db = new Dexie('pimlo') as Dexie & {
  recipes: EntityTable<Recipe, 'id'>;
  catalog: EntityTable<CatalogEntry, 'key'>;
  plan: EntityTable<PlanEntry, 'id'>;
  extras: EntityTable<ExtraItem, 'id'>;
  checked: EntityTable<CheckedLine, 'id'>;
  settings: EntityTable<Setting, 'key'>;
  pantry: EntityTable<PantryItem, 'key'>;
};

db.version(1).stores({
  recipes: '++id, title, category, *tags, updatedAt',
  catalog: 'key, label, aisle',
  plan: '++id, recipeId',
  extras: '++id',
  checked: 'id',
  settings: 'key',
});

// v2: meals get a day and a meal (midi / soir) for the planning.
db.version(2).stores({
  plan: '++id, recipeId, date',
});

// v3: the cupboard.
db.version(3).stores({
  pantry: 'key, state',
});

export async function getAisles(): Promise<string[]> {
  const row = await db.settings.get('aisles');
  return (row?.value as string[] | undefined) ?? DEFAULT_AISLES;
}

export async function setAisles(aisles: string[]): Promise<void> {
  await db.settings.put({ key: 'aisles', value: aisles });
}

export async function getCategories(): Promise<string[]> {
  const row = await db.settings.get('categories');
  return (row?.value as string[] | undefined) ?? CATEGORIES;
}

export async function setCategories(categories: string[]): Promise<void> {
  await db.settings.put({ key: 'categories', value: categories });
}

/** Rename a category everywhere, recipes included. */
export async function renameCategory(categories: string[], old: string, name: string): Promise<void> {
  await db.transaction('rw', db.settings, db.recipes, async () => {
    await setCategories(categories.map((c) => (c === old ? name : c)));
    await db.recipes.where('category').equals(old).modify({ category: name });
  });
}

/** Delete a category; its recipes are kept, just without a category. */
export async function deleteCategory(categories: string[], old: string): Promise<void> {
  await db.transaction('rw', db.settings, db.recipes, async () => {
    await setCategories(categories.filter((c) => c !== old));
    await db.recipes.where('category').equals(old).modify({ category: undefined });
  });
}

/** Remember every ingredient name of a recipe, with a first guess of its aisle. */
export async function rememberIngredients(recipe: Recipe): Promise<void> {
  await db.transaction('rw', db.catalog, async () => {
    for (const ing of recipe.ingredients) {
      const key = ingredientKey(ing.name);
      if (!key) continue;
      const existing = await db.catalog.get(key);
      if (!existing) {
        await db.catalog.put({ key, label: capitalize(ing.name), aisle: guessAisle(ing.name) });
      }
    }
  });
}

export async function saveRecipe(recipe: Recipe): Promise<number> {
  const now = Date.now();
  const toSave: Recipe = { ...recipe, updatedAt: now, createdAt: recipe.createdAt || now };
  const id = await db.recipes.put(toSave);
  await rememberIngredients({ ...toSave, id });
  return id as number;
}

export async function deleteRecipe(id: number): Promise<void> {
  await db.transaction('rw', db.recipes, db.plan, async () => {
    await db.recipes.delete(id);
    await db.plan.where('recipeId').equals(id).delete();
  });
}

/**
 * Put a recipe in the planning. The same recipe can be planned several times (Monday and Thursday),
 * but only once per meal: planning it again in the same slot just updates the number of people.
 */
export async function planRecipe(recipeId: number, servings: number, date?: string, meal?: Meal): Promise<void> {
  const same = await db.plan
    .where('recipeId')
    .equals(recipeId)
    .filter((p) => p.date === date && p.meal === meal)
    .first();
  if (same) await db.plan.update(same.id!, { servings });
  else await db.plan.add({ recipeId, servings, date, meal });
}

/** Planning entries that count for shopping: from this week on, plus the ones without a day. */
export function isCurrent(entry: PlanEntry, fromMonday: string): boolean {
  return !entry.date || entry.date >= fromMonday;
}

/** Add a product to the cupboard (in stock), reusing the known name and aisle of the ingredient. */
export async function addToPantry(name: string, staple = false): Promise<void> {
  const key = ingredientKey(name);
  if (!key) return;
  const known = await db.catalog.get(key);
  const existing = await db.pantry.get(key);
  if (existing) {
    await db.pantry.update(key, { state: 'stock', staple: staple || existing.staple });
    return;
  }
  const label = known?.label ?? capitalize(name);
  const aisle = known?.aisle ?? guessAisle(name);
  await db.pantry.put({ key, label, aisle, state: 'stock', staple });
  if (!known) await db.catalog.put({ key, label, aisle });
}

/** "Plus rien" also drops the date: there's nothing left to expire. */
export async function setPantryState(key: string, state: PantryState): Promise<void> {
  await db.pantry.update(key, state === 'out' ? { state, before: undefined, expires: undefined } : { state, before: undefined });
}

/**
 * Check or uncheck a line of the shopping list. Checking a cupboard product puts it back in stock;
 * unchecking it gives it its previous state again.
 */
export async function toggleLine(id: string, key: string | undefined, isChecked: boolean): Promise<void> {
  await db.transaction('rw', db.checked, db.pantry, async () => {
    const item = key ? await db.pantry.get(key) : undefined;
    if (isChecked) {
      await db.checked.delete(id);
      if (item?.before) {
        await db.pantry.update(item.key, { state: item.before, before: undefined, expires: item.beforeExpires, beforeExpires: undefined });
      }
    } else {
      await db.checked.put({ id });
      if (item && item.state !== 'stock') {
        // New pack bought: the old date no longer applies.
        await db.pantry.update(item.key, { state: 'stock', before: item.state, expires: undefined, beforeExpires: item.expires });
      }
    }
  });
}

/** Shopping done: uncheck everything, and what was bought stays in stock. */
export async function clearChecked(): Promise<void> {
  await db.transaction('rw', db.checked, db.pantry, async () => {
    await db.checked.clear();
    await db.pantry.toCollection().modify((p) => {
      delete p.before;
      delete p.beforeExpires;
    });
  });
}

/** First launch: one example recipe, so the app isn't empty. */
export async function seedIfEmpty(): Promise<void> {
  const seeded = await db.settings.get('seeded');
  if (seeded) return;
  await db.settings.put({ key: 'seeded', value: true });
  if ((await db.recipes.count()) > 0) return;
  await saveRecipe({
    title: 'Mousse au chocolat',
    servings: 4,
    ingredients: parseIngredientLines('200 g de chocolat noir\n6 œufs\n30 g de sucre\n1 pincée de sel'),
    steps: [
      'Faire fondre le chocolat au bain-marie, puis le laisser tiédir.',
      'Séparer les blancs des jaunes. Mélanger les jaunes au chocolat.',
      'Monter les blancs en neige ferme avec le sel, en ajoutant le sucre à la fin.',
      'Incorporer délicatement les blancs au chocolat, en trois fois, avec une spatule.',
      'Répartir dans des verrines et réserver au moins 4 heures au frais.',
    ],
    prepMinutes: 20,
    category: 'Dessert',
    tags: ['facile', 'sans cuisson'],
    createdAt: 0,
    updatedAt: 0,
  });
}
