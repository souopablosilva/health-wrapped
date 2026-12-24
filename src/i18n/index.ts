import { ptBR, type Dict } from './pt-BR';
import { en } from './en';

export type Lang = 'pt' | 'en';
export type { Dict };

export const dictionaries: Record<Lang, Dict> = { pt: ptBR, en };

export function detectLang(search: string, navLang: string | undefined): Lang {
  const p = new URLSearchParams(search).get('lang');
  if (p === 'pt' || p === 'en') return p;
  return navLang && navLang.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

const locales: Record<Lang, string> = { pt: 'pt-BR', en: 'en-US' };

export function fmtInt(n: number, lang: Lang): string {
  return new Intl.NumberFormat(locales[lang], { maximumFractionDigits: 0 }).format(Math.round(n));
}
export function fmtDec(n: number, lang: Lang, digits = 1): string {
  return new Intl.NumberFormat(locales[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}
export function fmtPct(n: number, lang: Lang): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return sign + fmtDec(Math.abs(n), lang, 1) + '%';
}
/** minutes -> "12 h 30 min" / "45 min" */
export function fmtDuration(min: number, lang: Lang): string {
  const d = dictionaries[lang];
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} ${d.units.min}`;
  if (m === 0) return `${fmtInt(h, lang)} ${d.units.h}`;
  return `${fmtInt(h, lang)} ${d.units.h} ${m} ${d.units.min}`;
}
export function fmtHours(min: number, lang: Lang): string {
  return fmtDec(min / 60, lang, min / 60 >= 100 ? 0 : 1);
}
/** YYYY-MM-DD -> 15/12/2026 (pt) or Dec 15, 2026 (en) */
export function fmtDate(day: string, lang: Lang): string {
  const [y, m, d] = day.split('-');
  if (lang === 'pt') return `${d}/${m}/${y}`;
  return `${dictionaries.en.monthsShort[+m! - 1]} ${+d!}, ${y}`;
}
export function fmtDateShort(day: string, lang: Lang): string {
  const [, m, d] = day.split('-');
  if (lang === 'pt') return `${d}/${m}`;
  return `${dictionaries.en.monthsShort[+m! - 1]} ${+d!}`;
}
export function fmtHour(h: number, lang: Lang): string {
  if (lang === 'pt') return `${h}h`;
  const suffix = h < 12 ? 'AM' : 'PM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh} ${suffix}`;
}
export function fmtBytes(n: number, lang: Lang): string {
  if (n >= 1024 ** 3) return fmtDec(n / 1024 ** 3, lang, 1) + ' GB';
  if (n >= 1024 ** 2) return fmtDec(n / 1024 ** 2, lang, 1) + ' MB';
  return fmtDec(n / 1024, lang, 0) + ' KB';
}
