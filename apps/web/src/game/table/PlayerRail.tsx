import type { PlayerStatus, SelectionStatus, StatusEffectType } from '@son-yorum/engine';
import { useEffect, useRef } from 'react';
import type { PulseKind } from './motion';
import { t } from '../../i18n';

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

/** Compact facts for one seat. Effects stay as icons; these labels wrap. */
export function seatStatusLabels(seat: SeatCard, socketDown: boolean): string[] {
  const labels: string[] = [];
  if (seat.self) labels.push(t('Sen'));
  if (seat.owner) labels.push(t('Oda sahibi'));
  if (seat.bot) labels.push(t('Bot'));
  if (seat.turn) labels.push(seat.self ? t('Sıra sende') : t('Oynuyor'));
  if (seat.target) labels.push(t('Hedef'));
  if (seat.selectionStatus === 'locked') labels.push(t('Gönderdi'));
  if (seat.selectionStatus === 'passed') labels.push(t('Pas'));
  if (seat.lastCall === 'called') labels.push(t('Son Yorum'));
  if (seat.lastCall === 'notCalled') labels.push(t('Son Yorum yok'));
  if (seat.disconnected || (seat.self && socketDown)) labels.push(t('Bağlantı koptu'));
  if (seat.status === 'left') labels.push(t('Ayrıldı'));
  if (seat.status === 'finished') {
    if (seat.rank === null) labels.push(t('Bitirdi'));
    else if (seat.placement === 'cards')
      labels.push(t('Bitirdi · {0}. · kalan kart', String(seat.rank)));
    else labels.push(t('Bitirdi · {0}.', String(seat.rank)));
  }
  const waiting =
    !seat.turn &&
    seat.selectionStatus === null &&
    seat.lastCall === null &&
    seat.status !== 'finished' &&
    seat.status !== 'left' &&
    !seat.disconnected &&
    !(seat.self && socketDown) &&
    !seat.target;
  if (waiting) labels.push(t('Bekliyor'));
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
    <aside ref={railRef} className="player-rail" aria-label={t('Oyuncular')}>
      <h2 className="sr-only">{t('Oyuncular')}</h2>
      {seats.map((seat) => {
        const labels = seatStatusLabels(seat, !connected);
        const effects = seat.effects ?? (seat.effect === null ? [] : [seat.effect]);
        const spoken = [...labels, ...effects.map((effect) => t(EFFECT_LABEL[effect]))];
        return (
          <div
            key={seat.id}
            data-seat-id={seat.id}
            aria-label={`${seat.nickname}, ${t('{0} kart', seat.handCount)}. ${spoken.join(', ')}`}
            className={`flex w-28 shrink-0 flex-col items-center gap-0.5 rounded-xl bg-surface px-1.5 py-1 text-center ${seat.target ? 'ring-2 ring-attack' : seat.turn ? 'ring-2 ring-accent' : 'border border-border'} ${pulse?.ids.includes(seat.id) ? `seat-pulse seat-${pulse.kind}` : ''}`}
          >
            <span className="flex w-full items-center gap-1">
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-table text-xs font-semibold text-accent"
                aria-hidden="true"
              >
                {seat.nickname.trim().slice(0, 1).toLocaleUpperCase('tr')}
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span
                  className="block truncate text-xs font-semibold text-ink"
                  title={seat.nickname}
                >
                  {seat.nickname}
                </span>
                <span className="block text-[10px] leading-tight text-muted">
                  {t('{0} kart', seat.handCount)}
                </span>
              </span>
            </span>
            <span className="flex w-full flex-wrap justify-center gap-0.5">
              {labels.map((label) => (
                <span
                  key={label}
                  className="max-w-full rounded-full bg-table px-1 py-px text-[10px] leading-tight text-ink"
                >
                  {label}
                </span>
              ))}
            </span>
            {effects.length > 0 ? (
              <span className="flex h-4 items-center gap-1 text-xs" aria-hidden="true">
                {effects.map((effect) => (
                  <span key={effect} title={t(EFFECT_LABEL[effect])}>
                    {EFFECT_MARK[effect]}
                  </span>
                ))}
              </span>
            ) : null}
          </div>
        );
      })}
    </aside>
  );
}
