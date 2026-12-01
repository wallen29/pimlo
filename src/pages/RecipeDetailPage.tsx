import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteRecipe, isCurrent } from '../db';
import { fromIso, mondayOf, shortDay, today } from '../domain/week';
import { PlanSheet } from '../components/PlanSheet';
import { formatIngredientAmount } from '../domain/units';
import { EmptyState, Header, Icon, Stepper } from '../components/ui';
import { useObjectUrl } from '../useObjectUrl';

export default function RecipeDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const recipe = useLiveQuery(async () => (await db.recipes.get(id)) ?? null, [id]);
  const upcoming = useLiveQuery(async () => {
    const monday = mondayOf(today());
    const list = (await db.plan.where('recipeId').equals(id).toArray()).filter((p) => isCurrent(p, monday));
    return list.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.meal ?? '').localeCompare(b.meal ?? ''));
  }, [id]);
  const photo = useObjectUrl(recipe?.photo);
  const [servings, setServings] = useState<number>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [planned, setPlanned] = useState<string>();

  if (recipe === undefined) return null; // loading
  if (recipe === null) {
    return (
      <>
        <Header title="Recette" back />
        <main className="page">
          <EmptyState title="Recette introuvable" />
        </main>
      </>
    );
  }

  const people = servings ?? recipe.servings;
  const factor = people / recipe.servings;

  return (
    <>
      <Header
        title=""
        back
        action={
          <Link to={`/recette/${id}/modifier`} className="icon-btn" aria-label="Modifier">
            <Icon name="edit" />
          </Link>
        }
      />
      <main className="page detail">
        {photo && <img className="hero" src={photo} alt="" />}
        {recipe.category && <p className="overline">{recipe.category}</p>}
        <h2 className="title">{recipe.title}</h2>
        {(recipe.prepMinutes || recipe.cookMinutes) && (
          <dl className="facts">
            {recipe.prepMinutes ? (
              <div>
                <dt>Préparation</dt>
                <dd>{recipe.prepMinutes} min</dd>
              </div>
            ) : null}
            {recipe.cookMinutes ? (
              <div>
                <dt>Cuisson</dt>
                <dd>{recipe.cookMinutes} min</dd>
              </div>
            ) : null}
            <div>
              <dt>Ingrédients</dt>
              <dd>{recipe.ingredients.length}</dd>
            </div>
          </dl>
        )}
        {recipe.tags.length > 0 && (
          <div className="tags">
            {recipe.tags.map((t) => (
              <span key={t} className="pill">
                {t}
              </span>
            ))}
          </div>
        )}

        <div className="plan-box">
          <Stepper value={people} onChange={setServings} label="Nombre de personnes" />
          <button className="btn primary" onClick={() => setPlanning(true)}>
            <Icon name="calendar" size={18} /> Planifier
          </button>
        </div>
        {planned && <p className="plan-done" role="status">✓ Ajouté : {planned}</p>}
        {upcoming && upcoming.length > 0 && (
          <p className="plan-upcoming">
            <Link to="/semaine">Prévu</Link> :{' '}
            {upcoming
              .map((p) => (p.date ? `${shortDay(p.date)} ${fromIso(p.date).getDate()} ${p.meal ?? ''}`.trim() : 'à placer'))
              .join(' · ')}
          </p>
        )}

        <section>
          <h3>Ingrédients</h3>
          <ul className="ingredients">
            {recipe.ingredients.map((ing, i) => (
              <li key={i}>
                <span className="qty">
                  {formatIngredientAmount(ing.quantity === undefined ? undefined : ing.quantity * factor, ing.unit)}
                </span>
                <span>{ing.name}</span>
              </li>
            ))}
          </ul>
        </section>

        {recipe.steps.length > 0 && (
          <section>
            <h3>Étapes</h3>
            <ol className="steps">
              {recipe.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </section>
        )}

        {recipe.notes && (
          <section>
            <h3>Notes</h3>
            <p className="notes">{recipe.notes}</p>
          </section>
        )}

        {recipe.source && (
          <p className="muted small">
            Source :{' '}
            {/^https?:\/\//.test(recipe.source) ? (
              <a href={recipe.source} target="_blank" rel="noreferrer">
                {recipe.source}
              </a>
            ) : (
              recipe.source
            )}
          </p>
        )}

        <div className="danger-zone">
          {confirmDelete ? (
            <>
              <span>Supprimer définitivement cette recette ?</span>
              <button className="btn" onClick={() => setConfirmDelete(false)}>
                Annuler
              </button>
              <button
                className="btn danger"
                onClick={async () => {
                  await deleteRecipe(id);
                  navigate('/', { replace: true });
                }}
              >
                Supprimer
              </button>
            </>
          ) : (
            <button className="btn ghost danger-text" onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" size={18} /> Supprimer la recette
            </button>
          )}
        </div>
      </main>
      {planning && (
        <PlanSheet recipe={recipe} servings={people} onClose={() => setPlanning(false)} onDone={setPlanned} />
      )}
    </>
  );
}
