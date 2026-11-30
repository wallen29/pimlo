import { describe, expect, it } from 'vitest';
import { parseIngredientLine, parseIngredientLines } from './parseIngredient';
import { ingredientKey } from './normalize';
import { formatAmount, formatIngredientAmount } from './units';
import { buildShoppingList } from './shoppingList';
import { guessAisle } from './guessAisle';
import type { CatalogEntry, Recipe } from './types';
import { DEFAULT_AISLES } from './types';

function recipe(id: number, title: string, servings: number, lines: string): Recipe {
  return {
    id,
    title,
    servings,
    ingredients: parseIngredientLines(lines),
    steps: [],
    tags: [],
    createdAt: 0,
    updatedAt: 0,
  };
}

describe('parseIngredientLine', () => {
  it.each([
    ['200 g de chocolat noir', { name: 'chocolat noir', quantity: 200, unit: 'g' }],
    ['200g farine', { name: 'farine', quantity: 200, unit: 'g' }],
    ['1,5 kg pommes de terre', { name: 'pommes de terre', quantity: 1.5, unit: 'kg' }],
    ['50 cl de crème liquide', { name: 'crème liquide', quantity: 50, unit: 'cl' }],
    ['2 c. à soupe de sucre', { name: 'sucre', quantity: 2, unit: 'cas' }],
    ['1 cuillère à café de cannelle', { name: 'cannelle', quantity: 1, unit: 'cac' }],
    ['1 pincée de sel', { name: 'sel', quantity: 1, unit: 'pincee' }],
    ["2 gousses d'ail", { name: 'ail', quantity: 2, unit: 'gousse' }],
    ['6 œufs', { name: 'œufs', quantity: 6, unit: 'piece' }],
    ['1/2 citron', { name: 'citron', quantity: 0.5, unit: 'piece' }],
    ['½ botte de persil', { name: 'persil', quantity: 0.5, unit: 'botte' }],
    ['- 3 lardons', { name: 'lardons', quantity: 3, unit: 'piece' }],
    ['sel, poivre', { name: 'sel, poivre', quantity: undefined, unit: '' }],
  ])('%s', (line, expected) => {
    expect(parseIngredientLine(line)).toEqual(expected);
  });

  it('ignores empty lines', () => {
    expect(parseIngredientLines('\n200 g farine\n\n')).toHaveLength(1);
  });
});

describe('ingredientKey', () => {
  it('merges plural, case and accents', () => {
    expect(ingredientKey('Oignons')).toBe(ingredientKey('oignon'));
    expect(ingredientKey('Œufs')).toBe(ingredientKey('oeuf'));
    expect(ingredientKey('Pommes de terre')).toBe(ingredientKey('pomme de terre'));
    expect(ingredientKey('Crème')).toBe(ingredientKey('creme'));
    expect(ingredientKey('Poireaux')).toBe(ingredientKey('poireau'));
  });
});

describe('formatAmount', () => {
  it.each([
    [500, 'mass', '500 g'],
    [1500, 'mass', '1,5 kg'],
    [750, 'volume', '75 cl'],
    [1250, 'volume', '1,25 l'],
    [5, 'volume', '5 ml'],
    [6, 'spoon', '2 c. à soupe'],
    [4, 'spoon', '4 c. à café'],
    [1.5, 'count', '2'],
    [3, 'count', '3'],
    [2.0000000001, 'count', '2'],
    [1.5, 'other:gousse', '2 gousses'],
    [1, 'other:gousse', '1 gousse'],
  ])('%d in %s → %s', (base, key, expected) => {
    expect(formatAmount(base, key)).toBe(expected);
  });

  it('formats single ingredient amounts', () => {
    expect(formatIngredientAmount(200, 'g')).toBe('200 g');
    expect(formatIngredientAmount(2, 'gousse')).toBe('2 gousses');
    expect(formatIngredientAmount(6, 'piece')).toBe('6');
    expect(formatIngredientAmount(undefined, '')).toBe('');
  });
});

describe('buildShoppingList', () => {
  const mousse = recipe(1, 'Mousse au chocolat', 4, '200 g chocolat noir\n6 œufs\n1 pincée de sel\n30 g sucre');
  const gateau = recipe(2, 'Gâteau', 6, '0,2 kg sucre\n3 oeufs\n250 g farine\n2 oignons');
  const soupe = recipe(3, 'Soupe', 2, '100 g oignon\n1 l eau');
  const catalog: CatalogEntry[] = [
    { key: ingredientKey('sucre'), label: 'Sucre', aisle: 'Épicerie sucrée' },
    { key: ingredientKey('œufs'), label: 'Œufs', aisle: 'Crèmerie et fromages' },
    { key: ingredientKey('oignon'), label: 'Oignon', aisle: 'Fruits et légumes' },
  ];

  const find = (sections: ReturnType<typeof buildShoppingList>, label: string) =>
    sections.flatMap((s) => s.lines).find((l) => l.label === label);

  it('scales to the number of people', () => {
    const list = buildShoppingList([{ recipeId: 1, servings: 6 }], [mousse], catalog, [], DEFAULT_AISLES);
    expect(find(list, 'Chocolat noir')?.amounts).toEqual(['300 g']);
    expect(find(list, 'Œufs')?.amounts).toEqual(['9']);
    expect(find(list, 'Sucre')?.amounts).toEqual(['45 g']);
  });

  it('adds the same ingredient across recipes, converting units', () => {
    const list = buildShoppingList(
      [
        { recipeId: 1, servings: 4 },
        { recipeId: 2, servings: 6 },
      ],
      [mousse, gateau],
      catalog,
      [],
      DEFAULT_AISLES,
    );
    expect(find(list, 'Sucre')?.amounts).toEqual(['230 g']);
    expect(find(list, 'Œufs')?.amounts).toEqual(['9']);
    expect(find(list, 'Œufs')?.recipes).toEqual(['Mousse au chocolat', 'Gâteau']);
  });

  it('keeps amounts that cannot be converted side by side', () => {
    const list = buildShoppingList(
      [
        { recipeId: 2, servings: 6 },
        { recipeId: 3, servings: 2 },
      ],
      [gateau, soupe],
      catalog,
      [],
      DEFAULT_AISLES,
    );
    expect(find(list, 'Oignon')?.amounts).toEqual(['2', '100 g']);
  });

  it('rounds count items up after scaling', () => {
    const list = buildShoppingList([{ recipeId: 1, servings: 3 }], [mousse], catalog, [], DEFAULT_AISLES);
    expect(find(list, 'Œufs')?.amounts).toEqual(['5']); // 4.5 eggs → 5
  });

  it('sorts sections in the aisle order and includes extras', () => {
    const list = buildShoppingList(
      [{ recipeId: 1, servings: 4 }],
      [mousse],
      catalog,
      [{ id: 1, label: 'lessive', aisle: 'Hygiène et entretien' }],
      DEFAULT_AISLES,
    );
    const aisles = list.map((s) => s.aisle);
    expect(aisles.indexOf('Crèmerie et fromages')).toBeLessThan(aisles.indexOf('Épicerie sucrée'));
    expect(aisles.at(-1)).toBe('Divers');
    expect(find(list, 'Lessive')?.extra).toBe(true);
  });

  it('ignores plan entries whose recipe was deleted', () => {
    expect(buildShoppingList([{ recipeId: 99, servings: 4 }], [mousse], catalog, [], DEFAULT_AISLES)).toEqual([]);
  });
});

describe('guessAisle', () => {
  it.each([
    ['chocolat noir', 'Épicerie sucrée'],
    ['œufs', 'Crèmerie et fromages'],
    ['pommes de terre', 'Fruits et légumes'],
    ['sel', 'Épicerie salée'],
    ['blanc de poulet', 'Boucherie et poissonnerie'],
    ['truc inconnu', 'Divers'],
  ])('%s → %s', (name, aisle) => {
    expect(guessAisle(name)).toBe(aisle);
  });
});
