import { INITIAL_COMMENTS, type TimerSettings } from '@son-yorum/engine';
import type { BotDifficulty, BotSpeed } from '@son-yorum/shared';
import { useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router';
import { StartingCommentsField } from '../game/StartingCommentsField';
import { TimerFields } from '../game/TimerFields';
import { useGame } from '../game/GameContext';
import { FormFrame } from '../site/FormFrame';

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
  const [startingComments, setStartingComments] = useState(INITIAL_COMMENTS);
  const [pending, setPending] = useState(false);

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    clearNotice();
    setPending(true);
    void startSolo({ nickname, botCount, difficulty, speed, timers, startingComments }).then(
      (session) => {
        setPending(false);
        if (session) void navigate(`/room/${session.roomCode}`);
      },
    );
  };

  return (
    <FormFrame title="Tek oyunculu" lede="Botlara karşı oyna.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor="nickname">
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
        <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor="bot-count">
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
        <Segmented
          legend="Zorluk"
          name="difficulty"
          value={difficulty}
          options={DIFFICULTIES}
          onChange={setDifficulty}
        />
        <Segmented
          legend="Bot hızı"
          name="speed"
          value={speed}
          options={SPEEDS}
          onChange={setSpeed}
        />
        <StartingCommentsField value={startingComments} onChange={setStartingComments} />
        <details className="rounded-xl border border-border px-3">
          <summary className="cursor-pointer py-3 text-sm font-semibold">Süreler</summary>
          <div className="pb-3">
            <TimerFields value={timers} onChange={setTimers} />
          </div>
        </details>
        {notice ? <p className="text-sm text-warning">{notice}</p> : null}
        <button className="btn-primary" type="submit" disabled={pending}>
          {pending ? 'Başlatılıyor…' : 'Oyunu başlat'}
        </button>
      </form>
    </FormFrame>
  );
}

function Segmented<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm text-muted">{legend}</legend>
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1">
        {options.map((option) => {
          const selected = value === option.id;
          return (
            <label
              key={option.id}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${selected ? 'bg-accent text-table' : 'text-ink hover:bg-hover'}`}
            >
              <input
                className="sr-only"
                type="radio"
                name={name}
                checked={selected}
                onChange={() => {
                  onChange(option.id);
                }}
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
