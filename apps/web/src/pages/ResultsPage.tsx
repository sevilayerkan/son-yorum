import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useGame } from '../game/GameContext';
import { consumeMatch } from '../game/table/dealWitness';
import { readPrefs } from '../game/table/prefs';
import { playCue } from '../game/table/sound';
import { SiteLayout } from '../site/SiteLayout';
import { FestiveBurst } from '../theme/SeasonalLayer';

export const SUPPORT_URL = 'https://buymeacoffee.com/notdepressedeveloper';

function browserStore(read: () => Storage): Storage | null {
  try {
    return read();
  } catch {
    return null;
  }
}

function storedPrefs(): { motionOn: boolean; soundOn: boolean; volume: number } {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return readPrefs(
    browserStore(() => localStorage),
    browserStore(() => sessionStorage),
    reduced,
  );
}

export function ResultsPage() {
  const { room, table, send } = useGame();
  const [prefs] = useState(storedPrefs);
  const [burst, setBurst] = useState(true);
  useEffect(() => {
    if (room === null) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      if (!alive || !consumeMatch(room.code) || !prefs.soundOn) return;
      playCue('match', prefs.volume, 'match');
    }, 50);
    const burstTimer = window.setTimeout(() => {
      setBurst(false);
    }, 1800);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.clearTimeout(burstTimer);
    };
  }, [prefs.soundOn, prefs.volume, room]);

  if (room === null || table === null) return null;
  const nameOf = (id: string): string =>
    table.players.find((player) => player.id === id)?.nickname ?? id;
  const isOwner = room.ownerId === room.selfId;
  const ordered = table.rankings.flatMap((id) => {
    const player = table.players.find((item) => item.id === id);
    return player === undefined ? [] : [player];
  });
  const eligible = ordered.filter((player) => player.status !== 'left');
  const winner = eligible[0] ?? ordered[0];
  const podium = eligible.length >= 3 ? [eligible[1], eligible[0], eligible[2]] : null;
  const unrankedLeft = table.players.filter(
    (player) => player.status === 'left' && !table.rankings.includes(player.id),
  );

  return (
    <SiteLayout>
      <FestiveBurst active={burst} />
      <main
        data-motion={prefs.motionOn ? 'on' : 'off'}
        className={`mx-auto flex w-full max-w-xl flex-col items-center gap-5 text-center ${prefs.motionOn ? 'results-enter' : ''}`}
      >
        <p className="text-[11px] font-extrabold tracking-[0.18em] text-accent">
          OYUN TAMAMLANDI · {room.code}
        </p>
        <h1 className="text-4xl font-bold">{winner ? nameOf(winner.id) : 'Sıralama'}</h1>
        {podium ? (
          <div className="flex w-full items-end justify-center gap-2">
            {podium.map((player, index) => {
              const place = index === 1 ? 1 : index === 0 ? 2 : 3;
              return (
                <div
                  key={player?.id ?? place}
                  className={`w-28 rounded-lg border-t-4 border-accent bg-surface px-2 py-3 ${place === 1 ? 'min-h-28' : place === 2 ? 'min-h-20' : 'min-h-16'}`}
                >
                  <p className="text-sm font-semibold">{place}.</p>
                  <p className="truncate text-sm">{player ? nameOf(player.id) : ''}</p>
                </div>
              );
            })}
          </div>
        ) : null}
        <section className="w-full rounded-2xl border border-border bg-surface p-4 text-left">
          <h2 className="mb-2 font-semibold">Final sıralaması</h2>
          <ol className="flex flex-col">
            {ordered.map((player) => {
              const bot = room.members.some((member) => member.id === player.id && member.bot);
              return (
                <li key={player.id} className="border-b border-border py-2 text-sm last:border-b-0">
                  {player.rank ?? '—'}. {nameOf(player.id)}
                  {player.id === room.selfId ? ' · sen' : ''}
                  {bot ? ' · bot' : ''}
                  {player.status === 'left' ? ' · ayrıldı' : ''}
                  {player.placement === 'cards' ? ` · ${String(player.handCount)} kart kaldı` : ''}
                </li>
              );
            })}
            {unrankedLeft.map((player) => (
              <li key={player.id} className="border-b border-border py-2 text-sm last:border-b-0">
                {nameOf(player.id)} · ayrıldı
              </li>
            ))}
          </ol>
        </section>
        <div className="flex flex-wrap justify-center gap-3">
          {isOwner ? (
            <button
              className="btn-primary"
              type="button"
              onClick={() => void send('game:rematch', {})}
            >
              Tekrar oyna
            </button>
          ) : (
            <p className="text-sm text-muted">Rövanşı oda sahibi başlatır.</p>
          )}
          <Link to="/" className="btn-ghost">
            Ana sayfa
          </Link>
        </div>
        <aside
          aria-labelledby="support-title"
          className="flex w-full flex-col items-center gap-3 rounded-2xl border border-border bg-surface p-4"
        >
          <h2 id="support-title" className="font-semibold">
            Oyunu beğendin mi?
          </h2>
          <p className="text-sm text-muted">
            Devamının gelmesi için Son Yorum!'u desteklemek ister misin?
          </p>
          <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost">
            <span aria-hidden="true">☕</span> Bir kahve ısmarla
            <span className="sr-only"> (yeni sekmede açılır)</span>
          </a>
        </aside>
      </main>
    </SiteLayout>
  );
}
