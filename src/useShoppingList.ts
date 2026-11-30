import { useLiveQuery } from 'dexie-react-hooks';
import { db, getAisles } from './db';
import { buildShoppingList } from './domain/shoppingList';

/** The shopping list, recomputed live whenever recipes, the week or settings change. */
export function useShoppingList() {
  return useLiveQuery(async () => {
    const [plan, recipes, catalog, extras, aisles] = await Promise.all([
      db.plan.toArray(),
      db.recipes.toArray(),
      db.catalog.toArray(),
      db.extras.toArray(),
      getAisles(),
    ]);
    return buildShoppingList(plan, recipes, catalog, extras, aisles);
  }, []);
}
