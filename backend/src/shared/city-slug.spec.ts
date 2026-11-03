import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { citySlug } from './city-slug';

describe('citySlug', () => {
  it('город — транслит, без «г.», регистра и «ё»', () => {
    expect(citySlug('Гомель')).toBe('gomel');
    expect(citySlug('г. Могилев')).toBe('mogilev');
    expect(citySlug('Могилёв')).toBe('mogilev');
    expect(citySlug('Кричев')).toBe('krichev');
  });

  it('slug справочника, отличный от транслита, и другие написания', () => {
    expect(citySlug('Бобруйск')).toBe('bobruisk');
    expect(citySlug('Нижний  Новгород')).toBe('nizhny-novgorod');
    expect(citySlug('СПб')).toBe('sankt-peterburg');
    expect(citySlug('Homel')).toBe('gomel');
  });

  // Справочник городов фронта — источник slug; здесь проверяется, что бэкенд их не разошёл с ним
  const web = resolve(__dirname, '../../../web/app/_lib/cities.ts');
  it.skipIf(!existsSync(web))('совпадает со справочником web/app/_lib/cities.ts', () => {
    const rows = [...readFileSync(web, 'utf8').matchAll(/\['([a-z-]+)', '([^']+)', '[^']*', '[^']*', '(?:BY|RU)'(?:, \[([^\]]*)\])?\]/g)];
    expect(rows.length).toBeGreaterThan(100);
    for (const [, slug, name, aliases] of rows) {
      const names = [name, ...(aliases ? [...aliases.matchAll(/'([^']+)'/g)].map(m => m[1]) : [])];
      for (const n of names) expect(citySlug(n), n).toBe(slug);
    }
  });
});
