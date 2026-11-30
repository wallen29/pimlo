import Dexie, { type EntityTable } from 'dexie';
import type { CatalogEntry, ExtraItem, PlanEntry, Recipe } from './domain/types';
import { CATEGORIES, DEFAULT_AISLES } from './domain/types';
import { ingredientKey, capitalize } from './domain/normalize';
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
};

db.version(1).stores({
  recipes: '++id, title, category, *tags, updatedAt',
  catalog: 'key, label, aisle',
  plan: '++id, recipeId',
  extras: '++id',
  checked: 'id',
  settings: 'key',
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

/** Add a recipe to the week, or update its number of people if it is already there. */
export async function addToPlan(recipeId: number, servings: number): Promise<void> {
  const existing = await db.plan.where('recipeId').equals(recipeId).first();
  if (existing) await db.plan.update(existing.id!, { servings });
  else await db.plan.add({ recipeId, servings });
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
