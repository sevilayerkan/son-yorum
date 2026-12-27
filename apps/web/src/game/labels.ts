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
  TURN: 'Sıra',
  EVALUATION: 'Değerlendirme',
  PIN_BONUS: 'Başa sabitle',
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
  SOLO_PRIVATE: 'Bu oda tek oyunculu. Başkası katılamaz.',
  GAME_PAUSED: 'Oyun durduruldu. Oda sahibi devam ettirince oynayabilirsin.',
  STALE_VERSION: 'Masa güncellendi, hamleni tekrar dene.',
  UNSUPPORTED_SNAPSHOT: 'Bu oda bu sürümle açılamıyor.',
  JOIN_CLOSED: 'Geç katılım kapandı.',
  NOT_YOUR_TURN: 'Sıra sende değil.',
  ATTACK_PENDING: 'Önce saldırı yanıtlanmalı.',
  DRAW_ALREADY_USED: 'Bu tur çekme hakkın bitti.',
  NO_CARDS_AVAILABLE: 'Çekilecek kart kalmadı.',
  CARD_NOT_IN_HAND: 'Bu kart elinde değil.',
  ACTIVE_LIMIT_REACHED: 'Bu tur aktif kart hakkın bitti.',
  NOTHING_TO_COPY: 'Kopyalanacak bir etki yok.',
  INVALID_TEXT: 'Yorum 1 ile 280 karakter arasında olmalı.',
  NOT_REPORTABLE: 'Bu ihbar geçersiz. Ceza uygulanmadı.',
  CHOICE_PENDING: 'Önce açık seçimi bitir.',
  NO_OPEN_CHOICE: 'Açık bir seçim yok.',
  DRAW_DECISION_PENDING: 'Önce çektiğin karta karar ver.',
  TARGET_PROTECTED: 'Bu oyuncu mavi tik ile korunuyor.',
  SHADOW_BANNED: 'Gölge ban yüzünden bu kartı oynayamazsın.',
  INVALID_TARGET: 'Bu hedef seçilemez.',
  INVALID_SELECTION: 'Seçim bu karta uymuyor.',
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
  NOT_VOTING: 'Bu oyunda oylama yok.',
  VOTING_OPEN: 'Oylama sürerken kazanan seçilemez.',
  VOTING_CLOSED: 'Oylama kapandı.',
  VOTING_PAUSED: 'Oyun duraklatıldı. Oylama bağlantı dönünce sürer.',
  NOT_A_VOTER: 'Bu oylamada oy hakkın yok.',
  ALREADY_VOTED: 'Oyunu zaten verdin. Oy değiştirilemez.',
  NOT_TIED: 'Yalnız eşit oy alan yorumlardan biri seçilebilir.',
  NOT_ENOUGH_VOTERS: 'Oylama için en az 3 bağlı oyuncu gerekir.',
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
      return `${name(event.playerId)} ${event.status === 'blocked' ? 'engellendi' : event.status === 'shadowBanned' ? 'gölge banlandı' : 'mavi tik aldı'}.`;
    case 'cardsMinted':
      return 'Deste yeni kartlarla tamamlandı.';
    case 'sonYorumOpened':
      return `${name(event.playerId)} için Son Yorum süresi başladı.`;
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
      return event.via === 'auto'
        ? `Tek yorum kendiliğinden kazandı: ${name(event.winnerId)}.`
        : event.via === 'vote'
          ? `Oylamayı ${name(event.winnerId)} kazandı.`
          : `Kazanan: ${name(event.winnerId)}.`;
    case 'votingOpened':
      return 'Oylama açıldı.';
    case 'voteCast':
      return `Oy veren: ${String(event.votedCount)}.`;
    case 'votingClosed':
      return event.result.closedBy === 'timeout'
        ? 'Oylama süresi doldu. Verilen oylar sayıldı.'
        : 'Herkes oy verdi. Oylama kapandı.';
    case 'voteTied':
      return 'Oylar eşit. Oda sahibi seçecek.';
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
    case 'placedByCards':
      return `${name(event.playerId)} kalan ${String(event.handCount)} kartla ${String(event.rank)}. sırada.`;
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
