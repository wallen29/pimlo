import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useShoppingList } from '../useShoppingList';
import { EmptyState, Header, Icon } from '../components/ui';

export default function ShoppingPage() {
  const sections = useShoppingList();
  const checked = useLiveQuery(async () => new Set((await db.checked.toArray()).map((c) => c.id)), []);

  if (!sections || !checked) return null;
  const all = sections.flatMap((s) => s.lines);
  const done = all.filter((l) => checked.has(l.id)).length;

  const toggle = async (id: string) => {
    if (checked.has(id)) await db.checked.delete(id);
    else await db.checked.put({ id });
  };

  return (
    <>
      <Header
        title="Liste de courses"
        large
        overline={all.length ? `${all.length - done} article${all.length - done > 1 ? 's' : ''} à prendre` : undefined}
        action={
          done > 0 ? (
            <button className="btn ghost small" onClick={() => db.checked.clear()}>
              Tout décocher
            </button>
          ) : null
        }
      />
      <main className="page shopping">
        {all.length === 0 ? (
          <EmptyState title="La liste est vide">
            <p className="muted">Choisis des recettes pour la semaine, la liste se remplit toute seule.</p>
            <Link to="/semaine" className="btn primary">
              Préparer ma semaine
            </Link>
          </EmptyState>
        ) : (
          <>
            <div className="progress" aria-label={`${done} articles sur ${all.length}`}>
              <div className="progress-bar" style={{ width: `${(done / all.length) * 100}%` }} />
              <span>
                {done} / {all.length}
              </span>
            </div>
            {done === all.length && <p className="all-done">Tout est dans le panier.</p>}
            {sections.map((section) => {
              // Checked items sink to the bottom of their aisle.
              const lines = [...section.lines].sort((a, b) => Number(checked.has(a.id)) - Number(checked.has(b.id)));
              const left = lines.filter((l) => !checked.has(l.id)).length;
              return (
                <section key={section.aisle} className={left === 0 ? 'aisle done' : 'aisle'}>
                  <h3>
                    {section.aisle} <small>{left > 0 ? left : <Icon name="check" size={16} />}</small>
                  </h3>
                  <ul>
                    {lines.map((line) => {
                      const isChecked = checked.has(line.id);
                      return (
                        <li key={line.id} className={isChecked ? 'checked' : ''}>
                          <button className="line" role="checkbox" aria-checked={isChecked} onClick={() => toggle(line.id)}>
                            <span className="box">{isChecked && <Icon name="check" size={16} />}</span>
                            <span className="line-body">
                              <span className="line-main">
                                <span className="line-label">{line.label}</span>
                                {line.amounts.length > 0 && <span className="line-qty">{line.amounts.join(' + ')}</span>}
                              </span>
                              {line.recipes.length > 0 && <span className="line-sub">{line.recipes.join(', ')}</span>}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </>
        )}
      </main>
    </>
  );
}
