import { describe, expect, it } from 'vitest';
import { addDays, dayLabel, mondayOf, weekDays, weekLabel } from './week';

describe('week helpers', () => {
  it('finds the Monday of a week', () => {
    expect(mondayOf('2026-12-01')).toBe('2026-11-30'); // Tuesday
    expect(mondayOf('2026-11-30')).toBe('2026-11-30'); // Monday
    expect(mondayOf('2026-12-06')).toBe('2026-11-30'); // Sunday
  });

  it('crosses months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(weekDays('2026-12-28')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
  });

  it('formats French labels', () => {
    expect(dayLabel('2026-11-30')).toBe('Lundi 30');
    expect(weekLabel('2026-11-30')).toBe('30 nov. – 6 déc.');
    expect(weekLabel('2026-12-07')).toBe('7 – 13 déc.');
  });
});
