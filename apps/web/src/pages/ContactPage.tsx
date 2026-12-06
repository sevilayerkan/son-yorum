import { DEVELOPER_EMAIL, DEVELOPER_SITE, FEEDBACK_RETENTION_DAYS } from '@son-yorum/shared';
import { useState, type SubmitEvent } from 'react';
import { SERVER_URL } from '../game/serverUrl';
import { PageTitle, SiteLayout } from '../site/SiteLayout';

const CATEGORIES = [
  { id: 'bug', label: 'Hata' },
  { id: 'card', label: 'Kart' },
  { id: 'feature', label: 'Özellik' },
  { id: 'content', label: 'İçerik' },
  { id: 'other', label: 'Diğer' },
] as const;

export function ContactPage() {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['id']>('bug');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setPending(true);
    setResult(null);
    void fetch(`${SERVER_URL}/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category, email, message }),
    })
      .then((response) => {
        if (response.status === 201) {
          setResult(
            `Mesaj ${String(FEEDBACK_RETENTION_DAYS)} gün saklanır. E-posta kutusuna gönderilmedi.`,
          );
          setMessage('');
          return;
        }
        if (response.status === 429) {
          setResult('Çok sık denedin. Bir dakika sonra tekrar yaz.');
          return;
        }
        setResult('Mesaj kaydedilemedi. Metni ve e-postayı kontrol et.');
      })
      .catch(() => {
        setResult('Sunucuya ulaşılamadı.');
      })
      .finally(() => {
        setPending(false);
      });
  };

  return (
    <SiteLayout>
      <main>
        <PageTitle
          title="İletişim"
          lede="Hata, kart, özellik veya içerik yazabilirsin. Öneri desteye kendiliğinden eklenmez. Form e-posta göndermez; doğrudan yazmak için adres aşağıda."
        />
        <p className="text-neutral-300">
          <a className="underline" href={`mailto:${DEVELOPER_EMAIL}`}>
            {DEVELOPER_EMAIL}
          </a>
          {' · '}
          <a className="underline" href={DEVELOPER_SITE}>
            Geliştirici sitesi
          </a>
        </p>
        <form onSubmit={submit} className="flex max-w-lg flex-col gap-3">
          <label className="text-sm text-neutral-300" htmlFor="category">
            Konu
          </label>
          <select
            id="category"
            className="field"
            value={category}
            onChange={(event) => {
              const next = CATEGORIES.find((item) => item.id === event.target.value);
              if (next) setCategory(next.id);
            }}
          >
            {CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <label className="text-sm text-neutral-300" htmlFor="email">
            E-posta (isteğe bağlı)
          </label>
          <input
            id="email"
            className="field"
            type="email"
            autoComplete="email"
            value={email}
            maxLength={200}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
          <label className="text-sm text-neutral-300" htmlFor="message">
            Mesaj
          </label>
          <textarea
            id="message"
            className="field min-h-32"
            required
            minLength={2}
            maxLength={2000}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
            }}
          />
          {result ? <p role="status">{result}</p> : null}
          <button className="btn-primary w-fit" type="submit" disabled={pending}>
            {pending ? 'Kaydediliyor…' : 'Kaydet'}
          </button>
        </form>
      </main>
    </SiteLayout>
  );
}
