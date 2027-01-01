import { useMemo, useState } from 'react';
import { specialCards } from '../game/content';
import {
  CATALOG_FILTER_LABEL,
  cardMatchesFilter,
  catalogCategoryLabel,
  type CatalogFilter,
} from '../game/catalogFilter';
import { effectName } from '../game/labels';
import { CardPoolStats } from '../site/CardPoolStats';
import { CARD_DETAILS } from '../site/cardDetails';
import { PageTitle, SiteLayout } from '../site/SiteLayout';
import { CARD_BLURB } from '../game/table/cardVisual';
import { CardFace } from '../game/table/PlayingCard';
import { t, useLanguage } from '../i18n';

const FILTERS: { id: CatalogFilter; label: string }[] = [
  { id: 'all', label: 'Tüm kart türleri' },
  { id: 'action', label: CATALOG_FILTER_LABEL.action },
  { id: 'reaction', label: CATALOG_FILTER_LABEL.reaction },
  { id: 'support', label: CATALOG_FILTER_LABEL.support },
  { id: 'dynamic', label: CATALOG_FILTER_LABEL.dynamic },
];

export function CardsPage() {
  const language = useLanguage();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(language);
    return specialCards.filter((card) => {
      const name = effectName(card.effectId).toLocaleLowerCase(language);
      return name.includes(needle) && cardMatchesFilter(card.effectId, filter);
    });
  }, [filter, language, query]);

  return (
    <SiteLayout>
      <main>
        <PageTitle
          title={t('Kartları tanı')}
          lede={t(
            'Özel kartların ne işe yaradığını ve hangi durumlarda kullanılabileceğini keşfet. Bazı özel kartlar destede birden fazla bulunur.',
          )}
        />
        <CardPoolStats />
        <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t('Kart ara')}
            <input
              className="field"
              value={query}
              placeholder={t('Kart adı ara')}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t('Tür')}
            <select
              className="field"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value as CatalogFilter);
              }}
            >
              {FILTERS.map((item) => (
                <option key={item.id} value={item.id}>
                  {t(item.label)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {visible.length === 0 ? (
          <p className="text-muted">{t('Bu aramaya uyan kart yok.')}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {visible.map((card) => (
              <li
                key={card.id}
                className="flex min-w-0 gap-3 rounded-2xl border border-border bg-surface p-3"
              >
                <div className="h-40 w-28 shrink-0">
                  <CardFace
                    kind="special"
                    effectId={card.effectId}
                    title={effectName(card.effectId)}
                    body={t(CARD_BLURB[card.effectId])}
                    compact
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold">{effectName(card.effectId)}</h2>
                  <p className="text-sm text-accent">{catalogCategoryLabel(card.effectId)}</p>
                  <p className="text-xs text-muted">{t('{0} kopya', card.copyCount)}</p>
                  <p className="mt-2 text-sm text-muted">{t(CARD_DETAILS[card.effectId])}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </SiteLayout>
  );
}
