import { ISSUES_URL, SOURCE_URL } from '@son-yorum/shared';
import { useId } from 'react';
import { Link } from 'react-router';

/** Source code and feedback channels. The contact page already has the form, so it hides the link. */
export function ContributeNote({ contactLink = true }: { contactLink?: boolean }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5"
    >
      <h2 id={titleId} className="text-lg font-semibold">
        Kaynak kodu herkese açık
      </h2>
      <p className="max-w-2xl text-sm leading-6 text-muted">
        Son Yorum!’un kodunu GitHub’da inceleyebilirsin. Hata ve önerilerini GitHub’daki Issues
        bölümüne{contactLink ? ' ya da iletişim formuna' : ', aşağıdaki forma ya da e-postaya'}{' '}
        yazabilirsin. Şimdilik pull request kabul edemiyorum, ama yazdıklarınızı inceleyeceğim.
      </p>
      <div className="flex flex-wrap gap-2">
        {contactLink ? (
          <Link to="/contact" className="btn-primary">
            İletişime geç
          </Link>
        ) : null}
        <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost">
          GitHub’da öneri yaz
          <span className="sr-only"> (yeni sekmede açılır)</span>
        </a>
        <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="btn-quiet">
          Kaynak kodu
          <span className="sr-only"> (yeni sekmede açılır)</span>
        </a>
      </div>
    </section>
  );
}
