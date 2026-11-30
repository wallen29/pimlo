import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getCategories, saveRecipe } from '../db';
import type { CatalogEntry, Ingredient, Recipe } from '../domain/types';
import { ingredientKey } from '../domain/normalize';
import { UNIT_CHOICES, type Unit } from '../domain/units';
import { parseIngredientLines, parseQuantity } from '../domain/parseIngredient';
import { resizePhoto } from '../photo';
import { Header, Icon } from '../components/ui';
import { useObjectUrl } from '../useObjectUrl';

interface Row {
  uid: number;
  quantity: string;
  unit: Unit;
  name: string;
}

let nextUid = 1;
const emptyRow = (): Row => ({ uid: nextUid++, quantity: '', unit: 'piece', name: '' });

function toRow(ing: Ingredient): Row {
  return {
    uid: nextUid++,
    quantity: ing.quantity === undefined ? '' : String(ing.quantity).replace('.', ','),
    unit: ing.unit,
    name: ing.name,
  };
}

function toIngredient(row: Row): Ingredient | null {
  const name = row.name.trim();
  if (!name) return null;
  const q = row.quantity.trim() ? parseQuantity(row.quantity) : undefined;
  const hasQty = q !== undefined && Number.isFinite(q) && q > 0;
  return { name, quantity: hasQty ? q : undefined, unit: hasQty ? (row.unit === '' ? 'piece' : row.unit) : '' };
}

/** Known ingredients matching what is being typed, shown as tappable chips under the field. */
function Suggestions({
  typed,
  catalog,
  onPick,
}: {
  typed: string;
  catalog: CatalogEntry[];
  onPick: (label: string) => void;
}) {
  const q = ingredientKey(typed);
  if (!q) return null;
  const matches = catalog
    .filter((c) => c.key !== q && c.key.includes(q))
    .sort((a, b) => Number(!a.key.startsWith(q)) - Number(!b.key.startsWith(q)) || a.label.localeCompare(b.label, 'fr'))
    .slice(0, 6);
  if (matches.length === 0) return null;
  return (
    <div className="suggestions" role="listbox" aria-label="Ingrédients connus">
      {matches.map((c) => (
        <button
          key={c.key}
          type="button"
          role="option"
          aria-selected="false"
          className="suggestion"
          // Keep the focus in the field, so the tap isn't lost to a blur.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(c.label)}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

export default function RecipeEditPage() {
  const params = useParams();
  const id = params.id ? Number(params.id) : undefined;
  const navigate = useNavigate();
  const existing = useLiveQuery(async () => (id ? ((await db.recipes.get(id)) ?? null) : null), [id]);
  const knownNames = useLiveQuery(() => db.catalog.orderBy('label').toArray(), []);
  const categories = useLiveQuery(getCategories, []);

  const [loaded, setLoaded] = useState(id === undefined);
  const [title, setTitle] = useState('');
  const [servings, setServings] = useState('4');
  const [category, setCategory] = useState('');
  const [prep, setPrep] = useState('');
  const [cook, setCook] = useState('');
  const [tags, setTags] = useState('');
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [steps, setSteps] = useState('');
  const [source, setSource] = useState('');
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState<Blob | undefined>();
  const [focusedUid, setFocusedUid] = useState<number | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const photoUrl = useObjectUrl(photo);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (loaded || !existing) return;
    setTitle(existing.title);
    setServings(String(existing.servings));
    setCategory(existing.category ?? '');
    setPrep(existing.prepMinutes ? String(existing.prepMinutes) : '');
    setCook(existing.cookMinutes ? String(existing.cookMinutes) : '');
    setTags(existing.tags.join(', '));
    setRows(existing.ingredients.length ? [...existing.ingredients.map(toRow), emptyRow()] : [emptyRow()]);
    setSteps(existing.steps.join('\n'));
    setSource(existing.source ?? '');
    setNotes(existing.notes ?? '');
    setPhoto(existing.photo);
    setLoaded(true);
  }, [existing, loaded]);

  const updateRow = (uid: number, patch: Partial<Row>) => {
    setRows((rs) => {
      const next = rs.map((r) => (r.uid === uid ? { ...r, ...patch } : r));
      // Always keep one empty row at the end, ready to type the next ingredient.
      const last = next.at(-1);
      if (last && (last.name || last.quantity)) next.push(emptyRow());
      return next;
    });
  };

  const removeRow = (uid: number) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.uid !== uid) : [emptyRow()]));

  const moveRow = (uid: number, delta: number) =>
    setRows((rs) => {
      const i = rs.findIndex((r) => r.uid === uid);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const applyPaste = () => {
    const parsed = parseIngredientLines(pasteText);
    if (parsed.length === 0) return;
    setRows((rs) => [...rs.filter((r) => r.name.trim() || r.quantity.trim()), ...parsed.map(toRow), emptyRow()]);
    setPasteText('');
    setPasteOpen(false);
  };

  const save = async () => {
    const ingredients = rows.map(toIngredient).filter((i): i is Ingredient => i !== null);
    const people = Number(servings);
    if (!title.trim()) return setError('Donne un titre à la recette.');
    if (!Number.isInteger(people) || people < 1) return setError('Le nombre de personnes doit être au moins 1.');
    if (ingredients.length === 0) return setError('Ajoute au moins un ingrédient.');
    setSaving(true);
    const recipe: Recipe = {
      ...(existing ?? {}),
      id,
      title: title.trim(),
      servings: people,
      category: category || undefined,
      prepMinutes: Number(prep) || undefined,
      cookMinutes: Number(cook) || undefined,
      tags: tags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      ingredients,
      steps: steps
        .split('\n')
        .map((s) => s.trim().replace(/^\d+[.)]\s*/, ''))
        .filter(Boolean),
      source: source.trim() || undefined,
      notes: notes.trim() || undefined,
      photo,
      createdAt: existing?.createdAt ?? 0,
      updatedAt: 0,
    };
    const savedId = await saveRecipe(recipe);
    navigate(`/recette/${savedId}`, { replace: true });
  };

  if (id !== undefined && !loaded) return null;

  return (
    <>
      <Header
        title={id ? 'Modifier' : 'Nouvelle recette'}
        back
        action={
          <button className="btn primary small" onClick={save} disabled={saving}>
            Enregistrer
          </button>
        }
      />
      <main className="page form">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <label className="field title-field">
          <span>Titre</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Gratin dauphinois" autoFocus={!id} />
        </label>

        <div className="photo-field">
          {photoUrl ? (
            <div className="photo-preview">
              <img src={photoUrl} alt="Photo de la recette" />
              <button className="icon-btn" aria-label="Retirer la photo" onClick={() => setPhoto(undefined)}>
                <Icon name="close" />
              </button>
            </div>
          ) : (
            <button className="btn ghost" type="button" onClick={() => fileInput.current?.click()}>
              <Icon name="camera" size={18} /> Ajouter une photo
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) setPhoto(await resizePhoto(file));
              e.target.value = '';
            }}
          />
        </div>

        <div className="grid-2">
          <label className="field">
            <span>Personnes</span>
            <input inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="field">
            <span>Catégorie</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">—</option>
              {[...(categories ?? []), ...(category && !categories?.includes(category) ? [category] : [])].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Préparation (min)</span>
            <input inputMode="numeric" value={prep} onChange={(e) => setPrep(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="field">
            <span>Cuisson (min)</span>
            <input inputMode="numeric" value={cook} onChange={(e) => setCook(e.target.value.replace(/\D/g, ''))} />
          </label>
        </div>

        <section>
          <div className="section-head">
            <h3>Ingrédients</h3>
            <button className="btn ghost small" type="button" onClick={() => setPasteOpen((o) => !o)}>
              {pasteOpen ? 'Fermer' : 'Coller une liste'}
            </button>
          </div>
          {pasteOpen && (
            <div className="paste card">
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'Un ingrédient par ligne :\n200 g de chocolat noir\n6 œufs\n1 pincée de sel'}
              />
              <button className="btn primary small" type="button" onClick={applyPaste}>
                Ajouter ces ingrédients
              </button>
            </div>
          )}
          <div className="ing-rows">
            {rows.map((row, i) => (
              <div className="ing-row" key={row.uid}>
                <input
                  className="ing-qty"
                  inputMode="decimal"
                  placeholder="Qté"
                  aria-label="Quantité"
                  value={row.quantity}
                  onChange={(e) => updateRow(row.uid, { quantity: e.target.value.replace(/[^\d.,/]/g, '') })}
                />
                <select
                  className="ing-unit"
                  aria-label="Unité"
                  value={row.unit}
                  onChange={(e) => updateRow(row.uid, { unit: e.target.value as Unit })}
                >
                  {UNIT_CHOICES.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
                <input
                  className="ing-name"
                  autoComplete="off"
                  onFocus={() => setFocusedUid(row.uid)}
                  onBlur={() => setFocusedUid((u) => (u === row.uid ? null : u))}
                  placeholder={i === rows.length - 1 ? '+ Ingrédient' : 'Ingrédient'}
                  aria-label="Ingrédient"
                  value={row.name}
                  onChange={(e) => updateRow(row.uid, { name: e.target.value })}
                />
                {i < rows.length - 1 && (
                  <div className="ing-actions">
                    <button type="button" className="icon-btn tiny" aria-label="Monter" onClick={() => moveRow(row.uid, -1)} disabled={i === 0}>
                      <Icon name="up" size={16} />
                    </button>
                    <button type="button" className="icon-btn tiny" aria-label="Supprimer l'ingrédient" onClick={() => removeRow(row.uid)}>
                      <Icon name="close" size={16} />
                    </button>
                  </div>
                )}
                {focusedUid === row.uid && (
                  <Suggestions
                    typed={row.name}
                    catalog={knownNames ?? []}
                    onPick={(label) => updateRow(row.uid, { name: label })}
                  />
                )}
              </div>
            ))}
          </div>
        </section>

        <label className="field">
          <span>Étapes (une par ligne)</span>
          <textarea rows={6} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={'Éplucher les pommes de terre.\nPréchauffer le four à 180 °C.'} />
        </label>

        <label className="field">
          <span>Tags (séparés par des virgules)</span>
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="végé, rapide, hiver" />
        </label>

        <label className="field">
          <span>Source (lien ou livre)</span>
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="https://…" />
        </label>

        <label className="field">
          <span>Notes</span>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Moins de sel la prochaine fois" />
        </label>

        <button className="btn primary block" onClick={save} disabled={saving}>
          Enregistrer la recette
        </button>
      </main>
    </>
  );
}
