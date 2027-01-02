import { DEVELOPER_EMAIL, DEVELOPER_SITE } from '@son-yorum/shared';
import { useState, type SubmitEvent } from 'react';
import { trackBrowserAction } from '../analytics/browser';
import { SERVER_URL, feedbackEndpoint } from '../game/serverEndpoint';
import { ContributeNote } from '../site/ContributeNote';
import { PageTitle, SiteLayout } from '../site/SiteLayout';
import { t } from '../i18n';

export const CONTACT_SUCCESS_MESSAGE =
  'Mesajınız başarıyla alındı. Geri bildiriminiz için teşekkür ederiz!';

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
    void fetch(feedbackEndpoint(SERVER_URL), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category, email, message }),
    })
      .then((response) => {
        if (response.status === 201) {
          trackBrowserAction('feedback_submitted', {}, `feedback:${String(Date.now())}`);
          setResult(CONTACT_SUCCESS_MESSAGE);
          setMessage('');
          return;
        }
        if (response.status === 429) {
          setResult(t('Çok sık denedin. Bir dakika sonra tekrar yaz.'));
          return;
        }
        setResult(t('Mesaj kaydedilemedi. Metni ve e-postayı kontrol et.'));
      })
      .catch(() => {
        setResult(t('Sunucuya ulaşılamadı.'));
      })
      .finally(() => {
        setPending(false);
      });
  };

  return (
    <SiteLayout>
      <main>
        <PageTitle
          title={t('İletişim')}
          lede={t(
            'Bir hata mı buldun? Yeni bir kart veya özellik önerin mi var? Görüşlerini bizimle paylaşabilirsin.',
          )}
        />
        <div className="mb-6">
          <ContributeNote contactLink={false} />
        </div>
        <p className="mb-4 text-muted">
          <a className="underline" href={`mailto:${DEVELOPER_EMAIL}`}>
            {DEVELOPER_EMAIL}
          </a>
          {' · '}
          <a className="underline" href={DEVELOPER_SITE} target="_blank" rel="noopener noreferrer">
            {t('Geliştirici sitesi')}
          </a>
        </p>
        <form onSubmit={submit} className="flex max-w-lg flex-col gap-3">
          <label className="text-sm text-muted" htmlFor="category">
            {t('Konu')}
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
                {t(item.label)}
              </option>
            ))}
          </select>
          <label className="text-sm text-muted" htmlFor="email">
            {t('E-posta (isteğe bağlı)')}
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
          <label className="text-sm text-muted" htmlFor="message">
            {t('Mesaj')}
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
          {result ? <p role="status">{t(result)}</p> : null}
          <button className="btn-primary w-fit" type="submit" disabled={pending}>
            {pending ? t('Gönderiliyor…') : t('Geri bildirim gönder')}
          </button>
        </form>
      </main>
    </SiteLayout>
  );
}
