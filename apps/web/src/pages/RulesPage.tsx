import type { SpecialEffectId } from '@son-yorum/engine';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cardText } from '../game/content';
import { effectName } from '../game/labels';
import { CardBack } from '../game/table/CardBack';
import { CardFace } from '../game/table/PlayingCard';
import { TweetPost } from '../game/table/TweetPost';
import { CARD_BLURB } from '../game/table/cardVisual';
import { RulesAccordions } from '../site/RulesContent';
import { SiteLayout } from '../site/SiteLayout';
import { getLanguage, t } from '../i18n';

/** Catalog content for the example round. Ids, so the text always matches the real deck. */
export const EXAMPLE_TWEET_ID = 'tweet_015';
export const EXAMPLE_COMMENTS: { player: string; contentId: string; winner: boolean }[] = [
  { player: 'Ayşe', contentId: 'comment_005', winner: false },
  { player: 'Bora', contentId: 'comment_049', winner: true },
  { player: 'Cem', contentId: 'comment_053', winner: false },
];
/** The same round with the English deck, in the same player order. */
export const EXAMPLE_TWEET_ID_EN = 'en_tweet_013';
export const EXAMPLE_COMMENT_IDS_EN = ['en_comment_001', 'en_comment_188', 'en_comment_025'];

export const SHOWCASE_CARDS: { effectId: SpecialEffectId; text: string }[] = [
  {
    effectId: 'attack_two',
    text: 'Seçtiğin oyuncuya 2 kart çektirir. Hedef cezayı kabul edebilir ya da üstüne Linç veya Viral oldu ekleyip büyüyen cezayı başka birine aktarabilir. Linç Savar ya da Mavi tik ile kendini de koruyabilir. Cezayı kabul eden, birikmiş kartların hepsini çeker.',
  },
  {
    effectId: 'shield',
    text: 'Sana gelen saldırıyı, o ana kadar eklenen bütün cezalarla birlikte iptal eder; kimse kart çekmez. Retweet’in kopyalayacağı kartı değiştirmez. Elindeki son kartsa saldırı olmadan da oynayıp oyunu bitirebilirsin.',
  },
  {
    effectId: 'trend',
    text: 'Ortadaki tweeti yenisiyle değiştirir. O ana kadar gönderilen yorum kartları sahiplerinin eline geri döner; destek kartları ve Klavye delikanlısı ile yazılan yorumlar boşa gider. Yeni tweette ilk sıra senden sonraki oyuncunundur.',
  },
];

const EYEBROW = 'text-[11px] font-extrabold tracking-[0.16em] text-accent';

function MiniCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`h-20 w-14 shrink-0 ${className}`}>{children}</div>;
}

function Comment({ title = '' }: { title?: string }) {
  return <CardFace kind="comment" title={title} body="" compact />;
}

function Special({ effectId }: { effectId: SpecialEffectId }) {
  return (
    <CardFace
      kind="special"
      effectId={effectId}
      title={effectName(effectId)}
      body={t(CARD_BLURB[effectId])}
      compact
    />
  );
}

const STEPS: { title: string; text: string; picture: () => ReactNode }[] = [
  {
    title: 'Kartlarını al',
    text: 'Her oyuncuya 5 yorum kartı ve 1 özel kart dağıtılır; oda sahibi yorum kartı sayısını değiştirebilir. Ortaya bir tweet açılır. Oyuna kimin başlayacağı rastgele belirlenir.',
    picture: () => (
      <div className="flex items-end justify-center -space-x-8">
        {[-12, -6, 0, 6, 12].map((angle) => (
          <MiniCard key={angle} className="origin-bottom">
            <div className="h-full" style={{ transform: `rotate(${String(angle)}deg)` }}>
              <Comment />
            </div>
          </MiniCard>
        ))}
        <MiniCard className="origin-bottom rotate-[18deg]">
          <Special effectId="verified" />
        </MiniCard>
      </div>
    ),
  },
  {
    title: 'Sıran gelince oyna',
    text: 'Sıra sana gelince bir kart oynarsın ya da desteden bir kart çekersin. Çektiğin kartı hemen oynayabilir ya da elinde tutabilirsin. Yorumunu gönderdikten sonra bu tweet bitene kadar sıra sana gelmez, ama saldırılara cevap verebilirsin.',
    picture: () => (
      <div className="flex items-center justify-center gap-3">
        <MiniCard>
          <CardBack />
        </MiniCard>
        <span className="text-xs font-semibold text-muted">{t('çek ya da oyna')}</span>
        <MiniCard>
          <Comment title={t('Yorum')} />
        </MiniCard>
      </div>
    ),
  },
  {
    title: 'Kazanan yorumu belirle',
    text: 'Herkes yorumunu gönderince bütün yorumlar aynı anda açılır. Kazananı oda sahibi seçer ya da oyuncular oylar. Yalnızca tek yorum varsa o yorum kendiliğinden kazanır.',
    picture: () => (
      <div className="flex items-end justify-center gap-2">
        <MiniCard className="opacity-70">
          <Comment title={t('Yorum')} />
        </MiniCard>
        <div className="flex flex-col items-center gap-1">
          <MiniCard className="rounded-xl ring-2 ring-accent">
            <Comment />
          </MiniCard>
          <span className="rounded-full bg-accent px-2 text-[10px] font-bold text-table">
            {t('Kazanan')}
          </span>
        </div>
        <MiniCard className="opacity-70">
          <Comment title={t('Yorum')} />
        </MiniCard>
      </div>
    ),
  },
  {
    title: 'Kartlarını ilk sen bitir',
    text: 'Kazananın yorum kartı elinden çıkar; diğerleri gönderdikleri yorum kadar kart çeker. Elindeki son kartı oynayan oyunu bitirir: ilk bitiren birinci, sonraki ikinci olur. Oyunda tek kişi kalınca oyun sona erer.',
    picture: () => (
      <div className="flex items-center justify-center gap-3">
        <MiniCard>
          <Comment title={t('Son kart')} />
        </MiniCard>
        <span className="grid h-12 w-12 place-items-center rounded-full border-2 border-accent bg-elevated text-lg font-black text-ink">
          1.
        </span>
      </div>
    ),
  },
];

const HOST_POINTS = [
  'Oda sahibi açılan yorumlardan birini kazanan olarak seçer; kendi yorumunu da seçebilir.',
  'Lobide değerlendirme süresi konduysa bu süre yalnızca hatırlatma yapar; süre dolunca kazanan kendiliğinden seçilmez.',
  'Oda sahibi kartlarını bitirse bile kazananı seçmeye devam eder.',
];

const VOTE_POINTS = [
  'Oda sahibi oylamayı lobide açar. Oyun başlarken odada en az 3 bağlı oyuncu olmalıdır.',
  'Oda sahibi ve kartlarını bitirmiş oyuncular dahil herkesin bir oy hakkı vardır. Kendi yorumuna da oy verebilirsin. Verilen oy değiştirilemez.',
  'Oylama sürerken yalnızca kaç kişinin oy verdiği görünür. Oylama bitince her yorumun aldığı oy sayısı açıklanır; kimin hangi yoruma oy verdiği hiç gösterilmez.',
  'En çok oyu alan yorum kazanır. Oylar eşitse oda sahibi, eşit oy alan yorumlardan birini seçer. Kimse oy vermezse kazananı oda sahibi seçer.',
  'Oylama süresi konduysa süre dolunca o ana kadar verilen oylar sayılır. Botlar oy kullanmaz.',
];

const SON_YORUM_POINTS = [
  'Elinde tek kart kaldığında “Son Yorum!” demek için 10 saniyen var. Bunun için sıranı beklemen gerekmez.',
  'Süre dolduğunda hâlâ söylemediysen başka bir oyuncu seni ihbar edebilir; o zaman 2 kart çekersin. Biri ihbar edene kadar söylemeye devam edebilirsin. Yanlış ihbar edene ceza verilmez.',
  'Başka bir oyuncunun kartı yüzünden tek kartın kalsa da söylemen gerekir. Son kartını oynadığında ihbar hakkı kapanır.',
];

/** The four steps. Shown on the home page, the Rules page and the in-game rules dialog. */
export function HowToSteps() {
  return (
    <section aria-labelledby="steps-title">
      <h2 id="steps-title" className="mb-4 text-2xl font-bold">
        {t('Dört adımda oyunu öğren')}
      </h2>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="flex flex-col rounded-2xl border border-border bg-surface p-4"
          >
            <div className="mb-4 grid h-28 place-items-center overflow-hidden" aria-hidden="true">
              {step.picture()}
            </div>
            <p className={EYEBROW}>
              {t('ADIM')} {index + 1}
            </p>
            <h3 className="mt-1 font-semibold">{t(step.title)}</h3>
            <p className="mt-1 text-sm text-muted">{t(step.text)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** One worked round with real catalog cards. Shown in the same places as the steps. */
export function ExampleRound() {
  const english = getLanguage() === 'en';
  const tweet = cardText(english ? EXAMPLE_TWEET_ID_EN : EXAMPLE_TWEET_ID);
  return (
    <section aria-labelledby="example-title">
      <h2 id="example-title" className="text-2xl font-bold">
        {t('Örnek bir tur')}
      </h2>
      <p className="mt-1 mb-4 max-w-2xl text-muted">
        {t(
          'Ayşe, Bora ve Cem aynı tweete birer yorum gönderdi. Herkes gönderdikten sonra yorumlar, kimin yazdığıyla birlikte aynı anda açılır.',
        )}
      </p>
      <div className="grid gap-4 rounded-2xl border border-border bg-table p-4 sm:p-5">
        <TweetPost text={tweet} round={1} />
        <ul className="grid gap-3 sm:grid-cols-3" aria-label={t('Açılan yorumlar')}>
          {EXAMPLE_COMMENTS.map((entry, index) => (
            <li key={entry.contentId} className="flex min-w-0 flex-col gap-2">
              <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                <span>{t(entry.player)}</span>
                {entry.winner ? (
                  <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-table">
                    {t('Kazanan')}
                  </span>
                ) : null}
              </p>
              <div
                className={`h-24 rounded-xl sm:h-32 ${entry.winner ? 'ring-2 ring-accent ring-offset-2 ring-offset-table' : ''}`}
              >
                <CardFace
                  kind="comment"
                  title={cardText(
                    (english ? EXAMPLE_COMMENT_IDS_EN[index] : undefined) ?? entry.contentId,
                  )}
                  body=""
                />
              </div>
            </li>
          ))}
        </ul>
        <ol className="list-decimal space-y-1 pl-5 text-sm leading-6">
          <li>
            {t(
              'Oda sahibi Ayşe, kazanan olarak Bora’nın yorumunu seçti. Oylama açık olsaydı en çok oyu alan yorum kazanırdı.',
            )}
          </li>
          <li>
            {t(
              'Bora’nın yorum kartı atılır ve yerine yenisi gelmez; Bora’nın eli bir kart azalır.',
            )}
          </li>
          <li>{t('Ayşe ile Cem kazanamadıkları için birer kart çeker.')}</li>
          <li>{t('Ardından yeni bir tweet açılır ve ilk sıra Bora’nındır.')}</li>
        </ol>
      </div>
    </section>
  );
}

/**
 * The How to Play body. The Rules page shows it, and so does the in-game rules dialog
 * (`inGame`), where the title is a dialog heading and links open in a new tab so the
 * player never leaves the match.
 */
export function HowToPlayContent({ inGame = false }: { inGame?: boolean }) {
  const Title = inGame ? 'h2' : 'h1';
  const newTab = inGame ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  return (
    <>
      <section
        aria-labelledby="rules-title"
        className="grid items-center gap-6 rounded-3xl border border-border bg-surface p-5 sm:p-8 md:grid-cols-[minmax(0,1fr)_auto]"
      >
        <div className="min-w-0">
          <p className={EYEBROW}>{t('NASIL OYNANIR')}</p>
          <Title id="rules-title" className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
            {t('Nasıl oynanır?')}
          </Title>
          <p className="mt-3 max-w-xl text-lg text-ink">
            {t('Ortadaki tweete en iyi yorumu yap, elindeki kartları ilk sen bitir.')}
          </p>
          <p className="mt-2 max-w-xl text-muted">
            {t(
              'Her turda ortaya bir tweet gelir ve herkes elindeki yorum kartlarından birini gönderir. Kazanan yorumun kartı elden çıkar, diğerleri kart çeker. Elindeki kartları ilk bitiren birinci olur.',
            )}
          </p>
          <ul className="mt-4 flex flex-wrap gap-2 text-xs font-semibold" aria-label={t('Kısaca')}>
            {[t('2–16 oyuncu'), t('Hesap yok'), t('Oda koduyla oyna'), t('Tek oyunculu mod')].map(
              (fact) => (
                <li key={fact} className="rounded-full border border-border bg-elevated px-3 py-1">
                  {fact}
                </li>
              ),
            )}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            {inGame ? null : (
              <Link to="/create" className="btn-primary">
                {t('Oda oluştur')}
              </Link>
            )}
            <Link to="/cards" className="btn-ghost" {...newTab}>
              {t('Kartları incele')}
            </Link>
          </div>
        </div>
        <div className="relative mx-auto h-44 w-52 shrink-0" aria-hidden="true">
          <div className="absolute top-5 left-0 h-36 w-24 -rotate-[12deg]">
            <CardBack />
          </div>
          <div className="absolute top-5 right-0 h-36 w-24 rotate-[12deg]">
            <CardFace
              kind="special"
              effectId="attack_two"
              title={effectName('attack_two')}
              body={t(CARD_BLURB.attack_two)}
            />
          </div>
          <div className="absolute top-0 left-1/2 h-36 w-24 -translate-x-1/2">
            <CardFace
              kind="comment"
              title={cardText(getLanguage() === 'en' ? 'en_comment_001' : 'comment_049')}
              body=""
            />
          </div>
        </div>
      </section>

      <HowToSteps />

      <ExampleRound />

      <section aria-labelledby="judging-title">
        <h2 id="judging-title" className="mb-4 text-2xl font-bold">
          {t('Kazananı kim seçer?')}
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <article className="rounded-2xl border border-border bg-surface p-4">
            <p className={EYEBROW}>{t('VARSAYILAN')}</p>
            <h3 className="mt-1 text-lg font-semibold">{t('Oda sahibi seçer')}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6">
              {HOST_POINTS.map((point) => (
                <li key={point}>{t(point)}</li>
              ))}
            </ul>
          </article>
          <article className="rounded-2xl border border-border bg-surface p-4">
            <p className={EYEBROW}>{t('LOBİDE SEÇİLİR')}</p>
            <h3 className="mt-1 text-lg font-semibold">{t('Oylama')}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6">
              {VOTE_POINTS.map((point) => (
                <li key={point}>{t(point)}</li>
              ))}
            </ul>
          </article>
        </div>
        <p className="mt-3 rounded-xl border border-border bg-elevated px-4 py-3 text-sm">
          <strong>{t('Yalnızca tek yorum varsa')}</strong>{' '}
          {t('iki yöntemde de o yorum kendiliğinden kazanır; seçim ya da oylama yapılmaz.')}
        </p>
      </section>

      <section aria-labelledby="cards-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <h2 id="cards-title" className="text-2xl font-bold">
            {t('Üç kartla tanış')}
          </h2>
          <Link
            to="/cards"
            className="text-sm font-semibold text-accent underline-offset-4 hover:underline"
            {...newTab}
          >
            {t('17 kartın tamamını Kartlar sayfasında incele')}
          </Link>
        </div>
        <ul className="grid gap-3 lg:grid-cols-3">
          {SHOWCASE_CARDS.map((card) => (
            <li
              key={card.effectId}
              className="flex min-w-0 gap-3 rounded-2xl border border-border bg-surface p-3"
            >
              <div className="h-40 w-28 shrink-0" aria-hidden="true">
                <CardFace
                  kind="special"
                  effectId={card.effectId}
                  title={effectName(card.effectId)}
                  body={t(CARD_BLURB[card.effectId])}
                  compact
                />
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold">{effectName(card.effectId)}</h3>
                <p className="mt-1 text-sm text-muted">{t(card.text)}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 rounded-2xl border border-border bg-surface p-4">
          <h3 className="font-semibold">{t('Örnek saldırı')}</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6">
            <li>{t('Ayşe, Bora’ya Linç oynar: Bora’yı 2 kart cezası bekler.')}</li>
            <li>
              {t('Bora üstüne bir Linç daha ekleyip cezayı Cem’e aktarır: ceza artık 4 kart.')}
            </li>
            <li>{t('Cem Linç Savar oynar: cezanın tamamı iptal olur, kimse kart çekmez.')}</li>
          </ol>
        </div>
      </section>

      <section
        aria-labelledby="son-yorum-title"
        className="rounded-2xl border-2 border-accent bg-elevated p-5"
      >
        <p className={EYEBROW}>{t('UNUTMA')}</p>
        <h2 id="son-yorum-title" className="mt-1 text-2xl font-bold">
          {t('Tek kartın mı kaldı? “Son Yorum!” de')}
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6">
          {SON_YORUM_POINTS.map((point) => (
            <li key={point}>{t(point)}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="details-title">
        <h2 id="details-title" className="text-2xl font-bold">
          {t('Ayrıntılı kurallar')}
        </h2>
        <p className="mt-1 mb-4 max-w-2xl text-muted">
          {t(
            'Kuralların tamamı burada. Bir başlığı açmak için üzerine tıkla ya da klavyeyle seçip Enter’a bas.',
          )}
        </p>
        <RulesAccordions />
      </section>
    </>
  );
}

export function RulesPage() {
  return (
    <SiteLayout>
      <main className="flex flex-col gap-12">
        <HowToPlayContent />
      </main>
    </SiteLayout>
  );
}
