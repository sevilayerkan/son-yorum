import type { EvaluationMode, TimerSettings } from '@son-yorum/engine';
import type { DeckLanguage } from '@son-yorum/shared';
import { useState } from 'react';
import { CapsOnlyField } from '../game/CapsOnlyField';
import { capsReady } from '../game/content';
import { DeckLanguageField } from '../game/DeckLanguageField';
import { StartingCommentsField } from '../game/StartingCommentsField';
import { timerLabel, TimerFields } from '../game/TimerFields';
import { useGame } from '../game/GameContext';
import { evaluationModeLabel } from '../game/voting';
import { RoomCode } from '../site/RoomCode';
import { SiteLayout } from '../site/SiteLayout';
import { t } from '../i18n';
import { LANGUAGE_NAMES } from '../i18n/LanguagePicker';

export function LobbyPage() {
  const { room, notice, send, clearNotice } = useGame();
  const [timers, setTimers] = useState<TimerSettings | null>(null);
  const [mode, setMode] = useState<EvaluationMode | null>(null);
  const [comments, setComments] = useState<number | null>(null);
  const [deckChoice, setDeckChoice] = useState<DeckLanguage | null>(null);
  const [capsChoice, setCapsChoice] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);
  if (room === null) return null;
  const settings = timers ?? room.settings.timers;
  const evaluationMode = mode ?? room.settings.evaluationMode;
  const startingComments = comments ?? room.settings.startingComments;
  const deckLanguage = deckChoice ?? room.settings.deckLanguage;
  const capsOnly = (capsChoice ?? room.settings.capsOnly) && capsReady[deckLanguage];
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

  const saveDeckLanguage = (next: DeckLanguage): void => {
    // The other deck may not have enough pictures, and then the match could not start.
    const caps = capsOnly && capsReady[next];
    setDeckChoice(next);
    setCapsChoice(caps);
    clearNotice();
    void send('room:updateSettings', {
      timers: settings,
      evaluationMode,
      deckLanguage: next,
      capsOnly: caps,
    });
  };

  const saveCapsOnly = (next: boolean): void => {
    setCapsChoice(next);
    clearNotice();
    void send('room:updateSettings', { timers: settings, evaluationMode, capsOnly: next });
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
          <h1 className="text-2xl font-bold">{t('Bekleme odası')}</h1>
          <button className="btn-ghost" type="button" onClick={() => void send('room:leave', {})}>
            {t('Ayrıl')}
          </button>
        </div>

        {notice ? <p className="text-sm text-warning">{notice}</p> : null}

        <section className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface p-5 text-center">
          <p className="text-[11px] font-extrabold tracking-[0.18em] text-accent">
            {t('ODA KODU')}
          </p>
          <RoomCode code={room.code} className="text-4xl font-bold tracking-widest" revealable />
          <button className="btn-quiet" type="button" onClick={copyLink}>
            {t('Davet linkini kopyala')}
          </button>
          {copied ? (
            <p className="text-sm text-muted" role="status">
              {t('Davet linki kopyalandı.')}
            </p>
          ) : null}
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-semibold">
              {t('Oyuncular')} · {players.length}/16
            </h2>
            <ul className="flex flex-col gap-2">
              {room.members.map((member) => (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 text-sm last:border-b-0"
                >
                  <span>
                    <span className="font-semibold">{member.nickname}</span>
                    <span className="text-muted">
                      {member.id === room.ownerId ? ` · ${t('Oda sahibi')}` : ''}
                      {member.id === me ? ` · ${t('Sen')}` : ''}
                      {member.bot ? ` · ${t('Bot')}` : ''}
                      {member.role === 'pending' ? ` · ${t('Onay bekliyor')}` : ''}
                      {member.connected ? ` · ${t('Bağlı')}` : ` · ${t('Kopuk')}`}
                    </span>
                  </span>
                  {isOwner && member.role === 'pending' ? (
                    <span className="flex gap-2">
                      <button
                        className="btn-primary px-3"
                        type="button"
                        onClick={() => void send('room:approve', { playerId: member.id })}
                      >
                        {t('Onayla')}
                      </button>
                      <button
                        className="btn-ghost px-3"
                        type="button"
                        onClick={() => void send('room:reject', { playerId: member.id })}
                      >
                        {t('Reddet')}
                      </button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-semibold">{t('Oyun ayarları')}</h2>
            {isOwner ? (
              <fieldset className="mb-3 flex flex-col gap-2 text-sm">
                <legend className="mb-1 font-semibold">{t('Kazanan seçimi')}</legend>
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
                    {t(
                      'Oylama için oyun başlarken en az 3 bağlı oyuncu gerekir. Eşitlikte oda sahibi seçer.',
                    )}
                  </p>
                ) : null}
              </fieldset>
            ) : (
              <p className="mb-3 text-sm text-muted">
                {t('Kazanan seçimi')}: {evaluationModeLabel(evaluationMode)}
              </p>
            )}
            {isOwner ? (
              <div className="mb-3 grid gap-3">
                <DeckLanguageField value={deckLanguage} onChange={saveDeckLanguage} />
                {capsReady[deckLanguage] ? (
                  <CapsOnlyField value={capsOnly} onChange={saveCapsOnly} />
                ) : null}
                <StartingCommentsField value={startingComments} onChange={saveComments} />
              </div>
            ) : (
              <p className="mb-3 text-sm text-muted">
                {t('Kartların dili')}: {LANGUAGE_NAMES[deckLanguage]}
                {capsOnly ? ` · ${t('Yalnız caps')}` : ''}
              </p>
            )}
            {isOwner ? (
              <details className="rounded-xl border border-border px-3">
                <summary className="cursor-pointer py-3 text-sm font-semibold">
                  {t('Süreler')}
                </summary>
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
                <li>
                  {t('Normal sıra')}: {timerLabel(settings.normalTurnMs, 'normalTurnMs')}
                </li>
                <li>
                  {t('Saldırı yanıtı')}: {timerLabel(settings.reactionMs)}
                </li>
                <li>
                  {t('Değerlendirme')}: {timerLabel(settings.evaluationMs)}
                </li>
                {evaluationMode === 'vote' ? (
                  <li>
                    {t('Oylama')}: {timerLabel(settings.voteMs ?? null)}
                  </li>
                ) : null}
              </ul>
            )}
            <p className="mt-3 text-sm text-muted">
              {t('Destede 17 çeşit özel kart vardır. Başlangıç eli')} {startingComments}{' '}
              {t('yorum ve 1 özel karttır.')}
            </p>
          </section>
        </div>

        {isOwner ? (
          <button className="btn-primary" type="button" onClick={() => void send('game:start', {})}>
            {t('Oyunu başlat')}
          </button>
        ) : (
          <p className="text-sm text-muted">{t('Oda sahibi başlatınca oyun açılır.')}</p>
        )}
      </main>
    </SiteLayout>
  );
}
