import { describe, expect, it } from 'vitest';
import { buildShopping } from './shoppingList';
import { nextState, whatCanICook } from './pantry';
import { DEFAULT_AISLES, type PantryItem, type Recipe } from './types';

const mousse: Recipe = {
  id: 1,
  title: 'Mousse',
  servings: 4,
  ingredients: [
    { name: 'chocolat noir', quantity: 200, unit: 'g' },
    { name: 'œufs', quantity: 6, unit: '' },
    { name: 'sel', unit: '' },
  ],
  steps: [],
  tags: [],
  createdAt: 0,
  updatedAt: 0,
};
const item = (key: string, state: PantryItem['state'], staple = false): PantryItem => ({ key, label: key, aisle: 'Divers', state, staple });
const labels = (s: ReturnType<typeof buildShopping>) => s.sections.flatMap((x) => x.lines.map((l) => l.label));

describe('cupboard and shopping list', () => {
  const plan = [{ recipeId: 1, servings: 4 }];

  it('moves what is in stock out of the list, hides basics', () => {
    const s = buildShopping(plan, [mousse], [], [], DEFAULT_AISLES, [item('oeuf', 'stock'), item('sel', 'stock', true)]);
    expect(labels(s)).toEqual(['Chocolat noir']);
    expect(s.atHome.map((l) => l.label)).toEqual(['Œufs']);
    expect(s.staplesHidden).toBe(1);
  });

  it('keeps what is running out, and adds cupboard products no recipe needs', () => {
    const s = buildShopping(plan, [mousse], [], [], DEFAULT_AISLES, [item('oeuf', 'low'), item('cafe', 'out'), item('the', 'stock')]);
    expect(new Set(labels(s))).toEqual(new Set(['Chocolat noir', 'Œufs', 'Sel', 'cafe']));
    expect(s.sections.flatMap((x) => x.lines).find((l) => l.key === 'cafe')?.pantry).toBe('out');
  });

  it('keeps a checked line on the list after it went back in stock', () => {
    const cafe = { ...item('cafe', 'stock'), before: 'out' as const };
    const s = buildShopping([], [], [], [], DEFAULT_AISLES, [cafe], new Set(['ing:cafe']));
    expect(labels(s)).toEqual(['cafe']);
  });

  it('cycles the three states', () => {
    expect([nextState('stock'), nextState('low'), nextState('out')]).toEqual(['low', 'out', 'stock']);
  });

  it('ranks recipes by missing ingredients', () => {
    const r = whatCanICook([mousse], [item('chocolat noir', 'stock'), item('oeuf', 'low'), item('sel', 'out')]);
    expect(r[0].missing).toEqual(['sel']);
  });
});

describe('best-before dates', () => {
  it('labels how close a date is', async () => {
    const { expiry } = await import('./pantry');
    expect(expiry('2026-11-30', '2026-12-01').label).toBe('Périmé');
    expect(expiry('2026-12-01', '2026-12-01').label).toBe("Aujourd'hui");
    expect(expiry('2026-12-03', '2026-12-01')).toMatchObject({ level: 'soon', label: 'J-2' });
    expect(expiry('2026-12-12', '2026-12-01')).toMatchObject({ level: 'ok', label: '12 déc.' });
  });

  it('puts recipes that use up products first', async () => {
    const { whatCanICook, expiringSoon } = await import('./pantry');
    const yaourt: PantryItem = { ...item('yaourt', 'stock'), expires: '2026-12-02' };
    const gateau: Recipe = { ...mousse, id: 2, title: 'Gâteau au yaourt', ingredients: [{ name: 'yaourt', quantity: 1, unit: '' }, { name: 'farine', quantity: 200, unit: 'g' }] };
    const pantry = [yaourt, item('chocolat noir', 'stock'), item('oeuf', 'stock'), item('sel', 'stock'), { ...item('lait', 'out'), expires: '2026-12-01' }];
    expect(expiringSoon(pantry, '2026-12-01').map((p) => p.key)).toEqual(['yaourt']);
    const r = whatCanICook([mousse, gateau], pantry, '2026-12-01');
    expect(r[0].recipe.title).toBe('Gâteau au yaourt');
    expect(r[0].useUp.map((p) => p.key)).toEqual(['yaourt']);
  });
});

describe('backup reminder', () => {
  it('reminds when never saved or older than a month, unless put off', async () => {
    const { backupStatus } = await import('../backup');
    const now = Date.UTC(2026, 11, 1);
    const day = 86_400_000;
    expect(backupStatus(undefined, undefined, 3, now).remind).toBe(true);
    expect(backupStatus(undefined, undefined, 0, now).remind).toBe(false);
    expect(backupStatus(now - 10 * day, undefined, 3, now)).toMatchObject({ remind: false, days: 10 });
    expect(backupStatus(now - 31 * day, undefined, 3, now).remind).toBe(true);
    expect(backupStatus(now - 31 * day, now + day, 3, now).remind).toBe(false);
  });
});
