import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { WrappedData } from '../types/health';
import { dictionaries, fill, fmtBytes, fmtInt, type Lang } from '../i18n';
import { readUrl, writeUrl, type UrlState } from '../state/url';
import { buildDemoData } from '../data/demo';
import type { ErrorCode, Progress } from '../parser/pipeline';
import type { WorkerResponse } from '../parser/worker';
import { ExportGuideDialog, Footer, LangSwitch, Logo, PrivacyDialog } from './common';
import { Stories } from './Stories';
import { Report } from './Report';

type Phase = 'idle' | 'loading' | 'ready' | 'error';
type UiError = ErrorCode | 'no-year-workouts';

export default function App() {
  const [url, setUrl] = useState<UrlState>(() => readUrl(location.search, navigator.language));
  const [data, setData] = useState<WrappedData | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<UiError | null>(null);
  const [privacy, setPrivacy] = useState(false);
  const [exportGuide, setExportGuide] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const demoCache = useRef<WrappedData | null>(null);

  const d = dictionaries[url.lang];

  const navigate = useCallback((patch: Partial<UrlState>, mode: 'push' | 'replace' = 'push') => {
    setUrl((prev) => {
      const next = { ...prev, ...patch };
      writeUrl(next, mode);
      return next;
    });
  }, []);

  // Make the URL the single source of truth from the first paint.
  useEffect(() => {
    writeUrl(url, 'replace');
    const onPop = () => setUrl(readUrl(location.search, navigator.language));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.lang = url.lang === 'pt' ? 'pt-BR' : 'en';
    document.title = d.meta.title;
  }, [url.lang, d]);

  const loadDemo = useCallback(() => {
    if (!demoCache.current) demoCache.current = buildDemoData();
    return demoCache.current;
  }, []);

  // demo=1 in the URL restores the demo (e.g. reload or shared link).
  useEffect(() => {
    if (phase === 'error' && typeof scrollTo === 'function') scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [phase]);

  useEffect(() => {
    if (url.demo && !data) {
      setData(loadDemo());
      setPhase('ready');
    }
  }, [url.demo, data, loadDemo]);

  const stopWorker = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  };

  const handleFile = (file: File) => {
    stopWorker();
    setError(null);
    setProgress(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.zip') && !lower.endsWith('.xml')) {
      setError('wrong-type');
      setPhase('error');
      navigate({ view: 'home', demo: false });
      return;
    }
    setPhase('loading');
    if (typeof scrollTo === 'function') scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    let worker: Worker;
    try {
      worker = new Worker(new URL('../parser/worker.ts', import.meta.url), { type: 'module' });
    } catch {
      setError('worker-failed');
      setPhase('error');
      return;
    }
    workerRef.current = worker;
    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const m = ev.data;
      if (m.type === 'progress') setProgress(m.progress);
      else if (m.type === 'done') {
        stopWorker();
        setData(m.data);
        setPhase('ready');
        const y = m.data.years[m.data.years.length - 1]!;
        navigate({ view: 'stories', year: y, demo: false });
      } else {
        stopWorker();
        setError(m.code);
        setPhase('error');
      }
    };
    worker.onerror = () => {
      stopWorker();
      setError('worker-failed');
      setPhase('error');
    };
    worker.onmessageerror = () => {
      stopWorker();
      setError('worker-failed');
      setPhase('error');
    };
    worker.postMessage({ file });
  };

  const cancel = () => {
    stopWorker();
    setPhase(data ? 'ready' : 'idle');
    setProgress(null);
  };

  const reset = () => {
    stopWorker();
    setData(null);
    setPhase('idle');
    setError(null);
    setProgress(null);
    navigate({ view: 'home', demo: false, year: null });
  };

  const startDemo = () => {
    stopWorker();
    const demo = loadDemo();
    setData(demo);
    setPhase('ready');
    setError(null);
    navigate({ view: 'stories', year: demo.years[demo.years.length - 1]!, demo: true });
  };

  const pickFile = () => fileRef.current?.click();

  const year = data ? (url.year && data.summaries[String(url.year)] ? url.year : data.years[data.years.length - 1]!) : null;
  const summary = data && year ? data.summaries[String(year)]! : null;

  // Views that need data fall back to home when nothing is loaded.
  const view = url.view !== 'home' && (!data || !summary) && !(url.demo && !data) ? 'home' : url.view;
  const showLoading = phase === 'loading';
  const showError = phase === 'error' && error !== null;

  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      accept=".zip,.xml,application/zip,text/xml"
      hidden
      data-testid="file-input"
      onChange={(e) => {
        const input = e.target as HTMLInputElement;
        const f = input.files?.[0];
        input.value = '';
        if (f) handleFile(f);
      }}
    />
  );

  if (!showLoading && !showError && view === 'stories' && data && summary) {
    return (
      <>
        {fileInput}
        <Stories data={data} summary={summary} lang={url.lang} onClose={() => navigate({ view: 'home' })} onOpenReport={() => navigate({ view: 'report' })} />
      </>
    );
  }

  if (!showLoading && !showError && view === 'report' && data && summary) {
    return (
      <>
        {fileInput}
        <a class="skip" href="#main">{d.skipToContent}</a>
        <Report
          data={data}
          year={summary.year}
          lang={url.lang}
          onYear={(y) => navigate({ year: y })}
          onLang={(l) => navigate({ lang: l }, 'replace')}
          onStories={() => navigate({ view: 'stories' })}
          onReset={reset}
          onUseMine={() => { reset(); }}
        />
        <Footer lang={url.lang} onLang={(l) => navigate({ lang: l }, 'replace')} onPrivacy={() => setPrivacy(true)} />
        <PrivacyDialog lang={url.lang} open={privacy} onClose={() => setPrivacy(false)} />
      </>
    );
  }

  return (
    <>
      {fileInput}
      <a class="skip" href="#main">{d.skipToContent}</a>
      <header class="wrap site-header">
        <Logo onClick={() => { if (data) navigate({ view: 'home' }); }} />
        <LangSwitch lang={url.lang} onLang={(l) => navigate({ lang: l }, 'replace')} />
      </header>
      <main id="main" class="wrap">
        {showLoading ? (
          <Loading progress={progress} lang={url.lang} onCancel={cancel} />
        ) : showError ? (
          <ErrorPanel code={error!} lang={url.lang} onRetry={pickFile} onDemo={startDemo} />
        ) : data && summary && view === 'home' ? (
          <Resume data={data} lang={url.lang} onStories={() => navigate({ view: 'stories', year: summary.year, demo: data.demo })} onReport={() => navigate({ view: 'report', year: summary.year, demo: data.demo })} onReset={reset} onPick={pickFile} />
        ) : (
          <Landing lang={url.lang} onPick={pickFile} onDemo={startDemo} onFile={handleFile} onHowExport={() => setExportGuide(true)} />
        )}
      </main>
      <Footer lang={url.lang} onLang={(l) => navigate({ lang: l }, 'replace')} onPrivacy={() => setPrivacy(true)} />
      <PrivacyDialog lang={url.lang} open={privacy} onClose={() => setPrivacy(false)} />
      <ExportGuideDialog lang={url.lang} open={exportGuide} onClose={() => setExportGuide(false)} onPick={pickFile} />
    </>
  );
}

function Landing({ lang, onPick, onDemo, onFile, onHowExport }: { lang: Lang; onPick: () => void; onDemo: () => void; onFile: (f: File) => void; onHowExport: () => void }) {
  const d = dictionaries[lang];
  const l = d.landing;
  const [over, setOver] = useState(false);
  return (
    <div class="stack" style={{ paddingTop: '16px' }}>
      <div class="landing-grid">
        <div class="stack" style={{ gap: '16px' }}>
          <p class="kicker" style={{ color: 'var(--accent)' }}>{l.eyebrow}</p>
          <h1 class="h1 display">{l.title1}<br /><span style={{ color: 'var(--accent)' }}>{l.title2}</span></h1>
          <p class="lead" style={{ maxWidth: '60ch' }}>{l.lead}</p>
          <div><span class="badge" data-testid="privacy-badge"><span class="badge-dot" aria-hidden="true" />{l.privacyBadge}</span></div>
        </div>
        <div class="stack" style={{ gap: '16px' }}>
          <div
            class={'drop' + (over ? ' is-over' : '')}
            data-testid="dropzone"
            onDragOver={(e: DragEvent) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); const f = e.dataTransfer?.files?.[0]; if (f) onFile(f); }}
          >
            <p class="drop-title">{l.dropTitle}</p>
            <p class="small muted">{l.dropHint}</p>
            <button type="button" class="btn btn-primary btn-block" onClick={onPick} data-testid="choose-file">{l.choose}</button>
            <span class="small muted">{l.or}</span>
            <button type="button" class="btn btn-secondary btn-block" onClick={onDemo} data-testid="demo-cta">{l.demo}</button>
            <p class="small muted">{l.demoNote}</p>
          </div>
          <button type="button" class="how-trigger" onClick={onHowExport} data-testid="how-export-trigger">
            <span class="how-trigger-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M9.6 9.5a2.4 2.4 0 1 1 3.7 2c-.8.5-1.3 1-1.3 2" />
                <circle cx="12" cy="16.8" r="0.6" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <span class="how-trigger-copy">
              <span class="how-trigger-title">{l.howCta}</span>
              <span class="small muted">{l.howHint}</span>
            </span>
            <span class="how-trigger-chevron" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </span>
          </button>
        </div>
      </div>
      <div class="features" style={{ marginTop: '32px' }}>
        {l.features.map((f) => (
          <div class="feature" key={f.title}><h2 class="h3">{f.title}</h2><p class="muted" style={{ marginTop: '4px' }}>{f.text}</p></div>
        ))}
      </div>
    </div>
  );
}

function Resume({ data, lang, onStories, onReport, onReset, onPick }: { data: WrappedData; lang: Lang; onStories: () => void; onReport: () => void; onReset: () => void; onPick: () => void }) {
  const d = dictionaries[lang];
  return (
    <div class="center-panel card stack" style={{ gap: '16px' }}>
      {data.demo && <p class="small muted">{d.demoBanner}</p>}
      <h1 class="h2">{d.brand}</h1>
      <button type="button" class="btn btn-primary" onClick={onStories}>{d.nav.stories}</button>
      <button type="button" class="btn btn-secondary" onClick={onReport}>{d.nav.report}</button>
      <button type="button" class="btn btn-ghost" onClick={() => { onReset(); onPick(); }}>{d.report.loadAnother}</button>
    </div>
  );
}

function Loading({ progress, lang, onCancel }: { progress: Progress | null; lang: Lang; onCancel: () => void }) {
  const d = dictionaries[lang];
  const l = d.loading;
  const pct = progress?.percent ?? 0;
  return (
    <div class="center-panel card stack" role="status" aria-live="polite" style={{ gap: '16px' }} data-testid="loading">
      <h1 class="h2">{l.title}</h1>
      <p>{l.phases[progress?.phase ?? 'unzip']}</p>
      <div class="progress" role="progressbar" aria-label={l.progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: pct + '%' }} /></div>
      <p class="small muted num">{fill(l.processed, { pct, size: fmtBytes(progress?.bytesRead ?? 0, lang) })}</p>
      <p class="small muted num">{fill(l.records, { n: fmtInt(progress?.recordsScanned ?? 0, lang) })} · {fill(l.workouts, { n: fmtInt(progress?.workoutsFound ?? 0, lang) })}</p>
      <p class="small"><b>{l.safe}</b></p>
      <div><button type="button" class="btn btn-secondary" onClick={onCancel}>{l.cancel}</button></div>
    </div>
  );
}

function ErrorPanel({ code, lang, onRetry, onDemo }: { code: UiError; lang: Lang; onRetry: () => void; onDemo: () => void }) {
  const d = dictionaries[lang];
  return (
    <div class="center-panel stack" style={{ gap: '16px' }} data-testid="error">
      <div class="alert" role="alert">
        <h1 class="h3">{d.errors.title}</h1>
        <p style={{ marginTop: '8px' }}>{d.errors[code]}</p>
      </div>
      <button type="button" class="btn btn-primary" onClick={onRetry}>{d.errors.retry}</button>
      <button type="button" class="btn btn-secondary" onClick={onDemo}>{d.errors.demo}</button>
    </div>
  );
}
