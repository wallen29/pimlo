/** Dates are stored as local "YYYY-MM-DD" strings, so a meal never shifts a day with time zones. */

export type Meal = 'midi' | 'soir';
export const MEALS: { value: Meal; label: string }[] = [
  { value: 'midi', label: 'Midi' },
  { value: 'soir', label: 'Soir' },
];

const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function toIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((fromIso(to).getTime() - fromIso(from).getTime()) / 86_400_000);
}

export function addDays(iso: string, n: number): string {
  const d = fromIso(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

/** Monday of the week containing `iso` (weeks start on Monday in France). */
export function mondayOf(iso: string): string {
  const d = fromIso(iso);
  const offset = (d.getDay() + 6) % 7;
  return addDays(iso, -offset);
}

export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** "Lundi 30" */
export function dayLabel(iso: string): string {
  const d = fromIso(iso);
  return `${DAYS[d.getDay()]} ${d.getDate()}`;
}

/** "Lun." */
export function shortDay(iso: string): string {
  return DAYS[fromIso(iso).getDay()].slice(0, 3) + '.';
}

/** "30 nov. – 6 déc." */
export function weekLabel(monday: string): string {
  const a = fromIso(monday);
  const b = fromIso(addDays(monday, 6));
  const left = a.getMonth() === b.getMonth() ? `${a.getDate()}` : `${a.getDate()} ${MONTHS[a.getMonth()]}`;
  return `${left} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}

export function today(): string {
  return toIso(new Date());
}
