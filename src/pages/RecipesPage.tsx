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
    <Link to={`/recette/${recipe.id}`} className="recipe-card">
      <div className={photo ? 'cover' : 'cover placeholder'} aria-hidden="true">
        {photo ? <img src={photo} alt="" /> : <span>{recipe.title}</span>}
        {planned && <span className="cover-badge">Cette semaine</span>}
      </div>
      <div className="recipe-card-body">
        {recipe.category && <p className="overline">{recipe.category}</p>}
        <h2>{recipe.title}</h2>
        <p className="meta-line">
          {[`${recipe.servings} pers.`, `${recipe.ingredients.length} ingrédients`, minutes ? `${minutes} min` : null]
            .filter(Boolean)
            .join('  ·  ')}
        </p>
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
        <div className="recipe-grid">
          {filtered.map((r) => (
            <RecipeCard key={r.id} recipe={r} planned={plannedIds.has(r.id!)} />
          ))}
        </div>
      </main>
    </>
  );
}
