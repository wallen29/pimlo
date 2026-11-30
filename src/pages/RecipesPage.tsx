import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { Recipe } from '../domain/types';
import { ingredientKey } from '../domain/normalize';
import { EmptyState, Header, Icon } from '../components/ui';
import { useObjectUrl } from '../useObjectUrl';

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
    <Link to={`/recette/${recipe.id}`} className="card recipe-card">
      <div className="thumb" aria-hidden="true">
        {photo ? <img src={photo} alt="" /> : <span>{recipe.title.charAt(0).toUpperCase()}</span>}
      </div>
      <div className="recipe-card-body">
        <strong>{recipe.title}</strong>
        <span className="muted">
          {[recipe.category, `${recipe.ingredients.length} ingrédients`, minutes ? `${minutes} min` : null]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {planned && <span className="pill">Dans la semaine</span>}
      </div>
    </Link>
  );
}

export default function RecipesPage() {
  const [query, setQuery] = useState('');
  const recipes = useLiveQuery(() => db.recipes.orderBy('title').toArray(), []);
  const plan = useLiveQuery(() => db.plan.toArray(), []);
  const plannedIds = new Set(plan?.map((p) => p.recipeId));
  const filtered = recipes?.filter((r) => matches(r, query)) ?? [];

  return (
    <>
      <Header
        title="Pimlo"
        action={
          <Link to="/recette/nouvelle" className="icon-btn primary" aria-label="Nouvelle recette">
            <Icon name="plus" />
          </Link>
        }
      />
      <main className="page">
        <label className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Chercher une recette, un ingrédient…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {recipes && recipes.length === 0 && (
          <EmptyState title="Aucune recette pour l'instant">
            <Link to="/recette/nouvelle" className="btn primary">
              Ajouter ma première recette
            </Link>
          </EmptyState>
        )}
        {recipes && recipes.length > 0 && filtered.length === 0 && (
          <EmptyState title={`Rien ne correspond à « ${query} »`} />
        )}
        <div className="list">
          {filtered.map((r) => (
            <RecipeCard key={r.id} recipe={r} planned={plannedIds.has(r.id!)} />
          ))}
        </div>
      </main>
    </>
  );
}
