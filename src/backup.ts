import { db, getAisles, getCategories, saveRecipe, setAisles, setCategories } from './db';
import { ingredientKey } from './domain/normalize';
import type { CatalogEntry, Recipe } from './domain/types';

const FORMAT = 'pimlo-backup';
const VERSION = 2;

/** Backups older than this trigger the reminder. */
export const REMIND_AFTER_DAYS = 30;
const DAY = 86_400_000;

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

/** One JSON file with everything: recipes (photos included), planning, cupboard, extras, aisles and categories. */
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
    categories: await getCategories(),
    plan: await db.plan.toArray(),
    extras: await db.extras.toArray(),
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
  await db.transaction('rw', [db.recipes, db.catalog, db.plan, db.checked, db.settings, db.pantry, db.extras], async () => {
    await db.recipes.clear();
    await db.catalog.clear();
    await db.plan.clear();
    await db.checked.clear();
    await db.recipes.bulkPut(recipes);
    await db.catalog.bulkPut(data.catalog ?? []);
    if (Array.isArray(data.aisles)) await setAisles(data.aisles);
    if (Array.isArray(data.categories)) await setCategories(data.categories);
    if (Array.isArray(data.plan)) await db.plan.bulkPut(data.plan);
    if (Array.isArray(data.extras)) {
      await db.extras.clear();
      await db.extras.bulkPut(data.extras);
    }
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

const fileName = () => `pimlo-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;

async function markSaved(): Promise<void> {
  await db.settings.put({ key: 'lastBackup', value: Date.now() });
  await db.settings.delete('backupSnoozedUntil');
}

/**
 * Send the backup out of the phone: on Android this opens the share menu (Drive, Gmail, WhatsApp…).
 * Where sharing files isn't possible, the file is downloaded instead.
 */
export async function shareBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await exportBackup();
  const file = new File([blob], fileName(), { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde Pimlo' });
      await markSaved();
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // Sharing failed for another reason: fall back to a download.
    }
  }
  downloadBlob(blob);
  await markSaved();
  return 'downloaded';
}

/** Save the backup in the phone's Downloads folder. */
export async function downloadBackup(): Promise<void> {
  downloadBlob(await exportBackup());
  await markSaved();
}

function downloadBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface BackupStatus {
  last?: number;
  /** Days since the last backup, undefined if never. */
  days?: number;
  remind: boolean;
}

/** Whether to remind: there are recipes, and no backup for a month (or never), unless put off. */
export function backupStatus(last: number | undefined, snoozedUntil: number | undefined, recipeCount: number, now = Date.now()): BackupStatus {
  const days = last === undefined ? undefined : Math.floor((now - last) / DAY);
  const due = days === undefined || days >= REMIND_AFTER_DAYS;
  return { last, days, remind: recipeCount > 0 && due && !(snoozedUntil && snoozedUntil > now) };
}

export async function getBackupStatus(): Promise<BackupStatus> {
  const [last, snoozed, count] = await Promise.all([db.settings.get('lastBackup'), db.settings.get('backupSnoozedUntil'), db.recipes.count()]);
  return backupStatus(last?.value as number | undefined, snoozed?.value as number | undefined, count);
}

/** "Plus tard": ask again in a week. */
export async function snoozeBackup(): Promise<void> {
  await db.settings.put({ key: 'backupSnoozedUntil', value: Date.now() + 7 * DAY });
}
