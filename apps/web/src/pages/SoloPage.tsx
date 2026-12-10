import type { TimerSettings } from '@son-yorum/engine';
import type { BotDifficulty, BotSpeed } from '@son-yorum/shared';
import { useState, type SubmitEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { TimerFields } from '../game/TimerFields';
import { useGame } from '../game/GameContext';

const UNLIMITED: TimerSettings = {
  normalTurnMs: null,
  reactionMs: null,
  evaluationMs: null,
};

const DIFFICULTIES: { id: BotDifficulty; label: string }[] = [
  { id: 'easy', label: 'Kolay' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Zor' },
];

const SPEEDS: { id: BotSpeed; label: string }[] = [
  { id: 'fast', label: 'Hızlı' },
  { id: 'normal', label: 'Normal' },
  { id: 'slow', label: 'Yavaş' },
];

export function SoloPage() {
  const { startSolo, notice, clearNotice } = useGame();
  const navigate = useNavigate();
  const [nickname, setNickname] = useState('');
  const [botCount, setBotCount] = useState(2);
  const [difficulty, setDifficulty] = useState<BotDifficulty>('normal');
  const [speed, setSpeed] = useState<BotSpeed>('normal');
  const [timers, setTimers] = useState<TimerSettings>(UNLIMITED);
  const [pending, setPending] = useState(false);

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    clearNotice();
    setPending(true);
    void startSolo({ nickname, botCount, difficulty, speed, timers }).then((session) => {
      setPending(false);
      if (session) void navigate(`/room/${session.roomCode}`);
    });
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-10">
      <Link to="/" className="text-sm text-neutral-400">
        ← Ana sayfa
      </Link>
      <div>
        <h1 className="text-3xl font-bold">Tek oyunculu</h1>
        <p className="mt-2 text-neutral-300">Botlara karşı oyna.</p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm text-neutral-300" htmlFor="nickname">
          Takma ad
          <input
            id="nickname"
            className="field"
            value={nickname}
            maxLength={32}
            required
            onChange={(event) => {
              setNickname(event.target.value);
            }}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-neutral-300" htmlFor="bot-count">
          Bot sayısı
          <select
            id="bot-count"
            className="field"
            value={botCount}
            onChange={(event) => {
              setBotCount(Number(event.target.value));
            }}
          >
            {Array.from({ length: 15 }, (_, index) => index + 1).map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm text-neutral-300">Zorluk</legend>
          <div className="flex flex-wrap gap-2">
            {DIFFICULTIES.map((option) => (
              <label key={option.id} className="text-sm">
                <input
                  className="mr-1"
                  type="radio"
                  name="difficulty"
                  checked={difficulty === option.id}
                  onChange={() => {
                    setDifficulty(option.id);
                  }}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm text-neutral-300">Bot hızı</legend>
          <div className="flex flex-wrap gap-2">
            {SPEEDS.map((option) => (
              <label key={option.id} className="text-sm">
                <input
                  className="mr-1"
                  type="radio"
                  name="speed"
                  checked={speed === option.id}
                  onChange={() => {
                    setSpeed(option.id);
                  }}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm text-neutral-300">Süreler</legend>
          <TimerFields value={timers} onChange={setTimers} />
        </fieldset>
        {notice ? <p className="text-sm text-red-300">{notice}</p> : null}
        <button className="btn-primary" type="submit" disabled={pending}>
          {pending ? 'Başlatılıyor…' : 'Oyunu başlat'}
        </button>
      </form>
    </main>
  );
}
