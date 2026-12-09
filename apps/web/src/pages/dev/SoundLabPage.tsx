import { Link } from 'react-router';
import { SOUND_CUES } from '../../game/table/audioPolicy';
import { SOUND_LABELS } from './soundLabCatalog';
import { SoundBenchPanel, useSoundBench } from './soundBench';

export function SoundLabPage() {
  const bench = useSoundBench();
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 px-6 py-8">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold tracking-widest text-accent">GELİŞTİRME</p>
        <h1 className="text-3xl font-bold">Ses laboratuvarı</h1>
        <p className="text-muted">
          Oyundaki etkileri, oda açmadan dinle. Çalma düğmeleri oyunun kendi sesini kullanır.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/dev/game-feel" className="btn-ghost w-fit">
            Oyun hissi
          </Link>
          <Link to="/" className="btn-ghost w-fit">
            Ana sayfa
          </Link>
        </div>
      </header>
      <SoundBenchPanel bench={bench} />
      <p className="text-sm text-muted">
        Hızlı tekrar, kart çekme sesini oyunun aynı etkiyi yeniden çalmasına izin verdiği aralıkla
        ister. Üst üste çal, saldırı, savunma ve değişimi aynı anda ister.
      </p>
      <ul className="flex flex-col gap-2">
        {SOUND_CUES.map((cue) => (
          <li
            key={cue}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-surface px-4 py-3"
          >
            <div>
              <p className="font-semibold">{SOUND_LABELS[cue].title}</p>
              <p className="text-sm text-muted">{SOUND_LABELS[cue].detail}</p>
            </div>
            <button
              type="button"
              className="btn-play shrink-0"
              onClick={() => {
                bench.playOne(cue);
              }}
            >
              Çal
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
