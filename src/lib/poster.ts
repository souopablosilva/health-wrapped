import type { AnnualSummary } from '../types/health';
import { dictionaries, fill, fmtDuration, fmtInt, fmtHours, fmtPct, type Lang } from '../i18n';

export type PosterTheme = 'dark' | 'paper';
export interface PosterOptions {
  theme: PosterTheme;
  showKcal: boolean;
  showYoy: boolean;
  name: string;
  lang: Lang;
  demo: boolean;
}

export const POSTER_W = 1080;
export const POSTER_H = 1920;

const THEMES = {
  dark: { bg: '#111317', fg: '#F5F2EB', muted: '#A9A69F', accent: '#FF7A5C', line: 'rgba(245,242,235,0.18)', panel: '#1A1D23', contour: 'rgba(245,242,235,0.07)', chip: '#E04A2F', chipFg: '#111317' },
  paper: { bg: '#F5F2EB', fg: '#111317', muted: '#5C5A55', accent: '#B93A22', line: 'rgba(17,19,23,0.16)', panel: '#FFFFFF', contour: 'rgba(36,52,77,0.10)', chip: '#E04A2F', chipFg: '#111317' },
};

const DISPLAY = '"Space Grotesk", sans-serif';
const BODY = '"Inter", sans-serif';
const MONO = '"JetBrains Mono", monospace';

export async function ensureFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.all([
    document.fonts.load('700 100px "Space Grotesk"'),
    document.fonts.load('500 40px "Space Grotesk"'),
    document.fonts.load('400 32px "Inter"'),
    document.fonts.load('600 32px "Inter"'),
    document.fonts.load('500 28px "JetBrains Mono"'),
  ]).catch(() => undefined);
  await document.fonts.ready;
}

function contours(ctx: CanvasRenderingContext2D, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  const centers = [
    { x: 980, y: 260, n: 9 },
    { x: 80, y: 1760, n: 7 },
  ];
  for (const c of centers) {
    for (let i = 1; i <= c.n; i++) {
      ctx.beginPath();
      const r = i * 62;
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.08) {
        const wob = 1 + 0.08 * Math.sin(a * 3 + i * 0.7) + 0.05 * Math.cos(a * 5 - i);
        const x = c.x + Math.cos(a) * r * wob * 1.15;
        const y = c.y + Math.sin(a) * r * wob;
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, startPx: number, weight: string, family: string): number {
  let px = startPx;
  for (;;) {
    ctx.font = `${weight} ${px}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth || px <= 24) return px;
    px -= 4;
  }
}

export function drawPoster(canvas: HTMLCanvasElement, s: AnnualSummary, o: PosterOptions): void {
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d')!;
  const t = THEMES[o.theme];
  const d = dictionaries[o.lang];
  const lang = o.lang;

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  contours(ctx, t.contour);

  const M = 88;
  // header
  ctx.fillStyle = t.fg;
  ctx.font = `700 40px ${DISPLAY}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#E04A2F';
  roundRect(ctx, M, 84, 56, 56, 14);
  ctx.fill();
  ctx.fillStyle = '#111317';
  ctx.font = `700 30px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('HW', M + 28, 123);
  ctx.textAlign = 'left';
  ctx.fillStyle = t.fg;
  ctx.font = `700 40px ${DISPLAY}`;
  ctx.fillText('Health Wrapped', M + 76, 126);
  ctx.textAlign = 'right';
  ctx.fillStyle = t.muted;
  ctx.font = `500 30px ${MONO}`;
  ctx.fillText(fill(d.stories.season, { year: s.year }).toUpperCase(), POSTER_W - M, 124);
  ctx.textAlign = 'left';

  // title
  let y = 300;
  ctx.fillStyle = t.accent;
  ctx.font = `500 32px ${MONO}`;
  ctx.fillText(d.poster.title + (o.name.trim() ? ' · ' + o.name.trim().toUpperCase().slice(0, 24) : ''), M, y);
  y += 250;
  ctx.fillStyle = t.fg;
  ctx.font = `700 300px ${DISPLAY}`;
  ctx.fillText(String(s.year), M - 8, y);

  // big workouts
  y += 60;
  ctx.fillStyle = t.line;
  ctx.fillRect(M, y, POSTER_W - 2 * M, 3);
  y += 210;
  ctx.fillStyle = t.accent;
  ctx.font = `700 220px ${DISPLAY}`;
  const wk = fmtInt(s.workouts, lang);
  ctx.fillText(wk, M - 6, y);
  const wkW = ctx.measureText(wk).width;
  ctx.fillStyle = t.fg;
  ctx.font = `500 44px ${MONO}`;
  ctx.fillText(d.poster.workouts, M + wkW + 28, y - 12);

  // stats grid
  y += 80;
  const stats: { label: string; value: string }[] = [
    { label: d.poster.hours, value: fmtHours(s.durationMin, lang) + ' h' },
    { label: d.poster.activeDays, value: fmtInt(s.activeDays, lang) },
    { label: d.poster.streak, value: fmtInt(s.streak.longestActiveDayStreak, lang) + ' ' + d.poster.days },
  ];
  if (o.showKcal && s.activeEnergyKcal !== null) stats.push({ label: d.poster.kcal, value: fmtInt(s.activeEnergyKcal, lang) });
  const top = s.modalities[0];
  if (top) stats.push({ label: d.poster.topModality, value: d.modalities[top.modality] });
  stats.push({ label: d.poster.archetype, value: d.stories.archetypes[s.archetype.id].name });

  const cols = 2;
  const gap = 28;
  const cw = (POSTER_W - 2 * M - gap) / cols;
  const ch = 190;
  stats.slice(0, 6).forEach((st, i) => {
    const cx = M + (i % cols) * (cw + gap);
    const cy = y + Math.floor(i / cols) * (ch + gap);
    ctx.fillStyle = t.panel;
    roundRect(ctx, cx, cy, cw, ch, 24);
    ctx.fill();
    ctx.strokeStyle = t.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = t.muted;
    ctx.font = `500 26px ${MONO}`;
    ctx.fillText(st.label, cx + 32, cy + 58);
    ctx.fillStyle = t.fg;
    const px = fitText(ctx, st.value, cw - 64, 76, '700', DISPLAY);
    ctx.font = `700 ${px}px ${DISPLAY}`;
    ctx.fillText(st.value, cx + 32, cy + 150);
  });
  const rows = Math.ceil(Math.min(stats.length, 6) / cols);
  y += rows * (ch + gap) + 30;

  // YoY chip
  if (o.showYoy && s.yoy && s.yoy.workoutsDeltaPct !== null) {
    const label = fill(d.poster.vsPrev, { prev: s.yoy.previousYear }) + '  ' + fmtPct(s.yoy.workoutsDeltaPct, lang) + ' ' + d.poster.workouts.toLowerCase();
    ctx.font = `500 32px ${MONO}`;
    const w = ctx.measureText(label).width + 56;
    ctx.fillStyle = t.chip;
    roundRect(ctx, M, y, w, 72, 36);
    ctx.fill();
    ctx.fillStyle = t.chipFg;
    ctx.fillText(label, M + 28, y + 48);
  }

  // footer
  ctx.fillStyle = t.muted;
  ctx.font = `400 26px ${BODY}`;
  ctx.textAlign = 'left';
  const foot = o.demo ? d.poster.footer : d.poster.footerReal;
  ctx.fillText(foot, M, POSTER_H - 80);
  void fmtDuration;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderPosterBlob(s: AnnualSummary, o: PosterOptions): Promise<Blob> {
  await ensureFonts();
  const canvas = document.createElement('canvas');
  drawPoster(canvas, s, o);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}

/** Renders one story card to a 1080x1920 PNG for quick share (simple editorial layout). */
export async function renderStoryBlob(lines: { kicker: string; title: string; big?: string; sub?: string; details: string[] }, year: number, lang: Lang, demo: boolean): Promise<Blob> {
  await ensureFonts();
  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d')!;
  const t = THEMES.dark;
  const d = dictionaries[lang];
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  contours(ctx, t.contour);
  const M = 88;
  ctx.fillStyle = '#E04A2F';
  roundRect(ctx, M, 84, 56, 56, 14);
  ctx.fill();
  ctx.fillStyle = '#111317';
  ctx.font = `700 30px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('HW', M + 28, 123);
  ctx.textAlign = 'left';
  ctx.fillStyle = t.fg;
  ctx.font = `700 40px ${DISPLAY}`;
  ctx.fillText('Health Wrapped', M + 76, 126);
  ctx.textAlign = 'right';
  ctx.fillStyle = t.muted;
  ctx.font = `500 30px ${MONO}`;
  ctx.fillText(String(year), POSTER_W - M, 124);
  ctx.textAlign = 'left';

  let y = 420;
  ctx.fillStyle = t.accent;
  ctx.font = `500 34px ${MONO}`;
  ctx.fillText(lines.kicker.toUpperCase(), M, y);
  y += 110;
  ctx.fillStyle = t.fg;
  const tp = fitText(ctx, lines.title, POSTER_W - 2 * M, 88, '700', DISPLAY);
  ctx.font = `700 ${tp}px ${DISPLAY}`;
  ctx.fillText(lines.title, M, y);
  if (lines.big) {
    y += 330;
    ctx.fillStyle = t.accent;
    const bp = fitText(ctx, lines.big, POSTER_W - 2 * M, 300, '700', DISPLAY);
    ctx.font = `700 ${bp}px ${DISPLAY}`;
    ctx.fillText(lines.big, M - 8, y);
  }
  if (lines.sub) {
    y += 90;
    ctx.fillStyle = t.fg;
    const sp = fitText(ctx, lines.sub, POSTER_W - 2 * M, 56, '600', BODY);
    ctx.font = `600 ${sp}px ${BODY}`;
    ctx.fillText(lines.sub, M, y);
  }
  y += 120;
  for (const det of lines.details.slice(0, 6)) {
    ctx.fillStyle = t.line;
    ctx.fillRect(M, y - 50, POSTER_W - 2 * M, 2);
    ctx.fillStyle = t.fg;
    const dp = fitText(ctx, det, POSTER_W - 2 * M, 48, '500', DISPLAY);
    ctx.font = `500 ${dp}px ${DISPLAY}`;
    ctx.fillText(det, M, y + 10);
    y += 100;
  }
  ctx.fillStyle = t.muted;
  ctx.font = `400 26px ${BODY}`;
  ctx.fillText(demo ? d.poster.footer : d.poster.footerReal, M, POSTER_H - 80);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Shares via Web Share API when files are supported; otherwise downloads. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'shared';
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}
