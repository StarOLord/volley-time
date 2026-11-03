import { describe, expect, it } from 'vitest';
import { addDays, formatLocal, isoWeekday, localDate, zonedToUtc } from './time';

describe('time', () => {
  it('местное время организации → UTC, в т.ч. переход на летнее время', () => {
    expect(zonedToUtc('2026-06-03', '20:00', 'Europe/Minsk').toISOString()).toBe('2026-06-03T17:00:00.000Z');
    expect(zonedToUtc('2026-03-29', '10:00', 'Europe/Berlin').toISOString()).toBe('2026-03-29T08:00:00.000Z');
    expect(zonedToUtc('2026-03-28', '10:00', 'Europe/Berlin').toISOString()).toBe('2026-03-28T09:00:00.000Z');
  });

  it('местная дата, день недели, сдвиг дней', () => {
    expect(localDate(new Date('2026-06-03T22:30:00Z'), 'Europe/Minsk')).toBe('2026-06-04');
    expect(isoWeekday('2026-06-07')).toBe(7);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(formatLocal(new Date('2026-06-03T17:00:00Z'), 'Europe/Minsk')).toBe('ср, 3 июня, 20:00');
  });
});
