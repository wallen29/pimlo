import type { Unit } from './units';
import type { Meal } from './week';

export interface Ingredient {
  name: string;
  /** Absent for "sel, poivre" style ingredients. */
  quantity?: number;
  unit: Unit;
}

export interface Recipe {
  id?: number;
  title: string;
  servings: number;
  ingredients: Ingredient[];
  steps: string[];
  prepMinutes?: number;
  cookMinutes?: number;
  category?: string;
  tags: string[];
  photo?: Blob;
  source?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/** One known ingredient name and the aisle it lives in. Keyed by normalized name. */
export interface CatalogEntry {
  key: string;
  label: string;
  aisle: string;
}

/** A recipe picked for the week, with the number of people to cook for. */
export interface PlanEntry {
  id?: number;
  recipeId: number;
  servings: number;
  /** Local day "YYYY-MM-DD"; absent = picked for the week without a day yet ("À placer"). */
  date?: string;
  meal?: Meal;
}

/** A shopping item not coming from a recipe (lessive, papier toilette...). */
export interface ExtraItem {
  id?: number;
  label: string;
  aisle: string;
}

/** What's left of a product at home. */
export type PantryState = 'stock' | 'low' | 'out';

/** A product tracked in the cupboard. Keyed by normalized name, like the catalog. */
export interface PantryItem {
  key: string;
  label: string;
  aisle: string;
  state: PantryState;
  /** Basics (sel, huile…): never on the list while in stock. */
  staple?: boolean;
  /** State before it was checked in the shop, to undo an unchecking. */
  before?: PantryState;
  /** Best-before date "YYYY-MM-DD" of the oldest pack, optional. */
  expires?: string;
  /** Date dropped when it was checked in the shop (the new pack has its own), to undo an unchecking. */
  beforeExpires?: string;
}

/** Default recipe categories; the user can rename, reorder, add and delete them in Réglages. */
export const CATEGORIES = ['Apéritif', 'Entrée', 'Plat', 'Accompagnement', 'Dessert', 'Petit-déjeuner', 'Boisson'];

export const DEFAULT_AISLES = [
  'Fruits et légumes',
  'Boucherie et poissonnerie',
  'Crèmerie et fromages',
  'Épicerie salée',
  'Épicerie sucrée',
  'Conserves',
  'Surgelés',
  'Boulangerie',
  'Boissons',
  'Hygiène et entretien',
  'Divers',
];

export const FALLBACK_AISLE = 'Divers';
