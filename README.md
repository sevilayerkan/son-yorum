# Son Yorum!
Türk internet kültüründen esinlenen, 2–16 kişilik, özel odalarda oynanan gerçek zamanlı web kart oyunu. Ortak tweet'e en iyi yorumu seç, özel kartlarla rakiplerini zorla ve elini bitirerek sıralamaya gir. Discord veya yüz yüze sohbet oyun dışında yürür.

V1: Türkçe, tek karışık deste, üyelik yok, oda kodu/linki, responsive web, sıralamalı bitiş. Discord/Kick entegrasyonu, özel desteler, global sıralama ve hesap sistemi kapsam dışı.

Önce GAME_DESIGN, CARD_CATALOG ve CARD_INTERACTIONS; sonra TECHNICAL_DESIGN, UI_UX_DESIGN, TEST_PLAN ve IMPLEMENTATION_PLAN dosyalarını oku. CURSOR_PROMPT.md başlangıç talimatıdır. `DECISIONS.md` onaylı karar kaydıdır ve çelişkide önceliklidir; `OPEN_DECISIONS.md` onay bekleyen kuralları içerir.

## Geliştirme
Gereksinimler: Node.js 24+, pnpm 11+, Docker (yerel PostgreSQL için).

```
pnpm install
cp .env.example .env
docker compose up -d
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Yapı: `apps/web` (React/Vite), `apps/server` (Node/Socket.IO), `packages/engine` (saf oyun motoru), `packages/shared` (sözleşmeler/şemalar), `packages/content` (kart içeriği).

Sunucu testleri gerçek PostgreSQL ister: `DATABASE_URL` (veya kökteki `.env`) üzerinden bağlanır ve her çalıştırmada `son_yorum_test` veritabanını sıfırdan oluşturur. Sunucuyu yerelde çalıştırmak için `docker compose up -d` ardından `pnpm dev:server`. Web `pnpm dev:web` ile `http://localhost:5173` adresindedir.

## Yayın
V1 tek sunucu sürecidir. Web ve API ayrı yayınlanır. Bu depodan bir üretim ortamına deploy edilmedi.

```
pnpm install --frozen-lockfile
pnpm --filter @son-yorum/web build
pnpm --filter @son-yorum/server build
node --env-file=.env apps/server/dist/index.js
```

`apps/web/dist` statik dosyadır. `VITE_SERVER_URL` derleme anında gömülür; verilmezse istemci `http://localhost:3001` adresine bağlanır. `CORS_ORIGINS` web'in tam origin'ini içermelidir. `DATABASE_URL` erişilebilir bir PostgreSQL olmalıdır. `GET /health` veritabanı cevap verirse `{ "status": "ok" }` döner. Socket.IO aynı porttadır. TLS uygulamanın önündeki sunucunun işidir.

Public release, `OPEN_DECISIONS.md` kapanmadan yapılmaz: gizlilik ve kullanım metni, iletişim adresi, saklama süresi onaylı değildir. İletişim formu mesajı veritabanına yazar ve `{ "ok": true, "delivered": false }` döner. Kart metinleri kullanıcı incelemesi bekler. 16 kişilik tarayıcı oyunu ve yeniden bağlanma playtesti bitmeden public release yoktur.
