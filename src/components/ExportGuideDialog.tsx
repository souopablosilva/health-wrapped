import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { dictionaries, fill, type Lang } from '../i18n';

function PhoneChrome({ light, children, label }: { light?: boolean; children: preact.ComponentChildren; label: string }) {
  const screenBg = light ? '#f5f2eb' : '#111216';
  const statusFg = light ? '#111317' : '#f5f5f7';
  return (
    <svg
      class="export-phone-svg"
      viewBox="0 0 220 340"
      role="img"
      aria-label={label}
    >
      {/* Phone body */}
      <rect x="2" y="2" width="216" height="336" rx="34" fill="#1c1e24" stroke="#3a3d46" stroke-width="2" />
      <rect x="9" y="9" width="202" height="322" rx="28" fill={screenBg} />
      {/* Dynamic Island */}
      <rect x="82" y="16" width="56" height="15" rx="7.5" fill="#090a0d" />
      {/* Status bar (neutral 9:41) */}
      <text x="27" y="27" font-family="Inter, sans-serif" font-size="9" font-weight="600" fill={statusFg}>9:41</text>
      <g fill={statusFg} opacity="0.9">
        <rect x="164" y="22.5" width="2.2" height="4" rx="0.6" />
        <rect x="167.5" y="21" width="2.2" height="5.5" rx="0.6" />
        <rect x="171" y="19.5" width="2.2" height="7" rx="0.6" />
        <rect x="177" y="20" width="14" height="6.5" rx="2" fill="none" stroke={statusFg} stroke-width="1" />
        <rect x="178.8" y="21.6" width="9" height="3.3" rx="0.9" />
      </g>
      {children}
      {/* Home indicator */}
      <rect x="78" y="321" width="64" height="3.5" rx="1.75" fill={light ? '#111317' : '#f5f5f7'} opacity="0.35" />
    </svg>
  );
}

function StepMockup({ step, lang }: { step: number; lang: Lang }) {
  const s = dictionaries[lang].landing.howScreens;

  if (step === 0) {
    // Step 1: Apple Health Summary — coral tap ring on profile icon top right
    return (
      <PhoneChrome label={s.alt[0] ?? ""}>
        <text x="22" y="64" font-family="Inter, sans-serif" font-size="21" font-weight="700" fill="#ffffff">{s.summaryTitle}</text>
        {/* Profile circle button */}
        <circle cx="182" cy="57" r="14" fill="#2c2e36" stroke="#4a4d57" stroke-width="1" />
        <circle cx="182" cy="53" r="4.5" fill="#d1d5db" />
        <path d="M174 64.5c1.6-4.2 14.4-4.2 16 0" fill="#d1d5db" />
        {/* Coral tap highlight */}
        <circle class="tap-ring" cx="182" cy="57" r="20" fill="none" stroke="#ff6b4e" stroke-width="2.5" />
        <circle cx="182" cy="57" r="25" fill="none" stroke="#ff6b4e" stroke-width="1.2" opacity="0.45" />
        {/* Pointer bubble */}
        <rect x="108" y="84" width="88" height="22" rx="11" fill="#e04a2f" />
        <path d="M182 79l-5 6h10z" fill="#e04a2f" />
        <text x="152" y="98.5" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="700" fill="#111317">{s.tapHintProfile}</text>

        {/* Skeleton Health cards (no personal numbers) */}
        <rect x="20" y="116" width="180" height="58" rx="14" fill="#1d1f26" />
        <circle cx="36" cy="133" r="6" fill="#ff453a" opacity="0.9" />
        <text x="48" y="136.5" font-family="Inter, sans-serif" font-size="10.5" font-weight="600" fill="#ff7a6b">{s.summaryCard1}</text>
        <rect x="30" y="149" width="76" height="8" rx="4" fill="#323540" />
        <rect x="30" y="161" width="112" height="5" rx="2.5" fill="#282b34" />

        <rect x="20" y="184" width="180" height="58" rx="14" fill="#1d1f26" />
        <circle cx="36" cy="201" r="6" fill="#64d2ff" opacity="0.85" />
        <text x="48" y="204.5" font-family="Inter, sans-serif" font-size="10.5" font-weight="600" fill="#8adfff">{s.summaryCard2}</text>
        <rect x="30" y="217" width="64" height="8" rx="4" fill="#323540" />
        <rect x="30" y="229" width="128" height="5" rx="2.5" fill="#282b34" />

        <rect x="20" y="252" width="180" height="54" rx="14" fill="#1d1f26" />
        <circle cx="36" cy="269" r="6" fill="#ff375f" opacity="0.85" />
        <text x="48" y="272.5" font-family="Inter, sans-serif" font-size="10.5" font-weight="600" fill="#ff7b93">{s.summaryCard3}</text>
        <rect x="30" y="285" width="90" height="8" rx="4" fill="#323540" />
      </PhoneChrome>
    );
  }

  if (step === 1) {
    // Step 2: Profile scrolled down — faithful dark iOS 26 sheet with "Export All Health Data" in blue
    return (
      <PhoneChrome label={s.alt[1] ?? ""}>
        {/* Sheet header (neutral, blurred bar representing profile name) */}
        <rect x="18" y="38" width="184" height="1" fill="#2a2d36" opacity="0.5" />
        <circle cx="31" cy="54" r="11" fill="#2c2e36" />
        <path d="M27.5 50.5l7 7M34.5 50.5l-7 7" stroke="#d1d5db" stroke-width="1.6" stroke-linecap="round" />
        <rect x="82" y="50" width="56" height="8" rx="4" fill="#3d414d" />

        {/* Privacy grouped card */}
        <text x="26" y="88" font-family="Inter, sans-serif" font-size="11.5" font-weight="600" fill="#f5f5f7">{s.privacy}</text>
        <rect x="20" y="96" width="180" height="96" rx="14" fill="#1d1f26" />
        <text x="32" y="118" font-family="Inter, sans-serif" font-size="11" fill="#f5f5f7">{s.apps}</text>
        <path d="M185 111l4 3.5-4 3.5" fill="none" stroke="#6f7380" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        <line x1="32" y1="128" x2="196" y2="128" stroke="#2c2f39" stroke-width="1" />
        <text x="32" y="150" font-family="Inter, sans-serif" font-size="11" fill="#f5f5f7">{s.studies}</text>
        <path d="M185 143l4 3.5-4 3.5" fill="none" stroke="#6f7380" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        <line x1="32" y1="160" x2="196" y2="160" stroke="#2c2f39" stroke-width="1" />
        <text x="32" y="181" font-family="Inter, sans-serif" font-size="11" fill="#f5f5f7">{s.devices}</text>
        <path d="M185 174l4 3.5-4 3.5" fill="none" stroke="#6f7380" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />

        {/* Subtle placeholder caption */}
        <rect x="26" y="204" width="142" height="4" rx="2" fill="#2e313b" />
        <rect x="26" y="213" width="110" height="4" rx="2" fill="#2e313b" />

        {/* Down arrow cue */}
        <path d="M110 227v11m0 0l-4-4m4 4l4-4" fill="none" stroke="#ff7a5c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />

        {/* Export All Health Data button (vivid iOS blue on dark card) */}
        <rect x="20" y="246" width="180" height="38" rx="14" fill="#1d1f26" />
        <text x="110" y="269" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.8" font-weight="600" fill="#4f9eff">{s.exportBtn}</text>
        {/* Coral tap highlight */}
        <rect class="tap-ring" x="17" y="243" width="186" height="44" rx="16" fill="none" stroke="#ff6b4e" stroke-width="2.5" />

        <rect x="26" y="298" width="150" height="4" rx="2" fill="#2e313b" />
        <rect x="26" y="307" width="96" height="4" rx="2" fill="#2e313b" />
      </PhoneChrome>
    );
  }

  if (step === 2) {
    // Step 3: Confirmation modal "Export Health Data" -> "Export", then "Save to Files"
    return (
      <PhoneChrome label={s.alt[2] ?? ""}>
        {/* Dimmed profile backdrop */}
        <rect x="20" y="54" width="180" height="72" rx="14" fill="#1d1f26" opacity="0.35" />
        <rect x="20" y="250" width="180" height="36" rx="14" fill="#1d1f26" opacity="0.25" />

        {/* iOS confirmation dialog */}
        <rect x="22" y="88" width="176" height="106" rx="22" fill="#262932" stroke="#3e424e" stroke-width="1" />
        <text x="110" y="114" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="700" fill="#ffffff">{s.confirmTitle}</text>
        <text x="110" y="131" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.6" fill="#c7cad1">{s.confirmBody}</text>
        {/* Cancel | Export pills */}
        <rect x="33" y="152" width="72" height="30" rx="15" fill="#3a3d47" />
        <text x="69" y="170.5" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="600" fill="#f5f5f7">{s.cancel}</text>
        <rect x="115" y="152" width="72" height="30" rx="15" fill="#0a84ff" />
        <text x="151" y="170.5" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="#ffffff">{s.confirmBtn}</text>
        {/* Coral ring on Export */}
        <rect class="tap-ring" x="112" y="149" width="78" height="36" rx="18" fill="none" stroke="#ff6b4e" stroke-width="2.5" />

        {/* Arrow down to Share Sheet action */}
        <path d="M110 205v20m0 0l-5-5m5 5l5-5" fill="none" stroke="#ff7a5c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />

        {/* Save to Files sheet peek */}
        <rect x="22" y="236" width="176" height="58" rx="16" fill="#262932" stroke="#3e424e" stroke-width="1" />
        <rect x="34" y="250" width="28" height="28" rx="8" fill="#1d3557" />
        {/* Folder icon */}
        <path d="M40 259h6l2 2.5h8v10H40z" fill="#4f9eff" />
        <text x="72" y="262" font-family="Inter, sans-serif" font-size="10.5" font-weight="700" fill="#ffffff">{s.saveToFiles}</text>
        <text x="72" y="276" font-family="Inter, sans-serif" font-size="8.6" fill="#c7cad1">{s.saveSub}</text>
      </PhoneChrome>
    );
  }

  // Step 4: Back to Health Wrapped — pick saved export.zip without unzipping
  return (
    <PhoneChrome light label={s.alt[3] ?? ""}>
      {/* Mini Health Wrapped header */}
      <rect x="22" y="45" width="18" height="18" rx="5" fill="#e04a2f" />
      <text x="31" y="57.5" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="7.5" font-weight="700" fill="#111317">HW</text>
      <text x="46" y="57.5" font-family="Space Grotesk, sans-serif" font-size="10.5" font-weight="700" fill="#111317">Health Wrapped</text>

      {/* Dashed drop card */}
      <rect x="22" y="84" width="176" height="182" rx="18" fill="#ffffff" stroke="#8a867e" stroke-width="1.5" stroke-dasharray="5 4" />
      <text x="110" y="114" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="12" font-weight="700" fill="#111317">{s.pickTitle}</text>

      {/* export.zip file chip */}
      <rect x="38" y="132" width="144" height="54" rx="12" fill="#f5f2eb" stroke="#d9d4c9" stroke-width="1.2" />
      <rect x="50" y="143" width="26" height="32" rx="5" fill="#24344d" />
      <text x="63" y="162" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="7" font-weight="700" fill="#f5f2eb">ZIP</text>
      <text x="86" y="156" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="700" fill="#111317">export.zip</text>
      <text x="86" y="170" font-family="Inter, sans-serif" font-size="8.6" fill="#4f545e">{s.keepZipped}</text>

      {/* Choose Health file coral CTA */}
      <rect x="36" y="206" width="148" height="36" rx="18" fill="#e04a2f" />
      <text x="110" y="227.5" text-anchor="middle" font-family="Inter, sans-serif" font-size="10.5" font-weight="700" fill="#111317">{s.pickBtn}</text>
      <rect class="tap-ring" x="33" y="203" width="154" height="42" rx="21" fill="none" stroke="#111317" stroke-width="2" stroke-dasharray="4 3" opacity="0.55" />

      {/* Local-only note bar */}
      <rect x="44" y="284" width="132" height="20" rx="10" fill="#e9e4da" />
      <circle cx="56" cy="294" r="3" fill="#24344d" />
      <rect x="64" y="291.5" width="98" height="5" rx="2.5" fill="#9a958b" />
    </PhoneChrome>
  );
}

export function ExportGuideDialog({ lang, open, onClose, onPick }: { lang: Lang; open: boolean; onClose: () => void; onPick: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const swipeStart = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [closing, setClosing] = useState(false);
  const [step, setStep] = useState(0);
  const d = dictionaries[lang];
  const l = d.landing;
  const total = l.steps.length;
  const cur = l.steps[step] ?? l.steps[0]!;
  const isLast = step === total - 1;

  const clearCloseTimer = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleNativeClose = () => {
      clearCloseTimer();
      setClosing(false);
      onCloseRef.current();
    };
    el.addEventListener("close", handleNativeClose);
    return () => {
      el.removeEventListener("close", handleNativeClose);
      clearCloseTimer();
    };
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open) {
      clearCloseTimer();
      setClosing(false);
      if (!el.open) {
        setStep(0);
        el.showModal();
      }
    } else if (el.open) {
      el.close();
    }
  }, [open]);

  const closeDialog = () => {
    const el = ref.current;
    if (!el?.open || closeTimer.current !== null) return;
    const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      el.close();
      onCloseRef.current();
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setClosing(false);
      if (el.open) el.close();
      onCloseRef.current();
    }, 160);
  };

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setStep((s) => Math.min(total - 1, s + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setStep((s) => Math.max(0, s - 1));
    }
  }

  return (
    <dialog
      ref={ref}
      class={closing ? "modal modal-export is-closing" : "modal modal-export"}
      aria-labelledby="export-guide-title"
      data-testid="export-guide-dialog"
      onKeyDown={onKeyDown}
      onCancel={(e) => { e.preventDefault(); closeDialog(); }}
      onClick={(e) => {
        if (e.target === ref.current) closeDialog();
      }}
    >
      <div class="modal-head">
        <div>
          <h2 id="export-guide-title" class="h3">{l.howTitle}</h2>
          <p class="small muted modal-sub">{l.howSubtitle}</p>
        </div>
        <button type="button" class="icon-btn" aria-label={l.howCloseLabel} onClick={closeDialog} data-testid="export-guide-close">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
      </div>

      <div class="export-body">
        <div
          class="export-visual"
          onTouchStart={(e) => { swipeStart.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => {
            if (swipeStart.current == null) return;
            const dx = (e.changedTouches[0]?.clientX ?? swipeStart.current) - swipeStart.current;
            swipeStart.current = null;
            if (dx < -40) setStep((s) => Math.min(total - 1, s + 1));
            else if (dx > 40) setStep((s) => Math.max(0, s - 1));
          }}
        >
          <StepMockup step={step} lang={lang} />
        </div>

        <div class="export-panel">
          <div class="export-tabs" role="tablist" aria-label={l.howTitle}>
            {l.steps.map((st, i) => (
              <button
                key={st.title}
                type="button"
                role="tab"
                aria-selected={i === step}
                aria-label={fill(l.howStepTab, { i: i + 1 })}
                class={i === step ? 'export-tab active' : 'export-tab'}
                onClick={() => setStep(i)}
                data-testid={`export-step-tab-${i + 1}`}
              >
                {i + 1}
              </button>
            ))}
          </div>

          <div class="export-copy" aria-live="polite">
            <p class="export-counter">{fill(l.howCounter, { i: step + 1, n: total })}</p>
            <h3 class="export-step-heading" data-testid="export-step-heading">{cur.title}</h3>
            <p class="export-step-desc muted">{cur.text}</p>
          </div>

          <p class="export-tip-inline small muted">{l.howNote}</p>

          <div class="export-nav">
            <button
              type="button"
              class="btn btn-secondary"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              data-testid="export-guide-prev"
            >
              {l.howPrev}
            </button>
            {isLast ? (
              <button
                type="button"
                class="btn btn-primary"
                onClick={() => { onPick(); closeDialog(); }}
                data-testid="export-guide-pick"
              >
                {l.howScreens.pickBtn}
              </button>
            ) : (
              <button
                type="button"
                class="btn btn-primary"
                onClick={() => setStep((s) => Math.min(total - 1, s + 1))}
                data-testid="export-guide-next"
              >
                {l.howNext}
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
