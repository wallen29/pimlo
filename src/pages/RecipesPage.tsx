import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getCategories, isCurrent } from '../db';
import type { Recipe } from '../domain/types';
import { ingredientKey } from '../domain/normalize';
import { EmptyState, Header, Icon } from '../components/ui';
import { useObjectUrl } from '../useObjectUrl';
import { BackupReminder } from '../components/BackupReminder';
import { mondayOf, today } from '../domain/week';

function matches(recipe: Recipe, query: string): boolean {
  const q = ingredientKey(query);
  if (!q) return true;
  const haystack = [recipe.title, recipe.category ?? '', ...recipe.tags, ...recipe.ingredients.map((i) => i.name)]
    .map(ingredientKey)
    .join(' | ');
  return q.split(' ').every((word) => haystack.includes(word));
}

function RecipeCard({ recipe, planned }: { recipe: Recipe; planned: boolean }) {
  const photo = useObjectUrl(recipe.photo);
  const minutes = (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0);
  return (
    <Link to={`/recette/${recipe.id}`} className="recipe-card">
      <div className={photo ? 'cover' : 'cover placeholder'} aria-hidden="true">
        {photo ? <img src={photo} alt="" /> : <span>{recipe.title.charAt(0).toUpperCase()}</span>}
      </div>
      <div className="recipe-card-body">
        {recipe.category && <p className="overline">{recipe.category}</p>}
        <h2>{recipe.title}</h2>
        <p className="meta-line">
          {[`${recipe.servings} pers.`, `${recipe.ingredients.length} ingrédients`, minutes ? `${minutes} min` : null]
            .filter(Boolean)
            .join('  ·  ')}
        </p>
        {planned && <span className="planned">Au planning</span>}
      </div>
    </Link>
  );
}

export default function RecipesPage() {
  const [query, setQuery] = useState('');
  const recipes = useLiveQuery(() => db.recipes.orderBy('title').toArray(), []);
  const plan = useLiveQuery(() => db.plan.toArray(), []);
  const thisMonday = mondayOf(today());
  const plannedIds = new Set(plan?.filter((p) => isCurrent(p, thisMonday)).map((p) => p.recipeId));
  const categories = useLiveQuery(getCategories, []);
  const [category, setCategory] = useState<string | null>(() => {
    try {
      return localStorage.getItem('pimlo.category');
    } catch {
      return null;
    }
  });
  const pickCategory = (c: string | null) => {
    setCategory(c);
    try {
      if (c) localStorage.setItem('pimlo.category', c);
      else localStorage.removeItem('pimlo.category');
    } catch {
      /* private mode: the filter just isn't remembered */
    }
  };

  const NONE = '__none__';
  const countOf = (c: string) => recipes?.filter((r) => (c === NONE ? !r.category : r.category === c)).length ?? 0;
  // Chips: the user's categories that have recipes, plus any category a recipe still uses, plus "Sans catégorie".
  const used = new Set(recipes?.map((r) => r.category).filter(Boolean) as string[]);
  const chips = [
    ...(categories ?? []).filter((c) => used.has(c)),
    ...[...used].filter((c) => !categories?.includes(c)),
    ...(countOf(NONE) > 0 && used.size > 0 ? [NONE] : []),
  ];
  const active = category && chips.includes(category) ? category : null;
  const filtered =
    recipes?.filter(
      (r) => matches(r, query) && (!active || (active === NONE ? !r.category : r.category === active)),
    ) ?? [];

  return (
    <>
      <Header
        title="Mes recettes"
        large
        overline={recipes ? `${recipes.length} recette${recipes.length > 1 ? 's' : ''}` : undefined}
        action={
          <Link to="/recette/nouvelle" className="icon-btn primary" aria-label="Nouvelle recette">
            <Icon name="plus" />
          </Link>
        }
      />
      <main className="page">
        <BackupReminder />
        <label className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Chercher une recette, un ingrédient…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {chips.length > 1 && (
          <div className="chips" role="tablist" aria-label="Catégories">
            <button role="tab" aria-selected={!active} className={!active ? 'chip active' : 'chip'} onClick={() => pickCategory(null)}>
              Toutes <span>{recipes?.length}</span>
            </button>
            {chips.map((c) => (
              <button key={c} role="tab" aria-selected={active === c} className={active === c ? 'chip active' : 'chip'} onClick={() => pickCategory(c)}>
                {c === NONE ? 'Sans catégorie' : c} <span>{countOf(c)}</span>
              </button>
            ))}
          </div>
        )}
        {recipes && recipes.length === 0 && (
          <EmptyState title="Aucune recette pour l'instant">
            <Link to="/recette/nouvelle" className="btn primary">
              Ajouter ma première recette
            </Link>
          </EmptyState>
        )}
        {recipes && recipes.length > 0 && filtered.length === 0 && (
          <EmptyState title={query ? `Rien ne correspond à « ${query} »` : 'Aucune recette dans cette catégorie'} />
        )}
        <div className="recipe-grid">
          {filtered.map((r) => (
            <RecipeCard key={r.id} recipe={r} planned={plannedIds.has(r.id!)} />
          ))}
        </div>
      </main>
    </>
  );
}
