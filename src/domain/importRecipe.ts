import type { Recipe } from './types';
import { parseIngredientLines } from './parseIngredient';
import { capitalize } from './normalize';

/** A recipe read from a web page, before the user reviews and saves it. */
export interface ImportedRecipe {
  recipe: Omit<Recipe, 'photo' | 'createdAt' | 'updatedAt'>;
  imageUrl?: string;
}

type Json = unknown;

const isObject = (v: Json): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v);

function hasType(node: Record<string, Json>, type: string): boolean {
  const t = node['@type'];
  return Array.isArray(t) ? t.includes(type) : t === type;
}

/** Find the first schema.org Recipe in a JSON-LD value (handles @graph, arrays and nesting). */
function findRecipe(value: Json, depth = 0): Record<string, Json> | null {
  if (depth > 6) return null;
  if (Array.isArray(value)) {
    for (const v of value) {
      const found = findRecipe(v, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isObject(value)) return null;
  if (hasType(value, 'Recipe')) return value;
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    const found = findRecipe(value[key], depth + 1);
    if (found) return found;
  }
  return null;
}

/** Decode the HTML entities that commonly leak into JSON-LD text (&amp;, &#039;, &eacute;…). */
export function decodeEntities(s: string): string {
  const named: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', ecirc: 'ê',
    agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', ugrave: 'ù', icirc: 'î', iuml: 'ï',
    oelig: 'œ', deg: '°', rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»', hellip: '…', frac12: '½',
  };
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+\d*);/gi, (m, n) => named[n.toLowerCase()] ?? m);
}

function clean(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function text(v: Json): string {
  if (typeof v === 'string') return clean(v);
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join(', ');
  if (isObject(v)) return text(v.name ?? v.text ?? '');
  return '';
}

/** "4 personnes", 4, ["4", "4 parts"], "Pour 6" → 4 / 6. */
export function parseYield(v: Json): number | undefined {
  const values = Array.isArray(v) ? v : [v];
  for (const item of values) {
    const m = String(item ?? '').match(/\d+/);
    if (m) {
      const n = Number(m[0]);
      if (n > 0 && n < 100) return n;
    }
  }
  return undefined;
}

/** ISO 8601 duration ("PT1H15M", "P0DT0H20M") → minutes. */
export function parseDuration(v: Json): number | undefined {
  if (typeof v !== 'string') return undefined;
  const m = v.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!m) return undefined;
  const minutes = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Math.round(Number(m[4] ?? 0) / 60);
  return minutes > 0 ? minutes : undefined;
}

/** Instructions come as one string, a list of strings, HowToStep objects or HowToSection groups. */
export function parseInstructions(v: Json): string[] {
  if (typeof v === 'string') {
    const t = decodeEntities(v)
      .replace(/<\/(p|li|br)>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '');
    return t
      .split(/\n+/)
      .map((s) => s.replace(/^\s*(étape\s*)?\d+\s*[.):-]?\s*/i, '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }
  if (Array.isArray(v)) return v.flatMap(parseInstructions);
  if (isObject(v)) {
    if (hasType(v, 'HowToSection') || Array.isArray(v.itemListElement)) {
      return parseInstructions(v.itemListElement);
    }
    return parseInstructions(v.text ?? v.name ?? '');
  }
  return [];
}

function imageUrl(v: Json): string | undefined {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) {
    for (const item of v) {
      const url = imageUrl(item);
      if (url) return url;
    }
    return undefined;
  }
  if (isObject(v)) return imageUrl(v.url ?? v.contentUrl);
  return undefined;
}

/** Map a site's category ("Plat principal", "Desserts") onto the user's own categories when one matches. */
export function matchCategory(raw: string, categories: string[]): string | undefined {
  const words = raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  for (const c of categories) {
    const k = c.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const stem = k.replace(/s$/, '').slice(0, 5);
    if (stem && words.includes(stem)) return c;
  }
  return undefined;
}

/** Pull every <script type="application/ld+json"> block out of an HTML page. */
export function extractJsonLd(html: string): Json[] {
  const blocks: Json[] = [];
  const re = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      blocks.push(JSON.parse(m[1].trim()));
    } catch {
      // Some sites put invalid JSON (raw newlines in strings); try once more with those removed.
      try {
        blocks.push(JSON.parse(m[1].trim().replace(/[\r\n\t]+/g, ' ')));
      } catch {
        /* ignore this block */
      }
    }
  }
  return blocks;
}

function metaContent(html: string, property: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i');
  const alt = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`, 'i');
  const m = html.match(re) ?? html.match(alt);
  return m ? decodeEntities(m[1]) : undefined;
}

export class NoRecipeFoundError extends Error {
  constructor() {
    super("Je n'ai pas trouvé de fiche recette sur cette page.");
  }
}

/**
 * Read a recipe from a web page's HTML, using the schema.org "Recipe" data most recipe sites publish
 * (Marmiton, 750g, Cuisine AZ, Journal des Femmes, many blogs).
 */
export function importRecipeFromHtml(html: string, sourceUrl: string, categories: string[]): ImportedRecipe {
  let node: Record<string, Json> | null = null;
  for (const block of extractJsonLd(html)) {
    node = findRecipe(block);
    if (node) break;
  }
  if (!node) throw new NoRecipeFoundError();

  const ingredientLines = (Array.isArray(node.recipeIngredient) ? node.recipeIngredient : node.ingredients ?? [])
    .map((l: Json) => text(l))
    .filter(Boolean) as string[];
  const ingredients = parseIngredientLines(ingredientLines.join('\n')).map((i) => ({ ...i, name: capitalize(i.name) }));
  if (ingredients.length === 0) throw new NoRecipeFoundError();

  const rawCategory = text(node.recipeCategory);
  const keywords = text(node.keywords)
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k && k.length <= 24)
    .slice(0, 5);

  const prep = parseDuration(node.prepTime);
  const cook = parseDuration(node.cookTime);
  const total = parseDuration(node.totalTime);

  return {
    recipe: {
      title: text(node.name) || metaContent(html, 'og:title') || 'Recette importée',
      servings: parseYield(node.recipeYield) ?? 4,
      ingredients,
      steps: parseInstructions(node.recipeInstructions),
      prepMinutes: prep ?? (cook ? undefined : total),
      cookMinutes: cook,
      category: rawCategory ? matchCategory(rawCategory, categories) : undefined,
      tags: keywords,
      source: sourceUrl,
    },
    imageUrl: imageUrl(node.image) ?? metaContent(html, 'og:image'),
  };
}
