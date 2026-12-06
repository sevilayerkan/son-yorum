import { RulesContent } from '../site/RulesContent';
import { PageTitle, SiteLayout } from '../site/SiteLayout';

export function RulesPage() {
  return (
    <SiteLayout>
      <main>
        <PageTitle
          title="Kurallar"
          lede="Kısa özet. Ayrıntılı kart etkileri Kartlar sayfasında."
        />
        <RulesContent />
      </main>
    </SiteLayout>
  );
}
