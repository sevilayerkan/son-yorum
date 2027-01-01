import type { GameEvent, Phase, SpecialEffectId } from '@son-yorum/engine';
import type { ErrorCode } from '@son-yorum/shared';
import { cardText } from './content';
import { t } from '../i18n';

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
  return t(EFFECTS[effect]);
}

const PHASES: Record<Phase, string> = {
  TURN: 'Sıra',
  EVALUATION: 'Değerlendirme',
  PIN_BONUS: 'Başa sabitle',
  FINISHED: 'Oyun bitti',
};

export function phaseName(phase: Phase): string {
  return t(PHASES[phase]);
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
  INSUFFICIENT_CONTENT: 'Bu destede yeterli kart yok. Kart ayarlarını değiştir.',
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
  return t(ERRORS[code as ErrorCode] ?? 'İşlem yapılamadı.');
}

export function describeEvent(event: GameEvent, nameOf: (id: string) => string): string {
  const name = nameOf;
  switch (event.type) {
    case 'gameStarted':
      return t('Oyun başladı.');
    case 'roundStarted':
      return t('Tur {0} başladı.', String(event.round));
    case 'phaseChanged':
      return t('Aşama: {0}.', phaseName(event.phase));
    case 'turnChanged':
      return t('Sıra {0} oyuncusunda.', name(event.playerId));
    case 'specialPassed':
      return t('{0} pas geçti.', name(event.playerId));
    case 'notePassed':
      return t('{0} topluluk notu oynamadı.', name(event.playerId));
    case 'cardsDrawn':
      return t('{0} {1} kart çekti.', name(event.playerId), String(event.count));
    case 'drawShortfall':
      return t(
        '{0} için kart kalmadı ({1}/{2}).',
        name(event.playerId),
        String(event.drawn),
        String(event.requested),
      );
    case 'discardReshuffled':
      return t('Atık destesi karıştırıldı.');
    case 'tweetDeckReshuffled':
      return t('Tweet destesi yeniden karıştırıldı.');
    case 'specialExchanged':
      return t('{0} bir özel kart takas etti.', name(event.playerId));
    case 'specialPlayed':
      return t(
        '{0} {1} oynadı{2}.',
        name(event.playerId),
        effectName(event.effectId),
        event.targetId ? ` → ${name(event.targetId)}` : '',
      );
    case 'attackChanged':
      return t('Saldırı {0} üzerinde, toplam +{1}.', name(event.targetId), String(event.total));
    case 'attackAccepted':
      return t('{0} saldırıyı kabul etti (+{1}).', name(event.playerId), String(event.total));
    case 'attackShielded':
      return t('{0} Linç Savar oynadı, zincir iptal.', name(event.playerId));
    case 'statusApplied':
      return `${name(event.playerId)} ${event.status === 'blocked' ? t('engellendi') : event.status === 'shadowBanned' ? t('gölge banlandı') : t('mavi tik aldı')}.`;
    case 'cardsMinted':
      return t('Deste yeni kartlarla tamamlandı.');
    case 'sonYorumOpened':
      return t('{0} için Son Yorum süresi başladı.', name(event.playerId));
    case 'handsSwapped':
      return t('{0} ile {1} ellerini değiştirdi.', name(event.playerId), name(event.targetId));
    case 'randomCardsSwapped':
      return t('{0} ile {1} birer kart takas etti.', name(event.playerId), name(event.targetId));
    case 'cardGiven':
      return t('{0} bir kartı {1} oyuncusuna verdi.', name(event.fromId), name(event.toId));
    case 'cardsEdited':
      return t('{0} {1} kartını değiştirdi.', name(event.playerId), String(event.count));
    case 'tweetChanged':
      return t('Gündem değişti: {0}', cardText(event.tweetContentId));
    case 'directionChanged':
      return event.direction === 1 ? t('Sıra yönü düzeltildi.') : t('Sıra yönü tersine döndü.');
    case 'commentLocked':
      return t('{0} yorumunu kilitledi.', name(event.playerId));
    case 'commentPassed':
      return t('{0} yorum oynamadı.', name(event.playerId));
    case 'commentsRevealed':
      return t('Yorumlar açıldı.');
    case 'commentReplaced':
      return t('{0} yorumunu değiştirdi.', name(event.playerId));
    case 'noteKept':
      return t('{0} yorumunu değiştiremedi, eskisi kaldı.', name(event.playerId));
    case 'winnerChosen':
      return event.via === 'auto'
        ? t('Tek yorum kendiliğinden kazandı: {0}.', name(event.winnerId))
        : event.via === 'vote'
          ? t('Oylamayı {0} kazandı.', name(event.winnerId))
          : t('Kazanan: {0}.', name(event.winnerId));
    case 'votingOpened':
      return t('Oylama açıldı.');
    case 'voteCast':
      return t('Oy veren: {0}.', String(event.votedCount));
    case 'votingClosed':
      return event.result.closedBy === 'timeout'
        ? t('Oylama süresi doldu. Verilen oylar sayıldı.')
        : t('Herkes oy verdi. Oylama kapandı.');
    case 'voteTied':
      return t('Oylar eşit. Oda sahibi seçecek.');
    case 'noWinner':
      return t('Bu turda kazanan yok.');
    case 'pinDiscarded':
      return t('{0} başa sabitle ile bir kart daha attı.', name(event.playerId));
    case 'lastCalled':
      return t('{0} Son Yorum dedi.', name(event.playerId));
    case 'lastReported':
      return event.correct
        ? t('{0}, {1} oyuncusunu yakaladı.', name(event.reporterId), name(event.targetId))
        : t('{0} yanlış ihbar yaptı.', name(event.reporterId));
    case 'playerFinished':
      return t('{0} {1}. oldu.', name(event.playerId), String(event.rank));
    case 'placedByCards':
      return t(
        '{0} kalan {1} kartla {2}. sırada.',
        name(event.playerId),
        String(event.handCount),
        String(event.rank),
      );
    case 'gameFinished':
      return t('Oyun bitti.');
    case 'joinQueued':
      return t('{0} sonraki turda katılacak.', event.nickname);
    case 'playerJoined':
      return t('{0} oyuna katıldı.', name(event.playerId));
    case 'playerLeft':
      return t('{0} oyundan ayrıldı.', name(event.playerId));
    case 'ownerChanged':
      return t('Oda sahibi artık {0}.', name(event.ownerId));
    case 'autoActed':
      return t('{0} adına otomatik işlem yapıldı.', name(event.playerId));
    default:
      return t('Bir şey oldu.');
  }
}
