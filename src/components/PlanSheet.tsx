import { useState } from 'react';
import { db, planRecipe } from '../db';
import type { PlanEntry, Recipe } from '../domain/types';
import { addDays, fromIso, MEALS, mondayOf, shortDay, today, weekDays, weekLabel, type Meal } from '../domain/week';
import { Sheet } from './Sheet';
import { Icon, Stepper } from './ui';

/**
 * Choose the day and the meal for a recipe. Used from a recipe page (new entry)
 * and from the planning to place or move an existing entry.
 */
export function PlanSheet({
  recipe,
  entry,
  servings: initialServings,
  onClose,
  onDone,
}: {
  recipe: Recipe;
  /** When given, the entry is moved instead of a new one being added. */
  entry?: PlanEntry;
  servings?: number;
  onClose: () => void;
  onDone?: (label: string) => void;
}) {
  const now = today();
  const [monday, setMonday] = useState(mondayOf(entry?.date ?? now));
  const [date, setDate] = useState<string | undefined>(entry ? entry.date : now);
  const [meal, setMeal] = useState<Meal>(entry?.meal ?? (new Date().getHours() < 14 ? 'midi' : 'soir'));
  const [servings, setServings] = useState(entry?.servings ?? initialServings ?? recipe.servings);
  const thisMonday = mondayOf(now);

  const save = async () => {
    if (entry) {
      await db.plan.update(entry.id!, { date, meal: date ? meal : undefined, servings });
    } else {
      await planRecipe(recipe.id!, servings, date, date ? meal : undefined);
    }
    onDone?.(date ? `${shortDay(date)} ${fromIso(date).getDate()} ${meal}` : 'à placer');
    onClose();
  };

  return (
    <Sheet title={entry ? 'Déplacer' : 'Planifier'} onClose={onClose}>
      <p className="sheet-recipe">{recipe.title}</p>

      <div className="week-nav small-nav">
        <button className="icon-btn tiny" aria-label="Semaine précédente" disabled={monday <= thisMonday} onClick={() => setMonday(addDays(monday, -7))}>
          <Icon name="back" size={18} />
        </button>
        <span>{monday === thisMonday ? 'Cette semaine' : weekLabel(monday)}</span>
        <button className="icon-btn tiny" aria-label="Semaine suivante" onClick={() => setMonday(addDays(monday, 7))}>
          <Icon name="next" size={18} />
        </button>
      </div>

      <div className="day-grid" role="radiogroup" aria-label="Jour">
        {weekDays(monday).map((d) => (
          <button
            key={d}
            role="radio"
            aria-checked={date === d}
            className={date === d ? 'day-btn active' : 'day-btn'}
            disabled={d < now}
            onClick={() => setDate(d)}
          >
            <small>{shortDay(d)}</small>
            <strong>{fromIso(d).getDate()}</strong>
          </button>
        ))}
      </div>

      <div className="segmented" role="radiogroup" aria-label="Repas">
        {MEALS.map((m) => (
          <button key={m.value} role="radio" aria-checked={meal === m.value} className={meal === m.value && date ? 'active' : ''} disabled={!date} onClick={() => setMeal(m.value)}>
            {m.label}
          </button>
        ))}
      </div>

      <button className={date ? 'btn ghost small no-day' : 'btn ghost small no-day active'} onClick={() => setDate(undefined)}>
        {date ? 'Pas encore de jour précis' : '✓ Pas encore de jour précis'}
      </button>

      <div className="sheet-footer">
        <Stepper value={servings} onChange={setServings} label="Nombre de personnes" />
        <button className="btn primary" onClick={save}>
          {entry ? 'Déplacer' : 'Ajouter'}
        </button>
      </div>
    </Sheet>
  );
}
