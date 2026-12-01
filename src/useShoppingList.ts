import { useLiveQuery } from 'dexie-react-hooks';
import { db, getAisles, isCurrent } from './db';
import { mondayOf, today } from './domain/week';
import { buildShopping } from './domain/shoppingList';

/** The shopping list, recomputed live whenever recipes, the planning, the cupboard or settings change. */
export function useShoppingList() {
  return useLiveQuery(async () => {
    const [plan, recipes, catalog, extras, aisles, pantry, checked] = await Promise.all([
      db.plan.toArray(),
      db.recipes.toArray(),
      db.catalog.toArray(),
      db.extras.toArray(),
      getAisles(),
      db.pantry.toArray(),
      db.checked.toArray(),
    ]);
    const monday = mondayOf(today());
    return buildShopping(
      plan.filter((p) => isCurrent(p, monday)),
      recipes,
      catalog,
      extras,
      aisles,
      pantry,
      new Set(checked.map((c) => c.id)),
    );
  }, []);
}
