import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, planRecipe } from '../db';
import { ingredientKey } from '../domain/normalize';
import { dayLabel, type Meal } from '../domain/week';
import { useObjectUrl } from '../useObjectUrl';
import type { Recipe } from '../domain/types';
import { Sheet } from './Sheet';
import { Icon } from './ui';

function Row({ recipe, onPick }: { recipe: Recipe; onPick: () => void }) {
  const photo = useObjectUrl(recipe.photo);
  return (
    <button className="pick-row" onClick={onPick}>
      <span className={photo ? 'cover tiny' : 'cover tiny placeholder'} aria-hidden="true">
        {photo ? <img src={photo} alt="" /> : <span>{recipe.title.charAt(0).toUpperCase()}</span>}
      </span>
      <span className="pick-text">
        <strong>{recipe.title}</strong>
        <small>{[recipe.category, `${recipe.servings} pers.`].filter(Boolean).join(' · ')}</small>
      </span>
      <Icon name="plus" size={18} />
    </button>
  );
}

/** Pick a recipe for a given day and meal of the planning. */
export function RecipePickerSheet({ date, meal, onClose }: { date: string; meal: Meal; onClose: () => void }) {
  const recipes = useLiveQuery(() => db.recipes.orderBy('title').toArray(), []);
  const [query, setQuery] = useState('');
  const q = ingredientKey(query);
  const shown = recipes?.filter((r) => !q || ingredientKey(`${r.title} ${r.category ?? ''}`).includes(q)) ?? [];

  return (
    <Sheet title={`${dayLabel(date)}, ${meal}`} onClose={onClose}>
      <label className="search">
        <Icon name="search" size={18} />
        <input type="search" placeholder="Chercher une recette…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="pick-list">
        {shown.map((r) => (
          <Row
            key={r.id}
            recipe={r}
            onPick={async () => {
              await planRecipe(r.id!, r.servings, date, meal);
              onClose();
            }}
          />
        ))}
        {recipes && shown.length === 0 && <p className="muted center">Aucune recette trouvée.</p>}
      </div>
    </Sheet>
  );
}
