import { Link } from 'react-router';
import { cardPools } from '../game/content';
import { getLanguage, t } from '../i18n';

const count = (value: number) => value.toLocaleString(getLanguage() === 'en' ? 'en-US' : 'tr-TR');

export function CardPoolStats() {
  const cardPool = cardPools[getLanguage()];
  const rows = [
    { label: t('Tweet'), value: cardPool.tweets },
    { label: t('Yorum'), value: cardPool.comments },
    { label: t('Özel kart kopyası'), value: cardPool.specialCopies },
    { label: t('Özel kart türü'), value: cardPool.specialTypes },
  ];
  return (
    <section
      aria-labelledby="card-pool-title"
      className="mx-auto mb-6 w-full max-w-xl rounded-2xl border border-border bg-surface p-4 sm:p-5"
    >
      <h2 id="card-pool-title" className="font-semibold">
        {t('Kart havuzu')}
      </h2>
      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">{t('Kart havuzundaki kart sayıları')}</caption>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-border">
              <th scope="row" className="py-2 pr-3 text-left font-normal text-muted">
                {row.label}
              </th>
              <td className="py-2 text-right font-semibold tabular-nums">{count(row.value)}</td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="pt-2 pr-3 text-left font-semibold">
              {t('Toplam havuz')}
            </th>
            <td className="pt-2 text-right font-bold tabular-nums">{count(cardPool.total)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-sm text-muted">
        {t('Her maçta')} {count(cardPool.matchComments)} {t('yorum rastgele seçilir ve')}{' '}
        {count(cardPool.matchSpecials)} {t('özel kartla birleşir; böylece')}{' '}
        {count(cardPool.matchDeck)}{' '}
        {t('kartlık oynanabilir deste oluşur. Tweetler ayrı bir destede yer alır.')}
      </p>
      <p className="mt-2 text-sm text-muted">
        {t('İçerik önerileriniz için')}{' '}
        <Link
          to="/contact"
          className="font-semibold text-ink underline underline-offset-2 hover:text-accent"
        >
          {t('iletişim sayfamızdan')}
        </Link>{' '}
        {t('bize ulaşabilirsiniz.')}
      </p>
    </section>
  );
}
