import type { PlayerStatus, SelectionStatus, StatusEffectType } from '@son-yorum/engine';
import type { PulseKind } from './motion';

export interface SeatCard {
  id: string;
  nickname: string;
  handCount: number;
  status: PlayerStatus;
  rank: number | null;
  selectionStatus: SelectionStatus | null;
  lastCall: 'called' | 'notCalled' | null;
  self: boolean;
  owner: boolean;
  bot: boolean;
  turn: boolean;
  target: boolean;
  disconnected: boolean;
  effect: StatusEffectType | null;
  placement: 'finish' | 'cards' | null;
}

const EFFECT_LABEL: Record<StatusEffectType, string> = {
  blocked: 'Engelli',
  shadowBanned: 'Gölge ban',
  verified: 'Mavi tik',
};

function chips(seat: SeatCard, socketDown: boolean): string[] {
  const labels: string[] = [];
  if (seat.self) labels.push('Sen');
  if (seat.bot) labels.push('Bot');
  if (seat.owner) labels.push('Sahip');
  if (seat.turn) labels.push('Sıra');
  if (seat.target) labels.push('Hedef');
  if (seat.selectionStatus === 'locked') labels.push('Kilitli');
  if (seat.selectionStatus === 'passed') labels.push('Pas');
  if (seat.lastCall === 'called') labels.push('Son Yorum');
  if (seat.lastCall === 'notCalled') labels.push('Son Yorum yok');
  if (seat.disconnected || (seat.self && socketDown))
    labels.push(seat.disconnected ? 'Kopuk' : 'Bağlantı yok');
  if (seat.status === 'left') labels.push('Ayrıldı');
  if (seat.status === 'finished' && seat.rank !== null) {
    labels.push(
      seat.placement === 'cards' ? `${String(seat.rank)}. · kalan` : `${String(seat.rank)}.`,
    );
  }
  if (seat.effect) labels.push(EFFECT_LABEL[seat.effect]);
  return labels;
}

export function PlayerRail({
  seats,
  connected,
  pulse = null,
}: {
  seats: SeatCard[];
  connected: boolean;
  pulse?: { ids: readonly string[]; kind: PulseKind } | null;
}) {
  const ranked = seats
    .filter((seat) => seat.status === 'finished' && seat.rank !== null)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  return (
    <aside className="player-rail order-2 flex min-w-0 gap-2 overflow-x-auto overflow-y-hidden border-b border-white/10 bg-surface p-3 lg:order-none lg:min-h-0 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:border-r lg:border-b-0">
      <h2 className="sr-only">Oyuncular</h2>
      {seats.map((seat) => {
        const labels = chips(seat, !connected);
        return (
          <div
            key={seat.id}
            data-seat-id={seat.id}
            className={`flex min-w-44 shrink-0 items-center gap-2 rounded-xl bg-elevated p-2 lg:min-w-0 ${seat.turn ? 'ring-2 ring-accent' : ''} ${seat.target ? 'ring-2 ring-attack' : ''} ${pulse?.ids.includes(seat.id) ? `seat-pulse seat-${pulse.kind}` : ''}`}
          >
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-table text-sm font-semibold text-accent ${seat.turn ? 'ring-2 ring-accent' : ''}`}
              aria-hidden="true"
            >
              {seat.nickname.trim().slice(0, 1).toLocaleUpperCase('tr')}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink">{seat.nickname}</span>
              <span className="block text-xs text-muted">{seat.handCount} kart</span>
              {labels.length > 0 ? (
                <span className="mt-1 flex flex-wrap gap-1">
                  {labels.map((label) => (
                    <span
                      key={label}
                      className="rounded-full bg-table px-1.5 py-0.5 text-[10px] text-muted"
                    >
                      {label}
                    </span>
                  ))}
                </span>
              ) : null}
            </span>
          </div>
        );
      })}
      {ranked.length > 0 ? (
        <div className="min-w-40 shrink-0 lg:min-w-0">
          <h3 className="mb-1 text-xs font-semibold text-muted">Dereceler</h3>
          <ol className="flex flex-col gap-1 text-sm text-ink">
            {ranked.map((seat) => (
              <li key={seat.id}>
                {seat.rank}. {seat.nickname}
                {seat.placement === 'cards' ? ' · kalan kart' : ''}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </aside>
  );
}
