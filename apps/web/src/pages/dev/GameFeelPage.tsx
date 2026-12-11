import { comments, tweets } from '@son-yorum/content';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { cardText } from '../../game/content';
import { effectName } from '../../game/labels';
import { soundsToPlay } from '../../game/table/audioPolicy';
import { CARD_BLURB } from '../../game/table/cardVisual';
import { DealLayer } from '../../game/table/DealLayer';
import { boxFromRect, isUsableBox, type FlightBox } from '../../game/table/drawFlight';
import { DrawFlightOverlay } from '../../game/table/DrawFlightOverlay';
import {
  FEEL_HAND_SIZES,
  FEEL_PLAYERS,
  FEEL_STAGE_WIDTHS,
  feelDealPlan,
  feelScenario,
  feelScenarios,
  type FeelScenario,
} from '../../game/table/feelFixtures';
import { fanDegrees, handGeometry } from '../../game/table/handLayout';
import { primaryLabel, pulseFrom, type PulseKind, type VisualEvent } from '../../game/table/motion';
import { PlayerRail, type SeatCard } from '../../game/table/PlayerRail';
import { Piles } from '../../game/table/Piles';
import { PlayingCard } from '../../game/table/PlayingCard';
import { pileSizedBox, type FlightFace } from '../../game/table/playFlight';
import { RevealBoard } from '../../game/table/RevealBoard';
import { TweetPost } from '../../game/table/TweetPost';
import { SoundBenchPanel, useSoundBench } from './soundBench';

type Channel = 'motion' | 'sound' | 'both';

interface PreviewFlight {
  id: string;
  from: FlightBox;
  to: FlightBox;
  active: boolean;
  face: FlightFace | null;
  flip: boolean;
  badge: number | null;
}

const HAND = comments.slice(0, FEEL_HAND_SIZES[FEEL_HAND_SIZES.length - 1]);
const TWEET_A = tweets[0]?.text ?? '';
const TWEET_B = tweets[1]?.text ?? TWEET_A;

function measure(selector: string): FlightBox | null {
  const el = document.querySelector(selector);
  if (!(el instanceof HTMLElement)) return null;
  const box = boxFromRect(el.getBoundingClientRect());
  return isUsableBox(box) ? box : null;
}

function boxOf(el: HTMLElement | null): FlightBox | null {
  if (el === null) return null;
  const box = boxFromRect(el.getBoundingClientRect());
  return isUsableBox(box) ? box : null;
}

function landing(box: FlightBox | null): FlightBox | null {
  return box === null ? null : pileSizedBox(box);
}

function previewSeats(handSize: number, events: readonly VisualEvent[]): SeatCard[] {
  return FEEL_PLAYERS.map((player, index) => {
    let handCount = index === 0 ? handSize : 6;
    let status: SeatCard['status'] = 'active';
    let rank: number | null = null;
    let lastCall: SeatCard['lastCall'] = null;
    let effect: SeatCard['effect'] = null;
    let target = false;
    for (const event of events) {
      if ((event.kind === 'attack' || event.kind === 'defense') && event.targetId === player.id) {
        target = true;
      }
      if (event.kind === 'placement' && event.playerId === player.id) {
        status = 'finished';
        rank = event.amount;
        handCount = 0;
      }
      if (event.kind === 'last-call' && event.playerId === player.id) lastCall = 'called';
      if (event.kind === 'status' && event.playerId === player.id && event.effect === 'verified') {
        effect = 'verified';
      }
    }
    return {
      id: player.id,
      nickname: player.name,
      handCount,
      status,
      rank,
      selectionStatus: null,
      lastCall,
      self: index === 0,
      owner: index === 0,
      turn: index === 0,
      target,
      disconnected: false,
      effect,
      bot: false,
      placement: null,
    };
  });
}

function systemReduced(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function GameFeelPage() {
  const bench = useSoundBench();
  const scenarios = feelScenarios();
  const fanRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<HTMLDivElement>(null);
  const flags = useRef({ motion: true, sound: true });
  const [animationOn, setAnimationOn] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [system] = useState(systemReduced);
  const [handSize, setHandSize] = useState(6);
  const [stageWidth, setStageWidth] = useState<number | null>(null);
  const [fanWidth, setFanWidth] = useState(720);
  const [flights, setFlights] = useState<PreviewFlight[]>([]);
  const [deal, setDeal] = useState<ReturnType<typeof feelDealPlan> | null>(null);
  const [dealKey, setDealKey] = useState(0);
  const [pulse, setPulse] = useState<{ ids: string[]; kind: PulseKind } | null>(null);
  const [reveal, setReveal] = useState(false);
  const [revealKey, setRevealKey] = useState(0);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [tweet, setTweet] = useState(TWEET_A);
  const [tweetEnter, setTweetEnter] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [directionTick, setDirectionTick] = useState(0);
  const [lastPop, setLastPop] = useState(false);
  const [matchOn, setMatchOn] = useState(false);
  const [events, setEvents] = useState<readonly VisualEvent[]>([]);
  const [note, setNote] = useState('Önizleme çok oyunculu oyunun yerine geçmez.');
  const motion = animationOn && !reduced;
  useEffect(() => {
    flags.current = { motion, sound: soundOn };
  }, [motion, soundOn]);

  useLayoutEffect(() => {
    const fan = fanRef.current;
    if (fan === null) return;
    const measureFan = (): void => {
      setFanWidth(fan.clientWidth);
    };
    measureFan();
    const observer = new ResizeObserver(measureFan);
    observer.observe(fan);
    return () => {
      observer.disconnect();
    };
  }, [stageWidth, handSize]);

  function reset() {
    setFlights([]);
    setDeal(null);
    setPulse(null);
    setReveal(false);
    setWinnerId(null);
    setTweet(TWEET_A);
    setTweetEnter(false);
    setLeaving(null);
    setDirection(1);
    setDirectionTick(0);
    setLastPop(false);
    setMatchOn(false);
    setEvents([]);
    setNote('Önizleme sıfırlandı.');
  }

  function launch(next: PreviewFlight[]) {
    setFlights(next);
    window.requestAnimationFrame(() => {
      setFlights((current) => current.map((flight) => ({ ...flight, active: true })));
    });
  }

  function flightsFor(scenario: FeelScenario, visual: readonly VisualEvent[]): PreviewFlight[] {
    const pile = measure('[data-draw-pile]');
    const hand = measure('[data-hand-fan]');
    const submit = landing(boxOf(submitRef.current));
    const ada = landing(measure('[data-seat-id="ada"]'));
    const bora = landing(measure('[data-seat-id="bora"]'));
    const cem = landing(measure('[data-seat-id="cem"]'));
    const fromHand = measure('.hand-card');
    const drawEvent = visual.find((event) => event.kind === 'draw' || event.kind === 'report');
    const shown = Math.min(3, drawEvent?.shown ?? drawEvent?.count ?? 1);
    const stamp = Date.now();
    const built: PreviewFlight[] = [];
    const push = (
      id: string,
      from: FlightBox | null,
      to: FlightBox | null,
      face: FlightFace | null,
      flip: boolean,
      mark: number | null,
    ) => {
      if (from === null || to === null) return;
      built.push({ id, from, to, active: false, face, flip, badge: mark });
    };
    if (scenario.flight === 'draw' && pile !== null) {
      const to = drawEvent?.playerId === 'cem' ? cem : (hand ?? ada);
      for (let index = 0; index < shown; index += 1) {
        push(
          `draw-${stamp}-${index}`,
          { ...pile, left: pile.left + index * 8 },
          to,
          null,
          false,
          index === 0 ? (drawEvent?.count ?? null) : null,
        );
      }
    }
    if (scenario.flight === 'comment') {
      const sample = HAND[0];
      push(
        `comment-${stamp}`,
        fromHand,
        submit,
        sample === undefined ? null : { kind: 'comment', title: sample.text, body: '' },
        true,
        null,
      );
    }
    if (scenario.flight === 'special') {
      push(
        `special-${stamp}`,
        fromHand,
        submit,
        {
          kind: 'special',
          effectId: 'keyboard',
          title: effectName('keyboard'),
          body: CARD_BLURB.keyboard,
        },
        false,
        null,
      );
    }
    if (scenario.flight === 'pass') push(`pass-${stamp}`, ada, bora, null, false, null);
    return built;
  }

  function play(scenario: FeelScenario, channel: Channel, caption?: string) {
    const wantMotion = channel !== 'sound' && flags.current.motion;
    const wantSound = channel !== 'motion' && flags.current.sound;
    const cues = soundsToPlay(
      scenario.events.flatMap((event) => (event.sound === null ? [] : [event.sound])),
    );
    if (wantSound && cues.length > 0) bench.playCues(cues, caption ?? scenario.title);
    else if (wantSound) bench.setNotice(`${scenario.title}: bu adımda oyun ses çalmaz.`);
    else if (caption !== undefined) bench.setNotice(caption);
    setEvents(scenario.events);
    setNote(primaryLabel(scenario.events) ?? scenario.detail);
    if (!wantMotion) {
      setFlights([]);
      setDeal(null);
      setPulse(null);
      setReveal(false);
      setTweetEnter(false);
      setLastPop(false);
      setMatchOn(false);
      return;
    }
    setPulse(pulseFrom(scenario.events));
    setReveal(scenario.events.some((event) => event.kind === 'reveal' || event.kind === 'winner'));
    setRevealKey((value) => value + 1);
    setWinnerId(scenario.events.find((event) => event.kind === 'winner')?.playerId ?? null);
    if (scenario.events.some((event) => event.kind === 'tweet')) {
      setLeaving(tweet);
      setTweet((current) => (current === TWEET_A ? TWEET_B : TWEET_A));
      setTweetEnter(true);
    } else {
      setTweetEnter(false);
      setLeaving(null);
    }
    if (scenario.events.some((event) => event.kind === 'direction')) {
      setDirection((current) => (current === 1 ? -1 : 1));
      setDirectionTick((value) => value + 1);
    }
    setLastPop(scenario.events.some((event) => event.kind === 'last-call'));
    setMatchOn(scenario.events.some((event) => event.kind === 'match'));
    if (scenario.events.some((event) => event.kind === 'deal')) {
      setDeal(feelDealPlan());
      setDealKey((value) => value + 1);
    } else setDeal(null);
    launch(flightsFor(scenario, scenario.events));
  }

  function playMany(ids: readonly string[], caption: string) {
    const picked = ids.flatMap((id) => {
      const found = feelScenario(id);
      return found === null ? [] : [found];
    });
    const flight = picked.find((item) => item.flight !== null)?.flight ?? null;
    play(
      {
        id: 'overlap',
        title: caption,
        detail: caption,
        events: picked.flatMap((item) => item.events),
        flight,
      },
      'both',
      caption,
    );
  }

  const geometry = handGeometry(Math.max(handSize, 1), fanWidth);
  const cards = HAND.slice(0, handSize);
  const revealEntries = FEEL_PLAYERS.map((player, index) => ({
    playerId: player.id,
    cards: [{ instanceId: `feel-${player.id}`, contentId: HAND[index]?.id ?? '' }],
    keyboardText: null,
    keyboardId: null,
    flood: false,
    pinned: false,
  }));

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold tracking-widest text-accent">GELİŞTİRME</p>
        <h1 className="text-3xl font-bold">Oyun hissi laboratuvarı</h1>
        <p className="max-w-3xl text-muted">
          Üç oyunculu yerel masa. Hareket ve ses, oyunun kendi bileşenlerinden gelir. Bu sayfa çok
          oyunculu kuralları doğrulamaz.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/dev/sounds" className="btn-ghost w-fit">
            Ses laboratuvarı
          </Link>
          <Link to="/" className="btn-ghost w-fit">
            Ana sayfa
          </Link>
        </div>
      </header>
      <section className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-quiet min-h-11"
          aria-pressed={animationOn}
          onClick={() => {
            setAnimationOn((current) => !current);
          }}
        >
          Animasyon {animationOn ? 'açık' : 'kapalı'}
        </button>
        <button
          type="button"
          className="btn-quiet min-h-11"
          aria-pressed={soundOn}
          onClick={() => {
            setSoundOn((current) => !current);
          }}
        >
          Ses {soundOn ? 'açık' : 'kapalı'}
        </button>
        <button
          type="button"
          className="btn-quiet min-h-11"
          aria-pressed={reduced}
          onClick={() => {
            setReduced((current) => !current);
          }}
        >
          Azaltılmış hareket
        </button>
        <button type="button" className="btn-quiet min-h-11" onClick={reset}>
          Sıfırla
        </button>
        <button
          type="button"
          className="btn-quiet min-h-11"
          onClick={() => {
            const draw = feelScenario('draw-one');
            if (draw === null) return;
            play(draw, 'both', 'Hızlı çekme.');
            window.setTimeout(() => {
              play(draw, 'both', 'Hızlı çekme.');
            }, 280);
          }}
        >
          Hızlı olay
        </button>
        <button
          type="button"
          className="btn-quiet min-h-11"
          onClick={() => {
            playMany(['linc', 'draw-one'], 'Üst üste: Linç ve kart çekme.');
          }}
        >
          Üst üste olay
        </button>
        <label className="flex items-center gap-2 text-sm">
          El
          <select
            className="field"
            value={handSize}
            aria-label="El boyu"
            onChange={(event) => {
              setHandSize(Number(event.target.value));
            }}
          >
            {FEEL_HAND_SIZES.map((size) => (
              <option key={size} value={size}>
                {size} kart
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          Genişlik
          <select
            className="field"
            value={stageWidth ?? 'full'}
            aria-label="Masa genişliği"
            onChange={(event) => {
              const value = event.target.value;
              setStageWidth(value === 'full' ? null : Number(value));
            }}
          >
            <option value="full">Tam</option>
            {FEEL_STAGE_WIDTHS.map((width) => (
              <option key={width} value={width}>
                {width} px
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted">
          Sistem hareketi {system ? 'azaltılmış' : 'açık'}. Deneme{' '}
          {reduced ? 'azaltılmış' : 'normal'}.
        </p>
      </section>
      <SoundBenchPanel bench={bench} />
      <div
        data-motion={motion ? 'on' : 'off'}
        className="mx-auto flex w-full max-w-full flex-col gap-3"
        style={stageWidth === null ? undefined : { width: stageWidth }}
      >
        <PlayerRail seats={previewSeats(handSize, events)} connected pulse={pulse} />
        <div className="flex flex-wrap items-center gap-2 text-sm text-accent">
          <span>LAB</span>
          <span>Tur 1</span>
          <span key={directionTick} className={directionTick > 0 ? 'direction-tick' : undefined}>
            yön {direction === 1 ? 'düz →' : '← ters'}
          </span>
          <button
            type="button"
            className={`btn-play min-h-11 ${lastPop ? 'last-call-pop' : ''}`}
            onClick={() => {
              const found = feelScenario('last-call');
              if (found) play(found, 'both');
            }}
          >
            Son Yorum!
          </button>
        </div>
        <p className="text-sm text-muted" role="status">
          {note}
        </p>
        {leaving !== null ? (
          <p className="tweet-leave text-sm text-muted" aria-hidden="true">
            {leaving}
          </p>
        ) : null}
        <TweetPost text={tweet} round={1} entering={tweetEnter} />
        {matchOn ? <p className="results-enter text-lg font-semibold">Oyun bitti.</p> : null}
        {reveal ? (
          <RevealBoard
            key={revealKey}
            entries={revealEntries}
            animate={motion}
            nameOf={(id) => FEEL_PLAYERS.find((player) => player.id === id)?.name ?? 'Oyuncu'}
            textOf={cardText}
            canChoose={false}
            winningPlayerId={winnerId}
            selected={null}
            onSelect={() => {
              return undefined;
            }}
          />
        ) : null}
        <Piles drawCount={180} discardCount={1} lastEffect={null} submitRef={submitRef} />
        <div
          ref={fanRef}
          data-hand-fan=""
          className="hand-fan"
          style={{
            ['--hand-step' as string]: `${geometry.stepPx}px`,
            ['--hand-lift' as string]: `${geometry.liftPx}px`,
          }}
        >
          {cards.map((card, index) => (
            <PlayingCard
              key={`${card.id}-${index}`}
              kind="comment"
              title={card.text}
              body=""
              spoken={card.text}
              selected={false}
              quiet={false}
              fan={fanDegrees(index, cards.length, geometry.edgeAngle)}
              onClick={() => {
                return undefined;
              }}
            />
          ))}
        </div>
      </div>
      <ul className="flex flex-col gap-2">
        {scenarios.map((scenario) => {
          const silent = scenario.events.every((event) => event.sound === null);
          return (
            <li
              key={scenario.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3"
            >
              <div className="min-w-0">
                <p className="font-semibold">{scenario.title}</p>
                <p className="text-sm text-muted">{scenario.detail}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-quiet min-h-11"
                  onClick={() => {
                    play(scenario, 'motion');
                  }}
                >
                  Hareket
                </button>
                <button
                  type="button"
                  className="btn-quiet min-h-11"
                  disabled={silent}
                  title={silent ? 'Bu adımda oyun ses çalmaz.' : undefined}
                  onClick={() => {
                    play(scenario, 'sound');
                  }}
                >
                  Ses
                </button>
                <button
                  type="button"
                  className="btn-play min-h-11"
                  onClick={() => {
                    play(scenario, 'both');
                  }}
                >
                  İkisi
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {deal !== null && motion ? (
        <DealLayer key={dealKey} plan={deal} playerIds={FEEL_PLAYERS.map((player) => player.id)} />
      ) : null}
      {flights.map((flight) => (
        <DrawFlightOverlay
          key={flight.id}
          from={flight.from}
          to={flight.to}
          active={flight.active}
          face={flight.face}
          flipToBack={flight.flip}
          badge={flight.badge}
        />
      ))}
    </main>
  );
}
