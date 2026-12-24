// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import tailwindcss from '@tailwindcss/vite';

// BASE_PATH lets you host under a subpath (e.g. GitHub Pages project sites: BASE_PATH=/health-wrapped/).
// SITE_URL is only used for absolute URLs; it is optional.
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  base: process.env.BASE_PATH || '/',
  output: 'static',
  integrations: [preact()],
  vite: {
    plugins: [tailwindcss()],
    worker: { format: 'es' },
  },
  build: {
    // Keep every stylesheet and script as an external same-origin file so the strict CSP needs no hashes.
    inlineStylesheets: 'never',
  },
  prefetch: false,
});
