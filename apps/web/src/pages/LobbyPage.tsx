import type { TimerSettings } from '@son-yorum/engine';
import { useState } from 'react';
import { Link } from 'react-router';
import { useGame } from '../game/GameContext';

const PRESETS: { label: string; value: number | null }[] = [
  { label: 'Sınırsız', value: null },
  { label: '30 sn', value: 30_000 },
  { label: '60 sn', value: 60_000 },
  { label: '2 dk', value: 120_000 },
];

const TIMER_FIELDS: { key: keyof TimerSettings; label: string }[] = [
  { key: 'specialTurnMs', label: 'Özel kart sırası' },
  { key: 'selectionMs', label: 'Yorum seçimi' },
  { key: 'attackResponseMs', label: 'Saldırı yanıtı' },
  { key: 'discussionMs', label: 'Tartışma' },
];

export function LobbyPage() {
  const { room, notice, send, clearNotice } = useGame();
  const [timers, setTimers] = useState<TimerSettings | null>(null);
  if (room === null) return null;
  const settings = timers ?? room.settings.timers;
  const me = room.selfId;
  const isOwner = room.ownerId === me;
  const players = room.members.filter((m) => m.role === 'player');

  const saveTimers = (next: TimerSettings): void => {
    setTimers(next);
    clearNotice();
    void send('room:updateSettings', { timers: next });
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-purple-300">SON YORUM!</p>
          <h1 className="text-3xl font-bold tracking-wider">{room.code}</h1>
        </div>
        <button
          className="btn-ghost"
          type="button"
          onClick={() => {
            const link = `${window.location.origin}/join?code=${room.code}`;
            void navigator.clipboard.writeText(link);
          }}
        >
          Davet linkini kopyala
        </button>
      </header>

      {notice ? <p className="text-sm text-red-300">{notice}</p> : null}

      <section className="rounded-2xl border border-neutral-800 p-4">
        <h2 className="mb-3 font-semibold">Oyuncular ({players.length}/16)</h2>
        <ul className="flex flex-col gap-2">
          {room.members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {member.nickname}
                {member.id === room.ownerId ? ' · sahip' : ''}
                {member.id === me ? ' · sen' : ''}
                {member.role === 'pending' ? ' · onay bekliyor' : ''}
                {member.connected ? '' : ' · kopuk'}
              </span>
              {isOwner && member.role === 'pending' ? (
                <span className="flex gap-2">
                  <button
                    className="btn-primary px-3 py-1"
                    type="button"
                    onClick={() => void send('room:approve', { playerId: member.id })}
                  >
                    Onayla
                  </button>
                  <button
                    className="btn-ghost px-3 py-1"
                    type="button"
                    onClick={() => void send('room:reject', { playerId: member.id })}
                  >
                    Reddet
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {isOwner ? (
        <section className="rounded-2xl border border-neutral-800 p-4">
          <h2 className="mb-3 font-semibold">Süreler</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {TIMER_FIELDS.map((field) => (
              <label key={field.key} className="flex flex-col gap-1 text-sm">
                {field.label}
                <select
                  className="field"
                  value={String(settings[field.key])}
                  onChange={(e) => {
                    const raw = e.target.value;
                    saveTimers({ ...settings, [field.key]: raw === 'null' ? null : Number(raw) });
                  }}
                >
                  {PRESETS.map((preset) => (
                    <option key={preset.label} value={String(preset.value)}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {isOwner ? (
          <button className="btn-primary" type="button" onClick={() => void send('game:start', {})}>
            Oyunu başlat
          </button>
        ) : (
          <p className="text-sm text-neutral-400">Oda sahibi başlatınca oyun açılır.</p>
        )}
        <button className="btn-ghost" type="button" onClick={() => void send('room:leave', {})}>
          Ayrıl
        </button>
        <Link to="/" className="btn-ghost">
          Ana sayfa
        </Link>
      </div>
    </main>
  );
}
