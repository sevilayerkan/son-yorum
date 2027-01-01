import type { SpecialEffectId, StatusEffectType } from '@son-yorum/engine';
import type { TargetFacts } from '../targetReason';
import { unavailableTargetReason } from '../targetReason';
import { t } from '../../i18n';

export interface TargetChoice {
  id: string;
  nickname: string;
  status: string;
  handCount: number;
  selectionStatus: string | null;
  disconnected: boolean;
}

export function TargetPicker({
  players,
  legalIds,
  statuses,
  effect,
  selfId,
  selectedId,
  onSelect,
}: {
  players: readonly TargetChoice[];
  legalIds: readonly string[];
  statuses: readonly { playerId: string; type: StatusEffectType }[];
  effect: SpecialEffectId | null;
  selfId: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const others = players.filter((player) => player.id !== selfId);
  if (others.length === 0)
    return <p className="text-sm text-muted">{t('Şu anda geçerli hedef yok.')}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {others.map((player) => {
        const legal = legalIds.includes(player.id);
        const facts: TargetFacts = {
          status: player.status,
          handCount: player.handCount,
          selectionStatus: player.selectionStatus,
          disconnected: player.disconnected,
          verified: statuses.some(
            (item) => item.playerId === player.id && item.type === 'verified',
          ),
          blocked: statuses.some((item) => item.playerId === player.id && item.type === 'blocked'),
          shadowBanned: statuses.some(
            (item) => item.playerId === player.id && item.type === 'shadowBanned',
          ),
        };
        const reason = legal ? null : unavailableTargetReason(facts, effect);
        return (
          <button
            key={player.id}
            className={
              legal && selectedId === player.id
                ? 'btn-play max-w-full text-left'
                : 'btn-quiet max-w-full text-left'
            }
            type="button"
            disabled={!legal}
            aria-pressed={legal ? selectedId === player.id : undefined}
            onClick={() => {
              if (legal) onSelect(player.id);
            }}
          >
            <span className="block font-semibold">{player.nickname}</span>
            {reason ? <span className="block text-xs font-normal text-muted">{reason}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
