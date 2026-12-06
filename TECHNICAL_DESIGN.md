# Teknik tasarım
Önerilen stack: React + TypeScript + Vite + Tailwind + Framer Motion; Node.js TypeScript + Socket.IO; PostgreSQL; Vitest ve Playwright. Paket yöneticisi pnpm, monorepo önerilir. Sürümleri kurulum sırasında uyumlu ve sabit seç.

```
apps/web/src/{pages,components,features,network}
apps/server/src/{rooms,transport,persistence,security}
packages/engine/src/{state,commands,effects,selectors}
packages/shared/src/{contracts,schemas}
packages/content/{tweets,comments,specials}.json
```
Motor saf TypeScript: `reduce(state, command, context) -> {state, events}` veya typed error. Saat ve seeded RNG dışarıdan enjekte edilir. Sunucu otoriterdir; istemci yalnızca niyet gönderir. Oda bazlı seri komut kuyruğu, transaction ve optimistic version kontrolü; aynı commandId yeniden gelirse aynı sonuç. İstemci kendi projection'ını alır; hiçbir zaman tam GameState almaz.

## State machine
LOBBY → POST → SPECIAL_TURNS → COMMENT_SELECTION → REVEAL → NOTE_WINDOW → DISCUSSION → RESOLUTION → ROUND_END → POST veya FINISHED. ATTACK_RESPONSE özel hamle içinde alt durum; PAUSED bağlantı durumudur. NOTE_WINDOW Topluluk notu için sıralı oyna/geç penceresidir; not oynanırsa hedefin yeni gizli seçimi ve yeniden açıklama bu pencere içinde çözülür. POST ve REVEAL bekleme durumu değil, anlık geçiştir: tur başlarken tweet açılıp doğrudan SPECIAL_TURNS'e, son seçim kilitlenince açıklanıp NOTE_WINDOW'a (pencere gerekmiyorsa DISCUSSION'a) geçilir. RESOLUTION yalnızca Başa sabitle ile kazanan ek kartını seçerken bekleme durumudur; aksi halde sahip kararıyla doğrudan ROUND_END'e geçilir. Her geçiş event üretir. Faz geçişi yalnız sunucuda. Zamanlayıcı null ise otomatik geçiş yok. Sıra yönü ±1, actedPlayerIds, roundStarterId ve oyuncu başına aktif kart hakkı tutulur; U dönüşü sonrası actedPlayerIds sıfırlanır ve yeni sıralar yeni hak verir. Kurallar DECISIONS.md dosyasına göre uygulanır.

## Model
Room(id, code, ownerId, settings, status, version, createdAt); Player(id, roomId, nickname, joinOrder, connectionStatus, role, rank, reconnectTokenHash); Game(id, roomId, phase, round, direction, cursor, tweetDeck, drawPile, discardPile, pendingAttack, deadlines, version); Hand(playerId, instanceIds); Selection(playerId, instanceIds, customText, locked); StatusEffect(type, targetId, startsRound, expiresRound); Event(gameId, seq, type, publicPayload); CommandReceipt(roomId, commandId, resultVersion); Feedback(id, category, email?, message, createdAt). JSONB snapshot + event log ve command receipt aynı transaction içinde; migration ve unique constraints. Gizli snapshot erişimi yalnız sunucu. Oda kodu benzersiz, reconnect token yüksek entropili ve hashli; socket.id kimlik değildir.

## Socket sözleşmesi (öneri)
Her mutasyon `{commandId, expectedVersion, payload}`; kimlik doğrulama oturumdan. Ack `{ok, version, errorCode?}`. `room:create`, `room:join`, `room:approve`, `room:reject`, `room:resume`, `room:leave`, `room:updateSettings`, `room:transferOwner`, `game:start`, `game:playSpecial`, `game:passSpecial`, `game:attackRespond`, `game:draw`, `game:exchange`, `game:selectComment`, `game:lockComment`, `game:passComment`, `game:passNote`, `game:reselectComment` (Topluluk notu hedefi), `game:pinDiscard` (Başa sabitle ile kazanan), `game:callLast`, `game:reportLast`, `game:chooseWinner`, `game:skipWinner`, `game:nextRound`, `game:rematch`. Server emits `room:state`, `game:publicState`, `game:privateState`, `game:event`, `game:error`. Reconnect snapshot/version ile senkronize; eski komut reddi ve yeniden senkronizasyon. Public projection: el sayısı, sıra, tweet, görünür yorumlar, durumlar, sıralama. Private projection: kendi kartları, izinli aksiyonlar. Reveal öncesi yorum içeriği/kimliği yayınlanmaz.

## Güvenlik ve operasyon
Schema validation (örn. Zod), role/phase/ownership kontrolleri, rate limit, güvenli rastgele oda kodu, origin allowlist, HTTPS/WSS, XSS için düz metin render, uzunluk limitleri, gizli veri içermeyen log. Oda kodu tek başına yeniden bağlanma yetkisi vermez. DB migration, Docker Compose yerel PostgreSQL, `.env.example`, health endpoint, CI lint/typecheck/test/build. Tek sunucu V1; çoklu instance için ileride distributed locking/adapter. Oda TTL'i herkes koptuğunda 2 saattir; privacy politikası onay bekler. Zamanlayıcı ayarları: özel hamle, seçim, saldırı yanıtı, tartışma (varsayılan null). İletişim formu server-side doğrulama ve spam koruması; gerçek teslimat ayarlanmadan başarı iddiası yok.
