import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addToPantry, db, getAisles, setPantryState } from '../db';
import { ingredientKey } from '../domain/normalize';
import { expiringSoon, expiry, nextState, PANTRY_STATES, STAPLES, whatCanICook } from '../domain/pantry';
import { addDays, today } from '../domain/week';
import type { PantryItem } from '../domain/types';
import { EmptyState, Header, Icon } from '../components/ui';
import { Sheet } from '../components/Sheet';

type Filter = 'all' | 'buy' | 'staples';

const stateLabel = (item: PantryItem) => PANTRY_STATES.find((s) => s.value === item.state)!.label;

function ExpiryBadge({ date, now }: { date?: string; now: string }) {
  if (!date) return null;
  const e = expiry(date, now);
  return <span className={`expiry ${e.level}`}>{e.label}</span>;
}

function ExpiryField({ item }: { item: PantryItem }) {
  const now = today();
  const set = (expires?: string) => db.pantry.update(item.key, { expires });
  const shortcuts: [string, string][] = [
    ['+3 jours', addDays(now, 3)],
    ['+1 semaine', addDays(now, 7)],
    ['+1 mois', addDays(now, 30)],
  ];
  return (
    <div className="field expiry-field">
      <span>À consommer avant</span>
      <div className="expiry-input">
        <input type="date" value={item.expires ?? ''} min={addDays(now, -30)} onChange={(e) => set(e.target.value || undefined)} aria-label="Date de péremption" />
        {item.expires && <ExpiryBadge date={item.expires} now={now} />}
      </div>
      <div className="expiry-shortcuts">
        {shortcuts.map(([label, date]) => (
          <button key={label} type="button" className={item.expires === date ? 'chip active' : 'chip'} onClick={() => set(date)}>
            {label}
          </button>
        ))}
        {item.expires && (
          <button type="button" className="chip" onClick={() => set(undefined)}>
            Sans date
          </button>
        )}
      </div>
    </div>
  );
}

function AddForm({ known }: { known: { key: string; label: string }[] }) {
  const [label, setLabel] = useState('');
  const q = ingredientKey(label);
  const suggestions = q ? known.filter((k) => k.key.includes(q) && k.key !== q).slice(0, 8) : [];
  const add = async (name: string) => {
    if (!name.trim()) return;
    setLabel('');
    await addToPantry(name);
  };
  return (
    <>
      <form
        className="quick-add"
        onSubmit={(e) => {
          e.preventDefault();
          add(label);
        }}
      >
        <Icon name="plus" size={18} />
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Ajouter un produit (riz, pâtes…)"
          aria-label="Ajouter un produit au placard"
          enterKeyHint="done"
        />
        {label.trim() && (
          <button className="btn primary small" type="submit">
            Ajouter
          </button>
        )}
      </form>
      {suggestions.length > 0 && (
        <div className="suggestions pantry-suggestions">
          {suggestions.map((s) => (
            <button key={s.key} type="button" className="suggestion" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s.label)}>
              {s.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function ItemSheet({ item, aisles, onClose }: { item: PantryItem; aisles: string[]; onClose: () => void }) {
  return (
    <Sheet title={item.label} onClose={onClose}>
      <div className="segmented three" role="radiogroup" aria-label="État">
        {PANTRY_STATES.map((s) => (
          <button
            key={s.value}
            role="radio"
            aria-checked={item.state === s.value}
            className={item.state === s.value ? `active ${s.value}` : ''}
            onClick={() => setPantryState(item.key, s.value)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <button
        className={item.staple ? 'toggle-row on' : 'toggle-row'}
        role="switch"
        aria-checked={!!item.staple}
        onClick={() => db.pantry.update(item.key, { staple: !item.staple })}
      >
        <span>
          <strong>Basique, toujours là</strong>
          <small>Il n'apparaît jamais sur la liste tant qu'il est en stock.</small>
        </span>
        <span className="switch" aria-hidden="true" />
      </button>
      <ExpiryField item={item} />
      <label className="field">
        <span>Rayon</span>
        <select value={item.aisle} onChange={(e) => db.pantry.update(item.key, { aisle: e.target.value })}>
          {(aisles.includes(item.aisle) ? aisles : [item.aisle, ...aisles]).map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <button
        className="btn ghost danger-text block"
        onClick={async () => {
          await db.pantry.delete(item.key);
          onClose();
        }}
      >
        <Icon name="trash" size={18} /> Retirer du placard
      </button>
    </Sheet>
  );
}

export default function PantryPage() {
  const pantry = useLiveQuery(() => db.pantry.toArray(), []);
  const catalog = useLiveQuery(() => db.catalog.toArray(), []);
  const recipes = useLiveQuery(() => db.recipes.toArray(), []);
  const aisles = useLiveQuery(getAisles, []);
  const [filter, setFilter] = useState<Filter>('all');
  const [openKey, setOpenKey] = useState<string | null>(null);

  if (!pantry || !catalog || !recipes || !aisles) return null;

  const inPantry = new Set(pantry.map((p) => p.key));
  const known = catalog.filter((c) => !inPantry.has(c.key)).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  const toBuy = pantry.filter((p) => p.state !== 'stock').length;
  const staples = pantry.filter((p) => p.staple).length;
  const shown = pantry.filter((p) => (filter === 'buy' ? p.state !== 'stock' : filter === 'staples' ? p.staple : true));
  const order = (aisle: string) => (aisles.indexOf(aisle) === -1 ? aisles.length : aisles.indexOf(aisle));
  const sections = [...new Set(shown.map((p) => p.aisle))]
    .sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'fr'))
    .map((aisle) => ({ aisle, items: shown.filter((p) => p.aisle === aisle).sort((a, b) => a.label.localeCompare(b.label, 'fr')) }));
  const now = today();
  const soon = expiringSoon(pantry, now);
  const cookable = pantry.length ? whatCanICook(recipes, pantry, now).filter((c) => c.missing.length <= 3).slice(0, 5) : [];
  const open = pantry.find((p) => p.key === openKey);

  return (
    <>
      <Header
        title="Placard"
        large
        overline={pantry.length ? `${pantry.length} produit${pantry.length > 1 ? 's' : ''}${toBuy ? ` · ${toBuy} à racheter` : ''}` : undefined}
      />
      <main className="page pantry">
        <AddForm known={known} />

        {pantry.length === 0 ? (
          <EmptyState title="Le placard est vide">
            <p className="muted">Note ce que tu as à la maison : ce qui est en stock ne sera plus ajouté à la liste de courses.</p>
            <button className="btn primary" onClick={() => Promise.all(STAPLES.map((s) => addToPantry(s, true)))}>
              Ajouter les basiques
            </button>
            <p className="muted small">Sel, poivre, huile, sucre, farine…</p>
          </EmptyState>
        ) : (
          <>
            {soon.length > 0 && (
              <section className="use-soon">
                <h3>
                  <Icon name="clock" size={18} /> À consommer vite
                </h3>
                <ul>
                  {soon.map((item) => (
                    <li key={item.key}>
                      <button className="pantry-name" onClick={() => setOpenKey(item.key)}>
                        {item.label}
                      </button>
                      <ExpiryBadge date={item.expires} now={now} />
                      <button className="btn small" onClick={() => setPantryState(item.key, 'out')}>
                        Fini
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="chips" role="tablist">
              {(
                [
                  ['all', 'Tout', pantry.length],
                  ['buy', 'À racheter', toBuy],
                  ['staples', 'Basiques', staples],
                ] as const
              ).map(([value, label, n]) => (
                <button key={value} role="tab" aria-selected={filter === value} className={filter === value ? 'chip active' : 'chip'} onClick={() => setFilter(value)}>
                  {label} <span>{n}</span>
                </button>
              ))}
            </div>
            <p className="muted small hint">Touche l'état pour le changer, le nom pour plus d'options.</p>

            {sections.length === 0 && <p className="muted center">Rien ici pour le moment.</p>}
            {sections.map((section) => (
              <section key={section.aisle} className="pantry-aisle">
                <h3>{section.aisle}</h3>
                <ul>
                  {section.items.map((item) => (
                    <li key={item.key}>
                      <button className="pantry-name" onClick={() => setOpenKey(item.key)}>
                        {item.label}
                        {item.staple && (
                          <span className="staple" title="Basique">
                            <Icon name="star" size={14} />
                          </span>
                        )}
                        <ExpiryBadge date={item.state === 'out' ? undefined : item.expires} now={now} />
                      </button>
                      <button
                        className={`state-pill ${item.state}`}
                        aria-label={`${item.label} : ${stateLabel(item)}. Changer l'état`}
                        onClick={() => setPantryState(item.key, nextState(item.state))}
                      >
                        {stateLabel(item)}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            {cookable.length > 0 && (
              <section className="cookable">
                <h3>Avec ce que tu as</h3>
                <p className="muted small">Les recettes pour lesquelles il te manque le moins de choses, celles qui finissent tes produits à consommer vite en premier.</p>
                <ul>
                  {cookable.map(({ recipe, missing, useUp }) => (
                    <li key={recipe.id}>
                      <Link to={`/recette/${recipe.id}`}>
                        <strong>{recipe.title}</strong>
                        {useUp.length > 0 && <small className="use-up">Utilise : {useUp.map((p) => p.label).join(', ')}</small>}
                        <small className={missing.length ? '' : 'ok'}>
                          {missing.length ? `Il manque : ${missing.join(', ')}` : 'Tout est là'}
                        </small>
                      </Link>
                      <Icon name="next" size={18} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
      {open && <ItemSheet item={open} aisles={aisles} onClose={() => setOpenKey(null)} />}
    </>
  );
}
