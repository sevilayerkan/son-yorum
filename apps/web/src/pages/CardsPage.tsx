import { specialCards } from '../game/content';
import { effectName } from '../game/labels';
import { CARD_DETAILS, cardCategory } from '../site/cardDetails';
import { PageTitle, SiteLayout } from '../site/SiteLayout';

export function CardsPage() {
  return (
    <SiteLayout>
      <main>
        <PageTitle
          title="Kartlar"
          lede="Destede 17 çeşit özel kart vardır. Adetler katalogdadır; aynı kartın birden fazla kopyası olabilir."
        />
        <div className="flex flex-col gap-3">
          {specialCards.map((card) => (
            <details key={card.id} className="rounded-xl border border-neutral-800 p-4">
              <summary className="cursor-pointer font-semibold">
                {effectName(card.effectId)}
                <span className="ml-2 text-sm font-normal text-neutral-400">
                  {card.copyCount} kopya
                </span>
              </summary>
              <p className="mt-3 text-sm text-neutral-400">{cardCategory(card.effectId)}</p>
              <p className="mt-1 text-neutral-300">{CARD_DETAILS[card.effectId]}</p>
            </details>
          ))}
        </div>
      </main>
    </SiteLayout>
  );
}
