import { Link } from 'react-router';
import { effectName } from '../game/labels';
import { CardBack } from '../game/table/CardBack';
import { CARD_BLURB } from '../game/table/cardVisual';
import { CardFace } from '../game/table/PlayingCard';
import { SiteLayout } from '../site/SiteLayout';
import { HeroOrnament } from '../theme/SeasonalLayer';

const STEPS = ['Odaya katıl', 'Yorumunu gönder', 'Kartlarını bitir'] as const;

export function HomePage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-8">
        <section className="mx-auto flex w-full min-w-0 max-w-xl flex-col items-center gap-4 text-center">
          <p className="text-[11px] font-extrabold tracking-[0.2em] text-accent">
            2–16 KİŞİLİK PARTİ OYUNU
          </p>
          <div className="flex w-full max-w-full items-end justify-center">
            <HeroOrnament kind="tree" />
            <div className="hero-fan relative h-48 w-56 shrink-0" aria-hidden="true">
              <div className="absolute top-7 left-1 h-36 w-24 -rotate-[13deg]">
                <CardFace kind="comment" title="Yorum kartı" body="" />
              </div>
              <div className="absolute top-7 right-1 h-36 w-24 rotate-[13deg]">
                <CardFace
                  kind="special"
                  effectId="flood"
                  title={effectName('flood')}
                  body={CARD_BLURB.flood}
                />
              </div>
              <div className="festive-hat absolute top-3 left-1/2 h-36 w-24 -translate-x-1/2">
                <CardBack mark="monogram" />
              </div>
            </div>
            <HeroOrnament kind="santa" />
          </div>
          <h1 className="max-w-full text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
            Herkesin bir fikri var.
            <br />
            Senin bir de kartların var.
          </h1>
          <p className="max-w-md text-muted">
            En iyi yorumunu gönder, özel kartlarla masayı karıştır ve rakiplerinden önce elindeki
            kartları bitir.
          </p>
          <div className="grid w-full max-w-[21rem] gap-2.5">
            <Link to="/create" className="btn-primary w-full">
              Oda oluştur
            </Link>
            <Link to="/join" className="btn-ghost w-full">
              Odaya katıl
            </Link>
            <Link to="/solo" className="btn-quiet w-full">
              Tek oyunculu
            </Link>
          </div>
          <p className="text-xs text-muted">Üyelik yok · Oda koduyla oyna</p>
        </section>
        <section className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <article key={step} className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-[11px] font-extrabold tracking-[0.16em] text-accent">
                0{index + 1}
              </p>
              <h2 className="mt-1 font-semibold">{step}</h2>
            </article>
          ))}
        </section>
      </main>
    </SiteLayout>
  );
}
