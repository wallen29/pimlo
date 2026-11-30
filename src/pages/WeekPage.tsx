import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getAisles } from '../db';
import { guessAisle } from '../domain/guessAisle';
import { EmptyState, Header, Icon, Stepper } from '../components/ui';

export default function WeekPage() {
  const plan = useLiveQuery(() => db.plan.toArray(), []);
  const recipes = useLiveQuery(() => db.recipes.toArray(), []);
  const extras = useLiveQuery(() => db.extras.toArray(), []);
  const aisles = useLiveQuery(getAisles, []);
  const [extraLabel, setExtraLabel] = useState('');
  const [extraAisle, setExtraAisle] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  if (!plan || !recipes || !extras || !aisles) return null;
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const entries = plan.filter((p) => byId.has(p.recipeId));

  const addExtra = async () => {
    const label = extraLabel.trim();
    if (!label) return;
    await db.extras.add({ label, aisle: extraAisle || guessAisle(label) });
    setExtraLabel('');
    setExtraAisle('');
  };

  const clearWeek = async () => {
    await db.transaction('rw', db.plan, db.extras, db.checked, async () => {
      await db.plan.clear();
      await db.extras.clear();
      await db.checked.clear();
    });
    setConfirmClear(false);
  };

  return (
    <>
      <Header
        title="Ma semaine"
        large
        overline={entries.length ? `${entries.length} recette${entries.length > 1 ? 's' : ''} au menu` : 'Rien au menu'}
      />
      <main className="page">
        {entries.length === 0 && (
          <EmptyState title="Aucune recette choisie">
            <p className="muted">Ouvre une recette et appuie sur « Ajouter à la semaine ».</p>
            <Link to="/" className="btn primary">
              Voir mes recettes
            </Link>
          </EmptyState>
        )}

        <div className="list">
          {entries.map((p) => {
            const r = byId.get(p.recipeId)!;
            return (
              <div className="card week-item" key={p.id}>
                <Link to={`/recette/${r.id}`} className="week-title">
                  {r.title}
                </Link>
                <div className="week-controls">
                  <Stepper value={p.servings} onChange={(v) => db.plan.update(p.id!, { servings: v })} label={`Personnes pour ${r.title}`} />
                  <button className="icon-btn" aria-label={`Retirer ${r.title}`} onClick={() => db.plan.delete(p.id!)}>
                    <Icon name="close" />
                  </button>
                </div>
              </div>
            );
          })}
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

        {(entries.length > 0 || extras.length > 0) && (
          <div className="week-footer">
            <Link to="/courses" className="btn primary block">
              <Icon name="cart" size={18} /> Voir la liste de courses
            </Link>
            {confirmClear ? (
              <div className="confirm">
                <span>Vider la semaine et la liste ?</span>
                <button className="btn" onClick={() => setConfirmClear(false)}>
                  Annuler
                </button>
                <button className="btn danger" onClick={clearWeek}>
                  Vider
                </button>
              </div>
            ) : (
              <button className="btn ghost block" onClick={() => setConfirmClear(true)}>
                Nouvelle semaine (tout vider)
              </button>
            )}
          </div>
        )}
      </main>
    </>
  );
}
