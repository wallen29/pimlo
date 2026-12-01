import { useLiveQuery } from 'dexie-react-hooks';
import { db, getAisles, isCurrent } from './db';
import { mondayOf, today } from './domain/week';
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
    const monday = mondayOf(today());
    return buildShoppingList(plan.filter((p) => isCurrent(p, monday)), recipes, catalog, extras, aisles);
  }, []);
}
