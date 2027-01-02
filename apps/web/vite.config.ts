import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { productionServerUrl } from './src/game/serverUrl';
import { INDEXED_PAGES, pageHtml, sitemapXml } from './src/site/seo';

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
  const env = loadEnv(mode, process.cwd(), '');
  const serverUrl = process.env.VITE_SERVER_URL ?? env.VITE_SERVER_URL;
  if (command === 'build') productionServerUrl(serverUrl);
  const apiTarget = serverUrl || 'http://localhost:3001';
  return {
    plugins: [react(), tailwindcss(), searchPages()],
    server: {
      proxy: {
        '/admin/api': { target: apiTarget, changeOrigin: true },
      },
    },
  };
});
