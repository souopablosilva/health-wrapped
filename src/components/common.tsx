import { useEffect, useRef } from 'preact/hooks';
import { dictionaries, type Lang } from '../i18n';

export const REPO_URL = 'https://github.com/souopablosilva/health-wrapped';

export function LangSwitch({ lang, onLang }: { lang: Lang; onLang: (l: Lang) => void }) {
  const d = dictionaries[lang];
  return (
    <div class="lang" role="group" aria-label={d.lang.label}>
      <button type="button" aria-pressed={lang === 'pt'} onClick={() => onLang('pt')} lang="pt-BR" data-testid="lang-pt" title={d.lang.ptFull}>{d.lang.pt}</button>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => onLang('en')} lang="en" data-testid="lang-en" title={d.lang.enFull}>{d.lang.en}</button>
    </div>
  );
}

export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <a class="logo" href="#" onClick={(e: Event) => { e.preventDefault(); onClick?.(); }}>
      <span class="logo-mark" aria-hidden="true">HW</span><span>Health Wrapped</span>
    </a>
  );
}

export function PrivacyDialog({ lang, open, onClose }: { lang: Lang; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const d = dictionaries[lang];
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog ref={ref} class="modal" onClose={onClose} aria-labelledby="privacy-title">
      <h2 id="privacy-title" class="h3">{d.privacy.title}</h2>
      <p style={{ marginTop: '12px' }}>{d.privacy.text}</p>
      <div style={{ marginTop: '20px' }}><button type="button" class="btn btn-primary" onClick={onClose}>{d.privacy.close}</button></div>
    </dialog>
  );
}

export function ExportGuideDialog({ lang, open, onClose, onPick }: { lang: Lang; open: boolean; onClose: () => void; onPick: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const d = dictionaries[lang];
  const l = d.landing;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      class="modal modal-export"
      aria-labelledby="export-guide-title"
      data-testid="export-guide-dialog"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div class="modal-head">
        <div>
          <h2 id="export-guide-title" class="h3">{l.howTitle}</h2>
          <p class="small muted modal-sub">{l.howSubtitle}</p>
        </div>
        <button type="button" class="icon-btn" aria-label={l.howCloseLabel} onClick={onClose} data-testid="export-guide-close">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <ol class="export-steps">
        {l.steps.map((step, i) => (
          <li key={step.title} class="export-step">
            <span class="export-step-num" aria-hidden="true">{i + 1}</span>
            <div class="export-step-copy">
              <p class="export-step-title">{step.title}</p>
              <p class="small muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div class="export-tip">
        <p class="export-tip-title">{l.howTipTitle}</p>
        <p class="small muted">{l.howNote}</p>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary btn-block" onClick={() => { onClose(); onPick(); }} data-testid="export-guide-pick">{l.choose}</button>
        <button type="button" class="btn btn-secondary btn-block" onClick={onClose}>{l.howClose}</button>
      </div>
    </dialog>
  );
}

export function Footer({ lang, onLang, onPrivacy }: { lang: Lang; onLang: (l: Lang) => void; onPrivacy: () => void }) {
  const d = dictionaries[lang];
  return (
    <footer class="site-footer">
      <div class="wrap">
        <p>{d.footer.independent}</p>
        <div class="footer-links">
          <a href={REPO_URL} rel="noopener">{d.footer.github}</a>
          <a href={REPO_URL + '/blob/main/LICENSE'} rel="noopener">{d.footer.license}</a>
          <button type="button" onClick={onPrivacy}>{d.footer.privacy}</button>
          <LangSwitch lang={lang} onLang={onLang} />
        </div>
      </div>
    </footer>
  );
}
