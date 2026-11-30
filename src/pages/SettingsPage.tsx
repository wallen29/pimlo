import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getAisles, setAisles } from '../db';
import { exportBackup, importBackup, mergeRecipes } from '../backup';
import { FALLBACK_AISLE } from '../domain/types';
import { Header, Icon } from '../components/ui';

function AislesEditor({ aisles }: { aisles: string[] }) {
  const [newAisle, setNewAisle] = useState('');

  const move = (i: number, delta: number) => {
    const j = i + delta;
    if (j < 0 || j >= aisles.length) return;
    const next = [...aisles];
    [next[i], next[j]] = [next[j], next[i]];
    setAisles(next);
  };

  const rename = async (i: number, name: string) => {
    const old = aisles[i];
    const clean = name.trim();
    if (!clean || clean === old || aisles.includes(clean)) return;
    const next = [...aisles];
    next[i] = clean;
    await db.transaction('rw', db.settings, db.catalog, db.extras, async () => {
      await setAisles(next);
      await db.catalog.where('aisle').equals(old).modify({ aisle: clean });
      await db.extras.filter((x) => x.aisle === old).modify({ aisle: clean });
    });
  };

  const remove = async (i: number) => {
    const old = aisles[i];
    if (old === FALLBACK_AISLE) return;
    await db.transaction('rw', db.settings, db.catalog, db.extras, async () => {
      await setAisles(aisles.filter((_, k) => k !== i));
      await db.catalog.where('aisle').equals(old).modify({ aisle: FALLBACK_AISLE });
      await db.extras.filter((x) => x.aisle === old).modify({ aisle: FALLBACK_AISLE });
    });
  };

  return (
    <section>
      <h3>Rayons</h3>
      <p className="muted small">Range-les dans l'ordre où tu les parcours dans ton magasin : la liste suivra cet ordre.</p>
      <ul className="aisles">
        {aisles.map((a, i) => (
          <li key={a}>
            <input defaultValue={a} aria-label={`Nom du rayon ${a}`} onBlur={(e) => rename(i, e.target.value)} />
            <button className="icon-btn tiny" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)}>
              <Icon name="up" size={16} />
            </button>
            <button className="icon-btn tiny" aria-label="Descendre" disabled={i === aisles.length - 1} onClick={() => move(i, 1)}>
              <Icon name="down" size={16} />
            </button>
            <button className="icon-btn tiny" aria-label={`Supprimer ${a}`} disabled={a === FALLBACK_AISLE} onClick={() => remove(i)}>
              <Icon name="trash" size={16} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="extra-form"
        onSubmit={(e) => {
          e.preventDefault();
          const clean = newAisle.trim();
          if (clean && !aisles.includes(clean)) setAisles([...aisles, clean]);
          setNewAisle('');
        }}
      >
        <input value={newAisle} onChange={(e) => setNewAisle(e.target.value)} placeholder="Nouveau rayon" aria-label="Nouveau rayon" />
        <button className="btn small" type="submit" disabled={!newAisle.trim()}>
          Ajouter
        </button>
      </form>
    </section>
  );
}

function CatalogEditor({ aisles }: { aisles: string[] }) {
  const catalog = useLiveQuery(() => db.catalog.orderBy('label').toArray(), []);
  const [filter, setFilter] = useState('');
  if (!catalog) return null;
  const shown = catalog.filter((c) => c.label.toLowerCase().includes(filter.toLowerCase()));
  return (
    <section>
      <h3>Ingrédients connus ({catalog.length})</h3>
      <p className="muted small">Pimlo devine le rayon de chaque nouvel ingrédient. Corrige-le ici si besoin, il s'en souviendra.</p>
      {catalog.length > 8 && (
        <input className="filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrer…" aria-label="Filtrer les ingrédients" />
      )}
      <ul className="catalog">
        {shown.map((c) => (
          <li key={c.key}>
            <span>{c.label}</span>
            <select value={aisles.includes(c.aisle) ? c.aisle : FALLBACK_AISLE} onChange={(e) => db.catalog.update(c.key, { aisle: e.target.value })} aria-label={`Rayon de ${c.label}`}>
              {aisles.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ImportSection() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  return (
    <section>
      <h3>Importer des recettes</h3>
      <p className="muted small">Ajoute les recettes d'un fichier Pimlo à celles déjà présentes. Rien n'est effacé, et une recette déjà présente n'est pas ajoutée deux fois.</p>
      <button className="btn primary" onClick={() => fileInput.current?.click()}>
        Choisir un fichier…
      </button>
      <input
        ref={fileInput}
        type="file"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            const { added, skipped } = await mergeRecipes(file);
            const parts = [];
            if (added.length) parts.push(`Ajouté : ${added.join(', ')}.`);
            if (skipped.length) parts.push(`Déjà présent : ${skipped.join(', ')}.`);
            setMessage(parts.join(' ') || 'Aucune recette dans ce fichier.');
          } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Fichier illisible.');
          }
        }}
      />
      {message && (
        <p className="small" role="status">
          {message}
        </p>
      )}
    </section>
  );
}

function BackupSection() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');

  const download = async () => {
    const blob = await exportBackup();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pimlo-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage('Sauvegarde téléchargée.');
  };

  return (
    <section>
      <h3>Sauvegarde</h3>
      <p className="muted small">Tes recettes sont stockées sur ce téléphone. Télécharge une sauvegarde de temps en temps, et pour changer de téléphone.</p>
      <div className="row">
        <button className="btn" onClick={download}>
          Télécharger une sauvegarde
        </button>
        <button className="btn ghost" onClick={() => fileInput.current?.click()}>
          Tout restaurer…
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          if (!window.confirm('Remplacer toutes tes recettes par celles de la sauvegarde ?')) return;
          try {
            const n = await importBackup(file);
            setMessage(`${n} recette${n > 1 ? 's' : ''} restaurée${n > 1 ? 's' : ''}.`);
          } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Fichier illisible.');
          }
        }}
      />
      {message && <p className="small" role="status">{message}</p>}
    </section>
  );
}

export default function SettingsPage() {
  const aisles = useLiveQuery(getAisles, []);
  if (!aisles) return null;
  return (
    <>
      <Header title="Réglages" large />
      <main className="page settings">
        <AislesEditor aisles={aisles} />
        <CatalogEditor aisles={aisles} />
        <ImportSection />
        <BackupSection />
        <p className="muted small center">Pimlo v{__APP_VERSION__}</p>
      </main>
    </>
  );
}
