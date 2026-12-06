import type { GameEvent, Phase, SpecialEffectId } from '@son-yorum/engine';
import type { ErrorCode } from '@son-yorum/shared';
import { cardText } from './content';

const EFFECTS: Record<SpecialEffectId, string> = {
  attack_two: 'Linç',
  attack_four: 'Viral oldu',
  shield: 'Linç Savar',
  block: 'Engelle',
  edit: 'Edit',
  dm: 'DM kutusu',
  trend: 'Gündem değişti',
  keyboard: 'Klavye delikanlısı',
  pin: 'Başa sabitle',
  shadow: 'Gölge ban',
  retweet: 'Retweet',
  unfollow: 'Takipten çık',
  hacked: 'Hesap çalındı',
  note: 'Topluluk notu',
  verified: 'Mavi tik',
  reverse: 'U dönüşü',
  flood: 'Flood',
};

export function effectName(effect: SpecialEffectId): string {
  return EFFECTS[effect];
}

const PHASES: Record<Phase, string> = {
  SPECIAL_TURNS: 'Tur',
  COMMENT_SELECTION: 'Kalan yorumlar',
  NOTE_WINDOW: 'Topluluk notu',
  DISCUSSION: 'Tartışma',
  RESOLUTION: 'Başa sabitle',
  ROUND_END: 'Tur sonu',
  FINISHED: 'Oyun bitti',
};

export function phaseName(phase: Phase): string {
  return PHASES[phase];
}

const ERRORS: Partial<Record<ErrorCode, string>> = {
  INVALID_PAYLOAD: 'Bu istek geçersiz.',
  RATE_LIMITED: 'Çok hızlı gidiyorsun, bir saniye bekle.',
  ROOM_NOT_FOUND: 'Oda bulunamadı.',
  INVALID_TOKEN: 'Oturum geçersiz. Yeniden katıl.',
  NOT_AUTHENTICATED: 'Önce odaya katıl.',
  NICKNAME_TAKEN: 'Bu takma ad odada kullanılıyor.',
  ROOM_FULL: 'Oda dolu.',
  NOT_OWNER: 'Bunu yalnız oda sahibi yapabilir.',
  NOT_A_PLAYER: 'Onay bekleyen oyuncular hamle yapamaz.',
  NOT_IN_LOBBY: 'Oyun başladıktan sonra ayar değişmez.',
  NOT_ENOUGH_PLAYERS: 'Başlamak için en az 2 oyuncu gerekir.',
  STALE_VERSION: 'Masa güncellendi, hamleni tekrar dene.',
  JOIN_CLOSED: 'Geç katılım kapandı.',
  NOT_YOUR_TURN: 'Sıra sende değil.',
  ATTACK_PENDING: 'Önce saldırı yanıtlanmalı.',
  DRAW_ALREADY_USED: 'Bu tur çekme hakkın bitti.',
  NO_CARDS_AVAILABLE: 'Çekilecek kart kalmadı.',
  CARD_NOT_IN_HAND: 'Bu kart elinde değil.',
  ACTIVE_LIMIT_REACHED: 'Bu tur aktif kart hakkın bitti.',
  SHADOW_BANNED: 'Gölge ban yüzünden bu kartı oynayamazsın.',
  INVALID_TARGET: 'Bu hedefe oynayamazsın.',
  TARGET_PROTECTED: 'Hedef mavi tik ile korunuyor.',
  NOTHING_TO_COPY: 'Bu tur kopyalanacak bir kart yok.',
  INVALID_SELECTION: 'Seçim bu karta uymuyor.',
  NO_SELECTION: 'Önce bir yorum kartı seç.',
  INVALID_TEXT: 'Yorum 1 ile 200 karakter arasında olmalı.',
  SELECTION_LOCKED: 'Seçimini kilitledin.',
  NOT_ENOUGH_CARDS: 'Bu kart için elde yeterli kart yok.',
  CANNOT_CALL_LAST: 'Şu an Son Yorum diyemezsin.',
  INVALID_WINNER: 'Kazanan, yorumu açıklanmış biri olmalı.',
  PLAYER_NOT_ACTIVE: 'Bu oyuncu artık oyunda değil.',
  INVALID_PHASE: 'Bu hamle şu anda yapılamaz.',
  CARD_NOT_PLAYABLE: 'Bu kart şu anda oynanamaz.',
  NO_PENDING_ATTACK: 'Yanıtlanacak saldırı yok.',
  NOT_ATTACK_TARGET: 'Saldırıyı yalnız hedef yanıtlar.',
  OWNER_MUST_TRANSFER: 'Ayrılmadan önce sahipliği devret.',
};

export function errorText(code: string): string {
  return ERRORS[code as ErrorCode] ?? 'İşlem yapılamadı.';
}

export function describeEvent(event: GameEvent, nameOf: (id: string) => string): string {
  const name = nameOf;
  switch (event.type) {
    case 'gameStarted':
      return 'Oyun başladı.';
    case 'roundStarted':
      return `Tur ${String(event.round)} başladı.`;
    case 'phaseChanged':
      return `Aşama: ${phaseName(event.phase)}.`;
    case 'turnChanged':
      return `Sıra ${name(event.playerId)} oyuncusunda.`;
    case 'specialPassed':
      return `${name(event.playerId)} pas geçti.`;
    case 'notePassed':
      return `${name(event.playerId)} topluluk notu oynamadı.`;
    case 'cardsDrawn':
      return `${name(event.playerId)} ${String(event.count)} kart çekti.`;
    case 'drawShortfall':
      return `${name(event.playerId)} için kart kalmadı (${String(event.drawn)}/${String(event.requested)}).`;
    case 'discardReshuffled':
      return 'Atık destesi karıştırıldı.';
    case 'tweetDeckReshuffled':
      return 'Tweet destesi yeniden karıştırıldı.';
    case 'specialExchanged':
      return `${name(event.playerId)} bir özel kart takas etti.`;
    case 'specialPlayed':
      return `${name(event.playerId)} ${effectName(event.effectId)} oynadı${event.targetId ? ` → ${name(event.targetId)}` : ''}.`;
    case 'attackChanged':
      return `Saldırı ${name(event.targetId)} üzerinde, toplam +${String(event.total)}.`;
    case 'attackAccepted':
      return `${name(event.playerId)} saldırıyı kabul etti (+${String(event.total)}).`;
    case 'attackShielded':
      return `${name(event.playerId)} Linç Savar oynadı, zincir iptal.`;
    case 'statusApplied':
      return `${name(event.playerId)} sonraki tur ${event.status === 'blocked' ? 'engelli' : event.status === 'shadowBanned' ? 'gölge banlı' : 'mavi tikli'}.`;
    case 'handsSwapped':
      return `${name(event.playerId)} ile ${name(event.targetId)} ellerini değiştirdi.`;
    case 'randomCardsSwapped':
      return `${name(event.playerId)} ile ${name(event.targetId)} birer kart takas etti.`;
    case 'cardGiven':
      return `${name(event.fromId)} bir kartı ${name(event.toId)} oyuncusuna verdi.`;
    case 'cardsEdited':
      return `${name(event.playerId)} ${String(event.count)} kartını değiştirdi.`;
    case 'tweetChanged':
      return `Gündem değişti: ${cardText(event.tweetContentId)}`;
    case 'directionChanged':
      return event.direction === 1 ? 'Sıra yönü düzeltildi.' : 'Sıra yönü tersine döndü.';
    case 'commentLocked':
      return `${name(event.playerId)} yorumunu kilitledi.`;
    case 'commentPassed':
      return `${name(event.playerId)} yorum oynamadı.`;
    case 'commentsRevealed':
      return 'Yorumlar açıldı.';
    case 'commentReplaced':
      return `${name(event.playerId)} yorumunu değiştirdi.`;
    case 'noteKept':
      return `${name(event.playerId)} yorumunu değiştiremedi, eskisi kaldı.`;
    case 'winnerChosen':
      return `Kazanan: ${name(event.winnerId)}.`;
    case 'noWinner':
      return 'Bu turda kazanan yok.';
    case 'pinDiscarded':
      return `${name(event.playerId)} başa sabitle ile bir kart daha attı.`;
    case 'lastCalled':
      return `${name(event.playerId)} Son Yorum dedi.`;
    case 'lastReported':
      return event.correct
        ? `${name(event.reporterId)}, ${name(event.targetId)} oyuncusunu yakaladı.`
        : `${name(event.reporterId)} yanlış ihbar yaptı.`;
    case 'playerFinished':
      return `${name(event.playerId)} ${String(event.rank)}. oldu.`;
    case 'gameFinished':
      return 'Oyun bitti.';
    case 'joinQueued':
      return `${event.nickname} sonraki turda katılacak.`;
    case 'playerJoined':
      return `${name(event.playerId)} oyuna katıldı.`;
    case 'playerLeft':
      return `${name(event.playerId)} oyundan ayrıldı.`;
    case 'ownerChanged':
      return `Oda sahibi artık ${name(event.ownerId)}.`;
    case 'autoActed':
      return `${name(event.playerId)} adına otomatik işlem yapıldı.`;
    default:
      return 'Bir şey oldu.';
  }
}
