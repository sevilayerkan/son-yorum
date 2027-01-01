import type { SpecialEffectId } from '@son-yorum/engine';
import { t } from '../i18n';

export const CATALOG_FILTERS = ['all', 'action', 'reaction', 'support', 'dynamic'] as const;

export type CatalogFilter = (typeof CATALOG_FILTERS)[number];

export const CATALOG_FILTER_LABEL: Record<Exclude<CatalogFilter, 'all'>, string> = {
  action: 'Hamle',
  reaction: 'Reaksiyon',
  support: 'Yorum destek',
  dynamic: 'Dinamik',
};

/** Categories a card belongs to. Linç and Viral oldu stay in both attack lists. */
export function catalogKinds(effectId: SpecialEffectId): Exclude<CatalogFilter, 'all'>[] {
  if (effectId === 'attack_two' || effectId === 'attack_four' || effectId === 'verified')
    return ['action', 'reaction'];
  if (effectId === 'shield') return ['reaction'];
  if (effectId === 'keyboard' || effectId === 'pin' || effectId === 'flood') return ['support'];
  if (effectId === 'retweet') return ['dynamic'];
  return ['action'];
}

export function cardMatchesFilter(effectId: SpecialEffectId, filter: CatalogFilter): boolean {
  if (filter === 'all') return true;
  return catalogKinds(effectId).includes(filter);
}

export function catalogCategoryLabel(effectId: SpecialEffectId): string {
  return catalogKinds(effectId)
    .map((kind) => t(CATALOG_FILTER_LABEL[kind]))
    .join(' · ');
}
