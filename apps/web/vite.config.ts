import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { productionServerUrl } from './src/game/serverUrl';
import { INDEXED_PAGES, pageHtml, SITE_ORIGIN, sitemapXml } from './src/site/seo';

/** Writes `rules/index.html` and the like, so a crawler gets each page's own head without JavaScript. */
function searchPages(): Plugin {
  return {
    name: 'son-yorum-search-pages',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) return;
      const home = readFileSync(join(dir, 'index.html'), 'utf8');
      for (const page of INDEXED_PAGES) {
        if (page.path === '/') continue;
        mkdirSync(join(dir, page.path), { recursive: true });
        writeFileSync(join(dir, page.path, 'index.html'), pageHtml(home, page));
      }
      writeFileSync(join(dir, 'sitemap.xml'), sitemapXml());
    },
  };
}

export default defineConfig(({ command, mode }) => {
  // `vite build --mode itch` makes the itch.io package. It runs from a subfolder of itch.io's own
  // host, so it uses relative paths, talks to the live site and sends no analytics.
  const itch = mode === 'itch';
  const env = loadEnv(mode, process.cwd(), '');
  const configured = process.env.VITE_SERVER_URL ?? env.VITE_SERVER_URL;
  const serverUrl = itch ? configured || SITE_ORIGIN : configured;
  if (command === 'build') productionServerUrl(serverUrl);
  const apiTarget = serverUrl || 'http://localhost:3001';
  return {
    plugins: [react(), tailwindcss(), itch ? null : searchPages()],
    ...(itch
      ? {
          base: './',
          build: { outDir: 'itch/dist/game', emptyOutDir: true },
          define: {
            'import.meta.env.VITE_SERVER_URL': JSON.stringify(serverUrl),
            'import.meta.env.VITE_GA_MEASUREMENT_ID': JSON.stringify(''),
          },
        }
      : {}),
    server: {
      proxy: {
        '/admin/api': { target: apiTarget, changeOrigin: true },
      },
    },
  };
});
