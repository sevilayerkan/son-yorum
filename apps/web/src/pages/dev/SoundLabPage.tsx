import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { MIN_SOUND_GAP_MS, SOUND_CUES } from '../../game/table/audioPolicy';
import { readPrefs, clampVolume, type TablePrefs } from '../../game/table/prefs';
import {
  playCue,
  releaseSound,
  soundContextState,
  soundUnlocked,
  unlockSound,
} from '../../game/table/sound';
import { OVERLAP_CUES, RAPID_COUNT, RAPID_CUE, SOUND_LABELS } from './soundLabCatalog';

const CONTEXT_LABEL = {
  none: 'Yok',
  suspended: 'Beklemede',
  running: 'Çalışıyor',
  closed: 'Kapatıldı',
  interrupted: 'Kesildi',
} as const;

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function storedPrefs(): TablePrefs {
  const reduced = prefersReducedMotion();
  const store = (kind: 'local' | 'session') => {
    try {
      return kind === 'local' ? window.localStorage : window.sessionStorage;
    } catch {
      return null;
    }
  };
  return readPrefs(store('local'), store('session'), reduced);
}

export function SoundLabPage() {
  const [stored] = useState(storedPrefs);
  const [volume, setVolume] = useState(stored.volume);
  const [muted, setMuted] = useState(false);
  const [notice, setNotice] = useState('Bir düğmeye basılmadan tarayıcı ses çalmaz.');
  const [unlocked, setUnlocked] = useState(soundUnlocked);
  const [context, setContext] = useState(soundContextState);
  const timers = useRef<number[]>([]);
  const level = useRef({ muted: false, volume: stored.volume });

  useEffect(() => {
    level.current = { muted, volume };
  }, [muted, volume]);

  function refresh() {
    setUnlocked(soundUnlocked());
    setContext(soundContextState());
  }

  useEffect(() => {
    const id = window.setInterval(() => {
      setUnlocked(soundUnlocked());
      setContext(soundContextState());
    }, 400);
    return () => {
      window.clearInterval(id);
      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];
    };
  }, []);

  function audible(): number {
    return level.current.muted || level.current.volume <= 0 ? 0 : level.current.volume;
  }

  function blockedReason(): string | null {
    if (level.current.muted) return 'Ses kapalı.';
    if (level.current.volume <= 0) return 'Ses düzeyi sıfır.';
    return null;
  }

  function arm(message: string) {
    unlockSound();
    setNotice(message);
    refresh();
  }

  function playOne(cue: (typeof SOUND_CUES)[number]) {
    const label = SOUND_LABELS[cue].title;
    const blocked = blockedReason();
    arm(blocked ? `${label} çalınmadı. ${blocked}` : `${label} çalındı.`);
    playCue(cue, audible(), cue);
    refresh();
  }

  function playRapid() {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    const label = SOUND_LABELS[RAPID_CUE].title;
    const blocked = blockedReason();
    arm(
      blocked
        ? `Hızlı tekrar çalınmadı. ${blocked}`
        : `${label} ${RAPID_COUNT} kez, oyunun izin verdiği aralıkla istendi.`,
    );
    playCue(RAPID_CUE, audible(), RAPID_CUE);
    for (let index = 1; index < RAPID_COUNT; index += 1) {
      const timer = window.setTimeout(
        () => {
          playCue(RAPID_CUE, audible(), RAPID_CUE);
          refresh();
        },
        index * (MIN_SOUND_GAP_MS + 30),
      );
      timers.current.push(timer);
    }
  }

  function playOverlap() {
    const names = OVERLAP_CUES.map((cue) => SOUND_LABELS[cue].title).join(', ');
    const blocked = blockedReason();
    arm(blocked ? `Üst üste çalma yapılmadı. ${blocked}` : `${names} aynı anda çalındı.`);
    for (const cue of OVERLAP_CUES) playCue(cue, audible(), cue);
    refresh();
  }

  function stopAll() {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    releaseSound();
    setNotice('Çalan sesler durduruldu.');
    refresh();
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    if (next) {
      releaseSound();
      setNotice('Ses kapatıldı.');
    } else {
      unlockSound();
      setNotice('Ses açıldı.');
    }
    refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 px-6 py-8">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold tracking-widest text-accent">GELİŞTİRME</p>
        <h1 className="text-3xl font-bold">Ses laboratuvarı</h1>
        <p className="text-muted">
          Oyundaki etkileri, oda açmadan dinle. Çalma düğmeleri oyunun kendi sesini kullanır.
        </p>
        <Link to="/" className="btn-ghost w-fit">
          Ana sayfa
        </Link>
      </header>

      <section className="flex flex-col gap-4 rounded-xl border border-white/10 bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-quiet" aria-pressed={muted} onClick={toggleMute}>
            {muted ? 'Sesi aç' : 'Sessize al'}
          </button>
          <button type="button" className="btn-quiet" onClick={stopAll}>
            Tümünü durdur
          </button>
          <label className="flex min-w-40 flex-1 items-center gap-3 text-sm">
            Ses düzeyi
            <input
              className="w-full"
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={volume}
              aria-valuetext={volume.toFixed(1)}
              onChange={(event) => {
                setVolume(clampVolume(Number(event.target.value)));
              }}
            />
            <span className="tabular-nums">{volume.toFixed(1)}</span>
          </label>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Kayıtlı tercih</dt>
            <dd>
              {stored.soundOn ? 'Açık' : 'Kapalı'} · düzey {stored.volume.toFixed(1)}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Laboratuvar</dt>
            <dd>
              {muted ? 'Kapalı' : 'Açık'} · düzey {volume.toFixed(1)}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Ses kilidi</dt>
            <dd>{unlocked ? 'Açık' : 'Kapalı'}</dd>
          </div>
          <div>
            <dt className="text-muted">AudioContext</dt>
            <dd>{CONTEXT_LABEL[context]}</dd>
          </div>
        </dl>
        <p className="text-sm text-muted" role="status">
          {notice}
        </p>
      </section>

      <section className="flex flex-wrap gap-3">
        <button type="button" className="btn-primary" onClick={playRapid}>
          Hızlı tekrar
        </button>
        <button type="button" className="btn-primary" onClick={playOverlap}>
          Üst üste çal
        </button>
      </section>
      <p className="text-sm text-muted">
        Hızlı tekrar, kart çekme sesini oyunun aynı etkiyi yeniden çalmasına izin verdiği aralıkla{' '}
        {RAPID_COUNT} kez ister. Üst üste çal, saldırı, savunma ve değişimi aynı anda ister.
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
                playOne(cue);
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
