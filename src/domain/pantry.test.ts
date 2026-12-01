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
