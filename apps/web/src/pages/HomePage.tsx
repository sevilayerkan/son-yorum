import { Link } from 'react-router';
import { effectName } from '../game/labels';
import { CardBack } from '../game/table/CardBack';
import { CARD_BLURB } from '../game/table/cardVisual';
import { CardFace } from '../game/table/PlayingCard';
import { ContributeNote } from '../site/ContributeNote';
import { SiteLayout } from '../site/SiteLayout';
import { HeroOrnament } from '../theme/SeasonalLayer';
import { ExampleRound, HowToSteps } from './RulesPage';
import { t } from '../i18n';

export function HomePage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-10">
        <section className="mx-auto flex w-full min-w-0 max-w-xl flex-col items-center gap-4 text-center">
          <p className="text-[11px] font-extrabold tracking-[0.2em] text-accent">
            {t('2–16 KİŞİLİK PARTİ OYUNU')}
          </p>
          <div className="flex w-full max-w-full items-end justify-center">
            <HeroOrnament kind="tree" />
            <div className="hero-fan relative h-48 w-56 shrink-0" aria-hidden="true">
              <div className="absolute top-7 left-1 h-36 w-24 -rotate-[13deg]">
                <CardFace kind="comment" title={t('Yorum kartı')} body="" />
              </div>
              <div className="absolute top-7 right-1 h-36 w-24 rotate-[13deg]">
                <CardFace
                  kind="special"
                  effectId="flood"
                  title={effectName('flood')}
                  body={t(CARD_BLURB.flood)}
                />
              </div>
              <div className="festive-hat absolute top-3 left-1/2 h-36 w-24 -translate-x-1/2">
                <CardBack mark="monogram" />
              </div>
            </div>
            <HeroOrnament kind="santa" />
          </div>
          <h1 className="max-w-full text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
            {t('Herkesin bir fikri var.')}
            <br />
            {t('Senin bir de kartların var.')}
          </h1>
          <p className="max-w-md text-muted">
            {t(
              'En iyi yorumunu gönder, özel kartlarla masayı karıştır ve rakiplerinden önce elindeki kartları bitir.',
            )}
          </p>
          <div className="grid w-full max-w-[21rem] gap-2.5">
            <Link to="/create" className="btn-primary w-full">
              {t('Oda oluştur')}
            </Link>
            <Link to="/join" className="btn-ghost w-full">
              {t('Odaya katıl')}
            </Link>
            <Link to="/solo" className="btn-quiet w-full">
              {t('Tek oyunculu')}
            </Link>
          </div>
          <p className="text-xs text-muted">{t('Üyelik yok · Oda koduyla oyna')}</p>
        </section>
        <HowToSteps />
        <ExampleRound />
        <p className="text-center">
          <Link to="/rules" className="btn-ghost">
            {t('Bütün kuralları oku')}
          </Link>
        </p>
        <ContributeNote />
      </main>
    </SiteLayout>
  );
}
