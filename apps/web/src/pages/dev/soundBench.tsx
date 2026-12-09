import { useEffect, useRef, useState } from 'react';
import { MIN_SOUND_GAP_MS, SOUND_CUES, type SoundCue } from '../../game/table/audioPolicy';
import { clampVolume, readPrefs, type TablePrefs } from '../../game/table/prefs';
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

/** Shared by the sound lab and the game-feel lab. Playback stays in playCue. */
export function useSoundBench() {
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

  function play(cue: SoundCue) {
    playCue(cue, audible(), cue);
    refresh();
  }

  function playOne(cue: (typeof SOUND_CUES)[number]) {
    const label = SOUND_LABELS[cue].title;
    const blocked = blockedReason();
    arm(blocked ? `${label} çalınmadı. ${blocked}` : `${label} çalındı.`);
    play(cue);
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

  function playCues(cues: readonly SoundCue[], message: string) {
    const blocked = blockedReason();
    arm(blocked ? `${message} Ses çalmadı. ${blocked}` : message);
    if (blocked) return;
    for (const cue of cues) playCue(cue, audible(), cue);
    refresh();
  }

  return {
    stored,
    volume,
    setVolume,
    muted,
    notice,
    setNotice,
    unlocked,
    context,
    audible,
    play,
    playOne,
    playRapid,
    playOverlap,
    playCues,
    stopAll,
    toggleMute,
    refresh,
    contextLabel: CONTEXT_LABEL[context],
  };
}

export function SoundBenchPanel({ bench }: { bench: ReturnType<typeof useSoundBench> }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-white/10 bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-quiet"
          aria-pressed={bench.muted}
          onClick={bench.toggleMute}
        >
          {bench.muted ? 'Sesi aç' : 'Sessize al'}
        </button>
        <button type="button" className="btn-quiet" onClick={bench.stopAll}>
          Tümünü durdur
        </button>
        <button type="button" className="btn-quiet" onClick={bench.playRapid}>
          Hızlı tekrar
        </button>
        <button type="button" className="btn-quiet" onClick={bench.playOverlap}>
          Üst üste çal
        </button>
        <label className="flex min-w-40 flex-1 items-center gap-3 text-sm">
          Ses düzeyi
          <input
            className="w-full"
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={bench.volume}
            aria-valuetext={bench.volume.toFixed(1)}
            onChange={(event) => {
              bench.setVolume(clampVolume(Number(event.target.value)));
            }}
          />
          <span className="tabular-nums">{bench.volume.toFixed(1)}</span>
        </label>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Kayıtlı tercih</dt>
          <dd>
            {bench.stored.soundOn ? 'Açık' : 'Kapalı'} · düzey {bench.stored.volume.toFixed(1)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Laboratuvar</dt>
          <dd>
            {bench.muted ? 'Kapalı' : 'Açık'} · düzey {bench.volume.toFixed(1)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Ses kilidi</dt>
          <dd>{bench.unlocked ? 'Açık' : 'Kapalı'}</dd>
        </div>
        <div>
          <dt className="text-muted">AudioContext</dt>
          <dd>{bench.contextLabel}</dd>
        </div>
      </dl>
      <p className="text-sm text-muted" role="status">
        {bench.notice}
      </p>
    </section>
  );
}
