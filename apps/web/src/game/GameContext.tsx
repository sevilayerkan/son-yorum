import type { GameEvent, PrivateGameView, TimerSettings } from '@son-yorum/engine';
import type {
  Ack,
  BotDifficulty,
  BotSpeed,
  DeckLanguage,
  ClientToServerEvents,
  MutationEvent,
  MutationPayload,
  PublicGameMessage,
  RoomView,
  ServerToClientEvents,
  SessionInfo,
} from '@son-yorum/shared';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { errorText } from './labels';
import {
  ackNoticeKind,
  afterExpiry,
  afterSuccess,
  TRANSIENT_NOTICE_MS,
  type Notice,
  type NoticeKind,
} from './notice';
import { SERVER_URL, socketEndpoint } from './serverEndpoint';
import { clearSession, saveSession } from './session';
import { trackBrowserAction } from '../analytics/browser';
import { emitWithStaleRetry } from './voting';
import { getLanguage, t } from '../i18n';

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface GameApi {
  room: RoomView | null;
  table: PublicGameMessage | null;
  hand: PrivateGameView | null;
  events: GameEvent[];
  notice: string | null;
  closed: string | null;
  connected: boolean;
  createRoom: (nickname: string) => Promise<SessionInfo | null>;
  startSolo: (input: {
    nickname: string;
    botCount: number;
    difficulty: BotDifficulty;
    speed: BotSpeed;
    timers: TimerSettings;
    startingComments: number;
    deckLanguage: DeckLanguage;
    capsOnly: boolean;
  }) => Promise<SessionInfo | null>;
  joinRoom: (code: string, nickname: string) => Promise<SessionInfo | null>;
  resume: (code: string, token: string) => Promise<boolean>;
  send: <E extends MutationEvent>(event: E, payload: MutationPayload<E>) => Promise<boolean>;
  clearNotice: () => void;
}

interface Bridge {
  setRoom: (view: RoomView) => void;
  setTable: (view: PublicGameMessage) => void;
  setHand: (view: PrivateGameView) => void;
  pushEvents: (events: GameEvent[], replace?: boolean) => void;
  setNotice: (notice: string | null, kind?: NoticeKind) => void;
  clearTransientNotice: () => void;
  setClosed: (closed: string | null) => void;
  setConnected: (connected: boolean) => void;
}

let socket: GameSocket | null = null;
let session: SessionInfo | null = null;
let version = 0;
let bridge: Bridge | null = null;
let noticeSeq = 0;

function failMessage(ack: Ack): string {
  return ack.ok ? '' : errorText(ack.errorCode);
}

function ensureSocket(): GameSocket {
  if (socket) return socket;
  const next: GameSocket = io(socketEndpoint(SERVER_URL), {
    autoConnect: true,
    transports: ['websocket', 'polling'],
  });
  next.on('connect', () => {
    bridge?.setConnected(true);
    bridge?.setNotice(null);
    if (session) {
      void next.emitWithAck('room:resume', { code: session.roomCode, token: session.token });
    }
  });
  next.on('disconnect', () => {
    bridge?.setConnected(false);
  });
  next.on('connect_error', () => {
    bridge?.setNotice(t('Sunucuya bağlanılamadı. Sunucu çalışıyor mu?'));
  });
  next.on('room:state', (view) => {
    version = view.version;
    bridge?.setRoom(view);
  });
  next.on('game:publicState', (view) => {
    bridge?.setTable(view);
  });
  next.on('game:privateState', (view) => {
    bridge?.setHand(view);
  });
  next.on('game:event', (message) => {
    bridge?.pushEvents(message.events, message.replace === true);
  });
  next.on('room:closed', (reason) => {
    if (reason === 'replaced') {
      bridge?.setClosed(t('Bu hesap başka bir sekmede açıldı.'));
      return;
    }
    if (session) clearSession(session.roomCode);
    session = null;
    bridge?.setClosed(reason === 'rejected' ? t('Katılım isteğin reddedildi.') : LEFT_ROOM_MESSAGE);
  });
  socket = next;
  return next;
}

/** Shown after leaving, removal or expiry. The closed screen offers support only then. */
export const LEFT_ROOM_MESSAGE = 'Odadan ayrıldın.';

let latestMode: 'multiplayer' | 'single' = 'multiplayer';

function noteConfirmed(
  event: 'room_created' | 'room_joined' | 'game_started' | 'rematch_started',
  mode: 'multiplayer' | 'single',
  dedupeKey: string,
): void {
  try {
    trackBrowserAction(event, { mode }, dedupeKey);
  } catch {
    // A measurement failure leaves the room action in place.
  }
}

function remember(next: SessionInfo): void {
  session = next;
  saveSession(next);
  bridge?.setClosed(null);
  bridge?.setNotice(null);
}

async function createRoom(nickname: string): Promise<SessionInfo | null> {
  const ack = await ensureSocket().emitWithAck('room:create', {
    nickname,
    deckLanguage: getLanguage(),
  });
  if (!ack.ok) {
    bridge?.setNotice(failMessage(ack));
    return null;
  }
  remember(ack);
  noteConfirmed('room_created', 'multiplayer', `created:${String(Date.now())}`);
  return ack;
}

async function startSolo(input: {
  nickname: string;
  botCount: number;
  difficulty: BotDifficulty;
  speed: BotSpeed;
  timers: TimerSettings;
  startingComments: number;
  deckLanguage: DeckLanguage;
  capsOnly: boolean;
}): Promise<SessionInfo | null> {
  const ack = await ensureSocket().emitWithAck('room:createSolo', input);
  if (!ack.ok) {
    bridge?.setNotice(failMessage(ack));
    return null;
  }
  remember(ack);
  const stamp = String(Date.now());
  noteConfirmed('room_created', 'single', `created:${stamp}`);
  noteConfirmed('game_started', 'single', `started:${stamp}`);
  return ack;
}

async function joinRoom(code: string, nickname: string): Promise<SessionInfo | null> {
  const ack = await ensureSocket().emitWithAck('room:join', { code, nickname });
  if (!ack.ok) {
    bridge?.setNotice(failMessage(ack));
    return null;
  }
  remember(ack);
  noteConfirmed('room_joined', 'multiplayer', `joined:${String(Date.now())}`);
  return ack;
}

async function resume(code: string, token: string): Promise<boolean> {
  session = { roomCode: code, playerId: '', token, role: 'player' };
  const ack = await ensureSocket().emitWithAck('room:resume', { code, token });
  if (!ack.ok) {
    session = null;
    clearSession(code);
    bridge?.setNotice(failMessage(ack));
    return false;
  }
  session = { roomCode: code, playerId: ack.playerId, token, role: 'player' };
  bridge?.setNotice(null);
  return true;
}

async function send<E extends MutationEvent>(
  event: E,
  payload: MutationPayload<E>,
): Promise<boolean> {
  const current = ensureSocket();
  const ack = await emitWithStaleRetry(
    event,
    payload,
    crypto.randomUUID(),
    () => version,
    (envelope) => current.emitWithAck(event as 'game:draw', envelope as never),
  );
  if (!ack.ok) {
    bridge?.setNotice(failMessage(ack), ackNoticeKind(ack.errorCode));
    return false;
  }
  version = ack.version;
  bridge?.clearTransientNotice();
  if (event === 'game:start') {
    noteConfirmed('game_started', latestMode, `started:${String(ack.version)}`);
  } else if (event === 'game:rematch') {
    noteConfirmed('rematch_started', latestMode, `rematch:${String(ack.version)}`);
  }
  return true;
}

function clearNotice(): void {
  bridge?.setNotice(null);
}

const GameContext = createContext<GameApi | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [room, setRoomState] = useState<RoomView | null>(null);
  const [table, setTable] = useState<PublicGameMessage | null>(null);
  const [hand, setHand] = useState<PrivateGameView | null>(null);
  const [events, setEvents] = useState<GameEvent[]>([]);
  const [notice, setNoticeState] = useState<Notice | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    bridge = {
      setRoom(view) {
        latestMode = view.mode;
        setRoomState(view);
      },
      setTable,
      setHand,
      pushEvents(incoming, replace = false) {
        setEvents((prev) => (replace ? incoming : [...prev, ...incoming]).slice(-80));
      },
      setNotice(text, kind = 'persistent') {
        noticeSeq += 1;
        setNoticeState(text === null ? null : { id: noticeSeq, text, kind });
      },
      clearTransientNotice() {
        setNoticeState(afterSuccess);
      },
      setClosed,
      setConnected,
    };
    ensureSocket();
    return () => {
      bridge = null;
      socket?.disconnect();
      socket = null;
    };
  }, []);

  useEffect(() => {
    if (notice?.kind !== 'transient') return undefined;
    const id = notice.id;
    const timer = window.setTimeout(() => {
      setNoticeState((current) => afterExpiry(current, id));
    }, TRANSIENT_NOTICE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);

  const api: GameApi = {
    room,
    table,
    hand,
    events,
    notice: notice?.text ?? null,
    closed,
    connected,
    createRoom,
    startSolo,
    joinRoom,
    resume,
    send,
    clearNotice,
  };

  return <GameContext.Provider value={api}>{children}</GameContext.Provider>;
}

export function useGame(): GameApi {
  const api = useContext(GameContext);
  if (api === null) throw new Error('useGame outside provider');
  return api;
}
