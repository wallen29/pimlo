/**
 * Key used to recognise the same ingredient written differently:
 * "Oignons", "oignon " and "OIGNON" all give "oignon".
 */
export function ingredientKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => (word.length > 3 && /[^s]s$|[^x]x$/.test(word) && !word.endsWith('ss') ? word.slice(0, -1) : word))
    .join(' ');
}

/** Capitalise the first letter, keep the rest as typed. */
export function capitalize(s: string): string {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
