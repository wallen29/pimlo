import { FALLBACK_AISLE } from './types';
import { ingredientKey } from './normalize';

/**
 * First guess of the aisle for an ingredient the app has never seen.
 * The user can always change it in Réglages; their choice is then remembered.
 */
const KEYWORDS: [string, string[]][] = [
  [
    'Fruits et légumes',
    ['pomme', 'poire', 'banane', 'citron', 'orange', 'fraise', 'framboise', 'tomate', 'oignon', 'echalote', 'ail', 'carotte', 'courgette', 'aubergine', 'poivron', 'salade', 'laitue', 'epinard', 'champignon', 'poireau', 'chou', 'brocoli', 'concombre', 'avocat', 'persil', 'basilic', 'coriandre', 'ciboulette', 'menthe', 'thym', 'romarin', 'gingembre', 'patate', 'navet', 'radis', 'celeri', 'potiron', 'courge', 'haricot vert', 'mangue', 'ananas', 'kiwi', 'raisin', 'peche', 'abricot', 'cerise', 'melon', 'pasteque', 'fenouil', 'betterave', 'panais', 'endive', 'artichaut', 'asperge'],
  ],
  ['Boucherie et poissonnerie', ['boeuf', 'veau', 'porc', 'poulet', 'dinde', 'agneau', 'canard', 'lardon', 'jambon', 'saucisse', 'steak', 'viande', 'hache', 'chorizo', 'saumon', 'thon frais', 'cabillaud', 'poisson', 'crevette', 'moule', 'escalope', 'filet', 'bacon']],
  ['Crèmerie et fromages', ['beurre', 'lait', 'creme', 'oeuf', 'yaourt', 'fromage', 'gruyere', 'emmental', 'parmesan', 'mozzarella', 'comte', 'chevre', 'feta', 'ricotta', 'mascarpone', 'raclette', 'reblochon', 'camembert', 'fromage blanc', 'pate feuilletee', 'pate brisee', 'pate sablee', 'pate a pizza']],
  ['Épicerie sucrée', ['sucre', 'farine', 'chocolat', 'cacao', 'levure', 'vanille', 'miel', 'confiture', 'cannelle', 'amande', 'noisette', 'noix', 'raisin sec', 'biscuit', 'cereale', 'maizena', 'fecule', 'sirop', 'nutella', 'gelatine', 'pepite']],
  ['Épicerie salée', ['sel', 'poivre', 'huile', 'vinaigre', 'moutarde', 'pate', 'spaghetti', 'penne', 'tagliatelle', 'riz', 'semoule', 'quinoa', 'lentille', 'pois chiche', 'bouillon', 'epice', 'curry', 'paprika', 'cumin', 'muscade', 'herbes de provence', 'sauce soja', 'ketchup', 'mayonnaise', 'olive', 'chapelure', 'cornichon']],
  ['Conserves', ['concentre de tomate', 'coulis', 'tomate pelee', 'tomates pelees', 'mais', 'thon en boite', 'haricot rouge', 'petit pois en boite', 'lait de coco']],
  ['Surgelés', ['surgele', 'glace', 'petits pois surgeles']],
  ['Boulangerie', ['pain', 'baguette', 'brioche', 'tortilla', 'wrap', 'pain de mie']],
  ['Boissons', ['vin', 'biere', 'jus', 'eau', 'soda', 'cidre', 'rhum', 'cafe', 'the']],
  ['Hygiène et entretien', ['lessive', 'papier toilette', 'savon', 'shampoing', 'dentifrice', 'eponge', 'liquide vaisselle', 'sac poubelle']],
];

export function guessAisle(name: string): string {
  const key = ingredientKey(name);
  const words = key.split(' ');
  let best: { aisle: string; length: number } | null = null;
  for (const [aisle, keywords] of KEYWORDS) {
    for (const kw of keywords) {
      const k = ingredientKey(kw);
      const kwWords = k.split(' ');
      // Match whole words, at the start of the name (the noun usually comes first in French).
      const matches = kwWords.every((w, i) => words[i] === w);
      if (matches && (!best || k.length > best.length)) best = { aisle, length: k.length };
    }
  }
  if (best) return best.aisle;
  // Fallback: the keyword appears anywhere as a whole word ("jaune d'oeuf" → oeuf).
  for (const [aisle, keywords] of KEYWORDS) {
    if (keywords.some((kw) => words.includes(ingredientKey(kw)))) return aisle;
  }
  return FALLBACK_AISLE;
}
