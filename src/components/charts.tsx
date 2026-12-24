import type { AnnualSummary, HeatmapDay } from '../types/health';
import { dictionaries, fill, fmtDate, fmtInt, type Dict, type Lang } from '../i18n';

export function Contours({ class: cls }: { class?: string }) {
  const paths: string[] = [];
  const ring = (cx: number, cy: number, r: number, i: number) => {
    let dpath = '';
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.1) {
      const wob = 1 + 0.08 * Math.sin(a * 3 + i * 0.7) + 0.05 * Math.cos(a * 5 - i);
      const x = cx + Math.cos(a) * r * wob * 1.15;
      const y = cy + Math.sin(a) * r * wob;
      dpath += (a === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    return dpath + 'Z';
  };
  for (let i = 1; i <= 9; i++) paths.push(ring(330, 90, i * 26, i));
  for (let i = 1; i <= 7; i++) paths.push(ring(20, 620, i * 26, i));
  return (
    <svg class={cls ?? 'story-bg'} viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {paths.map((p, i) => <path key={i} d={p} fill="none" stroke="currentColor" stroke-width="1" />)}
    </svg>
  );
}

export function MonthlyBars({ s, d, lang, dark = true }: { s: AnnualSummary; d: Dict; lang: Lang; dark?: boolean }) {
  const W = 320, H = 170, padB = 26, padT = 18;
  const max = Math.max(1, ...s.months.map((m) => m.durationMin));
  const bw = W / 12;
  const fg = dark ? '#F5F2EB' : '#111317';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={d.stories.chartMonthly} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {s.months.map((m, i) => {
        const h = ((H - padB - padT) * m.durationMin) / max;
        const x = i * bw + 4;
        const peak = s.peakMonth === m.month;
        return (
          <g key={m.month}>
            <rect x={x} y={H - padB - h} width={bw - 8} height={Math.max(h, m.durationMin > 0 ? 2 : 0)} rx="3" fill={peak ? '#E04A2F' : fg} opacity={peak ? 1 : m.partial ? 0.3 : 0.55} />
            <text x={x + (bw - 8) / 2} y={H - 8} text-anchor="middle" font-size="12" fill={fg} opacity="0.8" font-family="JetBrains Mono, monospace">{d.monthsShort[i]!.slice(0, 1).toUpperCase()}</text>
          </g>
        );
      })}
    </svg>
  );
}

function heatLevel(min: number, max: number): number {
  if (min <= 0) return 0;
  const r = min / max;
  if (r < 0.25) return 1;
  if (r < 0.5) return 2;
  if (r < 0.75) return 3;
  return 4;
}

const HEAT = ['var(--heat-0)', 'var(--heat-1)', 'var(--heat-2)', 'var(--heat-3)', 'var(--heat-4)'];

export function YearHeatmap({ s, d, lang, onPick, selected }: { s: AnnualSummary; d: Dict; lang: Lang; onPick: (day: HeatmapDay) => void; selected: string | null }) {
  const cell = 12, gap = 3, left = 30, top = 16;
  const first = s.heatmap[0]!;
  const offset = (new Date(Date.UTC(s.year, 0, 1)).getUTCDay() + 6) % 7;
  const max = Math.max(1, ...s.heatmap.map((h) => h.durationMin));
  const weeks = Math.ceil((s.heatmap.length + offset) / 7);
  const W = left + weeks * (cell + gap);
  const H = top + 7 * (cell + gap);
  const monthLabels: { x: number; label: string }[] = [];
  s.heatmap.forEach((h, i) => {
    if (h.day.endsWith('-01')) {
      const col = Math.floor((i + offset) / 7);
      monthLabels.push({ x: left + col * (cell + gap), label: d.monthsShort[+h.day.slice(5, 7) - 1]! });
    }
  });
  void first;
  return (
    <div class="heat-scroll">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={d.report.heatmapTitle} style={{ display: 'block', minWidth: W + 'px' }}>
        {monthLabels.map((m) => <text key={m.label} x={m.x} y={11} font-size="12" fill="var(--muted)">{m.label}</text>)}
        {[0, 2, 4].map((wd) => <text key={wd} x={0} y={top + wd * (cell + gap) + 10} font-size="12" fill="var(--muted)">{d.weekdaysShort[wd]}</text>)}
        {s.heatmap.map((h, i) => {
          const col = Math.floor((i + offset) / 7);
          const row = (i + offset) % 7;
          const future = h.day > s.periodEnd;
          const label = h.workouts > 0 ? fill(d.report.heatmapDay, { date: fmtDate(h.day, lang), n: h.workouts, min: h.durationMin }) : fill(d.report.heatmapEmpty, { date: fmtDate(h.day, lang) });
          return (
            <rect
              key={h.day}
              x={left + col * (cell + gap)}
              y={top + row * (cell + gap)}
              width={cell}
              height={cell}
              rx="2"
              fill={future ? 'transparent' : HEAT[heatLevel(h.durationMin, max)]}
              stroke={selected === h.day ? 'var(--text)' : 'transparent'}
              stroke-width="2"
              tabIndex={future ? -1 : 0}
              role="button"
              aria-label={label}
              onClick={() => onPick(h)}
              onFocus={() => onPick(h)}
              onMouseEnter={() => onPick(h)}
              onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(h); } }}
              style={{ cursor: 'pointer' }}
            >
              <title>{label}</title>
            </rect>
          );
        })}
      </svg>
    </div>
  );
}

export function HeatLegend({ d }: { d: Dict }) {
  return (
    <div class="legend" aria-hidden="true">
      <span>{d.report.heatmapLess}</span>
      {HEAT.map((c) => <i key={c} style={{ background: c }} />)}
      <span>{d.report.heatmapMore}</span>
    </div>
  );
}

export function HourMatrix({ s, d, lang, compact = false }: { s: AnnualSummary; d: Dict; lang: Lang; compact?: boolean }) {
  const max = Math.max(1, ...s.hourWeekday.flat());
  const hours = compact ? Array.from({ length: 12 }, (_, i) => i * 2) : Array.from({ length: 24 }, (_, i) => i);
  const val = (wd: number, h: number) => (compact ? s.hourWeekday[wd]![h]! + s.hourWeekday[wd]![h + 1]! : s.hourWeekday[wd]![h]!);
  const cmax = compact ? Math.max(1, ...s.hourWeekday.map((_, wd) => 0), ...Array.from({ length: 7 }, (_, wd) => hours.map((h) => val(wd, h))).flat()) : max;
  const dark = compact;
  const empty = dark ? 'rgba(245,242,235,0.10)' : 'var(--heat-0)';
  return (
    <div style={{ overflowX: compact ? 'visible' : 'auto' }}>
      <table style={{ borderCollapse: 'separate', borderSpacing: compact ? '2px' : '3px', width: '100%', tableLayout: 'fixed' }} aria-label={compact ? d.stories.clockMatrix : d.report.matrixTitle}>
        <thead>
          <tr>
            <th scope="col"><span class="sr-only" style={{ position: 'absolute', left: '-9999px' }}>{d.report.matrixTitle}</span></th>
            {hours.map((h) => (
              <th key={h} scope="col" style={{ fontSize: '12px', fontWeight: 500, color: dark ? 'rgba(245,242,235,0.7)' : 'var(--muted)', textAlign: 'center' }}>{(compact ? h % 3 === 0 : h % 6 === 0) ? h : ''}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {s.hourWeekday.map((row, wd) => (
            <tr key={wd}>
              <th scope="row" style={{ fontSize: '12px', fontWeight: 500, textAlign: 'left', width: '32px', color: dark ? 'rgba(245,242,235,0.8)' : 'var(--muted)' }}>{d.weekdaysShort[wd]}</th>
              {hours.map((h) => {
                const v = val(wd, h);
                const label = fill(d.report.matrixCell, { day: d.weekdaysLong[wd]!, hour: String(h), n: v });
                return (
                  <td key={h} title={label} aria-label={label} style={{
                    height: compact ? '18px' : '22px', borderRadius: '3px',
                    background: v === 0 ? empty : '#E04A2F',
                    opacity: v === 0 ? 1 : 0.35 + 0.65 * (v / cmax),
                  }} />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export { dictionaries };
