# Son Yorum!
Türk internet kültüründen esinlenen, 2–16 kişilik, özel odalarda oynanan gerçek zamanlı web kart oyunu. Ortak tweet'e en iyi yorumu seç, özel kartlarla rakiplerini zorla ve elini bitirerek sıralamaya gir. Discord veya yüz yüze sohbet oyun dışında yürür.

V1: Türkçe ve İngilizce arayüz, her dil için tek karışık deste, üyelik yok, oda kodu/linki, responsive web, sıralamalı bitiş. Discord/Kick entegrasyonu, özel desteler, global sıralama ve hesap sistemi kapsam dışı.

Önce GAME_DESIGN, CARD_CATALOG ve CARD_INTERACTIONS; sonra TECHNICAL_DESIGN, UI_UX_DESIGN, TEST_PLAN ve IMPLEMENTATION_PLAN dosyalarını oku. CURSOR_PROMPT.md başlangıç talimatıdır. `DECISIONS.md` onaylı karar kaydıdır ve çelişkide önceliklidir; `OPEN_DECISIONS.md` onay bekleyen kuralları içerir.

## Uygulamayı çalıştırma
Gereksinimler: Node.js 24+, pnpm 11+, çalışan Docker (yerel PostgreSQL için). Komutların hepsi depo kökünden verilir. PowerShell’de `cp`, `Copy-Item` kısayoludur.

İlk kurulum, bir kez:

```powershell
pnpm install
cp .env.example .env
docker compose up -d
```

`.env` oluştuktan sonra şifresini değiştirme. `docker compose` bu dosyadaki `POSTGRES_PASSWORD` değerini okur. Veritabanı `127.0.0.1:5432` üzerinde kalır.

Oyunu açmak için iki ayrı terminal gerekir. Tek betik ikisini birden başlatmaz.

Birinci terminal, oyun sunucusu (`http://localhost:3001`):

```powershell
pnpm dev:server
```

İkinci terminal, web (`http://localhost:5173`):

```powershell
pnpm dev:web
```

Tarayıcıda `http://localhost:5173` aç. Geliştirmede istemci, `VITE_SERVER_URL` yoksa `http://localhost:3001` adresine bağlanır. Sunucu ayakta ve veritabanı cevap veriyorsa `http://localhost:3001/health` şu gövdeyi döner: `{ "status": "ok" }`.

Durdurmak için her iki terminalde Ctrl+C. PostgreSQL’i de kapatmak için:

```powershell
docker compose stop
```

## Geliştirme
Yapı: `apps/web` (React/Vite), `apps/server` (Node/Socket.IO), `packages/engine` (saf oyun motoru), `packages/shared` (sözleşmeler/şemalar), `packages/content` (kart içeriği).

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Sunucu testleri gerçek PostgreSQL ister. `DATABASE_URL` (veya kökteki `.env`) üzerinden bağlanır ve her çalıştırmada `son_yorum_test` veritabanını sıfırdan oluşturur. Testten önce `docker compose up -d` çalışmış olmalıdır.

## Yayın
V1 tek sunucu sürecidir. Üretim düzeni `docs/DEPLOYMENT_GUIDE.md` içindedir: bir imaj, bir PostgreSQL, konağın Nginx’i ve `deploy/deploy.sh`. `main` dalına yapılan push kalite kapısından sonra bir imajı GHCR’ye `sha-<commit>` etiketiyle basar ve aynı imajın arşivini üretir. Üretim işi `production` ortamının onayını bekler. Bu onay YAML ile açılmaz. Sunucudaki kısıtlı giriş kurulup `SON_YORUM_DEPLOY_AUTHORIZATION=installed` yazılmadan iş Google Cloud’a bağlanmaz. GHCR’ye erişemeyen makine arşivi IAP ile alır ve `DEPLOY_MODE=offline` kullanır. Elle dışa aktarma ve sürümlü yayın durur.

Üretim derlemesi `VITE_SERVER_URL` boşsa sayfanın kendi origin’ine bağlanır. `localhost`, `127.0.0.1` ve `::1` üretim derlemesini durdurur. `CORS_ORIGINS` tarayıcının origin’ini içermelidir. `GET /health` veritabanı cevap verirse `{ "status": "ok" }` döner.

`TRUSTED_PROXIES` boşsa `X-Forwarded-For` yok sayılır. Node, Docker köprüsünün arkasında çalışırken konağın Nginx’ini `127.0.0.1` sanma. Adresi `deploy/measure-proxy-peer.sh` basar. Nginx, Cloudflare aralıklarından gelen `CF-Connecting-IP` değerini kendi istemci adresi yapar ve Node’a yalnız o adresi `X-Forwarded-For` olarak yazar. Aralıklar 12 Aralık 2026 listesidir; `deploy/nginx/refresh-cloudflare-ips.sh` yeniler.

İstemci önce WebSocket dener, yükseltme engellenirse HTTP uzun yoklamasına döner. `/socket.io/` önbelleğe alınmaz. `/admin/api/` SPA yedeğinden önce gelir. Ayrıntı `docs/ANALYTICS_DESIGN.md` içindedir.

İsteğe bağlı kullanım ölçümü derleme anındaki `VITE_GA_MEASUREMENT_ID` ve `VITE_CF_WEB_ANALYTICS_TOKEN` değişkenlerine bağlıdır. İkisi de boşsa istek yoktur. Geliştirme ve test derlemeleri `VITE_ANALYTICS_FORCE=true` olmadan ölçüm yapmaz. Onay penceresi kabul ve reddi aynı ağırlıkta sunar; Ayarlar’dan geri alınabilir. Oda ve oyun sayıları veritabanında kalır. Kapanmış odanın analitiği `closed_at` üzerinden varsayılan 365 gün sonra silinir. `ANALYTICS_RETENTION_DAYS` bu süreyi değiştirir. Açık odalar tutulur. Tarayıcı olayları katılım ölçümüdür. GA4 mülkünde gelişmiş ölçüm kapatılmalıdır. Cloudflare panosundaki otomatik enjeksiyon kapalı kalmalıdır. Doğrudan `/g/collect` isteği Google’ın belgelenmiş Measurement Protocol’ü değildir; OBS-002 bu yüzden açıktır. CSP, tema betiğinin özeti ve `style-src-attr` ile Ayarlar’daki satır içi `style` özniteliğini kapsar. Ayrıntı `docs/ANALYTICS_DESIGN.md` içindedir.

Yönetici panosu `/admin` adresindedir ve oyuncu menüsünde yoktur. `ADMIN_TOKEN` en az 32 karakter olmalıdır. Boşsa veya yoksa `/admin` 404 döner. Belirteç tarayıcı paketine, adrese ve analitiğe konmaz. Oturum `sy_admin` çerezidir: HttpOnly, `SameSite=Strict`, `Path=/admin`, iki saat. `Secure` yalnız `NODE_ENV=production` iken yazılır. Giriş dakikada beş denemeyle sınırlıdır. Oda sahibi olmak veya oyuncu oturumu yönetici oturumu açmaz. Geliştirmede Vite `/admin/api` yolunu sunucuya vekil eder.

İletişim adresi notdepressedeveloper@gmail.com, geliştirici sitesi https://notdepressedeveloper.github.io/tr/ . Form mesajı veritabanına yazar, e-posta göndermez ve 365 gün sonra silinir. Gizlilik ve kullanım metni hâlâ taslaktır. Kart metinleri kullanıcı incelemesi bekler.

## Lisans

Kod, GNU Affero General Public License v3.0 ile lisanslanmıştır (`AGPL-3.0-only`, bkz. `LICENSE`). Kart metinleri, capsler, fotoğraflar ve videolar bu lisansın dışındadır ve bütün hakları saklıdır (bkz. `LICENSE-CONTENT.md`). Değiştirilmiş bir sürümü ağ üzerinden sunan kişi, o sürümün kaynak kodunu kullanıcılarına açmak zorundadır.
