import { db, getAisles, saveRecipe, setAisles } from './db';
import { ingredientKey } from './domain/normalize';
import type { CatalogEntry, Recipe } from './domain/types';

const FORMAT = 'pimlo-backup';
const VERSION = 1;

type StoredRecipe = Omit<Recipe, 'photo'> & { photo?: string };

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

/** One JSON file with everything: recipes (photos included), ingredient aisles, aisle order. */
export async function exportBackup(): Promise<Blob> {
  const recipes = await db.recipes.toArray();
  const stored: StoredRecipe[] = await Promise.all(
    recipes.map(async (r) => ({ ...r, photo: r.photo ? await blobToDataUrl(r.photo) : undefined })),
  );
  const data = {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    recipes: stored,
    catalog: await db.catalog.toArray(),
    aisles: await getAisles(),
    pantry: await db.pantry.toArray(),
  };
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

/** Replace all recipes and settings with the content of a backup file. */
export async function importBackup(file: File): Promise<number> {
  const data = JSON.parse(await file.text());
  if (data?.format !== FORMAT || !Array.isArray(data.recipes)) {
    throw new Error("Ce fichier n'est pas une sauvegarde Pimlo.");
  }
  const recipes: Recipe[] = await Promise.all(
    (data.recipes as StoredRecipe[]).map(async (r) => ({
      ...r,
      photo: r.photo ? await dataUrlToBlob(r.photo) : undefined,
    })),
  );
  await db.transaction('rw', [db.recipes, db.catalog, db.plan, db.checked, db.settings, db.pantry], async () => {
    await db.recipes.clear();
    await db.catalog.clear();
    await db.plan.clear();
    await db.checked.clear();
    await db.recipes.bulkPut(recipes);
    await db.catalog.bulkPut(data.catalog ?? []);
    if (Array.isArray(data.aisles)) await setAisles(data.aisles);
    if (Array.isArray(data.pantry)) {
      await db.pantry.clear();
      await db.pantry.bulkPut(data.pantry);
    }
  });
  return recipes.length;
}

export interface MergeResult {
  added: string[];
  skipped: string[];
}

/**
 * Add the recipes of a Pimlo file to the ones already on the phone, without deleting anything.
 * A recipe whose title already exists is skipped, so importing the same file twice is harmless.
 */
export async function mergeRecipes(file: File): Promise<MergeResult> {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("Ce fichier n'est pas un fichier Pimlo.");
  }
  if (data?.format !== FORMAT || !Array.isArray(data.recipes)) {
    throw new Error("Ce fichier n'est pas un fichier Pimlo.");
  }
  const existing = new Set((await db.recipes.toArray()).map((r) => ingredientKey(r.title)));
  const result: MergeResult = { added: [], skipped: [] };

  // Aisles chosen in the file are kept for ingredients the phone doesn't know yet.
  if (Array.isArray(data.catalog)) {
    for (const entry of data.catalog as CatalogEntry[]) {
      if (entry?.key && !(await db.catalog.get(entry.key))) await db.catalog.put(entry);
    }
  }

  for (const r of data.recipes as StoredRecipe[]) {
    const key = ingredientKey(r.title ?? '');
    if (!key || !Array.isArray(r.ingredients)) continue;
    if (existing.has(key)) {
      result.skipped.push(r.title);
      continue;
    }
    await saveRecipe({
      ...r,
      id: undefined,
      tags: r.tags ?? [],
      steps: r.steps ?? [],
      servings: r.servings || 1,
      photo: r.photo ? await dataUrlToBlob(r.photo) : undefined,
      createdAt: 0,
      updatedAt: 0,
    });
    existing.add(key);
    result.added.push(r.title);
  }
  return result;
}
