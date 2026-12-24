/**
 * Single owner of navigation state in the URL:
 *   ?lang=pt|en & view=home|stories|report & year=2026 & demo=1
 * Components never read or write location directly; they call these helpers.
 */
import { detectLang, type Lang } from '../i18n';

export type View = 'home' | 'stories' | 'report';

export interface UrlState {
  lang: Lang;
  view: View;
  year: number | null;
  demo: boolean;
}

export function readUrl(search: string, navLang?: string): UrlState {
  const p = new URLSearchParams(search);
  const v = p.get('view');
  const y = Number(p.get('year'));
  return {
    lang: detectLang(search, navLang),
    view: v === 'stories' || v === 'report' ? v : 'home',
    year: Number.isInteger(y) && y > 2000 && y < 2200 ? y : null,
    demo: p.get('demo') === '1',
  };
}

export function toSearch(s: UrlState): string {
  const p = new URLSearchParams();
  p.set('lang', s.lang);
  if (s.view !== 'home') p.set('view', s.view);
  if (s.view !== 'home' && s.year) p.set('year', String(s.year));
  if (s.view !== 'home' && s.demo) p.set('demo', '1');
  return '?' + p.toString();
}

export function writeUrl(s: UrlState, mode: 'push' | 'replace'): void {
  const url = location.pathname + toSearch(s) + location.hash;
  if (mode === 'push') history.pushState(null, '', url);
  else history.replaceState(null, '', url);
}
