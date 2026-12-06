import type { HandCardView, SpecialEffectId } from '@son-yorum/engine';
import { useEffect, useRef, useState } from 'react';
import { interpretCardClick } from '../game/cardPlay';
import { useGame } from '../game/GameContext';
import { cardText } from '../game/content';
import { describeEvent, effectName, phaseName } from '../game/labels';
import { RulesContent } from '../site/RulesContent';

const TARGETED = new Set<SpecialEffectId>([
  'attack_two',
  'attack_four',
  'block',
  'dm',
  'shadow',
  'unfollow',
  'hacked',
  'note',
]);

interface PlayDraft {
  instanceId: string;
  effect: SpecialEffectId;
  cardIds: string[];
  targetId: string | null;
  noteCommentId: string | null;
}

export function PlayPage() {
  const { room, table, hand, events, notice, send, clearNotice } = useGame();
  const [now, setNow] = useState(() => Date.now());
  const [draft, setDraft] = useState<PlayDraft | null>(null);
  const [exchangeOn, setExchangeOn] = useState(false);
  const [redirectId, setRedirectId] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const rulesRef = useRef<HTMLDialogElement>(null);
  const [comments, setComments] = useState<string[]>([]);
  const [keyboardText, setKeyboardText] = useState('');
  const [useKeyboard, setUseKeyboard] = useState(false);
  const [floodId, setFloodId] = useState<string | null>(null);
  const [pinId, setPinId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  if (room === null || table === null || hand === null) {
    const waiting = room?.members.find((member) => member.id === room.selfId);
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-6">
        <p className="text-neutral-300">
          {waiting?.role === 'pending'
            ? 'Onay bekliyorsun. Oda sahibi onaylarsa sonraki turda elin dağıtılır.'
            : table !== null && hand === null
              ? 'Sonraki turda katılırsın. Bu turda elin yok.'
              : 'Masa hazırlanıyor…'}
        </p>
        {table ? (
          <p className="text-sm text-neutral-400">
            {room.code} · Tur {table.round} · {phaseName(table.phase)}
          </p>
        ) : null}
        {room ? (
          <button className="btn-ghost w-fit" type="button" onClick={() => { void send('room:leave', {}); }}>
            Ayrıl
          </button>
        ) : null}
      </main>
    );
  }

  const nameOf = (id: string): string => table.players.find((player) => player.id === id)?.nickname ?? 'Oyuncu';
  const allowed = new Set(hand.allowedActions);
  const me = room.selfId;
  const isOwner = room.ownerId === me;
  const secondsLeft =
    table.deadlineAt === null ? null : Math.max(0, Math.ceil((table.deadlineAt - now) / 1000));

  const resolvedEffect = (card: HandCardView): SpecialEffectId | null => {
    if (card.effectId === undefined) return null;
    if (card.effectId === 'retweet') return table.lastEffect;
    return card.effectId;
  };

  const startPlay = (card: HandCardView): void => {
    const effect = resolvedEffect(card);
    if (effect === null) return;
    clearNotice();
    if (effect === 'edit' || effect === 'unfollow' || TARGETED.has(effect)) {
      setDraft({ instanceId: card.instanceId, effect, cardIds: [], targetId: null, noteCommentId: null });
      return;
    }
    void send('game:playSpecial', { instanceId: card.instanceId });
  };

  const confirmPlay = (): void => {
    if (draft === null) return;
    const payload: {
      instanceId: string;
      targetId?: string;
      cardIds?: string[];
      noteCommentId?: string;
    } = { instanceId: draft.instanceId };
    if (draft.targetId) payload.targetId = draft.targetId;
    if (draft.cardIds.length > 0) payload.cardIds = draft.cardIds;
    if (draft.noteCommentId) payload.noteCommentId = draft.noteCommentId;
    void send('game:playSpecial', payload).then((ok) => {
      if (ok) setDraft(null);
    });
  };

  const commitSelection = (instanceIds: string[]): void => {
    const keyboardCard = hand.hand.find((card) => card.effectId === 'keyboard');
    const payload: {
      instanceIds: string[];
      keyboard?: { instanceId: string; text: string };
      floodId?: string;
      pinId?: string;
    } = { instanceIds: useKeyboard ? [] : instanceIds };
    if (useKeyboard && keyboardCard) {
      payload.keyboard = { instanceId: keyboardCard.instanceId, text: keyboardText };
    }
    if (!useKeyboard && floodId) payload.floodId = floodId;
    if (pinId) payload.pinId = pinId;
    void send('game:selectComment', payload).then((saved) => {
      if (saved) void send('game:lockComment', {});
    });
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

  const playReady = (): boolean => {
    if (draft === null) return false;
    if (draft.effect === 'edit') return draft.cardIds.length === 2;
    if (draft.effect === 'unfollow') return draft.cardIds.length === 1 && draft.targetId !== null;
    if (TARGETED.has(draft.effect)) {
      if (draft.targetId === null) return false;
      const entry = table.revealedEntries.find((item) => item.playerId === draft.targetId);
      if (draft.effect === 'note' && entry?.flood) return draft.noteCommentId !== null;
      return true;
    }
    return true;
  };

  return (
    <div
      className={`flex min-h-screen flex-col lg:grid lg:h-screen lg:grid-rows-[minmax(0,1fr)_auto] ${isOwner ? 'lg:grid-cols-[16rem_minmax(0,1fr)_18rem]' : 'lg:grid-cols-[16rem_minmax(0,1fr)]'}`}
    >
      <aside className="order-2 flex gap-2 overflow-x-auto border-b border-neutral-800 p-3 lg:order-none lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0">
        {table.players.map((player) => {
          const status = table.statuses.find((item) => item.playerId === player.id);
          const disconnected = table.disconnectedPlayerIds.includes(player.id);
          return (
            <div key={player.id} className="min-w-40 rounded-xl border border-neutral-800 p-3 text-sm lg:min-w-0">
              <p className="font-semibold">
                {player.nickname}
                {player.id === me ? ' · sen' : ''}
                {player.id === table.ownerId ? ' · sahip' : ''}
              </p>
              <p className="text-neutral-400">
                {player.handCount} kart
                {player.status === 'finished' && player.rank !== null ? ` · ${String(player.rank)}.` : ''}
                {player.status === 'left' ? ' · ayrıldı' : ''}
                {table.currentPlayerId === player.id ? ' · sıra' : ''}
                {player.selectionStatus === 'locked' ? ' · kilitli' : ''}
                {player.selectionStatus === 'passed' ? ' · pas' : ''}
                {player.lastCall === 'called' ? ' · Son Yorum' : ''}
                {disconnected ? ' · kopuk' : ''}
                {status?.type === 'blocked' ? ' · engelli' : ''}
                {status?.type === 'shadowBanned' ? ' · gölge ban' : ''}
                {status?.type === 'verified' ? ' · mavi tik' : ''}
              </p>
            </div>
          );
        })}
      </aside>

      <section className="order-1 flex flex-col gap-4 p-4 lg:order-none lg:overflow-y-auto">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm text-purple-300">
              {room.code} · Tur {table.round} · {phaseName(table.phase)} · yön {table.direction === 1 ? 'düz' : 'ters'}
            </p>
            <p className="text-sm text-neutral-400">
              Çekme destesi {table.drawPileCount} · Atık {table.discardPileCount}
              {secondsLeft === null ? '' : ` · ${String(secondsLeft)} sn`}
              {room.paused ? ' · oda duraklatıldı' : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              className="btn-ghost"
              type="button"
              onClick={() => {
                rulesRef.current?.showModal();
              }}
            >
              Kurallar
            </button>
            <button className="btn-ghost" type="button" onClick={() => { void send('room:leave', {}); }}>
              Ayrıl
            </button>
          </div>
        </header>

        {room.ownerId === me
          ? room.members
              .filter((member) => member.role === 'pending')
              .map((member) => (
                <div key={member.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-800 p-3 text-sm">
                  <p>{member.nickname} sonraki tur için onay bekliyor.</p>
                  <span className="flex gap-2">
                    <button
                      className="btn-primary px-3 py-1"
                      type="button"
                      onClick={() => { void send('room:approve', { playerId: member.id }); }}
                    >
                      Onayla
                    </button>
                    <button
                      className="btn-ghost px-3 py-1"
                      type="button"
                      onClick={() => { void send('room:reject', { playerId: member.id }); }}
                    >
                      Reddet
                    </button>
                  </span>
                </div>
              ))
          : null}

        <article className="rounded-2xl border border-neutral-700 bg-neutral-900 p-4">
          <p className="text-xs tracking-widest text-neutral-500">TWEET</p>
          <p className="mt-2 text-lg">{table.tweetContentId ? cardText(table.tweetContentId) : 'Tweet yok'}</p>
        </article>

        {table.pendingAttack ? (
          <p className="rounded-xl border border-red-800 bg-red-950/40 p-3 text-sm">
            Saldırı: {nameOf(table.pendingAttack.initiatorId)} → {nameOf(table.pendingAttack.targetId)} (+
            {table.pendingAttack.total})
          </p>
        ) : null}

        {table.noteTargetId ? (
          <p className="rounded-xl border border-amber-800 p-3 text-sm">
            {nameOf(table.noteTargetId)} yeni bir yorum seçecek.
          </p>
        ) : null}

        {table.revealedEntries.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {table.revealedEntries.map((entry) => (
              <article key={entry.playerId} className="rounded-xl border border-neutral-800 p-3">
                <p className="mb-2 text-sm font-semibold">{nameOf(entry.playerId)}</p>
                {entry.keyboardText ? <p>{entry.keyboardText}</p> : null}
                {entry.cards.map((card) => (
                  <p key={card.instanceId}>{cardText(card.contentId)}</p>
                ))}
                <p className="mt-2 text-xs text-neutral-500">
                  {entry.flood ? 'Flood · ' : ''}
                  {entry.pinned ? 'Sabitlendi' : ''}
                </p>
                {allowed.has('chooseWinner') ? (
                  <button
                    className="btn-primary mt-2 px-3 py-1"
                    type="button"
                    onClick={() => { void send('game:chooseWinner', { winnerId: entry.playerId }); }}
                  >
                    Kazanan seç
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        ) : null}

        {table.lastRoundResult ? (
          <p className="text-sm text-neutral-300">
            Son tur:{' '}
            {table.lastRoundResult.winnerId ? `${nameOf(table.lastRoundResult.winnerId)} kazandı` : 'kazanan yok'}
          </p>
        ) : null}

        {notice ? (
          <p className="text-sm text-red-300" role="alert">
            {notice}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {allowed.has('drawCard') ? (
            <button className="btn-primary" type="button" onClick={() => { void send('game:draw', {}); }}>
              Çek
            </button>
          ) : null}
          {allowed.has('passSpecial') ? (
            <button className="btn-ghost" type="button" onClick={() => { void send('game:passSpecial', {}); }}>
              Pas
            </button>
          ) : null}
          {allowed.has('passNote') ? (
            <button className="btn-ghost" type="button" onClick={() => { void send('game:passNote', {}); }}>
              Not oynama
            </button>
          ) : null}
          {allowed.has('exchangeSpecial') ? (
            <button className="btn-ghost" type="button" onClick={() => {
                setExchangeOn((on) => !on);
              }}>
              Takas
            </button>
          ) : null}
          {allowed.has('selectComment') && (useKeyboard || floodId !== null || comments.length > 0) ? (
            <button className="btn-primary" type="button" onClick={() => { commitSelection(comments); }}>
              Yorumu oyna
            </button>
          ) : null}
          {allowed.has('passComment') ? (
            <button className="btn-ghost" type="button" onClick={() => { void send('game:passComment', {}); }}>
              Yorum pas
            </button>
          ) : null}
          {allowed.has('callLast') ? (
            <button className="btn-primary" type="button" onClick={() => { void send('game:callLast', {}); }}>
              Son Yorum!
            </button>
          ) : null}
          {allowed.has('reportLast') ? (
            <button className="btn-ghost" type="button" onClick={() => {
                setReporting((value) => !value);
              }}>
              Son Yorum ihbarı
            </button>
          ) : null}
          {allowed.has('skipWinner') ? (
            <button className="btn-ghost" type="button" onClick={() => { void send('game:skipWinner', {}); }}>
              Kazanan yok
            </button>
          ) : null}
          {allowed.has('nextRound') ? (
            <button className="btn-primary" type="button" onClick={() => { void send('game:nextRound', {}); }}>
              Sonraki tur
            </button>
          ) : null}
          {allowed.has('respondAttack') ? (
            <button className="btn-primary" type="button" onClick={() => { void send('game:attackRespond', { action: 'accept' }); }}>
              Saldırıyı kabul et
            </button>
          ) : null}
        </div>

        {reporting ? (
          <div className="rounded-xl border border-amber-800 p-3 text-sm">
            <p className="mb-2">Yanlış ihbar 2 kart çektirir.</p>
            <div className="flex flex-wrap gap-2">
              {table.players
                .filter((player) => player.id !== me && player.status === 'active')
                .map((player) => (
                  <button
                    key={player.id}
                    className="btn-ghost"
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

        {exchangeOn ? <p className="text-sm text-neutral-300">Takas etmek için bir özel karta bas.</p> : null}

        {allowed.has('selectComment') ? (
          <div className="flex flex-col gap-2 text-sm">
            {hand.hand.some((card) => card.effectId === 'keyboard') ? (
              <label className="flex flex-col gap-1">
                <span>
                  <input
                    type="checkbox"
                    checked={useKeyboard}
                    onChange={(e) => {
                      setUseKeyboard(e.target.checked);
                      setComments([]);
                    }}
                  />{' '}
                  Klavye delikanlısı (kendi yorumun)
                </span>
                {useKeyboard ? (
                  <textarea
                    className="field min-h-20"
                    maxLength={200}
                    value={keyboardText}
                    onChange={(e) => {
                      setKeyboardText(e.target.value);
                    }}
                  />
                ) : null}
              </label>
            ) : null}
            {hand.hand.some((card) => card.effectId === 'flood') ? (
              <label>
                <input
                  type="checkbox"
                  checked={floodId !== null}
                  onChange={(e) => {
                    const card = hand.hand.find((item) => item.effectId === 'flood');
                    setFloodId(e.target.checked && card ? card.instanceId : null);
                    setComments([]);
                  }}
                />{' '}
                Flood (iki yorum)
              </label>
            ) : null}
            {hand.hand.some((card) => card.effectId === 'pin') ? (
              <label>
                <input
                  type="checkbox"
                  checked={pinId !== null}
                  onChange={(e) => {
                    const card = hand.hand.find((item) => item.effectId === 'pin');
                    setPinId(e.target.checked && card ? card.instanceId : null);
                  }}
                />{' '}
                Başa sabitle
              </label>
            ) : null}
          </div>
        ) : null}

      </section>

      {isOwner ? (
        <aside className="order-3 max-h-48 overflow-y-auto border-t border-neutral-800 p-3 text-sm lg:order-none lg:max-h-none lg:border-t-0 lg:border-l">
          <h2 className="mb-2 font-semibold">Olaylar</h2>
          <ul className="flex flex-col gap-1 text-neutral-300">
            {events.map((event, index) => (
              <li key={`${event.type}-${String(index)}`}>{describeEvent(event, nameOf)}</li>
            ))}
          </ul>
        </aside>
      ) : null}

      <section className={`order-4 border-t border-neutral-800 bg-neutral-950 p-3 ${isOwner ? 'lg:col-span-3' : 'lg:col-span-2'}`}>
        {table.phase === 'SPECIAL_TURNS' ? (
          <p className="mb-3 rounded-xl border border-purple-800 bg-purple-950/50 p-3 text-sm" role="status">
            Mor kart ve yeşil yorum elden atılır. Sıra yok; istediğin karta bas. Yorum gizli kalır.
            Mor kart oynamayacaksan Pas.
          </p>
        ) : null}
        {table.phase === 'COMMENT_SELECTION' ? (
          <p className="mb-3 rounded-xl border border-emerald-800 bg-emerald-950/40 p-3 text-sm" role="status">
            Özel kartlar bitti. Yorumunu henüz atmadıysan yeşil karta bas, ya da yorum pas geç.
          </p>
        ) : null}
        {hint ? (
          <p className="mb-2 text-sm text-amber-200" role="status">
            {hint}
          </p>
        ) : null}
        {draft ? (
          <div className="mb-3 rounded-xl border border-purple-800 p-3 text-sm">
            <p className="mb-2 font-semibold">{effectName(draft.effect)}</p>
            {draft.effect === 'edit' ? <p>Elinde iki kart daha seç.</p> : null}
            {draft.effect === 'unfollow' ? <p>Bir kart ve bir hedef seç.</p> : null}
            {TARGETED.has(draft.effect) ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {table.players
                  .filter((player) => player.id !== me && player.status === 'active')
                  .filter((player) => draft.effect !== 'note' || table.revealedEntries.some((entry) => entry.playerId === player.id))
                  .map((player) => (
                    <button
                      key={player.id}
                      className={draft.targetId === player.id ? 'btn-primary' : 'btn-ghost'}
                      type="button"
                      onClick={() => {
                        setDraft({ ...draft, targetId: player.id, noteCommentId: null });
                      }}
                    >
                      {player.nickname}
                    </button>
                  ))}
              </div>
            ) : null}
            {draft.effect === 'note' && draft.targetId ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {table.revealedEntries
                  .find((entry) => entry.playerId === draft.targetId)
                  ?.cards.map((card) => (
                    <button
                      key={card.instanceId}
                      className={draft.noteCommentId === card.instanceId ? 'btn-primary' : 'btn-ghost'}
                      type="button"
                      onClick={() => {
                        setDraft({ ...draft, noteCommentId: card.instanceId });
                      }}
                    >
                      {cardText(card.contentId)}
                    </button>
                  ))}
              </div>
            ) : null}
            <div className="mt-3 flex gap-2">
              <button className="btn-primary" type="button" disabled={!playReady()} onClick={confirmPlay}>
                Oyna
              </button>
              <button
                className="btn-ghost"
                type="button"
                onClick={() => {
                  setDraft(null);
                }}
              >
                Vazgeç
              </button>
            </div>
          </div>
        ) : null}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {hand.hand.map((card) => {
            const playable = hand.playableSpecialIds.includes(card.instanceId);
            const selected =
              comments.includes(card.instanceId) ||
              draft?.cardIds.includes(card.instanceId) === true ||
              draft?.instanceId === card.instanceId;
            const label = card.kind === 'comment' ? 'Yorum' : effectName(card.effectId ?? 'retweet');
            return (
              <button
                key={card.instanceId}
                type="button"
                className={`w-36 shrink-0 rounded-xl border p-3 text-left text-sm ${
                  card.effectId === 'attack_two' || card.effectId === 'attack_four'
                    ? 'border-red-800 bg-red-950/40'
                    : card.kind === 'comment'
                      ? 'border-emerald-800 bg-emerald-950/40'
                      : 'border-purple-800 bg-purple-950/30'
                } ${selected ? 'ring-2 ring-purple-300' : ''}`}
                onClick={() => {
                  setHint(null);
                  if (draft && (draft.effect === 'edit' || draft.effect === 'unfollow') && card.instanceId !== draft.instanceId) {
                    const limit = draft.effect === 'edit' ? 2 : 1;
                    const next = draft.cardIds.includes(card.instanceId)
                      ? draft.cardIds.filter((id) => id !== card.instanceId)
                      : [...draft.cardIds, card.instanceId].slice(0, limit);
                    setDraft({ ...draft, cardIds: next });
                    return;
                  }
                  const action = interpretCardClick({
                    kind: card.kind,
                    ...(card.effectId === undefined ? {} : { effectId: card.effectId }),
                    playable,
                    resolvedEffect: resolvedEffect(card),
                    selecting: allowed.has('selectComment'),
                    multiComment: floodId !== null,
                    keyboardOn: useKeyboard,
                    exchangeOn,
                    pinDiscard: allowed.has('pinDiscard'),
                    reselectComment: allowed.has('reselectComment'),
                    respondAttack: allowed.has('respondAttack'),
                  });
                  switch (action.kind) {
                    case 'exchange':
                      void send('game:exchange', { instanceId: card.instanceId }).then((ok) => {
                        if (ok) setExchangeOn(false);
                      });
                      return;
                    case 'pin-discard':
                      void send('game:pinDiscard', { instanceId: card.instanceId });
                      return;
                    case 'reselect':
                      void send('game:reselectComment', { instanceId: card.instanceId });
                      return;
                    case 'redirect':
                      setRedirectId(card.instanceId);
                      return;
                    case 'shield':
                      void send('game:attackRespond', { action: 'shield', instanceId: card.instanceId });
                      return;
                    case 'play-special':
                      if (action.needsChooser) startPlay(card);
                      else void send('game:playSpecial', { instanceId: card.instanceId });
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
                      } else if (card.effectId === 'retweet' && table.lastEffect === null) {
                        message = 'Retweet için bu turda kopyalanacak bir kart yok. Başka bir özel kart oyna ya da pas geç.';
                      }
                      setHint(message);
                      return;
                    }
                  }
                }}
              >
                <span className="block text-xs text-neutral-400">{label}</span>
                <span className="mt-2 block">{card.kind === 'special' ? label : cardText(card.contentId)}</span>
              </button>
            );
          })}
        </div>
        {redirectId ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span>Saldırıyı yönlendir:</span>
            {table.players
              .filter((player) => player.status === 'active' && player.id !== me)
              .map((player) => (
                <button
                  key={player.id}
                  className="btn-ghost"
                  type="button"
                  onClick={() =>
                    void send('game:attackRespond', {
                      action: 'redirect',
                      instanceId: redirectId,
                      targetId: player.id,
                    }).then((ok) => {
                      if (ok) setRedirectId(null);
                    })
                  }
                >
                  {player.nickname}
                </button>
              ))}
          </div>
        ) : null}
        {allowed.has('pinDiscard') ? <p className="mt-2 text-sm">Başa sabitle kazandın: atacağın karta bas.</p> : null}
        {allowed.has('reselectComment') ? <p className="mt-2 text-sm">Yeni yorumun için bir yorum kartına bas.</p> : null}
      </section>
      <dialog ref={rulesRef} className="w-[min(40rem,calc(100%-2rem))] rounded-2xl border border-neutral-700 bg-neutral-950 p-6 text-neutral-100">
        <h2 className="mb-4 text-2xl font-bold">Kurallar</h2>
        <RulesContent />
        <form method="dialog" className="mt-6">
          <button className="btn-primary" type="submit">
            Kapat
          </button>
        </form>
      </dialog>
    </div>
  );
}
