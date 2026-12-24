# Health Wrapped

[Versão em português do Brasil](README.pt-BR.md)

A year-in-review for your Apple Health workouts: 10 vertical 9:16 Stories, a shareable 1080×1920 poster (PNG), and a full annual report. Everything runs in your browser. Your export file is never uploaded.

> **Requirement:** This app depends on a manual **Apple Health data export** (the `.zip` file or `export.xml` from the iPhone Health app). There is no login, automatic sync, or live connection to Apple Health, Apple Watch, or Fitness+. Want to preview it first? Click **Try demo** to explore fictional data.

![Landing page with fictional demo data](docs/screenshots/landing-1280.png)

## Features

- **Stories 9:16**: cover, year in numbers, consistency, top modalities, peak month, clock profile, year over year, archetype, season records, and a poster customizer.
- **Poster 1080×1920 PNG**: dark or light theme, show/hide calories and year-over-year, optional first name (kept on your device). Download, or share through the phone's share sheet when supported.
- **Annual report**: KPIs, year-over-year comparison, 365-day heatmap, month by month, weekday × hour matrix, modalities, steps, a transparency/deduplication audit, and a searchable workout log.
- **Bilingual**: pt-BR and English, switchable; the language lives in `?lang=pt|en`.
- **Demo mode**: "Try demo" uses a fully fictional two-year dataset, labeled as demo.

## How to export from Apple Health

1. Open the **Health** app on your iPhone and tap your profile picture (top right).
2. Tap **Export All Health Data** and confirm.
3. Save the `.zip` (for example to Files) and choose it on the site. You can also choose the `export.xml` / `exportar.xml` inside it.

The file can be hundreds of MB. It is read locally and can take a few seconds.

## Privacy

- The ZIP is decompressed and parsed in a Web Worker inside your browser.
- The Content Security Policy includes `connect-src 'none'`, so the page cannot make network requests (fetch, XHR, WebSocket, beacon).
- Nothing is stored in cookies, localStorage or IndexedDB. Closing the tab clears the data.
- Medical/clinical records (`export_cda.xml`, clinical files), detailed heart-rate samples and GPS routes are skipped.

See [PRIVACY.md](PRIVACY.md).

## How the numbers are calculated

- **Local dates**: timestamps like `2026-03-01 23:30:00 -0300` keep their own calendar day and hour, so a late workout stays on the day it happened.
- **Duplicate workouts**: the same workout is often saved by the Apple Watch and by a third-party app. Two workouts that overlap by at least 50% of the shorter one count as duplicates. The native Apple source (Apple Watch / Fitness+) is kept; ties go to the record with more data (energy, distance, heart rate). Every removal is counted and shown by source pair in "How we calculated your numbers".
- **Active energy, exercise minutes and rings**: taken from the daily `ActivitySummary` (the watch's official rings) when it covers at least 14 days; otherwise from workout energy.
- **Steps and distance**: sources (Watch, iPhone, other apps) are not added together. The source with the most days covered is used (ties prefer Apple Watch, then iPhone). If well-covered sources differ by more than 20%, the report shows a divergence warning.
- **Fitness+**: sessions are labeled "Fitness+"; Apple does not export class or instructor names.
- **Year over year**: shown when the previous year has at least 5 workouts or 14 active days.
- **Archetype**: one of six (Constant, Explorer, Endurance, Early Bird, Powerhouse, Balanced), chosen by fixed rules, with four 0–100 attributes: consistency, volume, variety, intensity.

Details: [docs/arquitetura.md](docs/arquitetura.md).

## Run locally with Docker

Recommended way to preview the app without installing Node.js on your machine:

```bash
git clone https://github.com/souopablosilva/health-wrapped.git
cd health-wrapped
docker compose up --build
```

Open `http://localhost:8080` in your browser. Click **Try demo** to explore fictional data or select your Apple Health `.zip` file. Stop with `Ctrl+C` (or `docker compose down`).

## Development

Requires Node.js 22+.

```bash
npm ci
npm run dev          # http://localhost:4321
npm run typecheck
npm test             # unit tests (vitest)
npm run build        # static site in dist/
npm run fixtures     # synthetic test ZIP in tests/fixtures/generated/
npm run test:e2e     # builds, serves dist/ and runs Playwright (needs: npx playwright install chromium)
```

`scripts/make-fixture.ts` generates synthetic Apple Health exports (localized folder/file names, overlapping workouts, divergent step sources). No real health data is in this repository.

## Deployment

The site is static (`dist/`) and is **not deployed by default**.

- **GitHub Pages**: build with `BASE_PATH=/health-wrapped/ npm run build`, then publish `dist/`. A manual workflow is included at `.github/workflows/pages.yml` (run it from the Actions tab after enabling Pages with source "GitHub Actions").
- **Vercel / Netlify / Cloudflare Pages**: build command `npm run build`, output directory `dist`.
- To serve the CSP as an HTTP header too, copy the policy from the `<meta>` tag in `src/pages/index.astro`.

## Project layout

```
src/types/health.ts        versioned schema (schemaVersion: 1)
src/parser/streaming-xml.ts streaming XML scanner (no DOM, no full string in memory)
src/parser/dedup.ts        deduplication, ActivitySummary, step sources
src/parser/analytics.ts    yearly aggregation, streaks, archetypes
src/parser/pipeline.ts     ZIP streaming (fflate) -> scan -> dedup -> analytics
src/parser/worker.ts       Web Worker entry
src/data/demo.ts           fictional demo dataset
src/state/url.ts           single owner of URL state
src/components/            Preact UI (landing, stories, report)
src/lib/poster.ts          Canvas 2D poster renderer and share/download
```

## Disclaimer

Independent open-source project, not affiliated with Apple Inc. Apple, Apple Watch and Fitness+ are trademarks of Apple Inc.

## License

[MIT](LICENSE)
