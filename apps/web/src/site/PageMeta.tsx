import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { t, useLanguage } from '../i18n';
import { canonicalUrl, pageIndexing } from './seo';

function headTag(selector: string, create: () => HTMLElement): HTMLElement {
  const found = document.head.querySelector<HTMLElement>(selector);
  if (found) return found;
  const tag = create();
  document.head.append(tag);
  return tag;
}

/** Keeps the tab title and the search tags right while the player moves between pages. */
export function PageMeta() {
  const { pathname } = useLocation();
  const language = useLanguage();

  useEffect(() => {
    const indexing = pageIndexing(pathname);
    document.title = indexing.kind === 'indexed' ? t(indexing.page.title) : 'Son Yorum!';

    if (indexing.kind === 'hidden') {
      headTag('meta[name="robots"]', () => {
        const meta = document.createElement('meta');
        meta.setAttribute('name', 'robots');
        return meta;
      }).setAttribute('content', 'noindex');
      document.head.querySelector('link[rel="canonical"]')?.remove();
      return;
    }

    document.head.querySelector('meta[name="robots"]')?.remove();
    headTag('link[rel="canonical"]', () => {
      const link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      return link;
    }).setAttribute(
      'href',
      indexing.kind === 'indexed' ? canonicalUrl(indexing.page) : canonicalUrl({ path: '/' }),
    );
    if (indexing.kind === 'indexed')
      document.head
        .querySelector('meta[name="description"]')
        ?.setAttribute('content', t(indexing.page.description));
  }, [pathname, language]);

  return null;
}
