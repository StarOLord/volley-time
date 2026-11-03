import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/* Имя DTO = имя схемы в OpenAPI. Два класса с одним именем молча перезаписывают друг друга
   (так однажды сломался клиент фронта) — ловим это тестом. */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap(f => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('OpenAPI', () => {
  it('имена DTO уникальны', () => {
    const names = files(path.join(__dirname, '../src')).flatMap(f => [...readFileSync(f, 'utf8').matchAll(/class (\w+Dto) extends createZodDto/g)].map(m => m[1]));
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    expect(dup).toEqual([]);
  });
});
