import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { AnnualSummary, WrappedData } from '../types/health';
import { dictionaries, fill, fmtDate, fmtDateShort, fmtDec, fmtDuration, fmtHours, fmtHour, fmtInt, fmtPct, type Lang } from '../i18n';
import { Contours, HourMatrix, MonthlyBars } from './charts';
import { downloadBlob, renderPosterBlob, renderStoryBlob, shareOrDownload, type PosterTheme } from '../lib/poster';
import { energyInsight, type EnergyInsight } from '../lib/energy';

export const CARD_COUNT = 11;
const STORY_MS = 8000;

interface Props {
  data: WrappedData;
  summary: AnnualSummary;
  lang: Lang;
  onClose: () => void;
  onOpenReport: () => void;
}

export function Stories({ data, summary: s, lang, onClose, onOpenReport }: Props) {
  const d = dictionaries[lang];
  const st = d.stories;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [status, setStatus] = useState('');
  const touch = useRef<{ x: number; y: number } | null>(null);
  const holdTimer = useRef<number | null>(null);
  const didHold = useRef(false);

  const clearHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    setHolding(false);
  };

  useEffect(() => () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
  }, []);

  const go = (n: number) => setI(Math.max(0, Math.min(CARD_COUNT - 1, n)));
  const next = () => go(i + 1);
  const prev = () => go(i - 1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); }
      else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const coveredDays = data.audit.years.find((a) => a.year === s.year)?.activitySummaryDaysCovered;
  const energy = useMemo(() => energyInsight(s, data.workouts, coveredDays), [s, data, coveredDays]);

  const shareCard = async () => {
    const lines = cardShareLines(i, s, lang, energy);
    const blob = await renderStoryBlob(lines, s.year, lang, data.demo);
    await shareOrDownload(blob, `health-wrapped-${s.year}-card-${i + 1}.png`, d.brand);
  };

  const isPoster = i === CARD_COUNT - 1;
  const paper = false;

  return (
    <div class="stories-page">
      <div class="stories-stage">
        <section
          class={'story' + (paper ? ' paper' : '') + (isPoster ? ' is-poster' : '')}
          aria-roledescription="carousel"
          aria-label={st.label}
          style={{ ['--story-ms' as string]: STORY_MS + 'ms' }}
          onContextMenu={(e: Event) => {
            if (!isPoster && !(e.target as Element | null)?.closest('a, input, select')) e.preventDefault();
          }}
          onPointerDown={(e: PointerEvent) => {
            if (isPoster) return;
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            if ((e.target as Element | null)?.closest('button:not(.tap-zone), a, input, select')) return;
            didHold.current = false;
            if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
            holdTimer.current = window.setTimeout(() => {
              holdTimer.current = null;
              didHold.current = true;
              setHolding(true);
            }, 140);
          }}
          onPointerUp={clearHold}
          onPointerCancel={clearHold}
          onPointerLeave={clearHold}
          onTouchStart={(e: TouchEvent) => {
            if (isPoster || (e.target as Element | null)?.closest('input, select, textarea, button, a')) { touch.current = null; return; }
            const t = e.touches[0]!; touch.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchMove={(e: TouchEvent) => {
            const start = touch.current;
            if (!start) return;
            const t = e.touches[0]!;
            if (Math.hypot(t.clientX - start.x, t.clientY - start.y) > 12) clearHold();
          }}
          onTouchEnd={(e: TouchEvent) => {
            const start = touch.current; touch.current = null;
            clearHold();
            if (!start || didHold.current) return;
            const t = e.changedTouches[0]!;
            const dx = t.clientX - start.x, dy = t.clientY - start.y;
            if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) next(); else prev(); }
          }}
        >
          <Contours />
          <div class="story-progress" aria-hidden="true">
            {Array.from({ length: CARD_COUNT }, (_, k) => (
              <span key={k} class={k < i ? 'done' : k === i ? 'active' + (paused || holding || isPoster ? ' paused' : '') : ''}>
                <i onAnimationEnd={() => { if (k === i && !isPoster) next(); }} />
              </span>
            ))}
          </div>
          <div class="story-top">
            <span class="kicker">{st.cardNames[i]} · {fill(st.counter, { i: i + 1, n: CARD_COUNT })}</span>
            <div class="story-tools">
              {!isPoster && (
                <button type="button" class="icon-btn" aria-label={st.shareCard} title={st.shareCard} onClick={shareCard} data-testid="share-card">
                  <ShareIcon />
                </button>
              )}
              {!isPoster && (
                <button type="button" class="icon-btn" aria-label={paused ? st.play : st.pause} aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
                  {paused ? <PlayIcon /> : <PauseIcon />}
                </button>
              )}
              <button type="button" class="icon-btn" aria-label={st.close} onClick={onClose}><CloseIcon /></button>
            </div>
          </div>

          {!isPoster && (
            <>
              <button type="button" class="tap-zone left" aria-label={st.prev} onClick={() => { if (didHold.current) { didHold.current = false; return; } prev(); }} tabIndex={-1} />
              <button type="button" class="tap-zone right" aria-label={st.next} onClick={() => { if (didHold.current) { didHold.current = false; return; } next(); }} tabIndex={-1} />
            </>
          )}

          <div class="story-body" aria-live="polite">
            {i === 0 && <Cover s={s} lang={lang} />}
            {i === 1 && <BigNumber s={s} lang={lang} />}
            {i === 2 && <Energy s={s} e={energy} lang={lang} />}
            {i === 3 && <Consistency s={s} lang={lang} />}
            {i === 4 && <Modalities s={s} lang={lang} />}
            {i === 5 && <PeakMonth s={s} lang={lang} />}
            {i === 6 && <Clock s={s} lang={lang} />}
            {i === 7 && <YearOverYear s={s} lang={lang} />}
            {i === 8 && <Archetype s={s} lang={lang} />}
            {i === 9 && <Records s={s} lang={lang} />}
            {isPoster && <PosterCard s={s} lang={lang} demo={data.demo} onOpenReport={onOpenReport} setStatus={setStatus} />}
          </div>

          <div class="story-foot">
            <span class="st-note demo-tag">{data.demo ? st.demoTag : 'Health Wrapped'}</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              <a href="#" onClick={(e: Event) => { e.preventDefault(); onOpenReport(); }} data-testid="skip-report">{st.skip}</a>
            </div>
          </div>
          <p role="status" class="sr-only" style={{ position: 'absolute', left: '-9999px' }}>{status}</p>
        </section>
      </div>
    </div>
  );
}

function Cover({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const st = dictionaries[lang].stories;
  return (
    <div class="story-fill" data-card="1">
      <div>
        <p class="st-kicker">{st.coverKicker}</p>
        <h1 class="cover-title" style={{ marginTop: '8px' }}>{st.coverBib}<em>{s.year}</em></h1>
      </div>
      <div class="bib">
        <span class="pin pin-tl" aria-hidden="true" /><span class="pin pin-tr" aria-hidden="true" />
        <div class="bib-head"><span>HEALTH WRAPPED</span><span>{s.year}</span></div>
        <div class="bib-num">{fmtInt(s.workouts, lang)}</div>
        <p style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '12px' }}>{st.coverWorkouts}</p>
        <div class="bib-stats">
          <div><b>{fmtHours(s.durationMin, lang)}</b><span>{st.coverHours}</span></div>
          <div><b>{fmtInt(s.activeDays, lang)}</b><span>{st.coverActiveDays}</span></div>
          <div><b>{fmtInt(s.streak.longestActiveDayStreak, lang)}</b><span>{dictionaries[lang].poster.streak.toLowerCase()}</span></div>
        </div>
      </div>
      <div>
        <p class="st-sub">{fill(st.coverDays, { n: fmtInt(s.daysInPeriod, lang) })}</p>
        <p class="st-note">{fill(st.coverPeriod, { start: fmtDate(s.periodStart, lang), end: fmtDate(s.periodEnd, lang) })}</p>
      </div>
    </div>
  );
}

function BigNumber({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const st = dictionaries[lang].stories;
  return (
    <div class="story-fill" data-card="2">
      <p class="st-kicker">{st.bigKicker}</p>
      <div>
        <div class="st-big">{fmtInt(s.workouts, lang)}</div>
        <p class="st-sub">{fill(st.bigWorkouts, { year: s.year })}</p>
      </div>
      <div>
        <p class="st-title" style={{ fontSize: '24px' }}>{fill(st.bigHours, { h: fmtHours(s.durationMin, lang) })}</p>
        <p class="st-note" style={{ marginTop: '8px' }}>{fill(st.bigAnalogy, { n: fmtDec(s.analogies.marathonsInTime, lang, 1) })}</p>
        <p class="st-note">{fill(st.bigAnalogyAlt, { n: fmtDec(s.analogies.weekendsMoving, lang, 1) })}</p>
      </div>
    </div>
  );
}

function Energy({ s, e, lang }: { s: AnnualSummary; e: EnergyInsight; lang: Lang }) {
  const st = dictionaries[lang].stories;
  if (!e.hasData || e.totalKcal === null) {
    return (
      <div class="story-fill" data-card="3" data-testid="story-energy">
        <div>
          <p class="st-kicker">{st.energyKicker}</p>
          <h2 class="st-title">{fill(st.energyEmptyTitle, { year: s.year })}</h2>
          <p class="st-sub">{st.energyEmptyText}</p>
        </div>
      </div>
    );
  }
  const covered = e.avgBasis === 'covered';
  return (
    <div class="story-fill" data-card="3" data-testid="story-energy">
      <p class="st-kicker">{st.energyKicker}</p>
      <div>
        <div class="st-big energy-big">{fmtInt(e.totalKcal, lang)}</div>
        <p class="st-sub">{fill(st.energySub, { year: s.year })}</p>
      </div>
      <div class={"stat-row" + (e.workoutKcal === null ? " single" : "")}>
        {e.avgPerDayKcal !== null && (
          <div class="stat-box">
            <b>{fmtInt(e.avgPerDayKcal, lang)}</b>
            <span>{covered ? st.energyAvgCovered : st.energyAvgActive}</span>
            <small>{fill(covered ? st.energyAvgCoveredDetail : st.energyAvgActiveDetail, { days: fmtInt(e.avgDays, lang) })}</small>
          </div>
        )}
        {e.workoutKcal !== null && (
          <div class="stat-box">
            <b>{fmtInt(e.workoutKcal, lang)}</b>
            <span>{st.energyWorkouts}</span>
            {e.workoutSharePct !== null && <small>{fill(st.energyWorkoutsDetail, { p: fmtInt(e.workoutSharePct, lang) })}</small>}
          </div>
        )}
      </div>
    </div>
  );
}

function Consistency({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const st = dictionaries[lang].stories;
  const k = s.streak;
  return (
    <div class="story-fill" data-card="4">
      <p class="st-kicker">{st.consistencyKicker}</p>
      <div>
        <div class="st-big">{fmtInt(k.longestActiveDayStreak, lang)}</div>
        <p class="st-sub">{st.consistencyStreak}</p>
        {k.streakStart && k.streakEnd && <p class="st-note">{fill(st.consistencyRange, { start: fmtDateShort(k.streakStart, lang), end: fmtDateShort(k.streakEnd, lang) })}</p>}
      </div>
      <div class="stat-row">
        <div class="stat-box"><b>{fmtInt(s.activeDays, lang)}</b><span>{st.consistencyActiveDays}</span></div>
        <div class="stat-box"><b>{fmtInt(k.longestWeekStreak, lang)}</b><span>{st.consistencyWeekStreak}</span></div>
      </div>
      {k.bestWeekStart && <p class="st-note">{fill(st.consistencyBestWeek, { n: k.bestWeekWorkouts, h: fmtHours(k.bestWeekDurationMin, lang), date: fmtDate(k.bestWeekStart, lang) })}</p>}
    </div>
  );
}

function Modalities({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const d = dictionaries[lang];
  const st = d.stories;
  const top = s.modalities.slice(0, 5);
  const max = Math.max(1, ...top.map((m) => m.durationMin));
  return (
    <div class="story-fill" data-card="5">
      <div>
        <p class="st-kicker">{st.modalitiesKicker}</p>
        <h2 class="st-title">{st.modalitiesTitle}</h2>
      </div>
      <div class="podium">
        {top.map((m, idx) => (
          <div class="podium-row" key={m.modality}>
            <div class="podium-head">
              <span class="podium-name"><span class="podium-rank">0{idx + 1}</span>{d.modalities[m.modality]}</span>
              <span class="st-note">{fill(st.modalitiesShare, { p: fmtDec(m.sharePct, lang, 0) })}</span>
            </div>
            <div class="podium-bar"><i style={{ width: (m.durationMin / max) * 100 + '%' }} /></div>
            <span class="st-note">{fill(st.modalitiesItem, { n: m.count, h: fmtHours(m.durationMin, lang) })}</span>
          </div>
        ))}
      </div>
      {s.fitnessPlusWorkouts > 0 && <p class="st-note">{fill(st.modalitiesFitness, { n: s.fitnessPlusWorkouts })}</p>}
    </div>
  );
}

function PeakMonth({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const d = dictionaries[lang];
  const st = d.stories;
  const pm = s.peakMonth ? s.months[s.peakMonth - 1]! : null;
  return (
    <div class="story-fill" data-card="6">
      <div>
        <p class="st-kicker">{st.peakKicker}</p>
        <h2 class="st-title">{pm ? fill(st.peakTitle, { month: d.monthsLong[pm.month - 1]! }) : ''}</h2>
        {pm && <p class="st-sub">{fill(st.peakDetail, { n: pm.workouts, h: fmtHours(pm.durationMin, lang) })}</p>}
      </div>
      <MonthlyBars s={s} d={d} lang={lang} />
      {pm?.partial && <p class="st-note">{fill(st.peakPartial, { date: fmtDate(s.periodEnd, lang) })}</p>}
    </div>
  );
}

function Clock({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const d = dictionaries[lang];
  const st = d.stories;
  return (
    <div class="story-fill" data-card="7">
      <div>
        <p class="st-kicker">{st.clockKicker}</p>
        <h2 class="st-title">{s.peakHour !== null ? fill(st.clockTitle, { hour: fmtHour(s.peakHour, lang) }) : ''}</h2>
        {s.peakWeekday !== null && <p class="st-sub">{fill(st.clockWeekday, { day: d.weekdaysLong[s.peakWeekday]! })}</p>}
      </div>
      <HourMatrix s={s} d={d} lang={lang} compact />
      <div class="stat-box">
        <b style={{ fontSize: '24px' }}>{st.clockClubs[s.timeClub]}</b>
        <span>{fill(st.clockClubDetail, { p: s.timeClubShares[s.timeClub] })}</span>
      </div>
    </div>
  );
}

function YearOverYear({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const d = dictionaries[lang];
  const st = d.stories;
  const y = s.yoy;
  if (!y) {
    return (
      <div class="story-fill" data-card="8">
        <div>
          <p class="st-kicker">{st.milestoneKicker}</p>
          <h2 class="st-title">{st.milestoneTitle}</h2>
          <p class="st-sub">{fill(st.milestoneText, { year: s.year })}</p>
        </div>
        <div class="stat-row">
          <div class="stat-box"><b>{fmtInt(s.workouts, lang)}</b><span>{st.coverWorkouts}</span></div>
          <div class="stat-box"><b>{fmtDuration(s.durationMin, lang)}</b><span>{st.coverHours}</span></div>
        </div>
      </div>
    );
  }
  const rows = [
    { label: st.yoyWorkouts, cur: fmtInt(s.workouts, lang), prev: fmtInt(y.previousWorkouts, lang), delta: y.workoutsDeltaPct },
    { label: st.yoyTime, cur: fmtDuration(s.durationMin, lang), prev: fmtDuration(y.previousDurationMin, lang), delta: y.durationDeltaPct },
    { label: st.yoyDays, cur: fmtInt(s.activeDays, lang), prev: fmtInt(y.previousActiveDays, lang), delta: y.activeDaysDeltaPct },
  ];
  return (
    <div class="story-fill" data-card="8">
      <div>
        <p class="st-kicker">{st.yoyKicker}</p>
        <h2 class="st-title">{fill(st.yoyTitle, { year: s.year, prev: y.previousYear })}</h2>
      </div>
      <div class="yoy-grid">
        {rows.map((r) => (
          <div class="yoy-row" key={r.label}>
            <span class="st-note">{r.label}</span>
            {r.delta !== null && <span class={'delta' + (r.delta > 0 ? ' up' : '')}>{fmtPct(r.delta, lang)}</span>}
            <div class="yoy-vals"><b>{r.cur}</b><span class="st-note">{y.previousYear}: {r.prev}</span></div>
          </div>
        ))}
      </div>
      {y.previousPartial && <p class="st-note">{fill(st.yoyPartial, { prev: y.previousYear })}</p>}
    </div>
  );
}

export function archetypeReason(s: AnnualSummary, lang: Lang): string {
  const a = s.archetype;
  return fill(dictionaries[lang].stories.archetypes[a.id].reason, {
    n: fmtDec(a.facts.workoutsPerWeek, lang, 1),
    w: s.streak.longestWeekStreak,
    m: a.facts.modalities,
    d: a.facts.avgDurationMin,
    p: a.facts.morningSharePct,
    k: a.facts.kcalPerMin === null ? '–' : fmtDec(a.facts.kcalPerMin, lang, 1),
  });
}

const ATTRS = ['consistency', 'volume', 'variety', 'intensity'] as const;

export function AttributeBars({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const st = dictionaries[lang].stories;
  return (
    <div style={{ display: 'grid', gap: '12px' }}>
      {ATTRS.map((k) => (
        <div class="attr" key={k}>
          <div class="attr-head"><span>{st.attributes[k]}</span><span class="num">{s.archetype.attributes[k]}</span></div>
          <div class="attr-track" role="meter" aria-label={st.attributes[k]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.archetype.attributes[k]}><i style={{ width: s.archetype.attributes[k] + '%' }} /></div>
        </div>
      ))}
    </div>
  );
}

function Archetype({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const st = dictionaries[lang].stories;
  return (
    <div class="story-fill" data-card="9">
      <div>
        <p class="st-kicker">{st.archetypeKicker}</p>
        <h2 class="st-big arch-name" style={{ marginTop: '8px', color: 'var(--coral-soft)' }}>{st.archetypes[s.archetype.id].name}</h2>
        <p class="st-sub">{archetypeReason(s, lang)}</p>
      </div>
      <AttributeBars s={s} lang={lang} />
    </div>
  );
}

function Records({ s, lang }: { s: AnnualSummary; lang: Lang }) {
  const d = dictionaries[lang];
  const st = d.stories;
  const r = s.records;
  return (
    <div class="story-fill" data-card="10">
      <p class="st-kicker">{st.recordsKicker}</p>
      <div class="record-list">
        {r.longest && (
          <div class="record"><span>{st.recordLongest}</span><b>{fmtDuration(r.longest.durationMin, lang)}</b><small>{d.modalities[r.longest.modality]} · {fmtDate(r.longest.day, lang)}</small></div>
        )}
        {r.mostIntense && (
          <div class="record"><span>{st.recordIntense}</span><b>{fmtInt(r.mostIntense.energyKcal ?? 0, lang)} {d.units.kcal}</b><small>{d.modalities[r.mostIntense.modality]} · {fmtDate(r.mostIntense.day, lang)}</small></div>
        )}
        {r.biggestDay && (
          <div class="record"><span>{st.recordBiggestDay}</span><b>{fmtDuration(r.biggestDay.durationMin, lang)}</b><small>{fill(r.biggestDay.workouts === 1 ? st.recordDayDetailOne : st.recordDayDetail, { n: r.biggestDay.workouts, date: fmtDate(r.biggestDay.day, lang) })}</small></div>
        )}
        {s.streak.bestWeekStart && (
          <div class="record"><span>{st.recordWeek}</span><b>{fmtDuration(s.streak.bestWeekDurationMin, lang)}</b><small>{fill(s.streak.bestWeekWorkouts === 1 ? st.recordDayDetailOne : st.recordDayDetail, { n: s.streak.bestWeekWorkouts, date: fmtDate(s.streak.bestWeekStart, lang) })}</small></div>
        )}
      </div>
    </div>
  );
}

function PosterCard({ s, lang, demo, onOpenReport, setStatus }: { s: AnnualSummary; lang: Lang; demo: boolean; onOpenReport: () => void; setStatus: (s: string) => void }) {
  const st = dictionaries[lang].stories;
  const [theme, setTheme] = useState<PosterTheme>('dark');
  const [showKcal, setShowKcal] = useState(true);
  const [showYoy, setShowYoy] = useState(true);
  const [name, setName] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const opts = useMemo(() => ({ theme, showKcal, showYoy, name, lang, demo }), [theme, showKcal, showYoy, name, lang, demo]);

  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    setBusy(true);
    renderPosterBlob(s, opts).then((b) => {
      if (!alive) return;
      blobRef.current = b;
      made = URL.createObjectURL(b);
      setUrl(made);
      setBusy(false);
    });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [s, opts]);

  const fname = `health-wrapped-${s.year}-${theme}.png`;
  const download = () => { if (blobRef.current) { downloadBlob(blobRef.current, fname); setStatus(st.posterReady); } };
  const share = async () => { if (blobRef.current) { await shareOrDownload(blobRef.current, fname, st.posterKicker); } };

  return (
    <div class="poster-stage" data-card="11">
      <div class="poster-preview">
        {url ? <img src={url} alt={fill(st.posterPreviewAlt, { year: s.year })} data-testid="poster-preview" data-theme={theme} /> : <span class="st-note">{st.posterWorking}</span>}
      </div>
      <div class="poster-controls">
        <div class="ctl-row">
          <div class="seg" role="group" aria-label={st.posterTheme}>
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')} data-testid="theme-dark">{st.posterDark}</button>
            <button type="button" aria-pressed={theme === 'paper'} onClick={() => setTheme('paper')} data-testid="theme-paper">{st.posterPaper}</button>
          </div>
          <label class="toggle"><input type="checkbox" checked={showKcal} onChange={(e) => setShowKcal((e.target as HTMLInputElement).checked)} />{st.posterShowKcal}</label>
          {s.yoy && <label class="toggle"><input type="checkbox" checked={showYoy} onChange={(e) => setShowYoy((e.target as HTMLInputElement).checked)} />{st.posterShowYoy}</label>}
        </div>
        <div class="field">
          <label for="poster-name">{st.posterName} <span class="st-note">· {st.posterNameHint}</span></label>
          <input id="poster-name" class="input" type="text" maxLength={24} value={name} autocomplete="off" enterKeyHint="done" onFocus={(e) => { const el = e.currentTarget as HTMLElement; window.setTimeout(() => el.scrollIntoView({ block: 'nearest' }), 150); }} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </div>
        <div class="poster-actions">
          <button type="button" class="btn btn-secondary" onClick={download} disabled={busy || !url} data-testid="poster-download">{st.posterDownload}</button>
          <button type="button" class="btn btn-secondary" onClick={share} disabled={busy || !url} data-testid="poster-share">{st.posterShare}</button>
          <button type="button" class="btn btn-primary wide" onClick={onOpenReport} data-testid="open-report">{st.posterOpenReport}</button>
        </div>
      </div>
    </div>
  );
}

function cardShareLines(i: number, s: AnnualSummary, lang: Lang, e: EnergyInsight) {
  const d = dictionaries[lang];
  const st = d.stories;
  switch (i) {
    case 0: return { kicker: st.coverKicker, title: fill(st.season, { year: s.year }), big: fmtInt(s.workouts, lang), sub: st.coverWorkouts, details: [`${fmtHours(s.durationMin, lang)} h · ${st.coverHours}`, `${s.activeDays} · ${st.coverActiveDays}`] };
    case 1: return { kicker: st.bigKicker, title: fill(st.bigWorkouts, { year: s.year }), big: fmtInt(s.workouts, lang), sub: fill(st.bigHours, { h: fmtHours(s.durationMin, lang) }), details: [fill(st.bigAnalogy, { n: fmtDec(s.analogies.marathonsInTime, lang, 1) })] };
    case 2: {
      if (!e.hasData || e.totalKcal === null) return { kicker: st.energyKicker, title: fill(st.energyEmptyTitle, { year: s.year }), sub: st.energyEmptyText, details: [] };
      const covered = e.avgBasis === 'covered';
      const details = [
        e.avgPerDayKcal !== null ? `${fmtInt(e.avgPerDayKcal, lang)} · ${covered ? st.energyAvgCovered : st.energyAvgActive}` : '',
        e.workoutKcal !== null ? `${fmtInt(e.workoutKcal, lang)} · ${st.energyWorkouts}` : '',
      ].filter(Boolean);
      return { kicker: st.energyKicker, title: fill(st.energySub, { year: s.year }), big: fmtInt(e.totalKcal, lang), sub: 'kcal', details };
    }
    case 3: return { kicker: st.consistencyKicker, title: st.consistencyStreak, big: String(s.streak.longestActiveDayStreak), details: [`${s.activeDays} · ${st.consistencyActiveDays}`, `${s.streak.longestWeekStreak} · ${st.consistencyWeekStreak}`] };
    case 4: return { kicker: st.modalitiesKicker, title: st.modalitiesTitle, details: s.modalities.slice(0, 5).map((m) => `${d.modalities[m.modality]} · ${fill(st.modalitiesItem, { n: m.count, h: fmtHours(m.durationMin, lang) })}`) };
    case 5: { const pm = s.peakMonth ? s.months[s.peakMonth - 1]! : null; return { kicker: st.peakKicker, title: pm ? fill(st.peakTitle, { month: d.monthsLong[pm.month - 1]! }) : '', big: pm ? String(pm.workouts) : '', sub: pm ? fill(st.peakDetail, { n: pm.workouts, h: fmtHours(pm.durationMin, lang) }) : '', details: [] }; }
    case 6: return { kicker: st.clockKicker, title: s.peakHour !== null ? fill(st.clockTitle, { hour: fmtHour(s.peakHour, lang) }) : '', big: st.clockClubs[s.timeClub], details: [s.peakWeekday !== null ? fill(st.clockWeekday, { day: d.weekdaysLong[s.peakWeekday]! }) : ''] };
    case 7: return { kicker: st.yoyKicker, title: s.yoy ? fill(st.yoyTitle, { year: s.year, prev: s.yoy.previousYear }) : st.milestoneTitle, big: s.yoy && s.yoy.workoutsDeltaPct !== null ? fmtPct(s.yoy.workoutsDeltaPct, lang) : fmtInt(s.workouts, lang), sub: st.yoyWorkouts, details: [] };
    case 8: return { kicker: st.archetypeKicker, title: st.archetypes[s.archetype.id].name, sub: archetypeReason(s, lang), details: ATTRS.map((k) => `${st.attributes[k]}: ${s.archetype.attributes[k]}`) };
    default: return { kicker: st.recordsKicker, title: st.recordsKicker, details: [s.records.longest ? `${st.recordLongest}: ${fmtDuration(s.records.longest.durationMin, lang)}` : '', s.records.biggestDay ? `${st.recordBiggestDay}: ${fmtDuration(s.records.biggestDay.durationMin, lang)}` : ''] };
  }
}

const ico = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } as const;
function ShareIcon() { return <svg {...ico}><path d="M12 3v12" /><path d="M7 8l5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>; }
function PauseIcon() { return <svg {...ico}><path d="M9 5v14" /><path d="M15 5v14" /></svg>; }
function PlayIcon() { return <svg {...ico}><path d="M7 4l13 8-13 8z" /></svg>; }
function CloseIcon() { return <svg {...ico}><path d="M6 6l12 12" /><path d="M18 6L6 18" /></svg>; }
