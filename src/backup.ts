import { db, getAisles, setAisles } from './db';
import type { Recipe } from './domain/types';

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
  await db.transaction('rw', [db.recipes, db.catalog, db.plan, db.checked, db.settings], async () => {
    await db.recipes.clear();
    await db.catalog.clear();
    await db.plan.clear();
    await db.checked.clear();
    await db.recipes.bulkPut(recipes);
    await db.catalog.bulkPut(data.catalog ?? []);
    if (Array.isArray(data.aisles)) await setAisles(data.aisles);
  });
  return recipes.length;
}
