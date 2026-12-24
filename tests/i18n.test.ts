import { describe, expect, it } from 'vitest';
import { ptBR } from '../src/i18n/pt-BR';
import { en } from '../src/i18n/en';
import { detectLang, fill, fmtDate, fmtInt } from '../src/i18n';

function keys(o: unknown, prefix = ''): string[] {
  if (Array.isArray(o)) return o.flatMap((v, i) => keys(v, `${prefix}[${i}]`));
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
  return [prefix];
}

describe('i18n', () => {
  it('has identical key sets in pt-BR and en', () => {
    expect(keys(en).sort()).toEqual(keys(ptBR).sort());
  });
  it('has no empty strings and matching placeholders', () => {
    const kp = keys(ptBR);
    const get = (o: unknown, path: string): unknown => path.split(/\.|\[|\]/).filter(Boolean).reduce<unknown>((a, k) => (a as Record<string, unknown>)[k], o);
    for (const k of kp) {
      const a = get(ptBR, k), b = get(en, k);
      if (typeof a === 'string') {
        expect(a.length, k).toBeGreaterThan(0);
        expect(String(b).length, k).toBeGreaterThan(0);
        const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
        expect(ph(String(b)), k).toBe(ph(a));
      }
    }
  });
  it('has no gerund constructions like "estamos processando" in key UI verbs', () => {
    expect(JSON.stringify(ptBR)).not.toMatch(/\b(vamos estar|iremos)\b/);
  });
  it('resolves language from URL first, then browser', () => {
    expect(detectLang('?lang=en', 'pt-BR')).toBe('en');
    expect(detectLang('?lang=pt', 'en-US')).toBe('pt');
    expect(detectLang('', 'pt-BR')).toBe('pt');
    expect(detectLang('', 'pt')).toBe('pt');
    expect(detectLang('?lang=xx', 'fr-FR')).toBe('en');
    expect(detectLang('', undefined)).toBe('en');
  });
  it('formats numbers and dates in pt-BR conventions', () => {
    expect(fmtInt(1234, 'pt')).toBe('1.234');
    expect(fmtInt(1234, 'en')).toBe('1,234');
    expect(fmtDate('2026-12-15', 'pt')).toBe('15/12/2026');
    expect(fill('{n} treinos', { n: 3 })).toBe('3 treinos');
  });
});
