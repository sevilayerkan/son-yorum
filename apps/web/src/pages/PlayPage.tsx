import type { GameEvent, HandCardView, SelectionStatus, SpecialEffectId } from '@son-yorum/engine';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cardHelpText, unavailableReason } from '../game/cardHelp';
import { interpretCardClick } from '../game/cardPlay';
import { freshHostEvents } from '../game/freshEvents';
import { useGame } from '../game/GameContext';
import { cardText } from '../game/content';
import { describeEvent, effectName, phaseName } from '../game/labels';
import { selectionDraftFromServer } from '../game/selectionDraft';
import { ActivityLog } from '../game/table/ActivityLog';
import { CARD_BLURB } from '../game/table/cardVisual';
import { DrawFlightOverlay } from '../game/table/DrawFlightOverlay';
import {
  boxFromRect,
  DRAW_FLIGHT_MS,
  drawnInstanceIds,
  isUsableBox,
  type FlightBox,
} from '../game/table/drawFlight';
import {
  CARD_FLIGHT_MS,
  commentFlightIds,
  lockedSubmitCount,
  newlyLockedPlayerIds,
  pileSizedBox,
  reservedHiddenIds,
  selectionStatusMap,
  visibleFanCards,
  specialDiscardAfterPlay,
  specialGoesToDiscard,
  uniqueHandDrop,
  type FlightFace,
  type PlayFlight,
} from '../game/table/playFlight';
import { cueLabel, feelCues, type FeelCue, type PublicSnap } from '../game/table/feel';
import { phaseNotice } from '../game/table/phaseNotice';
import { PlayerRail, type SeatCard } from '../game/table/PlayerRail';
import { Piles } from '../game/table/Piles';
import { CardFace, PlayingCard } from '../game/table/PlayingCard';
import { playCue, unlockSound } from '../game/table/sound';
import { TweetPost } from '../game/table/TweetPost';
import { RulesContent } from '../site/RulesContent';
import { CARD_DETAILS } from '../site/cardDetails';

function elementBox(el: HTMLElement | null): FlightBox | null {
  if (el === null) return null;
  const box = boxFromRect(el.getBoundingClientRect());
  return isUsableBox(box) ? box : null;
}

function seatFlightBox(playerId: string): FlightBox | null {
  const el = document.querySelector(`[data-seat-id="${CSS.escape(playerId)}"]`);
  if (!(el instanceof HTMLElement)) return null;
  const box = elementBox(el);
  return box === null ? null : pileSizedBox(box);
}

function createPlayFlight(partial: Omit<PlayFlight, 'id' | 'active'>): PlayFlight {
  return { ...partial, id: crypto.randomUUID(), active: false };
}

export function PlayPage() {
  const { room, table, hand, events, notice, connected, send, clearNotice } = useGame();
  const [now, setNow] = useState(() => Date.now());
  const [redirectId, setRedirectId] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [cardHelp, setCardHelp] = useState<string | null>(null);
  const handKey = hand?.hand.map((card) => card.instanceId).join(' ') ?? '';
  const [helpHand, setHelpHand] = useState(handKey);
  if (helpHand !== handKey) {
    setHelpHand(handKey);
    setCardHelp(null);
  }
  const rulesRef = useRef<HTMLDialogElement>(null);
  const [comments, setComments] = useState<string[]>([]);
  const [keyboardText, setKeyboardText] = useState('');
  const [useKeyboard, setUseKeyboard] = useState(false);
  const [floodId, setFloodId] = useState<string | null>(null);
  const [pinId, setPinId] = useState<string | null>(null);
  const [choiceTarget, setChoiceTarget] = useState<string | null>(null);
  const [choiceCards, setChoiceCards] = useState<string[]>([]);
  const [motionOn, setMotionOn] = useState(() => {
    const stored = sessionStorage.getItem('son-yorum:motion');
    if (stored === 'on') return true;
    if (stored === 'off') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [soundOn, setSoundOn] = useState(() => sessionStorage.getItem('son-yorum:sound') === 'on');
  const [volume, setVolume] = useState(0.5);
  const [toast, setToast] = useState<string | null>(null);
  const [liveCue, setLiveCue] = useState<FeelCue | null>(null);
  const snapRef = useRef<PublicSnap | null>(null);
  const seenEvents = useRef<GameEvent[] | null>(null);
  const draftRound = useRef<number | null>(null);
  const serverSelectionKey = useRef<string | null>(null);
  const drawOriginIds = useRef<string[] | null>(null);
  const flownNonce = useRef(0);
  const drawPileRef = useRef<HTMLDivElement>(null);
  const discardPileRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<HTMLDivElement>(null);
  const cardElById = useRef(new Map<string, HTMLButtonElement>());
  const pendingSpecialRef = useRef<{
    from: FlightBox | null;
    face: FlightFace | null;
    toDiscard: boolean;
  } | null>(null);
  const pendingCommentsRef = useRef<
    { instanceId: string; from: FlightBox | null; face: FlightFace | null }[]
  >([]);
  const skipRemoteSpecialRef = useRef(false);
  const skipRemoteCommentRef = useRef(false);
  const publicPlayRef = useRef<{
    version: number;
    round: number;
    phase: PublicSnap['phase'];
    statuses: Map<string, SelectionStatus | null>;
    handCounts: { id: string; handCount: number }[];
    lastEffect: SpecialEffectId | null;
    discardCount: number;
  } | null>(null);
  const playTimeouts = useRef(new Map<string, number>());
  const playConnectedRef = useRef(true);
  const [drawNonce, setDrawNonce] = useState(0);
  const [arrivingIds, setArrivingIds] = useState<string[]>([]);
  const [flyer, setFlyer] = useState<{ from: FlightBox; to: FlightBox } | null>(null);
  const [flyerOn, setFlyerOn] = useState(false);
  const [playFlights, setPlayFlights] = useState<PlayFlight[]>([]);

  const selectionKey = JSON.stringify(hand?.selection ?? null);

  const announce = (cue: FeelCue): void => {
    setLiveCue(cue);
    setToast(cueLabel(cue));
    if (soundOn) playCue(cue, volume);
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (table === null) return;
    const next: PublicSnap = {
      version: table.version,
      phase: table.phase,
      tweetContentId: table.tweetContentId,
      direction: table.direction,
      attackTotal: table.pendingAttack?.total ?? null,
      winnerId: table.lastRoundResult?.winnerId ?? null,
      lastEffect: table.lastEffect,
    };
    const cues = feelCues(snapRef.current, next);
    snapRef.current = next;
    const cue = cues.at(-1);
    if (!cue) return;
    if (motionOn) setLiveCue(cue);
    setToast(cueLabel(cue));
    if (soundOn) playCue(cue, volume);
  }, [table, motionOn, soundOn, volume]);

  useEffect(() => {
    const prior = seenEvents.current;
    seenEvents.current = events;
    if (prior === null) return;
    const fresh = freshHostEvents(prior, events);
    if (fresh.some((event) => event.type === 'attackShielded')) {
      setToast('Linç Savar zinciri iptal etti.');
      if (soundOn) playCue('direction', volume);
    } else if (fresh.some((event) => event.type === 'handsSwapped')) {
      setToast('Eller değişti.');
    }
  }, [events, soundOn, volume]);

  useEffect(() => {
    if (toast === null) return;
    const timer = window.setTimeout(() => {
      setToast(null);
      setLiveCue(null);
    }, 2400);
    return () => {
      window.clearTimeout(timer);
    };
  }, [toast]);

  /* eslint-disable react-hooks/set-state-in-effect -- Hide the arriving card and start the FLIP overlay before paint. */
  useLayoutEffect(() => {
    if (!motionOn) {
      setArrivingIds((current) => (current.length === 0 ? current : []));
      setFlyer(null);
      setFlyerOn(false);
      return;
    }
    if (drawNonce === 0 || hand === null || flownNonce.current === drawNonce) return;
    const nextIds = hand.hand.map((card) => card.instanceId);
    const flyIds = drawnInstanceIds(drawOriginIds.current, nextIds);
    if (flyIds.length === 0) return;
    const pile = drawPileRef.current;
    const targetId = flyIds.at(-1);
    const target = targetId === undefined ? undefined : cardElById.current.get(targetId);
    if (pile === null || target === undefined) return;
    const from = boxFromRect(pile.getBoundingClientRect());
    const to = boxFromRect(target.getBoundingClientRect());
    if (!isUsableBox(from) || !isUsableBox(to)) return;
    flownNonce.current = drawNonce;
    drawOriginIds.current = nextIds;
    setArrivingIds(flyIds);
    setFlyer({ from, to });
    setFlyerOn(false);
  }, [drawNonce, hand, motionOn]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (flyer === null) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (!cancelled) setFlyerOn(true);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [flyer]);

  useEffect(() => {
    if (!flyerOn) return;
    const timer = window.setTimeout(() => {
      setFlyer(null);
      setFlyerOn(false);
      setArrivingIds([]);
    }, DRAW_FLIGHT_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [flyerOn]);

  /* eslint-disable react-hooks/set-state-in-effect -- Play flights follow confirmed snapshots and must start before paint. */
  useEffect(() => {
    if (motionOn && connected) return;
    setPlayFlights([]);
    for (const timer of playTimeouts.current.values()) window.clearTimeout(timer);
    playTimeouts.current.clear();
  }, [connected, motionOn]);

  useEffect(() => {
    const timeouts = playTimeouts.current;
    return () => {
      for (const timer of timeouts.values()) window.clearTimeout(timer);
      timeouts.clear();
    };
  }, []);

  useEffect(() => {
    const inactive = playFlights.filter((flight) => !flight.active);
    if (inactive.length === 0) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      setPlayFlights((current) =>
        current.map((flight) => (flight.active ? flight : { ...flight, active: true })),
      );
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [playFlights]);

  useEffect(() => {
    for (const flight of playFlights) {
      if (!flight.active || playTimeouts.current.has(flight.id)) continue;
      playTimeouts.current.set(
        flight.id,
        window.setTimeout(() => {
          playTimeouts.current.delete(flight.id);
          setPlayFlights((current) => {
            const done = current.find((item) => item.id === flight.id);
            if (done === undefined) return current;
            if (done.continueToDiscard) {
              const discard = elementBox(discardPileRef.current);
              if (discard === null) return current.filter((item) => item.id !== flight.id);
              return current.map((item) =>
                item.id === flight.id
                  ? {
                      ...item,
                      from: item.to,
                      to: pileSizedBox(discard),
                      active: false,
                      continueToDiscard: false,
                      flipToBack: false,
                    }
                  : item,
              );
            }
            return current.filter((item) => item.id !== flight.id);
          });
        }, CARD_FLIGHT_MS),
      );
    }
  }, [playFlights]);

  useLayoutEffect(() => {
    if (table === null) return;
    const statuses = selectionStatusMap(table.players);
    const handCounts = table.players.map((player) => ({
      id: player.id,
      handCount: player.handCount,
    }));
    const prev = publicPlayRef.current;
    publicPlayRef.current = {
      version: table.version,
      round: table.round,
      phase: table.phase,
      statuses,
      handCounts,
      lastEffect: table.lastEffect,
      discardCount: table.discardPileCount,
    };
    const resumed = !playConnectedRef.current && connected;
    playConnectedRef.current = connected;
    if (prev === null || resumed || !connected) return;
    if (prev.round !== table.round) {
      setPlayFlights([]);
    } else if (
      prev.phase !== table.phase &&
      table.phase !== 'TURN' &&
      table.phase !== 'EVALUATION'
    ) {
      setPlayFlights((current) => current.filter((flight) => flight.kind === 'special'));
    }
    const skipSelfComment = skipRemoteCommentRef.current;
    const skipSpecial = skipRemoteSpecialRef.current;
    skipRemoteCommentRef.current = false;
    skipRemoteSpecialRef.current = false;
    if (!motionOn || table.version <= prev.version) return;
    const extra: PlayFlight[] = [];
    const selfId = room?.selfId;
    for (const playerId of newlyLockedPlayerIds(prev.statuses, statuses)) {
      if (playerId === selfId && skipSelfComment) continue;
      const from = seatFlightBox(playerId);
      const to = elementBox(submitRef.current);
      if (from === null || to === null) continue;
      extra.push(
        createPlayFlight({
          kind: 'comment',
          from,
          to: pileSizedBox(to),
          face: null,
          flipToBack: false,
          continueToDiscard: false,
        }),
      );
    }
    if (!skipSpecial && table.lastEffect !== null && table.lastEffect !== prev.lastEffect) {
      const actorId = uniqueHandDrop(prev.handCounts, handCounts);
      const from = actorId === null ? null : seatFlightBox(actorId);
      const to = elementBox(submitRef.current);
      if (from !== null && to !== null) {
        extra.push(
          createPlayFlight({
            kind: 'special',
            from,
            to: pileSizedBox(to),
            face: {
              kind: 'special',
              effectId: table.lastEffect,
              title: effectName(table.lastEffect),
              body: CARD_BLURB[table.lastEffect],
            },
            flipToBack: false,
            continueToDiscard: specialGoesToDiscard(table.discardPileCount > prev.discardCount),
          }),
        );
      }
    }
    if (extra.length > 0) setPlayFlights((current) => [...current, ...extra]);
  }, [connected, motionOn, room?.selfId, table]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- Socket snapshots can invalidate an unsent local draft. */
  useEffect(() => {
    if (table === null || hand === null) return;
    const ids = new Set(hand.hand.map((card) => card.instanceId));
    const roundChanged = draftRound.current !== table.round;
    const authoritativeChanged = serverSelectionKey.current !== selectionKey;
    draftRound.current = table.round;
    serverSelectionKey.current = selectionKey;

    if (roundChanged || authoritativeChanged) {
      const next = selectionDraftFromServer(hand.selection, ids);
      setComments(next.comments);
      setKeyboardText(next.keyboardText);
      setUseKeyboard(next.useKeyboard);
      setFloodId(next.floodId);
      setPinId(next.pinId);
    } else {
      setComments((current) => {
        const next = current.filter((id) => ids.has(id));
        return next.length === current.length ? current : next;
      });
      const hasKeyboard = hand.hand.some((card) => card.effectId === 'keyboard');
      if (!hasKeyboard) {
        setUseKeyboard(false);
        setKeyboardText('');
      }
      setFloodId((current) => (current !== null && ids.has(current) ? current : null));
      setPinId((current) => (current !== null && ids.has(current) ? current : null));
    }

    if (table.openChoice?.playerId === room?.selfId) {
      setChoiceCards((current) => current.filter((id) => ids.has(id)));
    } else {
      setChoiceCards([]);
      setChoiceTarget(null);
    }
    setRedirectId((current) => (current !== null && ids.has(current) ? current : null));
    if (!hand.allowedActions.includes('reportLast')) setReporting(false);
    if (roundChanged) setHint(null);
  }, [hand, room?.selfId, selectionKey, table]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (room === null || table === null || hand === null) {
    const waiting = room?.members.find((member) => member.id === room.selfId);
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 bg-table px-6 text-ink">
        <p>
          {waiting?.role === 'pending'
            ? 'Onay bekliyorsun. Oda sahibi onaylarsa sonraki turda elin dağıtılır.'
            : table !== null && hand === null
              ? 'Sonraki turda katılırsın. Bu turda elin yok.'
              : 'Masa hazırlanıyor…'}
        </p>
        {room && table ? (
          <p className="text-sm text-muted">
            {room.code} · Tur {table.round} · {phaseName(table.phase)}
          </p>
        ) : null}
        {room ? (
          <button
            className="btn-quiet w-fit"
            type="button"
            onClick={() => {
              void send('room:leave', {});
            }}
          >
            Ayrıl
          </button>
        ) : null}
      </main>
    );
  }

  const nameOf = (id: string): string =>
    table.players.find((player) => player.id === id)?.nickname ?? 'Oyuncu';
  const allowed = new Set(hand.allowedActions);
  const me = room.selfId;
  const hiddenReserved = reservedHiddenIds(
    table.players.find((player) => player.id === me)?.selectionStatus === 'locked',
    hand.selection,
  );
  const fanCards = visibleFanCards(hand.hand, hiddenReserved);
  const isOwner = room.ownerId === me;
  const secondsLeft =
    table.deadlineAt === null ? null : Math.max(0, Math.ceil((table.deadlineAt - now) / 1000));

  const resolvedEffect = (card: HandCardView): SpecialEffectId | null => {
    if (card.effectId === undefined) return null;
    if (card.effectId === 'retweet') {
      if (table.pendingAttack) return table.pendingAttack.latestAttack;
      return table.retweetMemory;
    }
    return card.effectId;
  };

  const snapshotSpecial = (instanceId: string, toDiscard: boolean): void => {
    const card = hand.hand.find((item) => item.instanceId === instanceId);
    const el = cardElById.current.get(instanceId);
    const effectId = card?.kind === 'special' ? card.effectId : undefined;
    skipRemoteSpecialRef.current = true;
    pendingSpecialRef.current = {
      from: elementBox(el ?? null),
      face:
        card === undefined || card.kind !== 'special' || effectId === undefined
          ? null
          : {
              kind: 'special',
              effectId,
              title: effectName(effectId),
              body: CARD_BLURB[effectId],
            },
      toDiscard,
    };
  };

  const launchSpecialFlight = (ok: boolean): void => {
    const pending = pendingSpecialRef.current;
    pendingSpecialRef.current = null;
    if (!ok) skipRemoteSpecialRef.current = false;
    if (!ok || !motionOn || pending === null || pending.from === null) return;
    const to = elementBox(submitRef.current);
    if (to === null) return;
    const from = pending.from;
    setPlayFlights((current) => [
      ...current,
      createPlayFlight({
        kind: 'special',
        from,
        to: pileSizedBox(to),
        face: pending.face,
        flipToBack: false,
        continueToDiscard: pending.toDiscard,
      }),
    ]);
  };

  const snapshotComments = (instanceIds: string[]): void => {
    const ids = [...instanceIds];
    if (useKeyboard) {
      const keyboard = hand.hand.find((card) => card.effectId === 'keyboard');
      if (keyboard !== undefined) ids.push(keyboard.instanceId);
    }
    skipRemoteCommentRef.current = true;
    pendingCommentsRef.current = ids.map((instanceId) => {
      const card = hand.hand.find((item) => item.instanceId === instanceId);
      const el = cardElById.current.get(instanceId);
      let face: FlightFace | null = null;
      if (card !== undefined && card.kind === 'comment') {
        face = { kind: 'comment', title: cardText(card.contentId), body: '' };
      } else if (card !== undefined && card.kind === 'special') {
        face = {
          kind: 'special',
          ...(card.effectId === undefined ? {} : { effectId: card.effectId }),
          title: effectName(card.effectId ?? 'retweet'),
          body: card.effectId === undefined ? '' : CARD_BLURB[card.effectId],
        };
      }
      return { instanceId, from: elementBox(el ?? null), face };
    });
  };

  const launchCommentFlight = (ok: boolean): void => {
    const pending = pendingCommentsRef.current;
    pendingCommentsRef.current = [];
    if (!ok) skipRemoteCommentRef.current = false;
    if (!ok || !motionOn) return;
    const to = elementBox(submitRef.current);
    if (to === null) return;
    const origin = pending.map((item) => item.instanceId);
    const submitted = commentFlightIds(origin, origin);
    const landing = pileSizedBox(to);
    setPlayFlights((current) => [
      ...current,
      ...pending.flatMap((item) =>
        item.from === null || !submitted.includes(item.instanceId)
          ? []
          : [
              createPlayFlight({
                kind: 'comment',
                from: item.from,
                to: landing,
                face: item.face,
                flipToBack: item.face !== null,
                continueToDiscard: false,
              }),
            ],
      ),
    ]);
  };

  const commitSelection = (instanceIds: string[]): void => {
    if (useKeyboard) {
      const keyboardCard = hand.hand.find((card) => card.effectId === 'keyboard');
      if (keyboardCard === undefined) return;
      snapshotComments([]);
      void send('game:submitKeyboard', {
        instanceId: keyboardCard.instanceId,
        text: keyboardText,
      }).then(launchCommentFlight);
      return;
    }
    const payload: { instanceIds: string[]; floodId?: string; pinId?: string } = { instanceIds };
    if (floodId) payload.floodId = floodId;
    if (pinId) payload.pinId = pinId;
    snapshotComments(instanceIds);
    void send('game:playComment', payload).then(launchCommentFlight);
  };

  const toggleComment = (id: string): void => {
    setUseKeyboard(false);
    const max = floodId ? 2 : 1;
    setComments((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= max) return [...current.slice(1), id];
      return [...current, id];
    });
  };

  const targetIds = new Set<string>();
  if (
    table.openChoice?.playerId === me &&
    (table.openChoice.kind === 'target' || table.openChoice.kind === 'unfollow') &&
    choiceTarget !== null
  ) {
    targetIds.add(choiceTarget);
  } else if (redirectId !== null) {
    for (const id of table.legalTargetIds) targetIds.add(id);
  }

  const seats: SeatCard[] = table.players.map((player) => ({
    id: player.id,
    nickname: player.nickname,
    handCount: player.handCount,
    status: player.status,
    rank: player.rank,
    selectionStatus: player.selectionStatus,
    lastCall: player.lastCall,
    self: player.id === me,
    owner: player.id === table.ownerId,
    turn: table.currentPlayerId === player.id,
    target: targetIds.has(player.id),
    disconnected: table.disconnectedPlayerIds.includes(player.id),
    effect: table.statuses.find((item) => item.playerId === player.id)?.type ?? null,
  }));
  const guide = phaseNotice(table.phase);

  return (
    <div
      data-motion={motionOn ? 'on' : 'off'}
      className={`flex min-h-screen flex-col bg-table text-ink lg:grid lg:h-screen lg:overflow-hidden lg:grid-rows-[minmax(0,1fr)_minmax(0,auto)] ${isOwner ? 'lg:grid-cols-[16rem_minmax(0,1fr)_18rem]' : 'lg:grid-cols-[16rem_minmax(0,1fr)]'}`}
    >
      {toast ? (
        <p
          className="pointer-events-none fixed top-4 left-1/2 z-40 -translate-x-1/2 rounded-full bg-elevated px-4 py-2 text-sm text-ink shadow"
          role="status"
        >
          {toast}
        </p>
      ) : null}
      <PlayerRail seats={seats} connected={connected} />

      <main className="order-1 flex min-h-0 min-w-0 flex-col gap-3 p-4 lg:order-none lg:overflow-y-auto">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-sm text-accent">
              <span>{room.code}</span>
              <span>Tur {table.round}</span>
              <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-table">
                {phaseName(table.phase)}
              </span>
              <span>yön {table.direction === 1 ? 'düz' : 'ters'}</span>
            </p>
            <p className="text-sm text-muted">
              {secondsLeft === null ? 'Süre yok' : `${String(secondsLeft)} sn`}
              {room.paused ? ' · oda duraklatıldı' : ''}
              {connected ? '' : ' · bağlantı yok'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              className="btn-quiet"
              type="button"
              aria-pressed={motionOn}
              onClick={() => {
                const next = !motionOn;
                setMotionOn(next);
                sessionStorage.setItem('son-yorum:motion', next ? 'on' : 'off');
              }}
            >
              Animasyon
            </button>
            <button
              className="btn-quiet"
              type="button"
              aria-pressed={soundOn}
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                sessionStorage.setItem('son-yorum:sound', next ? 'on' : 'off');
                if (next) unlockSound();
              }}
            >
              Ses
            </button>
            {soundOn ? (
              <input
                className="w-20"
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={volume}
                aria-label="Ses düzeyi"
                onChange={(event) => {
                  setVolume(Number(event.target.value));
                }}
              />
            ) : null}
            <button
              className="btn-quiet"
              type="button"
              onClick={() => {
                rulesRef.current?.showModal();
              }}
            >
              Kurallar
            </button>
            <button
              className="btn-quiet"
              type="button"
              onClick={() => {
                void send('room:leave', {});
              }}
            >
              Ayrıl
            </button>
          </div>
        </header>
        {guide ? (
          <p
            className="mx-auto w-fit max-w-full rounded-full bg-elevated px-3 py-1 text-center text-sm text-ink"
            role="status"
          >
            {guide.body}
          </p>
        ) : null}

        {room.ownerId === me
          ? room.members
              .filter((member) => member.role === 'pending')
              .map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface p-3 text-sm"
                >
                  <p>{member.nickname} sonraki tur için onay bekliyor.</p>
                  <span className="flex gap-2">
                    <button
                      className="btn-play px-3 py-1"
                      type="button"
                      onClick={() => {
                        void send('room:approve', { playerId: member.id });
                      }}
                    >
                      Onayla
                    </button>
                    <button
                      className="btn-quiet px-3 py-1"
                      type="button"
                      onClick={() => {
                        void send('room:reject', { playerId: member.id });
                      }}
                    >
                      Reddet
                    </button>
                  </span>
                </div>
              ))
          : null}

        <div className={motionOn && liveCue === 'tweet' ? 'tweet-swap' : ''}>
          <TweetPost
            text={table.tweetContentId ? cardText(table.tweetContentId) : 'Tweet yok'}
            round={table.round}
          />
        </div>
        <div className={motionOn && (liveCue === 'play' || liveCue === 'deal') ? 'pile-face' : ''}>
          <Piles
            drawCount={table.drawPileCount}
            discardCount={table.discardPileCount}
            lastEffect={table.lastEffect}
            drawPileRef={drawPileRef}
            discardPileRef={discardPileRef}
            submitRef={submitRef}
            submitCount={lockedSubmitCount(table.players)}
          />
        </div>

        {table.pendingAttack ? (
          <p
            className={`rounded-xl border border-attack bg-elevated p-3 text-center text-sm ${motionOn && liveCue === 'attack' ? 'pile-face' : ''}`}
          >
            Saldırı: {nameOf(table.pendingAttack.initiatorId)} →{' '}
            {nameOf(table.pendingAttack.targetId)} (+
            {table.pendingAttack.total})
          </p>
        ) : null}

        {table.noteTargetId ? (
          <p className="rounded-xl bg-surface p-3 text-sm">
            {nameOf(table.noteTargetId)} yeni bir yorum seçecek.
          </p>
        ) : null}

        {table.revealedEntries.length > 0 ? (
          <div
            className={`grid gap-3 sm:grid-cols-2 ${motionOn && liveCue === 'reveal' ? 'reveal-in' : ''}`}
          >
            {table.revealedEntries.map((entry) => (
              <article key={entry.playerId} className="rounded-xl bg-surface p-3">
                <p className="mb-2 text-sm font-semibold">{nameOf(entry.playerId)}</p>
                <div className="flex flex-wrap gap-2">
                  {entry.keyboardText ? (
                    <div className="h-44 w-36">
                      <CardFace
                        kind="special"
                        effectId="keyboard"
                        title="Klavye delikanlısı"
                        body={entry.keyboardText}
                      />
                    </div>
                  ) : null}
                  {entry.cards.map((card) => (
                    <div key={card.instanceId} className="h-44 w-36">
                      <CardFace kind="comment" title={cardText(card.contentId)} body="" />
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">
                  {entry.flood ? 'Flood · ' : ''}
                  {entry.pinned ? 'Sabitlendi' : ''}
                </p>
                {allowed.has('chooseWinner')
                  ? entry.cards.map((card) => (
                      <button
                        key={card.instanceId}
                        className="btn-play mt-2 px-3 py-1"
                        type="button"
                        onClick={() => {
                          void send('game:chooseWinner', { commentInstanceId: card.instanceId });
                        }}
                      >
                        Bu yorum kazansın
                      </button>
                    ))
                  : null}
                {allowed.has('chooseWinner') && entry.keyboardId ? (
                  <button
                    className="btn-play mt-2 px-3 py-1"
                    type="button"
                    onClick={() => {
                      void send('game:chooseWinner', { commentInstanceId: entry.keyboardId ?? '' });
                    }}
                  >
                    Bu yazı kazansın
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        ) : null}

        {table.lastRoundResult ? (
          <p
            className={`text-center text-sm text-ink ${motionOn && liveCue === 'winner' ? 'pile-face' : ''}`}
          >
            Son tur:{' '}
            {table.lastRoundResult.winnerId
              ? `${nameOf(table.lastRoundResult.winnerId)} kazandı`
              : 'kazanan yok'}
          </p>
        ) : null}
      </main>

      {isOwner ? <ActivityLog lines={events.map((event) => describeEvent(event, nameOf))} /> : null}

      <section
        className={`order-4 min-h-0 min-w-0 overflow-x-hidden overflow-y-auto border-t border-white/10 bg-surface p-3 ${isOwner ? 'lg:col-span-3' : 'lg:col-span-2'}`}
      >
        {notice ? (
          <p
            className="mb-2 rounded-xl border border-attack px-3 py-2 text-sm text-ink"
            role="alert"
          >
            {notice}
          </p>
        ) : null}
        {hint ? (
          <p className="mb-2 text-sm text-accent" role="status">
            {hint}
          </p>
        ) : null}
        {cardHelp ? (
          <p id="card-help" className="mb-2 text-sm text-ink" role="tooltip">
            {cardHelp}
          </p>
        ) : null}
        {useKeyboard ||
        (table.openChoice?.playerId === me && table.openChoice.kind === 'keyboard') ? (
          <label className="mx-auto mb-3 flex w-full max-w-lg flex-col gap-1 text-center text-sm">
            Klavye delikanlısı
            <textarea
              className="field min-h-20"
              maxLength={280}
              value={keyboardText}
              onChange={(e) => {
                setKeyboardText(e.target.value);
              }}
              onBlur={() => {
                if (table.openChoice?.kind !== 'keyboard' || table.openChoice.playerId !== me)
                  return;
                void send('game:saveKeyboard', { text: keyboardText });
              }}
            />
            {table.openChoice?.kind === 'keyboard' && table.openChoice.playerId === me ? (
              <button
                className="btn-play"
                type="button"
                onClick={() => {
                  const instanceId =
                    hand.selection?.keyboard?.instanceId ??
                    hand.hand.find(
                      (card) => card.effectId === 'keyboard' || card.effectId === 'retweet',
                    )?.instanceId;
                  if (instanceId === undefined) return;
                  snapshotComments([]);
                  void send('game:submitKeyboard', { instanceId, text: keyboardText }).then(
                    launchCommentFlight,
                  );
                }}
              >
                Yorumu gönder
              </button>
            ) : null}
          </label>
        ) : null}
        {table.openChoice?.playerId === me ? (
          <div className="mb-3 rounded-xl bg-elevated p-3 text-sm">
            <p className="mb-2 font-semibold">{effectName(table.openChoice.effect)}</p>
            <p className="mb-2 text-muted">
              {table.openChoice.kind === 'edit'
                ? 'Değiştireceğin kartlara bas. Hiç seçmeden de onaylayabilirsin.'
                : table.openChoice.kind === 'flood'
                  ? 'İki yorum seç.'
                  : table.openChoice.kind === 'pin'
                    ? 'Bir yorum seç.'
                    : table.openChoice.kind === 'unfollow'
                      ? 'Vereceğin karta ve hedefe bas.'
                      : 'Bir hedef seç.'}
            </p>
            {table.openChoice.kind === 'target' || table.openChoice.kind === 'unfollow' ? (
              <div className="mb-2 flex flex-wrap gap-2">
                {table.legalTargetIds.length === 0 ? (
                  <p className="text-muted">Şu anda geçerli hedef yok.</p>
                ) : null}
                {table.players
                  .filter((player) => table.legalTargetIds.includes(player.id))
                  .map((player) => (
                    <button
                      key={player.id}
                      className={choiceTarget === player.id ? 'btn-play' : 'btn-quiet'}
                      type="button"
                      onClick={() => {
                        setChoiceTarget(player.id);
                      }}
                    >
                      {player.nickname}
                    </button>
                  ))}
              </div>
            ) : null}
            <div className="flex gap-2">
              <button
                className="btn-play"
                type="button"
                onClick={() => {
                  const needsTarget =
                    table.openChoice?.kind === 'target' || table.openChoice?.kind === 'unfollow';
                  if (
                    needsTarget &&
                    (choiceTarget === null || !table.legalTargetIds.includes(choiceTarget))
                  ) {
                    return;
                  }
                  const payload: { targetId?: string; cardIds?: string[] } = {};
                  if (choiceTarget) payload.targetId = choiceTarget;
                  if (choiceCards.length > 0) payload.cardIds = choiceCards;
                  void send('game:confirmChoice', payload).then((ok) => {
                    if (!ok) return;
                    setChoiceTarget(null);
                    setChoiceCards([]);
                  });
                }}
              >
                Onayla
              </button>
              <button
                className="btn-quiet"
                type="button"
                onClick={() => {
                  void send('game:cancelChoice', {}).then(() => {
                    setChoiceTarget(null);
                    setChoiceCards([]);
                  });
                }}
              >
                Vazgeç
              </button>
            </div>
          </div>
        ) : null}
        {floodId ? (
          <p className="mb-2 text-center text-sm text-ink">Flood: iki yorum seç.</p>
        ) : null}
        {pinId ? <p className="mb-2 text-center text-sm text-ink">Başa sabitle seçili.</p> : null}

        <div className="mb-3 flex flex-wrap justify-center gap-2">
          {allowed.has('drawCard') ? (
            <button
              className="btn-play"
              type="button"
              onClick={() => {
                const origin = hand.hand.map((card) => card.instanceId);
                void send('game:draw', {}).then((ok) => {
                  if (!ok) return;
                  announce('draw');
                  if (!motionOn) return;
                  drawOriginIds.current = origin;
                  setDrawNonce((n) => n + 1);
                });
              }}
            >
              Çek
            </button>
          ) : null}
          {allowed.has('keepDrawn') ? (
            <button
              className="btn-quiet"
              type="button"
              onClick={() => {
                void send('game:keepDrawn', {});
              }}
            >
              Elde tut
            </button>
          ) : null}
          {allowed.has('playDrawn') ? (
            <button
              className="btn-play"
              type="button"
              onClick={() => {
                void send('game:playDrawn', {});
              }}
            >
              Çekilen kartı oyna
            </button>
          ) : null}
          {allowed.has('playComment') &&
          (useKeyboard || floodId !== null || comments.length > 0) ? (
            <button
              className="btn-play"
              type="button"
              onClick={() => {
                commitSelection(comments);
              }}
            >
              Yorumu oyna
            </button>
          ) : null}
          {allowed.has('callLast') ? (
            <button
              className="btn-play"
              type="button"
              onClick={() => {
                void send('game:callLast', {});
              }}
            >
              Son Yorum!
            </button>
          ) : null}
          {allowed.has('reportLast') ? (
            <button
              className="btn-quiet"
              type="button"
              onClick={() => {
                setReporting((value) => !value);
              }}
            >
              Son Yorum ihbarı
            </button>
          ) : null}
          {allowed.has('respondAttack') ? (
            <button
              className="btn-play"
              type="button"
              onClick={() => {
                void send('game:attackRespond', { action: 'accept' });
              }}
            >
              Saldırıyı kabul et
            </button>
          ) : null}
        </div>

        {reporting ? (
          <div className="mb-3 rounded-xl bg-elevated p-3 text-sm">
            <p className="mb-2">
              Geçerli ihbar hedefe 2 kart çektirir. Geçersiz ihbarın cezası yoktur.
            </p>
            <div className="flex flex-wrap gap-2">
              {table.players
                .filter((player) => player.id !== me && player.status === 'active')
                .map((player) => (
                  <button
                    key={player.id}
                    className="btn-quiet"
                    type="button"
                    onClick={() => {
                      void send('game:reportLast', { targetId: player.id }).then(() => {
                        setReporting(false);
                      });
                    }}
                  >
                    {player.nickname}
                  </button>
                ))}
            </div>
          </div>
        ) : null}

        <div className="hand-fan">
          {fanCards.map((card, index) => {
            const playable = hand.playableSpecialIds.includes(card.instanceId);
            const selected =
              comments.includes(card.instanceId) ||
              choiceCards.includes(card.instanceId) ||
              floodId === card.instanceId ||
              pinId === card.instanceId ||
              (useKeyboard && card.effectId === 'keyboard');
            const choosingCards =
              table.openChoice?.playerId === me &&
              (table.openChoice.kind === 'edit' ||
                table.openChoice.kind === 'flood' ||
                table.openChoice.kind === 'pin' ||
                table.openChoice.kind === 'unfollow');
            const action = interpretCardClick({
              kind: card.kind,
              ...(card.effectId === undefined ? {} : { effectId: card.effectId }),
              playable,
              resolvedEffect: resolvedEffect(card),
              selecting: allowed.has('playComment'),
              multiComment: floodId !== null,
              keyboardOn: useKeyboard,
              exchangeOn: false,
              pinDiscard: allowed.has('pinDiscard'),
              reselectComment: false,
              respondAttack: allowed.has('respondAttack'),
            });
            const title =
              card.kind === 'comment'
                ? cardText(card.contentId)
                : effectName(card.effectId ?? 'retweet');
            const spoken =
              card.kind === 'special' && card.effectId !== undefined
                ? `${title}. ${CARD_DETAILS[card.effectId]}`
                : title;
            const body =
              card.kind === 'special' && card.effectId !== undefined
                ? CARD_BLURB[card.effectId]
                : '';
            const selectionTool =
              allowed.has('playComment') &&
              !allowed.has('pinDiscard') &&
              !allowed.has('respondAttack') &&
              (card.effectId === 'flood' ||
                card.effectId === 'pin' ||
                card.effectId === 'keyboard');
            const spread = fanCards.length > 8 ? 1.5 : 3;
            const mine = table.players.find((player) => player.id === me);
            const copied =
              card.effectId === 'retweet'
                ? (table.pendingAttack?.latestAttack ?? table.retweetMemory)
                : null;
            const help = cardHelpText({
              kind: card.kind,
              title,
              ...(card.effectId === undefined ? {} : { effectId: card.effectId }),
              copiedEffect: copied,
              unavailable:
                action.kind === 'ignore'
                  ? unavailableReason({
                      because: action.because,
                      myTurn: table.currentPlayerId === me,
                      locked: mine?.selectionStatus === 'locked',
                      shadowed: table.statuses.some(
                        (item) => item.playerId === me && item.type === 'shadowBanned',
                      ),
                      alreadyVerified: table.statuses.some(
                        (item) => item.playerId === me && item.type === 'verified',
                      ),
                      ...(card.effectId === undefined ? {} : { effectId: card.effectId }),
                      retweetEmpty: table.retweetMemory === null && table.pendingAttack === null,
                    })
                  : null,
            });
            return (
              <PlayingCard
                key={card.instanceId}
                kind={card.kind}
                {...(card.effectId === undefined ? {} : { effectId: card.effectId })}
                title={title}
                body={body}
                spoken={spoken}
                selected={selected}
                quiet={!selectionTool && !choosingCards && action.kind === 'ignore'}
                fan={(index - (fanCards.length - 1) / 2) * spread}
                arriving={arrivingIds.includes(card.instanceId)}
                help={help}
                onInspect={setCardHelp}
                ref={(el) => {
                  if (el) cardElById.current.set(card.instanceId, el);
                  else cardElById.current.delete(card.instanceId);
                }}
                onClick={() => {
                  setHint(null);
                  clearNotice();
                  if (choosingCards) {
                    const commentsOnly =
                      table.openChoice?.kind === 'flood' || table.openChoice?.kind === 'pin';
                    if (commentsOnly && card.kind !== 'comment') return;
                    const limit =
                      table.openChoice?.kind === 'flood' || table.openChoice?.kind === 'edit'
                        ? 2
                        : 1;
                    setChoiceCards((current) => {
                      if (current.includes(card.instanceId)) {
                        return current.filter((id) => id !== card.instanceId);
                      }
                      return [...current, card.instanceId].slice(0, limit);
                    });
                    return;
                  }
                  if (selectionTool && card.effectId === 'flood') {
                    setUseKeyboard(false);
                    setFloodId((current) => (current === card.instanceId ? null : card.instanceId));
                    setComments([]);
                    return;
                  }
                  if (selectionTool && card.effectId === 'pin') {
                    setPinId((current) => (current === card.instanceId ? null : card.instanceId));
                    return;
                  }
                  if (selectionTool && card.effectId === 'keyboard') {
                    setUseKeyboard((on) => !on);
                    setFloodId(null);
                    setComments([]);
                    return;
                  }
                  switch (action.kind) {
                    case 'exchange':
                      return;
                    case 'pin-discard':
                      void send('game:pinDiscard', { instanceId: card.instanceId });
                      return;
                    case 'reselect':
                      return;
                    case 'redirect':
                      setRedirectId(card.instanceId);
                      return;
                    case 'shield':
                      snapshotSpecial(card.instanceId, true);
                      void send('game:attackRespond', {
                        action: 'shield',
                        instanceId: card.instanceId,
                      }).then(launchSpecialFlight);
                      return;
                    case 'play-special':
                      snapshotSpecial(
                        card.instanceId,
                        specialDiscardAfterPlay(resolvedEffect(card)),
                      );
                      void send('game:playSpecial', { instanceId: card.instanceId }).then(
                        launchSpecialFlight,
                      );
                      return;
                    case 'play-comment':
                      commitSelection([card.instanceId]);
                      return;
                    case 'toggle-comment':
                      toggleComment(card.instanceId);
                      return;
                    case 'ignore': {
                      let message = 'Bu kart şu anda oynanamaz.';
                      if (action.because === 'comment-not-now') {
                        const mine = table.players.find((player) => player.id === me);
                        message =
                          mine?.selectionStatus === 'locked'
                            ? 'Yorumun kilitli.'
                            : 'Yorum kartı bu aşamada oynanmaz.';
                      } else if (action.because === 'keyboard-on') {
                        message = 'Klavye açıkken yorum kartı seçilmez.';
                      } else if (
                        card.effectId === 'retweet' &&
                        table.retweetMemory === null &&
                        !table.pendingAttack
                      ) {
                        message = 'Kopyalanacak bir etki yok. Son kartınsa yine de bitirebilirsin.';
                      }
                      setHint(message);
                      return;
                    }
                  }
                }}
              />
            );
          })}
        </div>
        {redirectId ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span>Saldırıyı yönlendir:</span>
            {table.legalTargetIds.length === 0 ? (
              <span className="text-muted">Şu anda geçerli hedef yok.</span>
            ) : null}
            {table.players
              .filter((player) => table.legalTargetIds.includes(player.id))
              .map((player) => (
                <button
                  key={player.id}
                  className="btn-quiet"
                  type="button"
                  onClick={() => {
                    snapshotSpecial(redirectId, false);
                    void send('game:attackRespond', {
                      action: 'redirect',
                      instanceId: redirectId,
                      targetId: player.id,
                    }).then((ok) => {
                      if (ok) setRedirectId(null);
                      launchSpecialFlight(ok);
                    });
                  }}
                >
                  {player.nickname}
                </button>
              ))}
          </div>
        ) : null}
        {allowed.has('pinDiscard') ? (
          <p className="mt-2 text-sm">Başa sabitle kazandın: atacağın karta bas.</p>
        ) : null}
      </section>
      {motionOn && flyer ? (
        <DrawFlightOverlay from={flyer.from} to={flyer.to} active={flyerOn} />
      ) : null}
      {motionOn
        ? playFlights.map((flight) => (
            <DrawFlightOverlay
              key={flight.id}
              from={flight.from}
              to={flight.to}
              active={flight.active}
              {...(flight.face === null ? {} : { face: flight.face })}
              flipToBack={flight.flipToBack}
            />
          ))
        : null}
      <dialog
        ref={rulesRef}
        className="w-[min(40rem,calc(100%-2rem))] rounded-2xl border border-white/10 bg-table p-6 text-ink"
      >
        <h2 className="mb-4 text-2xl font-bold">Kurallar</h2>
        <RulesContent />
        <form method="dialog" className="mt-6">
          <button className="btn-play" type="submit">
            Kapat
          </button>
        </form>
      </dialog>
    </div>
  );
}
