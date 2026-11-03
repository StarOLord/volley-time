import { describe, expect, it } from 'vitest';
import { buckets, parsePeriod } from './period';

const now = new Date('2026-05-29T10:00:00Z');

describe('period', () => {
  it('месяц, квартал, год, последние 3 месяца, с начала года — в поясе организации', () => {
    const m = parsePeriod('2026-05', 'Europe/Minsk', now);
    expect(m).toMatchObject({ label: 'Май 2026', fromDate: '2026-05-01', toDate: '2026-06-01', bucket: 'week' });
    expect(m.from.toISOString()).toBe('2026-04-30T21:00:00.000Z');
    expect(m.prev.from.toISOString()).toBe('2026-03-31T21:00:00.000Z');
    expect(parsePeriod('2026-Q2', 'Europe/Minsk', now)).toMatchObject({ label: 'Q2 2026', fromDate: '2026-04-01', toDate: '2026-07-01', bucket: 'month' });
    expect(parsePeriod('2026', 'Europe/Minsk', now)).toMatchObject({ fromDate: '2026-01-01', toDate: '2027-01-01' });
    expect(parsePeriod('last-3-months', 'Europe/Minsk', now)).toMatchObject({ fromDate: '2026-03-01', toDate: '2026-05-30' });
    expect(parsePeriod('ytd', 'Europe/Minsk', now)).toMatchObject({ fromDate: '2026-01-01', toDate: '2026-05-30' });
    expect(parsePeriod(undefined, 'Europe/Minsk', now).key).toBe('2026-05');
  });

  it('корзины: недели пн–вс внутри месяца, месяцы для квартала', () => {
    const w = buckets(parsePeriod('2026-05', 'Europe/Minsk', now), 'Europe/Minsk');
    expect(w.map(b => `${b.fromDate}..${b.toDate}`)).toEqual([
      '2026-05-01..2026-05-04',
      '2026-05-04..2026-05-11',
      '2026-05-11..2026-05-18',
      '2026-05-18..2026-05-25',
      '2026-05-25..2026-06-01',
    ]);
    expect(buckets(parsePeriod('2026-Q2', 'Europe/Minsk', now), 'Europe/Minsk').map(b => b.label)).toEqual(['апр', 'май', 'июн']);
  });
});
