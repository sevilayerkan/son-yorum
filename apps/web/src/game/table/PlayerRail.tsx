import type { PlayerStatus, SelectionStatus, StatusEffectType } from '@son-yorum/engine';
import { useEffect, useRef } from 'react';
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
  effects?: readonly StatusEffectType[];
  placement: 'finish' | 'cards' | null;
}

const EFFECT_LABEL: Record<StatusEffectType, string> = {
  blocked: 'Engelli',
  shadowBanned: 'Gölge ban',
  verified: 'Mavi tik',
};

const EFFECT_MARK: Record<StatusEffectType, string> = {
  blocked: '⊘',
  shadowBanned: '◐',
  verified: '✓',
};

function chips(seat: SeatCard, socketDown: boolean): string[] {
  const labels: string[] = [];
  if (seat.self) labels.push('Sen');
  if (seat.bot) labels.push('Bot');
  if (seat.owner) labels.push('Sahip');
  if (seat.turn) labels.push('Sıra');
  if (seat.target) labels.push('Hedef');
  if (seat.selectionStatus === 'locked') labels.push('Gönderdi');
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
  for (const effect of seat.effects ?? (seat.effect === null ? [] : [seat.effect])) {
    labels.push(EFFECT_LABEL[effect]);
  }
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
  const railRef = useRef<HTMLElement>(null);
  const focusId =
    seats.find((seat) => seat.target)?.id ?? seats.find((seat) => seat.turn)?.id ?? null;

  useEffect(() => {
    const rail = railRef.current;
    if (rail === null || focusId === null) return;
    const seat = rail.querySelector(`[data-seat-id="${CSS.escape(focusId)}"]`);
    if (!(seat instanceof HTMLElement)) return;
    const left = seat.offsetLeft - (rail.clientWidth - seat.offsetWidth) / 2;
    rail.scrollTo({ left: Math.max(0, left) });
  }, [focusId]);

  return (
    <aside ref={railRef} className="player-rail" aria-label="Oyuncular">
      <h2 className="sr-only">Oyuncular</h2>
      {seats.map((seat) => {
        const labels = chips(seat, !connected);
        const effects = seat.effects ?? (seat.effect === null ? [] : [seat.effect]);
        const effectNames = new Set<string>(Object.values(EFFECT_LABEL));
        const statusLine = labels.filter((label) => !effectNames.has(label));
        return (
          <div
            key={seat.id}
            data-seat-id={seat.id}
            aria-label={`${seat.nickname}, ${String(seat.handCount)} kart. ${labels.join(', ')}`}
            className={`flex w-28 shrink-0 flex-col items-center gap-1 rounded-xl bg-surface px-2 py-2 text-center ${seat.target ? 'ring-2 ring-attack' : seat.turn ? 'ring-2 ring-accent' : 'border border-border'} ${pulse?.ids.includes(seat.id) ? `seat-pulse seat-${pulse.kind}` : ''}`}
          >
            <span
              className="grid h-8 w-8 place-items-center rounded-full bg-table text-sm font-semibold text-accent"
              aria-hidden="true"
            >
              {seat.nickname.trim().slice(0, 1).toLocaleUpperCase('tr')}
            </span>
            <span className="w-full truncate text-sm font-semibold text-ink">{seat.nickname}</span>
            <span className="text-xs text-muted">{seat.handCount} kart</span>
            {statusLine.length > 0 ? (
              <span className="w-full truncate text-[11px] text-muted">
                {statusLine.join(' · ')}
              </span>
            ) : (
              <span className="text-[11px] text-muted">Bekliyor</span>
            )}
            {effects.length > 0 || seat.disconnected ? (
              <span className="flex h-4 items-center gap-1 text-xs" aria-hidden="true">
                {effects.map((effect) => (
                  <span key={effect} title={EFFECT_LABEL[effect]}>
                    {EFFECT_MARK[effect]}
                  </span>
                ))}
                {seat.disconnected ? <span title="Kopuk">○</span> : null}
              </span>
            ) : null}
          </div>
        );
      })}
    </aside>
  );
}
