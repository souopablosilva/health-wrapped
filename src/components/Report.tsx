import { useMemo, useState } from 'preact/hooks';
import type { HeatmapDay, WrappedData } from '../types/health';
import { dictionaries, fill, fmtDate, fmtDec, fmtDuration, fmtHour, fmtInt, fmtPct, type Lang } from '../i18n';
import { HeatLegend, HourMatrix, MonthlyBars, YearHeatmap } from './charts';
import { downloadBlob } from '../lib/poster';
import { LangSwitch } from './common';
import { energyInsight } from '../lib/energy';

interface Props {
  data: WrappedData;
  year: number;
  lang: Lang;
  onYear: (y: number) => void;
  onLang: (l: Lang) => void;
  onStories: () => void;
  onReset: () => void;
  onUseMine: () => void;
}

const PAGE = 25;

export function Report({ data, year, lang, onYear, onLang, onStories, onReset, onUseMine }: Props) {
  const d = dictionaries[lang];
  const r = d.report;
  const s = data.summaries[String(year)]!;
  const audit = data.audit.years.find((a) => a.year === year);
  const [picked, setPicked] = useState<HeatmapDay | null>(null);
  const [query, setQuery] = useState('');
  const [mod, setMod] = useState('');
  const [page, setPage] = useState(0);

  const yearWorkouts = useMemo(() => data.workouts.filter((w) => w.year === year).sort((a, b) => b.startMs - a.startMs), [data, year]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return yearWorkouts.filter((w) => {
      if (mod && w.modality !== mod) return false;
      if (!q) return true;
      const hay = (d.modalities[w.modality] + ' ' + w.sourceName + (w.fitnessPlus ? ' fitness+' : '')).toLowerCase();
      return hay.includes(q);
    });
  }, [yearWorkouts, query, mod, d]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const slice = filtered.slice(cur * PAGE, cur * PAGE + PAGE);
  const mods = useMemo(() => [...new Set(yearWorkouts.map((w) => w.modality))].sort((a, b) => d.modalities[a].localeCompare(d.modalities[b], lang)), [yearWorkouts, d, lang]);

  const exportJson = () => {
    const payload = { ...data, workouts: undefined, exportedSummaryYear: year };
    downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `health-wrapped-${year}.json`);
  };

  const steps = audit?.steps ?? s.steps;
  const energy = energyInsight(s, data.workouts, audit?.activitySummaryDaysCovered);

  return (
    <>
      {data.demo && (
        <div class="demo-banner" role="note" data-testid="demo-banner">
          <span>{d.demoBanner}</span>
          <button type="button" onClick={onUseMine}>{d.demoBannerCta}</button>
        </div>
      )}
      <header class="report-header">
        <div class="wrap report-bar">
          <a class="logo" href="#" onClick={(e: Event) => { e.preventDefault(); onReset(); }} aria-label={d.brand}>
            <span class="logo-mark" aria-hidden="true">HW</span><span class="logo-text">Health Wrapped</span>
          </a>
          <span class="spacer" />
          <label class="small" for="year-select" style={{ fontWeight: 600 }}>{r.yearLabel}</label>
          <select id="year-select" class="select" value={String(year)} onChange={(e) => onYear(Number((e.target as HTMLSelectElement).value))} data-testid="year-select">
            {[...data.years].reverse().map((y) => <option key={y} value={String(y)}>{y}</option>)}
          </select>
          <button type="button" class="btn btn-secondary btn-sm" onClick={onStories} data-testid="open-stories">{r.openStories}</button>
          <LangSwitch lang={lang} onLang={onLang} />
          <button type="button" class="btn btn-ghost btn-sm" onClick={onReset}>{r.loadAnother}</button>
        </div>
      </header>

      <main id="main" class="wrap stack" style={{ paddingTop: '24px' }}>
        <div>
          <h1 class="h2">{fill(r.title, { year })}</h1>
          {s.partialYear && <p class="muted small">{fill(r.partialNote, { start: fmtDate(s.periodStart, lang), end: fmtDate(s.periodEnd, lang) })}</p>}
        </div>

        <section aria-label={r.kpis.workouts} class="grid-kpi" data-testid="kpis">
          <div class="kpi"><span class="kpi-value" data-testid="kpi-workouts">{fmtInt(s.workouts, lang)}</span><span class="kpi-label">{r.kpis.workouts}</span></div>
          <div class="kpi"><span class="kpi-value">{fmtDuration(s.durationMin, lang)}</span><span class="kpi-label">{r.kpis.time}</span></div>
          <div class="kpi"><span class="kpi-value">{s.activeEnergyKcal !== null ? <>{fmtInt(s.activeEnergyKcal, lang)} <span class="unit">kcal</span></> : '–'}</span><span class="kpi-label">{r.kpis.energy}</span></div>
          <div class="kpi"><span class="kpi-value">{fmtInt(s.activeDays, lang)}</span><span class="kpi-label">{r.kpis.activeDays}</span></div>
          <div class="kpi"><span class="kpi-value">{fill(r.kpiDays, { n: s.streak.longestActiveDayStreak })}</span><span class="kpi-label">{r.kpis.streak}</span></div>
          {s.ringsAvailable && <div class="kpi"><span class="kpi-value">{fmtInt(s.ringsClosedDays ?? 0, lang)}</span><span class="kpi-label">{r.kpis.rings}</span></div>}
        </section>

        <section class="card" data-testid="energy" aria-labelledby="energy-title">
          <h2 class="section-title" id="energy-title">{r.energyTitle}</h2>
          {energy.hasData && energy.totalKcal !== null ? (
            <div class="steps-summary">
              <p class="energy-total"><b class="num">{fmtInt(energy.totalKcal, lang)}</b> <span class="energy-unit">kcal</span> <span class="energy-year">{fill(r.energyInYear, { year })}</span></p>
              {energy.avgPerDayKcal !== null && (
                <p class="small muted">{fill(energy.avgBasis === 'covered' ? r.energyAvgCovered : r.energyAvgActive, { n: fmtInt(energy.avgPerDayKcal, lang), days: fmtInt(energy.avgDays, lang) })}</p>
              )}
              {energy.workoutKcal !== null && energy.workoutSharePct !== null && (
                <p class="small muted">{fill(r.energyWorkouts, { n: fmtInt(energy.workoutKcal, lang), p: fmtInt(energy.workoutSharePct, lang) })}</p>
              )}
            </div>
          ) : (
            <p class="small muted" style={{ marginTop: '8px' }} data-testid="energy-empty">{r.energyNone}</p>
          )}
        </section>

        {s.yoy && (
          <section class="card" data-testid="yoy-card">
            <h2 class="section-title">{fill(r.yoyTitle, { prev: s.yoy.previousYear })}</h2>
            <div class="grid-kpi" style={{ marginTop: '12px' }}>
              {[
                { l: d.stories.yoyWorkouts, a: fmtInt(s.workouts, lang), b: fmtInt(s.yoy.previousWorkouts, lang), p: s.yoy.workoutsDeltaPct },
                { l: d.stories.yoyTime, a: fmtDuration(s.durationMin, lang), b: fmtDuration(s.yoy.previousDurationMin, lang), p: s.yoy.durationDeltaPct },
                { l: d.stories.yoyDays, a: fmtInt(s.activeDays, lang), b: fmtInt(s.yoy.previousActiveDays, lang), p: s.yoy.activeDaysDeltaPct },
              ].map((x) => (
                <div class="kpi" key={x.l}>
                  <span class="kpi-label">{x.l}</span>
                  <span class="kpi-value">{x.a}</span>
                  <span class="small muted">{s.yoy!.previousYear}: {x.b}{x.p !== null ? ' · ' + fmtPct(x.p, lang) : ''}</span>
                </div>
              ))}
            </div>
            {s.yoy.previousPartial && <p class="small muted" style={{ marginTop: '8px' }}>{fill(r.yoyPartial, { prev: s.yoy.previousYear })}</p>}
          </section>
        )}

        <section class="card" data-testid="heatmap">
          <h2 class="section-title">{r.heatmapTitle}</h2>
          <p class="muted small">{r.heatmapLead}</p>
          <div style={{ marginTop: '12px' }}>
            <YearHeatmap s={s} d={d} lang={lang} onPick={setPicked} selected={picked?.day ?? null} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginTop: '8px', alignItems: 'center' }}>
            <p class="small" role="status" data-testid="heatmap-tip">
              {picked ? (picked.workouts > 0 ? fill(r.heatmapDay, { date: fmtDate(picked.day, lang), n: picked.workouts, min: picked.durationMin }) : fill(r.heatmapEmpty, { date: fmtDate(picked.day, lang) })) : '\u00a0'}
            </p>
            <HeatLegend d={d} />
          </div>
        </section>

        <div class="grid-2">
          <section class="card" data-testid="monthly">
            <h2 class="section-title">{r.monthlyTitle}</h2>
            <div style={{ margin: '12px 0' }}><MonthlyBars s={s} d={d} lang={lang} dark={false} /></div>
            <div class="only-mobile cards-list">
              {s.months.filter((m) => m.workouts > 0 || !m.partial).map((m) => (
                <div class="row-card" key={m.month}>
                  <div class="row-top"><span>{d.monthsLong[m.month - 1]}{m.partial ? ' · ' + r.partialTag : ''}</span><span class="num">{fmtDuration(m.durationMin, lang)}</span></div>
                  <span class="small muted">{m.workouts} {r.monthlyCols.workouts.toLowerCase()} · {m.activeDays} {r.monthlyCols.days.toLowerCase()}{m.energyKcal !== null ? ' · ' + fmtInt(m.energyKcal, lang) + ' kcal' : ''}</span>
                </div>
              ))}
            </div>
            <div class="only-desktop table-wrap">
              <table class="data">
                <thead><tr><th>{r.monthlyCols.month}</th><th class="n">{r.monthlyCols.workouts}</th><th class="n">{r.monthlyCols.time}</th><th class="n">{r.monthlyCols.energy}</th><th class="n">{r.monthlyCols.days}</th></tr></thead>
                <tbody>
                  {s.months.map((m) => (
                    <tr key={m.month}><td>{d.monthsLong[m.month - 1]}{m.partial ? ' · ' + r.partialTag : ''}</td><td class="n">{m.workouts}</td><td class="n">{fmtDuration(m.durationMin, lang)}</td><td class="n">{m.energyKcal !== null ? fmtInt(m.energyKcal, lang) : '–'}</td><td class="n">{m.activeDays}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section class="card" data-testid="matrix">
            <h2 class="section-title">{r.matrixTitle}</h2>
            <p class="muted small">{r.matrixLead}</p>
            <div style={{ marginTop: '12px' }}><HourMatrix s={s} d={d} lang={lang} /></div>
            {s.peakHour !== null && <p class="small" style={{ marginTop: '8px' }}>{fill(d.stories.clockTitle, { hour: fmtHour(s.peakHour, lang) })} · {d.stories.clockClubs[s.timeClub]}</p>}
          </section>
        </div>

        <section class="card" data-testid="modalities">
          <h2 class="section-title">{r.modalitiesTitle}</h2>
          <div class="only-mobile cards-list" style={{ marginTop: '12px' }}>
            {s.modalities.map((m) => (
              <div class="row-card" key={m.modality}>
                <div class="row-top"><span>{d.modalities[m.modality]}{m.fitnessPlusCount > 0 ? ' · ' + r.logFitness : ''}</span><span class="num">{fmtDuration(m.durationMin, lang)}</span></div>
                <div class="bar-track"><div class="bar-fill" style={{ width: m.sharePct + '%' }} /></div>
                <span class="small muted">{m.count} {r.modalityCols.count.toLowerCase()} · {fmtDec(m.sharePct, lang, 0)}% · {r.modalityCols.avg.toLowerCase()} {fmtDuration(m.avgDurationMin, lang)}{m.energyKcal !== null ? ' · ' + fmtInt(m.energyKcal, lang) + ' kcal' : ''}</span>
              </div>
            ))}
          </div>
          <div class="only-desktop table-wrap" style={{ marginTop: '12px' }}>
            <table class="data">
              <thead><tr><th>{r.modalityCols.modality}</th><th class="n">{r.modalityCols.count}</th><th class="n">{r.modalityCols.time}</th><th class="n">{r.modalityCols.avg}</th><th class="n">{r.modalityCols.energy}</th></tr></thead>
              <tbody>
                {s.modalities.map((m) => (
                  <tr key={m.modality}><td>{d.modalities[m.modality]}{m.fitnessPlusCount > 0 ? ' · ' + r.logFitness : ''}</td><td class="n">{m.count}</td><td class="n">{fmtDuration(m.durationMin, lang)} · {fmtDec(m.sharePct, lang, 0)}%</td><td class="n">{fmtDuration(m.avgDurationMin, lang)}</td><td class="n">{m.energyKcal !== null ? fmtInt(m.energyKcal, lang) : '–'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.fitnessPlusWorkouts > 0 && <p class="small muted" style={{ marginTop: '12px' }}>{fill(r.fitnessPlusNote, { n: s.fitnessPlusWorkouts })}</p>}
        </section>

        {steps && (() => {
          const primaryDays = steps.sources.find((x) => x.sourceName === steps.primarySource)?.daysCovered ?? 0;
          const avgSteps = primaryDays > 0 ? Math.round(steps.total / primaryDays) : 0;
          const avgDist = primaryDays > 0 && s.distanceKm !== null ? s.distanceKm / primaryDays : null;
          return (
            <section class="card" data-testid="steps">
              <h2 class="section-title">{r.stepsTitle}</h2>
              <div class="steps-summary">
                <p><b class="num">{fill(r.stepsTotal, { n: fmtInt(steps.total, lang), year })}</b></p>
                {primaryDays > 0 && <p class="small muted">{fill(r.stepsAvgDay, { n: fmtInt(avgSteps, lang), days: fmtInt(primaryDays, lang) })}</p>}
                <p class="small muted">{fill(r.stepsSource, { source: steps.primarySource })}</p>
                {s.distanceKm !== null && (
                  <p class="small muted">
                    {avgDist !== null
                      ? fill(r.distanceAvgDay, { n: fmtDec(s.distanceKm, lang, 0), avg: fmtDec(avgDist, lang, 1) })
                      : fill(r.distanceTotal, { n: fmtDec(s.distanceKm, lang, 0) })}
                  </p>
                )}
              </div>
            </section>
          );
        })()}

        <section class="card" id="audit" data-testid="audit">
          <h2 class="section-title">{r.auditTitle}</h2>
          <p class="muted small">{r.auditLead}</p>
          {audit && (() => {
            const yearSources = audit.sources ?? data.audit.sources;
            return (
              <div class="audit-body">
                <div class="audit-grid">
                  <div class="kpi"><span class="kpi-value">{fmtInt(audit.rawWorkouts, lang)}</span><span class="kpi-label">{r.auditRaw}</span></div>
                  <div class="kpi"><span class="kpi-value" data-testid="audit-removed">{fmtInt(audit.duplicatesRemoved, lang)}</span><span class="kpi-label">{r.auditRemoved}</span></div>
                  {(audit.shortWalksIgnored ?? 0) > 0 && <div class="kpi"><span class="kpi-value" data-testid="audit-short-walks">{fmtInt(audit.shortWalksIgnored!, lang)}</span><span class="kpi-label">{r.auditShortWalks}</span></div>}
                  <div class="kpi"><span class="kpi-value" data-testid="audit-kept">{fmtInt(audit.keptWorkouts, lang)}</span><span class="kpi-label">{r.auditKept}</span></div>
                </div>
                <div class="grid-2">
                  <div class="audit-panel">
                    <div class="audit-group">
                      <h3 class="audit-subtitle">{r.auditPairs}</h3>
                      {audit.overlapPairs.length === 0 ? <p class="small muted">{r.auditNoPairs}</p> : (
                        <ul class="audit-list">
                          {audit.overlapPairs.slice(0, 5).map((p) => (
                            <li key={p.keptSource + p.removedSource} class="small">
                              <span>{p.removedSource === p.keptSource ? `${p.keptSource} × ${p.removedSource}` : fill(r.auditPair, { removed: p.removedSource, kept: p.keptSource })}</span>
                              <span class="num">{fmtInt(p.count, lang)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div class="audit-group">
                      <h3 class="audit-subtitle">{r.auditSources}</h3>
                      <ul class="audit-list">
                        {yearSources.map((x) => (
                          <li key={x.sourceName} class="small">
                            <span>{x.sourceName}</span>
                            <span class="num">{fmtInt(x.workouts, lang)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div class="audit-panel">
                    <div class="audit-group">
                      <h3 class="audit-subtitle">{r.auditStepsTitle}</h3>
                      {steps ? (
                        <>
                          <ul class="audit-list">
                            {steps.sources.map((x) => (
                              <li key={x.sourceName} class="small">
                                <span>{x.sourceName}</span>
                                <span class="num">{fmtInt(x.total, lang)} · {fill(r.auditDays, { n: x.daysCovered })}</span>
                              </li>
                            ))}
                          </ul>
                          <p class={steps.divergent ? 'warn small' : 'small muted'} data-testid="steps-warning">
                            {steps.divergent
                              ? fill(r.auditStepsDivergent, { p: fmtDec(steps.divergencePct ?? 0, lang, 0), low: steps.divergenceLow ?? '', high: steps.divergenceHigh ?? '', primary: steps.primarySource })
                              : fill(r.auditStepsOk, { primary: steps.primarySource })}
                          </p>
                        </>
                      ) : <p class="small muted">{r.auditStepsNone}</p>}
                    </div>
                  </div>
                </div>
                <ul class="audit-meta small muted">
                  <li>{fill(r.auditCoverage, { n: audit.activitySummaryDaysCovered, total: audit.daysInPeriod })}</li>
                  {!data.demo && <li data-testid="audit-entry">{fill(r.auditFile, { entry: data.audit.xmlEntryName })}</li>}
                  {!data.demo && <li>{fill(r.auditRecords, { n: fmtInt(data.audit.recordsScanned, lang) })}</li>}
                  <li>{r.auditMedical}</li>
                </ul>
              </div>
            );
          })()}
        </section>

        <section class="card" data-testid="log">
          <h2 class="section-title">{r.logTitle}</h2>
          <div class="log-controls" style={{ marginTop: '12px' }}>
            <div class="field">
              <label for="log-search">{r.logSearch}</label>
              <input id="log-search" class="input" type="search" value={query} onInput={(e) => { setQuery((e.target as HTMLInputElement).value); setPage(0); }} data-testid="log-search" />
            </div>
            <div class="field">
              <label for="log-mod">{r.logFilter}</label>
              <select id="log-mod" class="select" value={mod} onChange={(e) => { setMod((e.target as HTMLSelectElement).value); setPage(0); }} data-testid="log-filter">
                <option value="">{r.logAll}</option>
                {mods.map((m) => <option key={m} value={m}>{d.modalities[m]}</option>)}
              </select>
            </div>
          </div>
          <p class="small muted" role="status" data-testid="log-count">{fill(r.logCount, { n: fmtInt(filtered.length, lang) })}</p>
          {filtered.length === 0 ? (
            <div class="stack" style={{ marginTop: '12px', gap: '12px' }}>
              <p>{r.logEmpty}</p>
              <div><button type="button" class="btn btn-secondary btn-sm" onClick={() => { setQuery(''); setMod(''); }}>{r.logClear}</button></div>
            </div>
          ) : (
            <>
              <div class="only-mobile cards-list" style={{ marginTop: '8px' }}>
                {slice.map((w) => (
                  <div class="row-card" key={w.id}>
                    <div class="row-top"><span>{d.modalities[w.modality]}{w.fitnessPlus ? ' · ' + r.logFitness : ''}</span><span class="num">{fmtDuration(w.durationMin, lang)}</span></div>
                    <span class="small muted">{fmtDate(w.day, lang)} · {w.sourceName}{w.energyKcal !== null ? ' · ' + fmtInt(w.energyKcal, lang) + ' kcal' : ''}</span>
                  </div>
                ))}
              </div>
              <div class="only-desktop table-wrap" style={{ marginTop: '8px' }}>
                <table class="data">
                  <thead><tr><th>{r.logCols.date}</th><th>{r.logCols.modality}</th><th class="n">{r.logCols.duration}</th><th class="n">{r.logCols.energy}</th><th>{r.logCols.source}</th></tr></thead>
                  <tbody>
                    {slice.map((w) => (
                      <tr key={w.id}><td>{fmtDate(w.day, lang)}</td><td>{d.modalities[w.modality]}{w.fitnessPlus ? ' · ' + r.logFitness : ''}</td><td class="n">{fmtDuration(w.durationMin, lang)}</td><td class="n">{w.energyKcal !== null ? fmtInt(w.energyKcal, lang) : '–'}</td><td>{w.sourceName}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div class="pager">
                <button type="button" class="btn btn-secondary btn-sm" disabled={cur === 0} onClick={() => setPage(cur - 1)}>{r.logPrev}</button>
                <span class="small">{fill(r.logPage, { p: cur + 1, total: pages })}</span>
                <button type="button" class="btn btn-secondary btn-sm" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} data-testid="log-next">{r.logNext}</button>
              </div>
            </>
          )}
        </section>

        <section class="card" data-testid="report-footer-actions">
          <div class="report-actions">
            <button type="button" class="btn btn-secondary" onClick={exportJson}>{r.exportJson}</button>
            <button type="button" class="btn btn-secondary" onClick={onReset} data-testid="clear-data">{r.clearData}</button>
          </div>
          <p class="small muted report-local-note">{r.localNote}</p>
        </section>
      </main>
    </>
  );
}
