import { Link } from 'react-router';
import { cardPool } from '../game/content';

const count = (value: number) => value.toLocaleString('tr-TR');

const POOL_ROWS = [
  { label: 'Tweet', value: cardPool.tweets },
  { label: 'Yorum', value: cardPool.comments },
  { label: 'Özel kart kopyası', value: cardPool.specialCopies },
  { label: 'Özel kart türü', value: cardPool.specialTypes },
] as const;

export function CardPoolStats() {
  return (
    <section
      aria-labelledby="card-pool-title"
      className="mx-auto mb-6 w-full max-w-xl rounded-2xl border border-border bg-surface p-4 sm:p-5"
    >
      <h2 id="card-pool-title" className="font-semibold">
        Kart havuzu
      </h2>
      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Kart havuzundaki kart sayıları</caption>
        <tbody>
          {POOL_ROWS.map((row) => (
            <tr key={row.label} className="border-b border-border">
              <th scope="row" className="py-2 pr-3 text-left font-normal text-muted">
                {row.label}
              </th>
              <td className="py-2 text-right font-semibold tabular-nums">{count(row.value)}</td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="pt-2 pr-3 text-left font-semibold">
              Toplam havuz
            </th>
            <td className="pt-2 text-right font-bold tabular-nums">{count(cardPool.total)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-sm text-muted">
        Her maçta {count(cardPool.matchComments)} yorum rastgele seçilir ve{' '}
        {count(cardPool.matchSpecials)} özel kartla birleşir; böylece {count(cardPool.matchDeck)}{' '}
        kartlık oynanabilir deste oluşur. Tweetler ayrı bir destede yer alır.
      </p>
      <p className="mt-2 text-sm text-muted">
        İçerik önerileriniz için{' '}
        <Link
          to="/contact"
          className="font-semibold text-ink underline underline-offset-2 hover:text-accent"
        >
          iletişim sayfamızdan
        </Link>{' '}
        bize ulaşabilirsiniz.
      </p>
    </section>
  );
}
