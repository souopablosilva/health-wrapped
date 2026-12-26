import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { syntheticZip } from '../../scripts/make-fixture';

const PRINTS = process.env.PRINTS_DIR ?? '/workspace/health-wrapped-prints';
mkdirSync(PRINTS, { recursive: true });

interface Net { external: string[]; errors: string[]; requests: string[] }

function watch(page: Page): Net {
  const net: Net = { external: [], errors: [], requests: [] };
  page.on('request', (r) => {
    const u = r.url();
    net.requests.push(u);
    if (!(u.startsWith('http://localhost') || u.startsWith('http://127.0.0.1') || u.startsWith('data:') || u.startsWith('blob:'))) net.external.push(u);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') net.errors.push(m.text());
  });
  page.on('pageerror', (e) => net.errors.push(String(e)));
  return net;
}

async function noOverflow(page: Page) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(o.sw, 'horizontal overflow').toBeLessThanOrEqual(o.cw);
}

function pngSize(buf: Buffer) {
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function nextCard(page: Page) {
  await page.keyboard.press('ArrowRight');
}

test('full journey: landing, language, demo stories, poster PNG, report, upload synthetic zip', async ({ page }) => {
  const net = watch(page);

  // Landing pt-BR
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('demo-cta')).toBeVisible();
  await expect(page).toHaveURL(/lang=pt/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Seu ano de treino');
  await noOverflow(page);
  await page.screenshot({ path: `${PRINTS}/landing-360.png`, fullPage: true });

  // Language toggle EN -> pt
  await page.getByRole('banner').getByTestId('lang-en').click();
  await expect(page).toHaveURL(/lang=en/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('demo-cta')).toHaveText('Try demo');
  await page.getByRole('banner').getByTestId('lang-pt').click();
  await expect(page).toHaveURL(/lang=pt/);
  await expect(page.getByTestId('demo-cta')).toHaveText('Ver demonstração');

  await page.setViewportSize({ width: 1280, height: 800 });
  await noOverflow(page);
  await page.screenshot({ path: `${PRINTS}/landing-1280.png`, fullPage: true });
  await page.getByRole('banner').getByTestId('lang-en').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your year of training');
  await page.screenshot({ path: `${PRINTS}/landing-en-1280.png`, fullPage: true });
  await page.getByRole('banner').getByTestId('lang-pt').click();
  await page.setViewportSize({ width: 768, height: 1024 });
  await noOverflow(page);
  await page.screenshot({ path: `${PRINTS}/landing-768.png`, fullPage: true });

  // Demo -> stories
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByTestId('demo-cta').click();
  await expect(page).toHaveURL(/view=stories/);
  await expect(page).toHaveURL(/demo=1/);
  await page.waitForSelector('[data-card="1"]');
  await page.screenshot({ path: `${PRINTS}/stories-cover-360.png` });

  await nextCard(page);
  await page.waitForSelector('[data-card="2"]');
  await page.screenshot({ path: `${PRINTS}/stories-card2-360.png` });
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('[data-card="1"]');
  await nextCard(page);
  await page.waitForSelector('[data-card="3"]');
  await expect(page.getByTestId('story-energy')).toContainText('kcal ativas queimadas');
  await expect(page.getByTestId('story-energy')).not.toContainText('Fonte:');
  await page.screenshot({ path: `${PRINTS}/stories-energy-360.png` });
  for (const n of [4, 5, 6, 7, 8, 9]) {
    await nextCard(page);
    await page.waitForSelector(`[data-card="${n}"]`);
    if (n === 9) await page.screenshot({ path: `${PRINTS}/stories-archetype-360.png` });
  }
  await nextCard(page);
  await page.waitForSelector('[data-card="10"]');
  await nextCard(page);
  await page.waitForSelector('[data-card="11"]');
  await page.waitForSelector('[data-testid=poster-preview]');

  // poster themes + downloads
  const dl1 = page.waitForEvent('download');
  await page.getByTestId('poster-download').click();
  const d1 = await dl1;
  const p1 = `${PRINTS}/poster-export-dark-1080x1920.png`;
  await d1.saveAs(p1);
  const b1 = readFileSync(p1);
  expect(pngSize(b1)).toEqual({ width: 1080, height: 1920 });
  expect(b1.length).toBeGreaterThan(30 * 1024);

  await page.getByTestId('theme-paper').click();
  await expect(page.getByTestId('poster-preview')).toHaveAttribute('data-theme', 'paper');
  await page.waitForTimeout(400);
  const dl2 = page.waitForEvent('download');
  await page.getByTestId('poster-download').click();
  const d2 = await dl2;
  const p2 = `${PRINTS}/poster-export-paper-1080x1920.png`;
  await d2.saveAs(p2);
  const b2 = readFileSync(p2);
  expect(pngSize(b2)).toEqual({ width: 1080, height: 1920 });
  expect(b2.length).toBeGreaterThan(30 * 1024);
  expect(b1.equals(b2)).toBe(false);
  await page.screenshot({ path: `${PRINTS}/stories-poster-360.png` });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${PRINTS}/stories-poster-1280.png` });

  // open full report
  await page.getByTestId('open-report').click();
  await expect(page).toHaveURL(/view=report/);
  await page.waitForSelector('[data-testid=kpis]');
  await expect(page.getByTestId('demo-banner')).toBeVisible();
  await expect(page.getByTestId('energy')).toContainText('Calorias queimadas');
  await expect(page.getByTestId('energy')).not.toContainText(/Pelo resumo|Somando a energia|Fonte:/);
  await page.screenshot({ path: `${PRINTS}/report-1280.png`, fullPage: true });
  await page.locator('[data-testid=audit]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${PRINTS}/report-audit-1280.png` });

  // year switch 2026 <-> 2025
  const w2026 = await page.getByTestId('kpi-workouts').textContent();
  await page.getByTestId('year-select').selectOption('2025');
  await expect(page).toHaveURL(/year=2025/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2025');
  const w2025 = await page.getByTestId('kpi-workouts').textContent();
  expect(w2025).not.toBe(w2026);
  await page.getByTestId('year-select').selectOption('2026');
  await expect(page.getByTestId('kpi-workouts')).toHaveText(w2026!);
  await page.goBack();
  await expect(page).toHaveURL(/year=2025/);
  await page.goForward();
  await expect(page).toHaveURL(/year=2026/);

  // filter workouts
  const all = await page.getByTestId('log-count').textContent();
  await page.getByTestId('log-filter').selectOption('running');
  const running = await page.getByTestId('log-count').textContent();
  expect(running).not.toBe(all);
  await page.getByTestId('log-search').fill('zzzz-nada');
  await expect(page.getByText('Nenhum treino com esse filtro.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.getByTestId('log-count')).toHaveText(all!);

  for (const [w, h, name] of [[360, 800, 'report-360'], [768, 1024, 'report-768']] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => scrollTo(0, 0));
    await noOverflow(page);
    await page.screenshot({ path: `${PRINTS}/${name}.png`, fullPage: true });
  }

  // invalid file -> error state
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByTestId('clear-data').click();
  await expect(page.getByTestId('demo-cta')).toBeVisible();
  await page.getByTestId('file-input').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('not a zip') });
  await expect(page.getByTestId('error')).toBeVisible();
  await expect(page.getByTestId('error')).toContainText('não é um .zip');
  await page.screenshot({ path: `${PRINTS}/error-invalid-file-360.png`, fullPage: true });

  // upload synthetic localized zip
  const { zip } = syntheticZip({ workoutsPerYear: 220, hrRecordsPerDay: 30 });
  await page.getByTestId('file-input').setInputFiles({ name: 'exportação.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) });
  await page.waitForSelector('[data-card="1"]', { timeout: 60_000 });
  await expect(page).toHaveURL(/view=stories/);
  await expect(page).not.toHaveURL(/demo=1/);
  await page.getByTestId('skip-report').click();
  await page.waitForSelector('[data-testid=audit]');
  await expect(page.getByTestId('demo-banner')).toHaveCount(0);
  const removed = Number((await page.getByTestId('audit-removed').textContent())!.replace(/\D/g, ''));
  expect(removed).toBeGreaterThan(0);
  await expect(page.getByTestId('audit-entry')).toContainText('exportação_de_saúde_da_apple/exportar.xml');
  await expect(page.getByTestId('steps-warning')).toContainText('divergem');
  await page.locator('[data-testid=audit]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${PRINTS}/upload-audit-360.png` });

  expect(net.external, 'external network requests').toEqual([]);
  expect(net.errors, 'console errors / CSP violations').toEqual([]);
  writeFileSync(`${PRINTS}/network-log.json`, JSON.stringify({ totalRequests: net.requests.length, uniqueRequests: [...new Set(net.requests)], external: net.external, consoleErrors: net.errors }, null, 2));
});

test('demo deep link, keyboard, and no horizontal overflow at 320px', async ({ page }) => {
  const net = watch(page);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/?lang=en&view=report&year=2025&demo=1');
  await page.waitForSelector('[data-testid=kpis]');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Annual report for 2025');
  await noOverflow(page);
  await page.getByTestId('open-stories').click();
  await page.waitForSelector('[data-card="1"]');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('[data-card="2"]');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/view=home|^(?!.*view=)/);
  await expect(page.locator('[data-card]')).toHaveCount(0);
  expect(net.external).toEqual([]);
  expect(net.errors).toEqual([]);
});

test('export guide modal: visual carousel steps 1-4, keyboard, EN, closes cleanly, fits 320-1280 px', async ({ page }) => {
  const net = watch(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/?lang=pt');
  const trigger = page.getByTestId('how-export-trigger');
  await expect(trigger).toBeVisible();
  await trigger.click();

  const dlg = page.getByTestId('export-guide-dialog');
  await expect(dlg).toBeVisible();
  await expect(page.getByTestId('export-step-heading')).toHaveText('Abra o app Saúde');
  await expect(dlg.locator('.export-phone-svg')).toBeVisible();
  await noOverflow(page);

  await page.getByTestId('export-guide-next').click();
  await expect(page.getByTestId('export-step-heading')).toHaveText('Exporte os dados');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('export-step-heading')).toHaveText('Confirme e salve');
  await page.getByTestId('export-step-tab-4').click();
  await expect(page.getByTestId('export-step-heading')).toHaveText('Escolha o arquivo aqui');
  await expect(page.getByTestId('export-guide-pick')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('export-step-heading')).toHaveText('Confirme e salve');

  // Close with Escape, X, and backdrop
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await trigger.click();
  await expect(dlg).toBeVisible();
  await page.getByTestId('export-guide-close').click();
  await expect(dlg).toBeHidden();
  await trigger.click();
  await expect(dlg).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(dlg).toBeHidden();

  // Switch to EN and verify translation + 320px width
  await page.getByRole('banner').getByTestId('lang-en').click();
  await trigger.click();
  await expect(dlg).toContainText('How to export from Apple Health');
  await page.setViewportSize({ width: 320, height: 640 });
  await noOverflow(page);
  expect(net.external).toEqual([]);
  expect(net.errors).toEqual([]);
});
