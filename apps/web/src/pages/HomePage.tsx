import { Link } from 'react-router';

export function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-8 px-6 py-16">
      <p className="text-sm font-semibold tracking-widest text-purple-300">SON YORUM!</p>
      <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
        Herkesin bir fikri var. Senin bir de kartların var.
      </h1>
      <p className="max-w-xl text-lg text-neutral-300">
        Ortak tweet’e en iyi yorumu seç, özel kartlarla masayı karıştır ve elini bitirerek sıralamaya gir.
        Üyelik yok; oda kodu yeterli.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link to="/create" className="btn-primary">
          Oda oluştur
        </Link>
        <Link to="/join" className="btn-ghost">
          Odaya katıl
        </Link>
      </div>
      <ol className="grid gap-3 text-sm text-neutral-300 sm:grid-cols-3">
        <li className="rounded-xl border border-neutral-800 p-4">1. Tweeti oku</li>
        <li className="rounded-xl border border-neutral-800 p-4">2. Yorumunu seç</li>
        <li className="rounded-xl border border-neutral-800 p-4">3. Ortalığı karıştır</li>
      </ol>
    </main>
  );
}
