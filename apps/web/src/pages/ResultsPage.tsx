import { Link } from 'react-router';
import { useGame } from '../game/GameContext';

export function ResultsPage() {
  const { room, table, send } = useGame();
  if (room === null || table === null) return null;
  const nameOf = (id: string): string => table.players.find((p) => p.id === id)?.nickname ?? id;
  const isOwner = room.ownerId === room.selfId;

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-4 py-10">
      <p className="text-sm text-purple-300">SON YORUM! · {room.code}</p>
      <h1 className="text-3xl font-bold">Sıralama</h1>
      <ol className="flex flex-col gap-2">
        {table.rankings.map((id, index) => (
          <li key={id} className="rounded-xl border border-neutral-800 px-4 py-3">
            {index + 1}. {nameOf(id)}
            {id === room.selfId ? ' · sen' : ''}
          </li>
        ))}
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
