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

Sunucu testleri gerçek PostgreSQL ister: `DATABASE_URL` (veya kökteki `.env`) üzerinden bağlanır ve her çalıştırmada `son_yorum_test` veritabanını sıfırdan oluşturur. Sunucuyu yerelde çalıştırmak için `docker compose up -d` ardından `pnpm dev:server`.
