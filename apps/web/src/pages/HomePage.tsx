import { Link } from 'react-router';
import { specialCards } from '../game/content';
import { effectName } from '../game/labels';
import { SiteLayout } from '../site/SiteLayout';
import { ThemePicker } from '../theme/ThemePicker';
import { CARD_DETAILS } from '../site/cardDetails';

const SAMPLE_IDS = ['attack_two', 'shield', 'keyboard'];

export function HomePage() {
  const samples = SAMPLE_IDS.flatMap((id) => specialCards.filter((card) => card.id === id));
  return (
    <SiteLayout>
      <main className="flex flex-col gap-10">
        <p className="text-sm font-semibold tracking-widest text-accent">SON YORUM!</p>
        <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
          Herkesin bir fikri var. Senin bir de kartların var.
        </h1>
        <p className="max-w-xl text-lg text-muted">
          Ortak tweet’e en iyi yorumu seç, özel kartlarla masayı karıştır ve elini bitirerek
          sıralamaya gir. 2–16 kişi. Üyelik yok; oda kodu yeterli.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/create" className="btn-primary">
            Oda oluştur
          </Link>
          <Link to="/join" className="btn-ghost">
            Odaya katıl
          </Link>
        </div>
        <Link to="/solo" className="block max-w-xl rounded-xl border border-border bg-surface p-4">
          <span className="font-semibold">Tek oyunculu</span>
          <span className="mt-1 block text-sm text-muted">Botlara karşı oyna.</span>
        </Link>
        <section className="max-w-xl">
          <ThemePicker variant="row" />
        </section>
        <section>
          <h2 className="mb-3 text-xl font-semibold">Nasıl oynanır</h2>
          <ol className="grid gap-3 text-sm text-muted sm:grid-cols-3">
            <li className="rounded-xl border border-border p-4">1. Tweeti oku</li>
            <li className="rounded-xl border border-border p-4">2. Yorumunu seç</li>
            <li className="rounded-xl border border-border p-4">3. Ortalığı karıştır</li>
          </ol>
        </section>
        <section>
          <h2 className="mb-3 text-xl font-semibold">Kart örnekleri</h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {samples.map((card) => (
              <li key={card.id} className="rounded-xl border border-border bg-surface p-4">
                <p className="text-xs text-muted">Özel kart</p>
                <p className="mt-1 font-semibold">{effectName(card.effectId)}</p>
                <p className="mt-2 text-sm text-muted">{CARD_DETAILS[card.effectId]}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">
            <Link to="/cards" className="text-accent">
              17 kartın tamamı
            </Link>
          </p>
        </section>
      </main>
    </SiteLayout>
  );
}
