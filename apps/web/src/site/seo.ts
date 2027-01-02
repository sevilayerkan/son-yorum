export const SITE_ORIGIN = 'https://sonyorum.notdepressed.dev';

export interface PageSeo {
  /** Route path without a trailing slash, except for the home page. */
  path: string;
  title: string;
  description: string;
}

/**
 * Pages search engines may list. The build writes one HTML file and one sitemap entry for each.
 * Turkish only: the interface language is a browser setting, so a page has one address.
 */
export const INDEXED_PAGES: readonly PageSeo[] = [
  {
    path: '/',
    title: 'Son Yorum! – Arkadaşlarınla online parti ve kart oyunu',
    description:
      'Son Yorum!, arkadaşlarınla tarayıcıda oynadığın ücretsiz, 2–16 kişilik parti oyunu. Gönderiye en iyi yorumu yap, özel kartlarla masayı karıştır. Üyelik yok.',
  },
  {
    path: '/rules',
    title: 'Nasıl oynanır? – Son Yorum!',
    description:
      'Son Yorum! kart oyununun kuralları: sıra nasıl işler, yorum ve özel kartlar nasıl oynanır, kazanan yorum nasıl seçilir ve oyun nasıl biter.',
  },
  {
    path: '/cards',
    title: 'Kartlar ve özel kart etkileri – Son Yorum!',
    description:
      'Son Yorum! destesindeki 17 özel kart türünü tanı: saldırı, savunma ve yardımcı kartlar ne işe yarar, ne zaman oynanır?',
  },
  {
    path: '/solo',
    title: 'Botlara karşı tek başına oyna – Son Yorum!',
    description:
      'Son Yorum! oyununu tek başına, botlara karşı oyna. Bot sayısını, zorluğu ve hızı seç, üye olmadan hemen başla.',
  },
  {
    path: '/faq',
    title: 'Sık sorulan sorular – Son Yorum!',
    description:
      'Son Yorum! kaç kişiyle oynanır, hesap gerekir mi, bağlantı koparsa ne olur? Oyun, odalar ve kartlar hakkında sık sorulan sorular.',
  },
  {
    path: '/about',
    title: 'Hakkında – Son Yorum!',
    description:
      'Son Yorum!, Türk internet kültüründen ilham alan bir kart oyunu. Oyunun amacını ve ortaya çıkış hikâyesini öğren.',
  },
  {
    path: '/contact',
    title: 'İletişim – Son Yorum!',
    description:
      'Son Yorum! için hata bildir, öneri gönder ya da yeni tweet ve yorum fikri paylaş.',
  },
  {
    path: '/changelog',
    title: 'Yenilikler – Son Yorum!',
    description: 'Son Yorum! oyununa eklenen özellikler, yeni kartlar ve düzeltmeler.',
  },
  {
    path: '/privacy',
    title: 'Gizlilik – Son Yorum!',
    description:
      'Son Yorum! hangi verileri tutar, neden tutar ve tercihlerini nasıl değiştirirsin?',
  },
  {
    path: '/terms',
    title: 'Kullanım koşulları – Son Yorum!',
    description: 'Son Yorum! oyununu kullanırken geçerli olan koşullar.',
  },
];

/** Tools for players, not search results. They keep the home page as their canonical address. */
const UNLISTED_PATHS = new Set(['/create', '/join']);

export type PageIndexing =
  { kind: 'indexed'; page: PageSeo } | { kind: 'unlisted' } | { kind: 'hidden' };

/** Rooms, admin and dev tools, and unknown addresses are hidden from search engines. */
export function pageIndexing(pathname: string): PageIndexing {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname;
  const page = INDEXED_PAGES.find((entry) => entry.path === path);
  if (page) return { kind: 'indexed', page };
  return { kind: UNLISTED_PATHS.has(path) ? 'unlisted' : 'hidden' };
}

/** Nginx serves `rules/index.html` at `/rules/`, so that is the address to list. */
export function canonicalUrl(page: Pick<PageSeo, 'path'>): string {
  return page.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${page.path}/`;
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

function swap(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has no match for ${pattern.source}`);
  return html.replace(pattern, (_all, before: string, after: string) => before + value + after);
}

/** The built index.html with the head of another page. */
export function pageHtml(homeHtml: string, page: PageSeo): string {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const url = canonicalUrl(page);
  let html = swap(homeHtml, /(<title>)[^<]*(<\/title>)/, title);
  html = swap(html, /(<link rel="canonical" href=")[^"]*(")/, url);
  html = swap(html, /(<meta\s+property="og:url"\s+content=")[^"]*(")/, url);
  for (const key of ['property="og:title"', 'name="twitter:title"'])
    html = swap(html, new RegExp(`(<meta\\s+${key}\\s+content=")[^"]*(")`), title);
  for (const key of [
    'name="description"',
    'property="og:description"',
    'name="twitter:description"',
  ])
    html = swap(html, new RegExp(`(<meta\\s+${key}\\s+content=")[^"]*(")`), description);
  // The structured data describes the site, so it stays on the home page only.
  return html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '');
}

export function sitemapXml(): string {
  const urls = INDEXED_PAGES.map((page) => `  <url><loc>${canonicalUrl(page)}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}
