import type {
  GameEvent,
  HandCardView,
  Phase,
  SelectionStatus,
  SpecialEffectId,
} from '@son-yorum/engine';
import type { PublicGameMessage } from '@son-yorum/shared';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { cardHelpText, unavailableReason } from '../game/cardHelp';
import { interpretCardClick, keptRedirectId } from '../game/cardPlay';
import { freshHostEvents } from '../game/freshEvents';
import { useGame } from '../game/GameContext';
import { cardImage, cardText, cardVideo } from '../game/content';
import { describeEvent, effectName, phaseName } from '../game/labels';
import { selectionDraftFromServer } from '../game/selectionDraft';
import { ActivityLog } from '../game/table/ActivityLog';
import { CARD_TIP_BRIDGE_MS } from '../game/table/cardTooltip';
import { CardHelpTip } from '../game/table/CardHelpTip';
import { CARD_BLURB } from '../game/table/cardVisual';
import { DealLayer } from '../game/table/DealLayer';
import { consumeDeal, markDealPlayed } from '../game/table/dealWitness';
import { DrawFlightOverlay } from '../game/table/DrawFlightOverlay';
import {
  boxFromRect,
  DRAW_FLIGHT_MS,
  drawnInstanceIds,
  isUsableBox,
  type FlightBox,
} from '../game/table/drawFlight';
import { GameToolbar } from '../game/table/GameToolbar';
import {
  fanDegrees,
  HAND_DOCK_CLASS,
  handGeometry,
  WINNER_CONTROL_CLASS,
} from '../game/table/handLayout';
import {
  acceptVisuals,
  callCountdownLabel,
  planDeal,
  planTableVisuals,
  primaryLabel,
  publicWinningContent,
  pulseFrom,
  reportVisual,
  shouldResetSeen,
  type PulseKind,
  type RevealedSnap,
  type TableSnap,
} from '../game/table/motion';
import {
  oncePerIncident,
  PREFS_CHANGE_EVENT,
  readPrefs,
  writePrefs,
  type PrefStorage,
  type TablePrefs,
} from '../game/table/prefs';
import {
  CARD_FLIGHT_MS,
  commentFlightIds,
  lockedSubmitCount,
  newlyLockedPlayerIds,
  overlayFace,
  pileSizedBox,
  reservedHiddenIds,
  selectionStatusMap,
  unlockedPlayerIds,
  visibleFanCards,
  specialDiscardAfterPlay,
  specialGoesToDiscard,
  uniqueHandDrop,
  type FlightFace,
  type PlayFlight,
} from '../game/table/playFlight';
import { phaseNotice } from '../game/table/phaseNotice';
import { PlayerRail, type SeatCard } from '../game/table/PlayerRail';
import { Piles } from '../game/table/Piles';
import { PlayingCard } from '../game/table/PlayingCard';
import { RevealBoard } from '../game/table/RevealBoard';
import { describeWinnerPick } from '../game/table/revealSelection';
import {
  evaluationCopy as evaluationCopyFor,
  evaluationPickKey,
  lastVoteLines,
  selectableIds,
  voteTotals,
} from '../game/voting';
import { soundsToPlay } from '../game/table/audioPolicy';
import { playCue, releaseSound, unlockSound } from '../game/table/sound';
import { TweetPost } from '../game/table/TweetPost';
import { FestiveBurst } from '../theme/SeasonalLayer';
import { TargetPicker } from '../game/table/TargetPicker';
import { clickIsOnBackdrop } from '../game/table/dialogBackdrop';
import { HowToPlayContent } from './RulesPage';
import { CARD_DETAILS } from '../site/cardDetails';
import { RoomCode } from '../site/RoomCode';
import { CloseIcon } from '../theme/CloseIcon';
import { t } from '../i18n';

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

function safeStore(kind: 'local' | 'session'): PrefStorage | null {
  try {
    return kind === 'local' ? localStorage : sessionStorage;
  } catch {
    return null;
  }
}

function loadPrefs(): TablePrefs {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return readPrefs(safeStore('local'), safeStore('session'), reduced);
}

function rememberPrefs(prefs: TablePrefs): void {
  writePrefs([safeStore('local'), safeStore('session')], prefs);
  window.dispatchEvent(new Event(PREFS_CHANGE_EVENT));
}

function toSnap(table: PublicGameMessage): TableSnap {
  return {
    version: table.version,
    phase: table.phase,
    round: table.round,
    tweetContentId: table.tweetContentId,
    direction: table.direction,
    attack: table.pendingAttack
      ? {
          initiatorId: table.pendingAttack.initiatorId,
          targetId: table.pendingAttack.targetId,
          total: table.pendingAttack.total,
          latest: table.pendingAttack.latestAttack,
        }
      : null,
    winnerId: table.lastRoundResult?.winnerId ?? null,
    winningCommentId: table.lastRoundResult?.commentInstanceId ?? null,
    lastEffect: table.lastEffect,
    retweetMemory: table.retweetMemory,
    discardCount: table.discardPileCount,
    drawCount: table.drawPileCount,
    pinPlayerId: table.pendingPinPlayerId,
    seats: table.players.map((player) => ({
      id: player.id,
      handCount: player.handCount,
      selectionStatus: player.selectionStatus,
      lastCall: player.lastCall,
      status: player.status,
      rank: player.rank,
    })),
    statuses: table.statuses,
    revealed: table.revealedEntries.map((entry) => ({
      playerId: entry.playerId,
      cards: entry.cards.map((card) => ({
        instanceId: card.instanceId,
        contentId: card.contentId,
      })),
    })),
  };
}

export function PlayPage() {
  const { room, table, hand, events, notice, connected, send, clearNotice } = useGame();
  const [now, setNow] = useState(() => Date.now());
  // The server freezes every clock while the room is paused, so the countdown stops too.
  const [frozenAt, setFrozenAt] = useState<number | null>(null);
  const roomPaused = room?.paused === true;
  if (roomPaused && frozenAt === null) setFrozenAt(now);
  if (!roomPaused && frozenAt !== null) setFrozenAt(null);
  const [pauseBusy, setPauseBusy] = useState(false);
  const [redirectId, setRedirectId] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [tipAnchor, setTipAnchor] = useState<{ id: string; el: HTMLElement } | null>(null);
  const hideTip = useRef<number | null>(null);
  const handKey = hand?.hand.map((card) => card.instanceId).join(' ') ?? '';
  const [helpHand, setHelpHand] = useState(handKey);
  if (helpHand !== handKey) {
    setHelpHand(handKey);
    setTipAnchor(null);
  }
  const inspectCard = (id: string, anchor: HTMLElement | null): void => {
    if (hideTip.current !== null) {
      window.clearTimeout(hideTip.current);
      hideTip.current = null;
    }
    if (anchor !== null) {
      setTipAnchor({ id, el: anchor });
      return;
    }
    hideTip.current = window.setTimeout(() => {
      hideTip.current = null;
      setTipAnchor((current) => (current?.id === id ? null : current));
    }, CARD_TIP_BRIDGE_MS);
  };
  const rulesRef = useRef<HTMLDialogElement>(null);
  const leaveRef = useRef<HTMLDialogElement>(null);
  const [comments, setComments] = useState<string[]>([]);
  const [keyboardText, setKeyboardText] = useState('');
  const [useKeyboard, setUseKeyboard] = useState(false);
  const [floodId, setFloodId] = useState<string | null>(null);
  const [pinId, setPinId] = useState<string | null>(null);
  const [choiceTarget, setChoiceTarget] = useState<string | null>(null);
  const [choiceCards, setChoiceCards] = useState<string[]>([]);
  const [prefs] = useState(loadPrefs);
  const [motionOn, setMotionOn] = useState(prefs.motionOn);
  const [soundOn, setSoundOn] = useState(prefs.soundOn);
  const [volume, setVolume] = useState(prefs.volume);
  const [toast, setToast] = useState<string | null>(null);
  const [pulse, setPulse] = useState<{ ids: string[]; kind: PulseKind } | null>(null);
  const [deal, setDeal] = useState<ReturnType<typeof planDeal> | null>(null);
  const [revealMotion, setRevealMotion] = useState(false);
  const [tweetMotion, setTweetMotion] = useState(false);
  const [leavingTweet, setLeavingTweet] = useState<string | null>(null);
  const [directionTick, setDirectionTick] = useState(0);
  const [winnerFlash, setWinnerFlash] = useState(false);
  // Both belong to one evaluation decision (round and vote stage) and lapse when it changes.
  const [winnerPick, setWinnerPick] = useState<{ key: string; id: string } | null>(null);
  const [votePending, setVotePending] = useState<string | null>(null);
  const [handOpenKey, setHandOpenKey] = useState<string | null>(null);
  const [lastPop, setLastPop] = useState(false);
  const [fanWidth, setFanWidth] = useState(360);
  const fanRef = useRef<HTMLDivElement>(null);
  const seenVisual = useRef(new Set<string>());
  const revealedRef = useRef<RevealedSnap[]>([]);
  const reportHint = useRef<string | null>(null);
  const snapRef = useRef<TableSnap | null>(null);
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
    phase: Phase;
    statuses: Map<string, SelectionStatus | null>;
    handCounts: { id: string; handCount: number }[];
    lastEffect: SpecialEffectId | null;
    discardCount: number;
  } | null>(null);
  const playTimeouts = useRef(new Map<string, number>());
  const playConnectedRef = useRef(true);
  const [drawNonce, setDrawNonce] = useState(0);
  const [arrivingIds, setArrivingIds] = useState<string[]>([]);
  const [flyer, setFlyer] = useState<{ from: FlightBox; to: FlightBox; total: number } | null>(
    null,
  );
  const [flyerOn, setFlyerOn] = useState(false);
  const [playFlights, setPlayFlights] = useState<PlayFlight[]>([]);

  const selectionKey = JSON.stringify(hand?.selection ?? null);

  useEffect(() => {
    return () => {
      if (hideTip.current !== null) window.clearTimeout(hideTip.current);
    };
  }, []);

  useEffect(() => {
    const unlock = (): void => {
      unlockSound();
    };
    window.addEventListener('pointerdown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
    };
  }, []);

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
    const next = toSnap(table);
    const prev = snapRef.current;
    const prevRevealed = revealedRef.current;
    if (shouldResetSeen(prev, next)) {
      seenVisual.current = new Set();
      drawOriginIds.current = null;
      setPlayFlights([]);
      setFlyer(null);
      setFlyerOn(false);
      setArrivingIds([]);
      setDeal(null);
      setPulse(null);
      setRevealMotion(false);
    }
    let planned = planTableVisuals(prev, next);
    const hinted = reportHint.current;
    if (hinted !== null) {
      reportHint.current = null;
      planned = [...planned, reportVisual(hinted, next.version)];
    }
    const accepted = acceptVisuals(seenVisual.current, planned);
    seenVisual.current = accepted.seen;
    snapRef.current = next;
    revealedRef.current = next.revealed;
    const fresh = accepted.fresh;
    if (fresh.length === 0) return;
    const contentId =
      next.winnerId !== null && next.winningCommentId !== null
        ? publicWinningContent(prevRevealed, next.winnerId, next.winningCommentId)
        : null;
    const label = primaryLabel(fresh);
    if (label) {
      setToast(
        contentId && fresh.some((event) => event.kind === 'winner')
          ? `${label} ${cardText(contentId)}`
          : label,
      );
    }
    if (soundOn) {
      for (const cue of soundsToPlay(
        fresh.flatMap((event) => (event.sound ? [event.sound] : [])),
      )) {
        playCue(cue, volume, cue);
      }
    }
    const nextPulse = pulseFrom(fresh);
    if (nextPulse) setPulse(nextPulse);
    if (fresh.some((event) => event.kind === 'reveal')) setRevealMotion(motionOn);
    else if (next.phase !== 'EVALUATION') setRevealMotion(false);
    if (fresh.some((event) => event.kind === 'tweet')) {
      setTweetMotion(true);
      setLeavingTweet(motionOn && prev?.tweetContentId ? cardText(prev.tweetContentId) : null);
    }
    if (fresh.some((event) => event.kind === 'direction')) setDirectionTick((value) => value + 1);
    if (fresh.some((event) => event.kind === 'winner')) setWinnerFlash(true);
    if (!motionOn) return;
    const dealEvent = fresh.find((event) => event.kind === 'deal');
    if (dealEvent && markDealPlayed(dealEvent.id) && room) {
      const localIndex = Math.max(
        0,
        table.players.findIndex((player) => player.id === room.selfId),
      );
      setDeal(planDeal(table.players.length, localIndex));
    }
    const remote = fresh.filter(
      (event) =>
        event.kind === 'draw' && event.playerId !== null && event.playerId !== room?.selfId,
    );
    if (remote.length > 0) {
      const pile = elementBox(drawPileRef.current);
      const flights: PlayFlight[] = [];
      for (const event of remote) {
        if (event.playerId === null || pile === null) continue;
        const seat = seatFlightBox(event.playerId);
        if (seat === null) continue;
        const shown = event.shown ?? 1;
        for (let index = 0; index < shown; index += 1) {
          flights.push(
            createPlayFlight({
              kind: 'comment',
              from: { ...pile, left: pile.left + index * 10 },
              to: seat,
              face: null,
              flipToBack: false,
              continueToDiscard: false,
              badge: index === 0 ? event.count : null,
            }),
          );
        }
      }
      if (flights.length > 0) setPlayFlights((current) => [...current, ...flights]);
    }
    if (
      prev !== null &&
      next.lastEffect === 'trend' &&
      next.tweetContentId !== prev.tweetContentId
    ) {
      const submit = elementBox(submitRef.current);
      const returns: PlayFlight[] = [];
      for (const playerId of unlockedPlayerIds(
        selectionStatusMap(prev.seats),
        selectionStatusMap(next.seats),
      ).slice(0, 4)) {
        const seat = seatFlightBox(playerId);
        if (submit === null || seat === null) continue;
        returns.push(
          createPlayFlight({
            kind: 'comment',
            from: pileSizedBox(submit),
            to: seat,
            face: null,
            flipToBack: false,
            continueToDiscard: false,
            badge: null,
          }),
        );
      }
      if (returns.length > 0) setPlayFlights((current) => [...current, ...returns]);
    }
  }, [motionOn, room, soundOn, table, volume]);

  useEffect(() => {
    const prior = seenEvents.current;
    seenEvents.current = events;
    if (prior === null || table === null) return;
    const fresh = freshHostEvents(prior, events);
    for (const event of fresh) {
      if (event.type !== 'lastReported' || !event.correct) continue;
      const visual = reportVisual(event.targetId, table.version);
      const accepted = acceptVisuals(seenVisual.current, [visual]);
      seenVisual.current = accepted.seen;
      if (accepted.fresh.length === 0) continue;
      setToast(visual.label);
      if (soundOn) playCue('draw', volume, 'draw');
    }
  }, [events, soundOn, table, volume]);

  useEffect(() => {
    if (toast === null) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 2400);
    return () => {
      window.clearTimeout(timer);
    };
  }, [toast]);

  useEffect(() => {
    if (!tweetMotion) return;
    const timer = window.setTimeout(() => {
      setTweetMotion(false);
      setLeavingTweet(null);
    }, 360);
    return () => {
      window.clearTimeout(timer);
    };
  }, [tweetMotion]);

  useEffect(() => {
    if (!winnerFlash) return;
    const timer = window.setTimeout(() => {
      setWinnerFlash(false);
    }, 1200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [winnerFlash]);

  useEffect(() => {
    if (pulse === null) return;
    const timer = window.setTimeout(() => {
      setPulse(null);
    }, 700);
    return () => {
      window.clearTimeout(timer);
    };
  }, [pulse]);

  useEffect(() => {
    if (deal === null) return;
    const timer = window.setTimeout(() => {
      setDeal(null);
    }, deal.durationMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [deal]);

  useEffect(() => {
    if (table === null || room === null || table.phase !== 'TURN') return;
    let alive = true;
    const timer = window.setTimeout(() => {
      if (!alive || !consumeDeal(room.code)) return;
      const id = `deal:${table.round}:${table.version}`;
      if (!markDealPlayed(id)) return;
      setToast(t('Kartlar dağıtıldı.'));
      if (soundOn) playCue('deal', volume, 'deal');
      if (!motionOn) return;
      const localIndex = Math.max(
        0,
        table.players.findIndex((player) => player.id === room.selfId),
      );
      setDeal(planDeal(table.players.length, localIndex));
    }, 50);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [motionOn, room, soundOn, table, volume]);

  const evaluationKey = table?.phase === 'EVALUATION' ? String(table.round) : null;
  const handExpanded = evaluationKey !== null && handOpenKey === evaluationKey;

  useLayoutEffect(() => {
    const node = fanRef.current;
    if (node === null) return;
    const measure = (): void => {
      setFanWidth((current) => (current === node.clientWidth ? current : node.clientWidth));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [hand?.hand.length, handExpanded, table?.phase]);

  /* eslint-disable react-hooks/set-state-in-effect -- Hide the arriving card and start the FLIP overlay before paint. */
  useLayoutEffect(() => {
    if (hand === null) return;
    const nextIds = hand.hand.map((card) => card.instanceId);
    const replaced =
      drawOriginIds.current !== null &&
      drawOriginIds.current.length > 0 &&
      nextIds.length > 0 &&
      drawOriginIds.current.every((id) => !nextIds.includes(id));
    if (!motionOn) {
      drawOriginIds.current = nextIds;
      setArrivingIds((current) => (current.length === 0 ? current : []));
      setFlyer(null);
      setFlyerOn(false);
      return;
    }
    if (drawOriginIds.current === null || replaced) {
      drawOriginIds.current = nextIds;
      return;
    }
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
    setFlyer({ from, to, total: flyIds.length });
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
          badge: null,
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
              body: t(CARD_BLURB[table.lastEffect]),
            },
            flipToBack: false,
            continueToDiscard: specialGoesToDiscard(table.discardPileCount > prev.discardCount),
            badge: null,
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
    setRedirectId((current) => keptRedirectId(current, ids, hand.allowedActions));
    if (!hand.allowedActions.includes('reportLast')) setReporting(false);
    if (roundChanged) setHint(null);
  }, [hand, room?.selfId, selectionKey, table]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const callReady =
    hand?.allowedActions.includes('callLast') === true &&
    (table?.players.find((player) => player.id === room?.selfId)?.handCount ?? 0) === 1;
  useEffect(() => {
    if (!callReady || table === null || room === null) return;
    const incident = `last:${table.round}:${room.selfId}`;
    let alive = true;
    const timer = window.setTimeout(() => {
      if (!alive || !oncePerIncident(safeStore('session'), incident)) return;
      setLastPop(true);
      window.setTimeout(() => {
        setLastPop(false);
      }, 520);
    }, 50);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [callReady, room, table]);

  if (room === null || table === null || hand === null) {
    const waiting = room?.members.find((member) => member.id === room.selfId);
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 bg-table px-6 text-ink">
        <p>
          {waiting?.role === 'pending'
            ? t('Onay bekliyorsun. Oda sahibi onaylarsa sonraki turda elin dağıtılır.')
            : table !== null && hand === null
              ? t('Sonraki turda katılırsın. Bu turda elin yok.')
              : t('Masa hazırlanıyor…')}
        </p>
        {room && table ? (
          <p className="text-sm text-muted">
            <RoomCode code={room.code} /> · {t('Tur')} {table.round} · {phaseName(table.phase)}
          </p>
        ) : null}
        {room ? (
          <button
            className="btn-quiet w-fit"
            type="button"
            onClick={() => {
              if (room.mode === 'single' && room.status === 'playing') {
                leaveRef.current?.showModal();
                return;
              }
              void send('room:leave', {});
            }}
          >
            {t('Ayrıl')}
          </button>
        ) : null}
        <LeaveMatchDialog
          dialogRef={leaveRef}
          onConfirm={() => {
            void send('room:leave', {});
          }}
        />
      </main>
    );
  }

  const nameOf = (id: string): string =>
    table.players.find((player) => player.id === id)?.nickname ?? t('Oyuncu');
  const allowed = new Set(hand.allowedActions);
  const me = room.selfId;
  const hiddenReserved = reservedHiddenIds(
    table.players.find((player) => player.id === me)?.selectionStatus === 'locked',
    hand.selection,
  );
  const fanCards = visibleFanCards(hand.hand, hiddenReserved);
  const geometry = handGeometry(Math.max(fanCards.length, 1), fanWidth);
  const isOwner = room.ownerId === me;
  const secondsLeft =
    table.deadlineAt === null
      ? null
      : Math.max(0, Math.ceil((table.deadlineAt - (frozenAt ?? now)) / 1000));
  const canPause = isOwner && room.status === 'playing';
  const setHostPause = (paused: boolean): void => {
    if (pauseBusy) return;
    setPauseBusy(true);
    clearNotice();
    void send('room:pause', { paused }).finally(() => {
      setPauseBusy(false);
    });
  };
  const callSeconds = callCountdownLabel(
    table.awaiting.some((item) => item.playerId === me && item.kind === 'sonYorum'),
    secondsLeft,
  );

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
              body: t(CARD_BLURB[effectId]),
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
        badge: null,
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
      const el = cardElById.current.get(instanceId);
      const face: FlightFace | null = null;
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
      ...pending.flatMap((item, index) =>
        item.from === null || !submitted.includes(item.instanceId)
          ? []
          : [
              createPlayFlight({
                kind: 'comment',
                from: item.from,
                to: landing,
                face: overlayFace('comment', item.face),
                flipToBack: false,
                continueToDiscard: false,
                badge: index === 0 && pending.length > 1 ? pending.length : null,
              }),
            ],
      ),
    ]);
  };

  const launchTransfer = (fromId: string, toId: string, bothWays: boolean): void => {
    if (!motionOn) return;
    const from = seatFlightBox(fromId);
    const to = seatFlightBox(toId);
    if (from === null || to === null) return;
    const flights = [
      createPlayFlight({
        kind: 'special',
        from,
        to,
        face: null,
        flipToBack: false,
        continueToDiscard: false,
        badge: null,
      }),
    ];
    if (bothWays) {
      flights.push(
        createPlayFlight({
          kind: 'special',
          from: to,
          to: from,
          face: null,
          flipToBack: false,
          continueToDiscard: false,
          badge: null,
        }),
      );
    }
    setPlayFlights((current) => [...current, ...flights]);
  };

  const launchEditLeaves = (instanceIds: readonly string[]): void => {
    if (!motionOn) return;
    const discard = elementBox(discardPileRef.current);
    if (discard === null) return;
    const flights = instanceIds.flatMap((instanceId) => {
      const from = elementBox(cardElById.current.get(instanceId) ?? null);
      if (from === null) return [];
      return [
        createPlayFlight({
          kind: 'comment',
          from,
          to: pileSizedBox(discard),
          face: null,
          flipToBack: false,
          continueToDiscard: false,
          badge: null,
        }),
      ];
    });
    if (flights.length > 0) setPlayFlights((current) => [...current, ...flights]);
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
    bot: room.members.some((member) => member.id === player.id && member.bot),
    turn: table.currentPlayerId === player.id,
    target: targetIds.has(player.id),
    disconnected: table.disconnectedPlayerIds.includes(player.id),
    effect: table.statuses.find((item) => item.playerId === player.id)?.type ?? null,
    effects: table.statuses.filter((item) => item.playerId === player.id).map((item) => item.type),
    placement: player.placement,
  }));
  const guide = phaseNotice(table.phase, table.evaluationMode);
  const evaluating = table.phase === 'EVALUATION';
  const winnerIds = new Set<string>();
  for (const entry of table.revealedEntries) {
    if (entry.keyboardId) winnerIds.add(entry.keyboardId);
    for (const card of entry.cards) winnerIds.add(card.instanceId);
  }
  const casting = allowed.has('castVote');
  const picking = allowed.has('chooseWinner') || casting;
  const pickable = selectableIds(table.vote);
  const totals = voteTotals(table.vote, table.lastVote);
  const evaluationCopy = !evaluating
    ? null
    : evaluationCopyFor(
        { vote: table.vote, singleComment: table.vote === null && winnerIds.size === 1 },
        allowed,
        hand.myVote,
      );
  const pickKey = evaluationPickKey(table.round, table.vote);
  const currentPick = winnerPick?.key === pickKey ? winnerPick.id : null;
  const winnerChoice =
    currentPick !== null && winnerIds.has(currentPick) && (pickable?.has(currentPick) ?? true)
      ? currentPick
      : null;
  const sendingVote = casting && votePending === pickKey;
  const winnerSummary =
    winnerChoice === null
      ? null
      : describeWinnerPick(table.revealedEntries, winnerChoice, nameOf, cardText);
  const helpById = new Map<string, string>();

  return (
    <div
      data-motion={motionOn ? 'on' : 'off'}
      data-phase={table.phase}
      className="table-shell grid h-dvh w-full min-h-0 min-w-0 grid-cols-1 grid-rows-[minmax(0,1fr)_auto] overflow-hidden bg-table text-ink"
    >
      {toast ? (
        <p
          className="pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2 rounded-full bg-elevated px-4 py-2 text-sm text-ink shadow"
          role="status"
        >
          {toast}
        </p>
      ) : null}
      <FestiveBurst active={pulse?.kind === 'place' || pulse?.kind === 'winner'} />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="table-band flex shrink-0 flex-col gap-1.5 px-3 pt-2 sm:px-4">
          <GameToolbar
            roomCode={room.code}
            round={table.round}
            phaseLabel={phaseName(table.phase)}
            direction={table.direction}
            directionTick={directionTick}
            secondsLeft={secondsLeft}
            paused={room.paused}
            hostPaused={room.hostPaused}
            canPause={canPause}
            pauseBusy={pauseBusy}
            onPauseChange={setHostPause}
            connected={connected}
            motionOn={motionOn}
            soundOn={soundOn}
            volume={volume}
            onMotionChange={(next) => {
              setMotionOn(next);
              rememberPrefs({ motionOn: next, soundOn, volume });
            }}
            onSoundChange={(next) => {
              setSoundOn(next);
              rememberPrefs({ motionOn, soundOn: next, volume });
              if (next) unlockSound();
              else releaseSound();
            }}
            onVolumeChange={(next) => {
              setVolume(next);
              rememberPrefs({ motionOn, soundOn, volume: next });
            }}
            onRules={() => {
              rulesRef.current?.showModal();
            }}
            onLeave={() => {
              if (room.mode === 'single' && room.status === 'playing') {
                leaveRef.current?.showModal();
                return;
              }
              void send('room:leave', {});
            }}
          />
          <PlayerRail seats={seats} connected={connected} pulse={pulse} />
        </div>
        <div className="play-scroll table-band flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2 sm:px-4">
          {room.hostPaused ? (
            <div
              className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl border-2 border-warning bg-elevated px-4 py-2 text-center text-sm text-ink"
              role="status"
            >
              <span>
                <span aria-hidden="true">⏸ </span>
                <span className="font-semibold">{t('Oyun durduruldu.')}</span>{' '}
                {canPause
                  ? t('Süreler donduruldu; devam edince kaldığı yerden sürer.')
                  : t('Oda sahibi devam ettirince kaldığı yerden sürer.')}
              </span>
              {canPause ? (
                <button
                  className="btn-play min-h-9 px-3 text-sm"
                  type="button"
                  disabled={pauseBusy}
                  onClick={() => {
                    setHostPause(false);
                  }}
                >
                  {t('Devam et')}
                </button>
              ) : null}
            </div>
          ) : null}
          {!evaluating && guide ? (
            <p
              className="phase-guide mx-auto w-fit max-w-full rounded-full bg-elevated px-3 py-1 text-center text-sm leading-snug text-ink max-sm:sr-only"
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
                    <p>
                      {member.nickname} {t('sonraki tur için onay bekliyor.')}
                    </p>
                    <span className="flex gap-2">
                      <button
                        className="btn-play px-3 py-1"
                        type="button"
                        onClick={() => {
                          void send('room:approve', { playerId: member.id });
                        }}
                      >
                        {t('Onayla')}
                      </button>
                      <button
                        className="btn-quiet px-3 py-1"
                        type="button"
                        onClick={() => {
                          void send('room:reject', { playerId: member.id });
                        }}
                      >
                        {t('Reddet')}
                      </button>
                    </span>
                  </div>
                ))
            : null}

          <div className="mx-auto w-full max-w-2xl">
            {leavingTweet !== null ? (
              <p className="tweet-leave mb-2 text-sm text-muted" aria-hidden="true">
                {leavingTweet}
              </p>
            ) : null}
            <TweetPost
              text={table.tweetContentId ? cardText(table.tweetContentId) : t('Tweet yok')}
              image={table.tweetContentId ? cardImage(table.tweetContentId) : undefined}
              video={table.tweetContentId ? cardVideo(table.tweetContentId) : undefined}
              autoPlay={motionOn}
              round={table.round}
              entering={motionOn && tweetMotion}
            />
          </div>
          <div>
            <Piles
              drawCount={table.drawPileCount}
              discardCount={table.discardPileCount}
              lastEffect={table.lastEffect}
              drawPileRef={drawPileRef}
              discardPileRef={discardPileRef}
              submitRef={submitRef}
              submitCount={lockedSubmitCount(table.players)}
              compact={evaluating}
            />
          </div>
          {evaluationCopy ? (
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-1 text-center">
              <p className="text-sm text-ink" role="status">
                {evaluationCopy}
              </p>
              {table.deadlineAt !== null && table.vote?.stage === 'voting' ? (
                <p className="text-xs text-muted">{t('Süre dolunca verilen oylar sayılır.')}</p>
              ) : table.deadlineAt !== null && winnerIds.size > 1 ? (
                <p className="text-xs text-muted">
                  {t('Süre dolunca seçim kendiliğinden yapılmaz.')}
                </p>
              ) : null}
            </div>
          ) : null}

          {table.revealedEntries.length > 0 ? (
            <RevealBoard
              entries={table.revealedEntries}
              animate={motionOn && revealMotion}
              nameOf={nameOf}
              textOf={cardText}
              canChoose={picking}
              winningPlayerId={table.lastRoundResult?.winnerId ?? null}
              selected={winnerChoice}
              onSelect={(id) => {
                if (!sendingVote) setWinnerPick({ key: pickKey, id });
              }}
              voting={casting}
              selectable={pickable}
              votes={totals}
            />
          ) : null}

          {table.pendingAttack ? (
            <p
              className="rounded-xl border border-attack bg-elevated p-3 text-center text-sm"
              role="status"
            >
              {t('Saldırı')}: {nameOf(table.pendingAttack.initiatorId)} →{' '}
              {nameOf(table.pendingAttack.targetId)} ·{' '}
              {table.pendingAttack.latestAttack === 'attack_four' ? t('Viral oldu') : t('Linç')} +
              {table.pendingAttack.latestAttack === 'attack_four' ? 4 : 2} · {t('zincir')} +
              {table.pendingAttack.total}
            </p>
          ) : null}

          {table.noteTargetId ? (
            <p className="rounded-xl bg-surface p-3 text-sm">
              {nameOf(table.noteTargetId)} {t('yeni bir yorum seçecek.')}
            </p>
          ) : null}

          {table.lastRoundResult ? (
            <p className={`text-center text-sm text-ink ${winnerFlash ? 'winner-line' : ''}`}>
              {t('Son tur')}:{' '}
              {table.lastRoundResult.winnerId
                ? t('{0} kazandı', nameOf(table.lastRoundResult.winnerId))
                : t('kazanan yok')}
            </p>
          ) : null}
          {!evaluating && table.lastVote ? (
            <p className="text-center text-xs text-muted">
              {t('Son oylama')}: {lastVoteLines(table.lastVote, nameOf).join(' · ')}
            </p>
          ) : null}
          {isOwner ? (
            <ActivityLog lines={events.map((event) => describeEvent(event, nameOf))} />
          ) : null}
        </div>
        {evaluating && picking ? (
          <div className="evaluation-confirm shrink-0 border-t border-border bg-surface px-3 py-3 sm:px-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 text-sm">
                {winnerSummary ? (
                  <>
                    <p className="font-semibold">
                      {winnerSummary.playerName}
                      {winnerSummary.commentNumber !== null
                        ? ` · ${t('Yorum {0}', String(winnerSummary.commentNumber))}`
                        : ''}
                    </p>
                    <p className="text-muted">{winnerSummary.text}</p>
                  </>
                ) : (
                  <p>{casting ? t('Oy vereceğin yorumu seç.') : t('Bir kazanan yorum seç.')}</p>
                )}
                {casting ? <p className="text-xs text-muted">{t('Oy değiştirilemez.')}</p> : null}
              </div>
              <button
                className={WINNER_CONTROL_CLASS}
                type="button"
                disabled={winnerChoice === null || sendingVote}
                aria-busy={sendingVote}
                onClick={() => {
                  if (winnerChoice === null || sendingVote) return;
                  if (!casting) {
                    void send('game:chooseWinner', { commentInstanceId: winnerChoice });
                    return;
                  }
                  // Locked until the server answers, retries included. Success removes the
                  // vote action; a final rejection unlocks the same decision.
                  const key = pickKey;
                  setVotePending(key);
                  void send('game:castVote', { commentInstanceId: winnerChoice }).then((ok) => {
                    if (!ok) setVotePending((pending) => (pending === key ? null : pending));
                  });
                }}
              >
                {casting ? t('Oyumu ver') : t('Kazananı onayla')}
              </button>
            </div>
          </div>
        ) : null}
      </main>

      <section data-hand-dock="" className={HAND_DOCK_CLASS}>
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
        {useKeyboard ||
        (table.openChoice?.playerId === me && table.openChoice.kind === 'keyboard') ? (
          <label className="mx-auto mb-3 flex w-full max-w-lg flex-col gap-1 text-center text-sm">
            {t('Klavye delikanlısı')}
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
                {t('Yorumu gönder')}
              </button>
            ) : null}
          </label>
        ) : null}
        {table.openChoice?.playerId === me ? (
          <div className="mb-3 rounded-xl bg-elevated p-3 text-sm">
            <p className="mb-2 text-muted">
              <span className="font-semibold text-ink">{effectName(table.openChoice.effect)}</span>
              {' · '}
              {table.openChoice.kind === 'edit'
                ? t('Değiştireceğin kartlara bas. Hiç seçmeden de onaylayabilirsin.')
                : table.openChoice.kind === 'flood'
                  ? t('İki yorum seç.')
                  : table.openChoice.kind === 'pin'
                    ? t('Bir yorum seç.')
                    : table.openChoice.kind === 'unfollow'
                      ? t('Vereceğin karta ve hedefe bas.')
                      : t('Bir hedef seç.')}
            </p>
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              {table.openChoice.kind === 'target' || table.openChoice.kind === 'unfollow' ? (
                <div className="min-w-0">
                  <TargetPicker
                    players={table.players.map((player) => ({
                      id: player.id,
                      nickname: player.nickname,
                      status: player.status,
                      handCount: player.handCount,
                      selectionStatus: player.selectionStatus,
                      disconnected: table.disconnectedPlayerIds.includes(player.id),
                    }))}
                    legalIds={table.legalTargetIds}
                    statuses={table.statuses}
                    effect={table.openChoice.effect}
                    selfId={me}
                    selectedId={choiceTarget}
                    onSelect={setChoiceTarget}
                  />
                </div>
              ) : null}
              <div className="flex shrink-0 gap-2">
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
                    const choiceKind = table.openChoice?.kind;
                    const choiceEffect = table.openChoice?.effect;
                    const target = choiceTarget;
                    const edited = choiceKind === 'edit' ? [...choiceCards] : [];
                    void send('game:confirmChoice', payload).then((ok) => {
                      if (!ok) return;
                      setChoiceTarget(null);
                      setChoiceCards([]);
                      if (choiceKind === 'edit') launchEditLeaves(edited);
                      if (
                        target !== null &&
                        (choiceEffect === 'dm' ||
                          choiceEffect === 'hacked' ||
                          choiceEffect === 'unfollow')
                      ) {
                        launchTransfer(me, target, choiceEffect !== 'unfollow');
                      }
                    });
                  }}
                >
                  {t('Onayla##seçim')}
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
                  {t('Vazgeç')}
                </button>
              </div>
            </div>
          </div>
        ) : null}
        {floodId ? (
          <p className="mb-2 text-center text-sm text-ink">{t('Flood: iki yorum seç.')}</p>
        ) : null}
        {pinId ? (
          <p className="mb-2 text-center text-sm text-ink">{t('Başa sabitle seçili.')}</p>
        ) : null}

        <div className="hand-actions mb-1 flex flex-wrap items-center justify-center gap-2">
          <p className="text-sm">
            <span className="font-semibold">
              {evaluating
                ? t('Değerlendirme')
                : table.currentPlayerId === me
                  ? t('Sıra sende')
                  : table.currentPlayerId
                    ? t('Sıra {0}', nameOf(table.currentPlayerId))
                    : t('Sıra bekleniyor')}
            </span>
            <span className="text-muted"> · {t('{0} kart', hand.hand.length)}</span>
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {allowed.has('drawCard') ? (
              <button
                className="btn-play"
                type="button"
                onClick={() => {
                  const origin = hand.hand.map((card) => card.instanceId);
                  void send('game:draw', {}).then((ok) => {
                    if (!ok) return;
                    drawOriginIds.current = origin;
                    setDrawNonce((n) => n + 1);
                  });
                }}
              >
                {t('Çek')}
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
                {t('Elde tut')}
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
                {t('Çekilen kartı oyna')}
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
                {t('Yorumu oyna')}
              </button>
            ) : null}
            {allowed.has('callLast') ? (
              <button
                className={`btn-play ${callReady ? 'last-call' : ''} ${lastPop ? 'last-call-pop' : ''}`}
                type="button"
                onClick={() => {
                  void send('game:callLast', {});
                }}
              >
                {t('Son Yorum!')}
                {callSeconds ? ` · ${callSeconds}` : ''}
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
                {t('Son Yorum ihbarı')}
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
                {t('Saldırıyı kabul et')}
              </button>
            ) : null}
          </div>
        </div>

        {reporting ? (
          <div className="mb-3 rounded-xl bg-elevated p-3 text-sm">
            <p className="mb-2">
              {t('Geçerli ihbar hedefe 2 kart çektirir. Geçersiz ihbarın cezası yoktur.')}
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
                      void send('game:reportLast', { targetId: player.id }).then((ok) => {
                        setReporting(false);
                        if (ok) reportHint.current = player.id;
                      });
                    }}
                  >
                    {player.nickname}
                  </button>
                ))}
            </div>
          </div>
        ) : null}

        {evaluating ? (
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {t('Elin')} · {t('{0} kart', fanCards.length)}
            </p>
            <button
              className="btn-quiet min-h-11 px-3"
              type="button"
              aria-expanded={handExpanded}
              onClick={() => {
                setHandOpenKey((current) => (current === evaluationKey ? null : evaluationKey));
              }}
            >
              {handExpanded ? t('Eli gizle') : t('Eli göster')}
            </button>
          </div>
        ) : null}
        {!evaluating || handExpanded ? (
          <>
            {geometry.scroll ? (
              <p className="mb-1 text-center text-xs text-muted">{t('Kartları yana kaydır.')}</p>
            ) : null}
            <div
              ref={fanRef}
              data-hand-fan=""
              data-hand-scroll={geometry.scroll ? 'true' : 'false'}
              className="hand-fan"
              style={{
                ['--hand-step' as string]: `${geometry.stepPx}px`,
                ['--hand-lift' as string]: `${geometry.liftPx}px`,
              }}
            >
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
                    ? `${title}. ${t(CARD_DETAILS[card.effectId])}`
                    : title;
                const body =
                  card.kind === 'special' && card.effectId !== undefined
                    ? t(CARD_BLURB[card.effectId])
                    : '';
                const selectionTool =
                  allowed.has('playComment') &&
                  !allowed.has('pinDiscard') &&
                  !allowed.has('respondAttack') &&
                  (card.effectId === 'flood' ||
                    card.effectId === 'pin' ||
                    card.effectId === 'keyboard');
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
                          retweetEmpty:
                            table.retweetMemory === null && table.pendingAttack === null,
                        })
                      : null,
                });
                helpById.set(card.instanceId, help);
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
                    fan={fanDegrees(index, fanCards.length, geometry.edgeAngle)}
                    arriving={arrivingIds.includes(card.instanceId)}
                    help={help}
                    image={cardImage(card.contentId)}
                    onInspect={(anchor) => {
                      inspectCard(card.instanceId, anchor);
                    }}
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
                        setFloodId((current) =>
                          current === card.instanceId ? null : card.instanceId,
                        );
                        setComments([]);
                        return;
                      }
                      if (selectionTool && card.effectId === 'pin') {
                        setPinId((current) =>
                          current === card.instanceId ? null : card.instanceId,
                        );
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
                        case 'pin-discard': {
                          const from = elementBox(cardElById.current.get(card.instanceId) ?? null);
                          void send('game:pinDiscard', { instanceId: card.instanceId }).then(
                            (ok) => {
                              if (!ok || !motionOn || from === null) return;
                              const discard = elementBox(discardPileRef.current);
                              if (discard === null) return;
                              setPlayFlights((current) => [
                                ...current,
                                createPlayFlight({
                                  kind: 'comment',
                                  from,
                                  to: pileSizedBox(discard),
                                  face: null,
                                  flipToBack: false,
                                  continueToDiscard: false,
                                  badge: null,
                                }),
                              ]);
                            },
                          );
                          return;
                        }
                        case 'reselect':
                          return;
                        case 'redirect':
                          if (table.legalTargetIds.length === 0) {
                            setHint(t('Saldırıyı yönlendirecek geçerli hedef yok.'));
                            return;
                          }
                          setRedirectId(card.instanceId);
                          return;
                        case 'shield':
                          snapshotSpecial(card.instanceId, true);
                          void send('game:attackRespond', {
                            action: 'shield',
                            instanceId: card.instanceId,
                          }).then(launchSpecialFlight);
                          return;
                        case 'verify':
                          snapshotSpecial(card.instanceId, true);
                          void send('game:attackRespond', {
                            action: 'verify',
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
                          let message = t('Bu kart şu anda oynanamaz.');
                          if (action.because === 'comment-not-now') {
                            const mine = table.players.find((player) => player.id === me);
                            message =
                              mine?.selectionStatus === 'locked'
                                ? t('Yorumun kilitli.')
                                : t('Yorum kartı bu aşamada oynanmaz.');
                          } else if (action.because === 'keyboard-on') {
                            message = t('Klavye açıkken yorum kartı seçilmez.');
                          } else if (
                            card.effectId === 'retweet' &&
                            table.retweetMemory === null &&
                            !table.pendingAttack
                          ) {
                            message = t(
                              'Kopyalanacak bir etki yok. Son kartınsa yine de bitirebilirsin.',
                            );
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
          </>
        ) : null}
        {tipAnchor !== null && helpById.has(tipAnchor.id) ? (
          <CardHelpTip text={helpById.get(tipAnchor.id) ?? ''} anchor={tipAnchor.el} />
        ) : null}
        {redirectId ? (
          <div className="mt-2 text-sm">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p>{t('Saldırıyı yönlendir')}:</p>
              <button
                className="btn-quiet min-h-9 px-3 text-sm"
                type="button"
                onClick={() => {
                  setRedirectId(null);
                }}
              >
                {t('Vazgeç')}
              </button>
            </div>
            <TargetPicker
              players={table.players.map((player) => ({
                id: player.id,
                nickname: player.nickname,
                status: player.status,
                handCount: player.handCount,
                selectionStatus: player.selectionStatus,
                disconnected: table.disconnectedPlayerIds.includes(player.id),
              }))}
              legalIds={table.legalTargetIds}
              statuses={table.statuses}
              effect={table.pendingAttack?.latestAttack ?? null}
              selfId={me}
              selectedId={null}
              onSelect={(playerId) => {
                snapshotSpecial(redirectId, false);
                void send('game:attackRespond', {
                  action: 'redirect',
                  instanceId: redirectId,
                  targetId: playerId,
                }).then((ok) => {
                  if (ok) setRedirectId(null);
                  launchSpecialFlight(ok);
                });
              }}
            />
          </div>
        ) : null}
        {allowed.has('pinDiscard') ? (
          <p className="mt-2 text-sm">{t('Başa sabitle kazandın: atacağın karta bas.')}</p>
        ) : null}
      </section>
      {motionOn && flyer
        ? Array.from({ length: Math.min(3, flyer.total) }, (_, index) => (
            <DrawFlightOverlay
              key={`${flyer.from.left}-${index}`}
              from={{ ...flyer.from, left: flyer.from.left + index * 10 }}
              to={{ ...flyer.to, left: flyer.to.left + index * 10 }}
              active={flyerOn}
              badge={index === 0 && flyer.total > 1 ? flyer.total : null}
            />
          ))
        : null}
      {motionOn
        ? playFlights.map((flight) => (
            <DrawFlightOverlay
              key={flight.id}
              from={flight.from}
              to={flight.to}
              active={flight.active}
              {...(flight.face === null ? {} : { face: overlayFace(flight.kind, flight.face) })}
              flipToBack={flight.flipToBack}
              badge={flight.badge}
            />
          ))
        : null}
      {motionOn && deal ? (
        <DealLayer plan={deal} playerIds={table.players.map((player) => player.id)} />
      ) : null}
      <LeaveMatchDialog
        dialogRef={leaveRef}
        onConfirm={() => {
          void send('room:leave', {});
        }}
      />
      <dialog
        ref={rulesRef}
        aria-labelledby="rules-title"
        className="w-[min(64rem,calc(100%-2rem))] rounded-2xl border border-border bg-table p-4 text-ink sm:p-6"
        onClick={(event) => {
          const dialog = event.currentTarget;
          const box = dialog.getBoundingClientRect();
          if (
            clickIsOnBackdrop(event.target === dialog, { x: event.clientX, y: event.clientY }, box)
          )
            dialog.close();
        }}
      >
        <form
          method="dialog"
          className="sticky -top-4 z-10 -mx-4 -mt-4 mb-4 flex items-center justify-between gap-3 border-b border-border bg-table px-4 py-3 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6"
        >
          <span className="font-semibold text-muted">{t('Kurallar')}</span>
          <button
            className="toolbar-control toolbar-control-icon btn-quiet"
            type="submit"
            aria-label={t('Kapat')}
            title={t('Kapat')}
          >
            <CloseIcon />
          </button>
        </form>
        <div className="flex flex-col gap-12">
          <HowToPlayContent inGame />
        </div>
        <form method="dialog" className="mt-6">
          <button className="btn-play" type="submit">
            {t('Kapat')}
          </button>
        </form>
      </dialog>
    </div>
  );
}

function LeaveMatchDialog({
  dialogRef,
  onConfirm,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  onConfirm: () => void;
}) {
  return (
    <dialog
      ref={dialogRef}
      className="w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-border bg-table p-6 text-ink"
    >
      <h2 className="text-xl font-bold">{t('Maçtan ayrıl')}</h2>
      <p className="mt-3 text-sm text-muted">
        {t('Bu tek oyunculu maç kapanır. Ayrıldıktan sonra botlar oynamaz.')}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <form method="dialog">
          <button className="btn-ghost" type="submit">
            {t('Vazgeç')}
          </button>
        </form>
        <button
          className="btn-primary"
          type="button"
          onClick={() => {
            dialogRef.current?.close();
            onConfirm();
          }}
        >
          {t('Ayrıl')}
        </button>
      </div>
    </dialog>
  );
}
