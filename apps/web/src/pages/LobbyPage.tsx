import type { EvaluationMode, TimerSettings } from '@son-yorum/engine';
import { useState } from 'react';
import { StartingCommentsField } from '../game/StartingCommentsField';
import { timerLabel, TimerFields } from '../game/TimerFields';
import { useGame } from '../game/GameContext';
import { evaluationModeLabel } from '../game/voting';
import { RoomCode } from '../site/RoomCode';
import { SiteLayout } from '../site/SiteLayout';

export function LobbyPage() {
  const { room, notice, send, clearNotice } = useGame();
  const [timers, setTimers] = useState<TimerSettings | null>(null);
  const [mode, setMode] = useState<EvaluationMode | null>(null);
  const [comments, setComments] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  if (room === null) return null;
  const settings = timers ?? room.settings.timers;
  const evaluationMode = mode ?? room.settings.evaluationMode;
  const startingComments = comments ?? room.settings.startingComments;
  const me = room.selfId;
  const isOwner = room.ownerId === me;
  const players = room.members.filter((member) => member.role === 'player');

  const saveTimers = (next: TimerSettings): void => {
    setTimers(next);
    clearNotice();
    void send('room:updateSettings', { timers: next, evaluationMode });
  };

  const saveMode = (next: EvaluationMode): void => {
    setMode(next);
    clearNotice();
    void send('room:updateSettings', { timers: settings, evaluationMode: next });
  };

  const saveComments = (next: number): void => {
    setComments(next);
    clearNotice();
    void send('room:updateSettings', { timers: settings, evaluationMode, startingComments: next });
  };

  const copyLink = (): void => {
    const link = `${window.location.origin}/join?code=${room.code}`;
    void navigator.clipboard.writeText(link).then(
      () => {
        setCopied(true);
      },
      () => {
        setCopied(false);
      },
    );
  };

  return (
    <SiteLayout>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Bekleme odası</h1>
          <button className="btn-ghost" type="button" onClick={() => void send('room:leave', {})}>
            Ayrıl
          </button>
        </div>

        {notice ? <p className="text-sm text-warning">{notice}</p> : null}

        <section className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface p-5 text-center">
          <p className="text-[11px] font-extrabold tracking-[0.18em] text-accent">ODA KODU</p>
          <RoomCode code={room.code} className="text-4xl font-bold tracking-widest" revealable />
          <button className="btn-quiet" type="button" onClick={copyLink}>
            Davet linkini kopyala
          </button>
          {copied ? (
            <p className="text-sm text-muted" role="status">
              Davet linki kopyalandı.
            </p>
          ) : null}
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-semibold">Oyuncular · {players.length}/16</h2>
            <ul className="flex flex-col gap-2">
              {room.members.map((member) => (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 text-sm last:border-b-0"
                >
                  <span>
                    <span className="font-semibold">{member.nickname}</span>
                    <span className="text-muted">
                      {member.id === room.ownerId ? ' · Oda sahibi' : ''}
                      {member.id === me ? ' · Sen' : ''}
                      {member.bot ? ' · Bot' : ''}
                      {member.role === 'pending' ? ' · Onay bekliyor' : ''}
                      {member.connected ? ' · Bağlı' : ' · Kopuk'}
                    </span>
                  </span>
                  {isOwner && member.role === 'pending' ? (
                    <span className="flex gap-2">
                      <button
                        className="btn-primary px-3"
                        type="button"
                        onClick={() => void send('room:approve', { playerId: member.id })}
                      >
                        Onayla
                      </button>
                      <button
                        className="btn-ghost px-3"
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

          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-semibold">Oyun ayarları</h2>
            {isOwner ? (
              <fieldset className="mb-3 flex flex-col gap-2 text-sm">
                <legend className="mb-1 font-semibold">Kazanan seçimi</legend>
                {(['host', 'vote'] as const).map((option) => (
                  <label key={option} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="evaluation-mode"
                      value={option}
                      checked={evaluationMode === option}
                      onChange={() => {
                        saveMode(option);
                      }}
                    />
                    {evaluationModeLabel(option)}
                  </label>
                ))}
                {evaluationMode === 'vote' ? (
                  <p className="text-muted">
                    Oylama için oyun başlarken en az 3 bağlı oyuncu gerekir. Eşitlikte oda sahibi
                    seçer.
                  </p>
                ) : null}
              </fieldset>
            ) : (
              <p className="mb-3 text-sm text-muted">
                Kazanan seçimi: {evaluationModeLabel(evaluationMode)}
              </p>
            )}
            {isOwner ? (
              <div className="mb-3">
                <StartingCommentsField value={startingComments} onChange={saveComments} />
              </div>
            ) : null}
            {isOwner ? (
              <details className="rounded-xl border border-border px-3">
                <summary className="cursor-pointer py-3 text-sm font-semibold">Süreler</summary>
                <div className="pb-3">
                  <TimerFields
                    value={settings}
                    onChange={saveTimers}
                    showVote={evaluationMode === 'vote'}
                  />
                </div>
              </details>
            ) : (
              <ul className="flex flex-col gap-2 text-sm text-muted">
                <li>Normal sıra: {timerLabel(settings.normalTurnMs, 'normalTurnMs')}</li>
                <li>Saldırı yanıtı: {timerLabel(settings.reactionMs)}</li>
                <li>Değerlendirme: {timerLabel(settings.evaluationMs)}</li>
                {evaluationMode === 'vote' ? (
                  <li>Oylama: {timerLabel(settings.voteMs ?? null)}</li>
                ) : null}
              </ul>
            )}
            <p className="mt-3 text-sm text-muted">
              Destede 17 çeşit özel kart vardır. Başlangıç eli {startingComments} yorum ve 1 özel
              karttır.
            </p>
          </section>
        </div>

        {isOwner ? (
          <button className="btn-primary" type="button" onClick={() => void send('game:start', {})}>
            Oyunu başlat
          </button>
        ) : (
          <p className="text-sm text-muted">Oda sahibi başlatınca oyun açılır.</p>
        )}
      </main>
    </SiteLayout>
  );
}
