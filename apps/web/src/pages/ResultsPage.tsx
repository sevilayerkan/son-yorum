import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useGame } from '../game/GameContext';
import { consumeMatch } from '../game/table/dealWitness';
import { readPrefs } from '../game/table/prefs';
import { playCue } from '../game/table/sound';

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
  useEffect(() => {
    if (room === null) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      if (!alive || !consumeMatch(room.code) || !prefs.soundOn) return;
      playCue('match', prefs.volume, 'match');
    }, 50);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [prefs.soundOn, prefs.volume, room]);

  if (room === null || table === null) return null;
  const nameOf = (id: string): string => table.players.find((p) => p.id === id)?.nickname ?? id;
  const isOwner = room.ownerId === room.selfId;

  return (
    <main
      data-motion={prefs.motionOn ? 'on' : 'off'}
      className={`mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-4 py-10 ${prefs.motionOn ? 'results-enter' : ''}`}
    >
      <p className="text-sm text-purple-300">SON YORUM! · {room.code}</p>
      <h1 className="text-3xl font-bold">Sıralama</h1>
      <ol className="flex flex-col gap-2">
        {table.rankings.map((id) => {
          const player = table.players.find((item) => item.id === id);
          const place = player?.rank ?? 0;
          const bot = room.members.some((member) => member.id === id && member.bot);
          return (
            <li key={id} className="rounded-xl border border-neutral-800 px-4 py-3">
              {place}. {nameOf(id)}
              {id === room.selfId ? ' · sen' : ''}
              {bot ? ' · bot' : ''}
              {player?.placement === 'cards' ? ` · ${String(player.handCount)} kart kaldı` : ''}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-3">
        {isOwner ? (
          <button
            className="btn-primary"
            type="button"
            onClick={() => void send('game:rematch', {})}
          >
            Rövanş
          </button>
        ) : (
          <p className="text-sm text-neutral-400">Rövanşı oda sahibi başlatır.</p>
        )}
        <Link to="/" className="btn-ghost">
          Ana sayfa
        </Link>
      </div>
    </main>
  );
}
