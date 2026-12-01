import { describe, expect, it } from 'vitest';
import {
  decodeEntities,
  importRecipeFromHtml,
  matchCategory,
  NoRecipeFoundError,
  parseDuration,
  parseInstructions,
  parseYield,
} from './importRecipe';
import { CATEGORIES } from './types';

const page = (jsonLd: unknown, head = '') =>
  `<html><head>${head}<script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body></body></html>`;

describe('importRecipeFromHtml', () => {
  it('reads a Marmiton-style recipe', () => {
    const html = page({
      '@context': 'http://schema.org',
      '@type': 'Recipe',
      name: 'Mousse au chocolat facile',
      recipeCategory: 'Dessert',
      recipeYield: '6 personnes',
      prepTime: 'PT20M',
      cookTime: 'PT5M',
      totalTime: 'PT25M',
      keywords: 'mousse, chocolat, facile, rapide',
      image: ['https://assets.example.com/mousse.jpg'],
      recipeIngredient: ['200 g de chocolat noir', '6 oeufs', '1 pincée de sel', '50 g de sucre'],
      recipeInstructions: [
        { '@type': 'HowToStep', text: 'Faire fondre le chocolat.' },
        { '@type': 'HowToStep', text: 'S&eacute;parer les blancs des jaunes.' },
      ],
    });
    const { recipe, imageUrl } = importRecipeFromHtml(html, 'https://www.marmiton.org/x', CATEGORIES);
    expect(recipe.title).toBe('Mousse au chocolat facile');
    expect(recipe.servings).toBe(6);
    expect(recipe.category).toBe('Dessert');
    expect(recipe.prepMinutes).toBe(20);
    expect(recipe.cookMinutes).toBe(5);
    expect(recipe.tags).toEqual(['mousse', 'chocolat', 'facile', 'rapide']);
    expect(recipe.ingredients[0]).toEqual({ name: 'Chocolat noir', quantity: 200, unit: 'g' });
    expect(recipe.ingredients[1]).toEqual({ name: 'Oeufs', quantity: 6, unit: 'piece' });
    expect(recipe.steps).toEqual(['Faire fondre le chocolat.', 'Séparer les blancs des jaunes.']);
    expect(recipe.source).toBe('https://www.marmiton.org/x');
    expect(imageUrl).toBe('https://assets.example.com/mousse.jpg');
  });

  it('finds the recipe inside a @graph (WordPress / Yoast blogs)', () => {
    const html = page({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebPage', name: 'Blog' },
        { '@type': 'Person', name: 'Julie' },
        {
          '@type': ['Recipe', 'NewsArticle'],
          name: 'Gratin dauphinois',
          recipeYield: ['4', '4 parts'],
          recipeCategory: ['Plat principal'],
          totalTime: 'PT1H30M',
          image: { '@type': 'ImageObject', url: 'https://blog.example/gratin.jpg' },
          recipeIngredient: ['1 kg de pommes de terre', '50 cl de crème', "2 gousses d'ail"],
          recipeInstructions: [
            {
              '@type': 'HowToSection',
              name: 'Préparation',
              itemListElement: [
                { '@type': 'HowToStep', text: 'Éplucher les pommes de terre.' },
                { '@type': 'HowToStep', text: 'Préchauffer le four à 180 °C.' },
              ],
            },
          ],
        },
      ],
    });
    const { recipe, imageUrl } = importRecipeFromHtml(html, 'https://blog.example/gratin', CATEGORIES);
    expect(recipe.title).toBe('Gratin dauphinois');
    expect(recipe.servings).toBe(4);
    expect(recipe.category).toBe('Plat');
    expect(recipe.prepMinutes).toBe(90); // only a total time: shown as preparation
    expect(recipe.ingredients.map((i) => i.unit)).toEqual(['kg', 'cl', 'gousse']);
    expect(recipe.steps).toHaveLength(2);
    expect(imageUrl).toBe('https://blog.example/gratin.jpg');
  });

  it('reads instructions given as one HTML string', () => {
    const html = page({
      '@type': 'Recipe',
      name: 'Crêpes',
      recipeIngredient: ['250 g farine'],
      recipeInstructions: '<ol><li>1. Mélanger.</li><li>2. Cuire.</li></ol>',
    });
    expect(importRecipeFromHtml(html, 'u', CATEGORIES).recipe.steps).toEqual(['Mélanger.', 'Cuire.']);
  });

  it('falls back on og:image and keeps 4 people when the yield is missing', () => {
    const html = page(
      { '@type': 'Recipe', name: 'Soupe', recipeIngredient: ['1 l eau'] },
      '<meta property="og:image" content="https://site/soupe.jpg">',
    );
    const { recipe, imageUrl } = importRecipeFromHtml(html, 'u', CATEGORIES);
    expect(recipe.servings).toBe(4);
    expect(imageUrl).toBe('https://site/soupe.jpg');
  });

  it('survives invalid JSON blocks and still finds the recipe in a later one', () => {
    const html =
      '<script type="application/ld+json">{oops</script>' +
      page({ '@type': 'Recipe', name: 'Tarte', recipeIngredient: ['1 pâte brisée'] });
    expect(importRecipeFromHtml(html, 'u', CATEGORIES).recipe.title).toBe('Tarte');
  });

  it('says so when the page has no recipe', () => {
    expect(() => importRecipeFromHtml(page({ '@type': 'Article', name: 'News' }), 'u', CATEGORIES)).toThrow(
      NoRecipeFoundError,
    );
    expect(() => importRecipeFromHtml('<html></html>', 'u', CATEGORIES)).toThrow(NoRecipeFoundError);
  });
});

describe('helpers', () => {
  it.each([
    ['PT20M', 20],
    ['PT1H15M', 75],
    ['P0DT0H45M', 45],
    ['PT0S', undefined],
    ['20 min', undefined],
  ])('parseDuration(%s) = %s', (v, expected) => {
    expect(parseDuration(v)).toBe(expected);
  });

  it.each([
    ['4 personnes', 4],
    [6, 6],
    [['2', '2 parts'], 2],
    ['Pour 8', 8],
    ['', undefined],
  ])('parseYield(%j) = %s', (v, expected) => {
    expect(parseYield(v)).toBe(expected);
  });

  it('decodes HTML entities', () => {
    expect(decodeEntities('cr&egrave;me &amp; p&acirc;te &#039;bris&eacute;e&#39;')).toBe("crème & pâte 'brisée'");
  });

  it('splits instruction strings into steps', () => {
    expect(parseInstructions('Étape 1 : préchauffer.\nÉtape 2 : cuire.')).toEqual([': préchauffer.', ': cuire.'].map((s) => s.replace(/^: /, '')));
  });

  it('matches site categories to the user categories', () => {
    expect(matchCategory('Plat principal', CATEGORIES)).toBe('Plat');
    expect(matchCategory('Desserts', CATEGORIES)).toBe('Dessert');
    expect(matchCategory('Entrées froides', CATEGORIES)).toBe('Entrée');
    expect(matchCategory('Cocktail', CATEGORIES)).toBeUndefined();
  });
});
