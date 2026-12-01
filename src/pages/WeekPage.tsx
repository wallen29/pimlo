import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getAisles } from '../db';
import { guessAisle } from '../domain/guessAisle';
import type { PlanEntry, Recipe } from '../domain/types';
import { addDays, dayLabel, MEALS, mondayOf, today, weekDays, weekLabel, type Meal } from '../domain/week';
import { Header, Icon } from '../components/ui';
import { PlanSheet } from '../components/PlanSheet';
import { RecipePickerSheet } from '../components/RecipePickerSheet';

function MiniStepper({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <span className="mini-stepper" role="group" aria-label={label}>
      <button aria-label="Moins" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        −
      </button>
      <span>{value}</span>
      <button aria-label="Plus" onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  );
}

function PlannedMeal({ entry, recipe, onMove }: { entry: PlanEntry; recipe: Recipe; onMove: () => void }) {
  return (
    <div className="planned-meal">
      <Link to={`/recette/${recipe.id}`} className="planned-title">
        {recipe.title}
      </Link>
      <MiniStepper value={entry.servings} onChange={(v) => db.plan.update(entry.id!, { servings: v })} label={`Personnes pour ${recipe.title}`} />
      <button className="icon-btn tiny" aria-label={`Déplacer ${recipe.title}`} onClick={onMove}>
        <Icon name="calendar" size={16} />
      </button>
      <button className="icon-btn tiny" aria-label={`Retirer ${recipe.title}`} onClick={() => db.plan.delete(entry.id!)}>
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

export default function WeekPage() {
  const now = today();
  const thisMonday = mondayOf(now);
  const [monday, setMonday] = useState(thisMonday);
  const plan = useLiveQuery(() => db.plan.toArray(), []);
  const recipes = useLiveQuery(() => db.recipes.toArray(), []);
  const extras = useLiveQuery(() => db.extras.toArray(), []);
  const aisles = useLiveQuery(getAisles, []);
  const [extraLabel, setExtraLabel] = useState('');
  const [extraAisle, setExtraAisle] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [picking, setPicking] = useState<{ date: string; meal: Meal } | null>(null);
  const [moving, setMoving] = useState<PlanEntry | null>(null);

  if (!plan || !recipes || !extras || !aisles) return null;
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const entries = plan.filter((p) => byId.has(p.recipeId));
  const days = weekDays(monday);
  const unplaced = entries.filter((p) => !p.date);
  const inWeek = entries.filter((p) => p.date && p.date >= days[0] && p.date <= days[6]);
  const slot = (date: string, meal: Meal) => inWeek.filter((p) => p.date === date && p.meal === meal);
  const upcoming = entries.filter((p) => !p.date || p.date >= thisMonday);

  const addExtra = async () => {
    const label = extraLabel.trim();
    if (!label) return;
    await db.extras.add({ label, aisle: extraAisle || guessAisle(label) });
    setExtraLabel('');
    setExtraAisle('');
  };

  const clearAll = async () => {
    await db.transaction('rw', db.plan, db.extras, db.checked, async () => {
      await db.plan.clear();
      await db.extras.clear();
      await db.checked.clear();
    });
    setConfirmClear(false);
  };

  const mealsThisWeek = inWeek.length;

  return (
    <>
      <Header
        title="Planning"
        large
        overline={mealsThisWeek ? `${mealsThisWeek} repas prévu${mealsThisWeek > 1 ? 's' : ''}` : 'Rien de prévu'}
      />
      <main className="page planning">
        <div className="week-nav">
          <button className="icon-btn" aria-label="Semaine précédente" onClick={() => setMonday(addDays(monday, -7))}>
            <Icon name="back" />
          </button>
          <div className="week-nav-label">
            <strong>{monday === thisMonday ? 'Cette semaine' : monday === addDays(thisMonday, 7) ? 'Semaine prochaine' : weekLabel(monday)}</strong>
            <small>{weekLabel(monday)}</small>
          </div>
          <button className="icon-btn" aria-label="Semaine suivante" onClick={() => setMonday(addDays(monday, 7))}>
            <Icon name="next" />
          </button>
        </div>

        {unplaced.length > 0 && (
          <section className="unplaced">
            <h3>À placer</h3>
            <p className="muted small">Choisies pour la semaine, sans jour précis.</p>
            {unplaced.map((p) => (
              <PlannedMeal key={p.id} entry={p} recipe={byId.get(p.recipeId)!} onMove={() => setMoving(p)} />
            ))}
          </section>
        )}

        <div className="days">
          {days.map((d) => (
            <section key={d} className={d === now ? 'day today' : d < now ? 'day past' : 'day'}>
              <h3>
                {dayLabel(d)}
                {d === now && <span className="today-pill">Aujourd'hui</span>}
              </h3>
              {MEALS.map((m) => {
                const meals = slot(d, m.value);
                return (
                  <div key={m.value} className="slot">
                    <span className="slot-label">{m.label}</span>
                    <div className="slot-body">
                      {meals.map((p) => (
                        <PlannedMeal key={p.id} entry={p} recipe={byId.get(p.recipeId)!} onMove={() => setMoving(p)} />
                      ))}
                      <button className="slot-add" onClick={() => setPicking({ date: d, meal: m.value })} aria-label={`Ajouter un plat ${dayLabel(d)} ${m.label}`}>
                        <Icon name="plus" size={16} /> {meals.length ? 'Autre plat' : 'Ajouter'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          ))}
        </div>

        <section>
          <h3>Autres articles</h3>
          <p className="muted small">Ce qui ne vient pas d'une recette : lessive, papier toilette, café…</p>
          <form
            className="extra-form"
            onSubmit={(e) => {
              e.preventDefault();
              addExtra();
            }}
          >
            <input value={extraLabel} onChange={(e) => setExtraLabel(e.target.value)} placeholder="Ex. : lessive" aria-label="Article" />
            <select value={extraAisle} onChange={(e) => setExtraAisle(e.target.value)} aria-label="Rayon">
              <option value="">Rayon auto</option>
              {aisles.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <button className="btn primary small" type="submit" disabled={!extraLabel.trim()}>
              Ajouter
            </button>
          </form>
          {extras.length > 0 && (
            <ul className="extras">
              {extras.map((x) => (
                <li key={x.id}>
                  <span>
                    {x.label.charAt(0).toUpperCase() + x.label.slice(1)} <small className="muted">· {x.aisle}</small>
                  </span>
                  <button className="icon-btn tiny" aria-label={`Retirer ${x.label}`} onClick={() => db.extras.delete(x.id!)}>
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {(upcoming.length > 0 || extras.length > 0) && (
          <div className="week-footer">
            <Link to="/courses" className="btn primary block">
              <Icon name="cart" size={18} /> Voir la liste de courses
            </Link>
            <p className="muted small center">La liste reprend tous les repas à partir de cette semaine.</p>
            {confirmClear ? (
              <div className="confirm">
                <span>Vider tout le planning et la liste ?</span>
                <button className="btn" onClick={() => setConfirmClear(false)}>
                  Annuler
                </button>
                <button className="btn danger" onClick={clearAll}>
                  Vider
                </button>
              </div>
            ) : (
              <button className="btn ghost block" onClick={() => setConfirmClear(true)}>
                Tout vider
              </button>
            )}
          </div>
        )}
      </main>

      {picking && <RecipePickerSheet date={picking.date} meal={picking.meal} onClose={() => setPicking(null)} />}
      {moving && byId.get(moving.recipeId) && (
        <PlanSheet recipe={byId.get(moving.recipeId)!} entry={moving} onClose={() => setMoving(null)} />
      )}
    </>
  );
}
