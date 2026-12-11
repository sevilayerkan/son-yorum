# Son Yorum!
Türk internet kültüründen esinlenen, 2–16 kişilik, özel odalarda oynanan gerçek zamanlı web kart oyunu. Ortak tweet'e en iyi yorumu seç, özel kartlarla rakiplerini zorla ve elini bitirerek sıralamaya gir. Discord veya yüz yüze sohbet oyun dışında yürür.

V1: Türkçe, tek karışık deste, üyelik yok, oda kodu/linki, responsive web, sıralamalı bitiş. Discord/Kick entegrasyonu, özel desteler, global sıralama ve hesap sistemi kapsam dışı.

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
V1 tek sunucu sürecidir. Web ve API ayrı yayınlanır. Bu depodan bir üretim ortamına deploy edilmedi.

```
pnpm install --frozen-lockfile
pnpm --filter @son-yorum/web build
pnpm --filter @son-yorum/server build
node --env-file=.env apps/server/dist/index.js
```

`apps/web/dist` statik dosyadır. Üretim derlemesi `VITE_SERVER_URL` boşsa sayfanın kendi origin’ine bağlanır; Nginx aynı HTTPS origin’inden hem dosyaları hem `/socket.io/` ve `/feedback` yollarını sunar. `http://localhost`, `127.0.0.1` veya `::1` üretim derlemesini durdurur. Ayrı bir API origin’i gerekiyorsa `VITE_SERVER_URL` derleme anında tam bir `http` veya `https` adresi olmalıdır. `CORS_ORIGINS` tarayıcının origin’ini içermelidir. `DATABASE_URL` erişilebilir bir PostgreSQL olmalıdır. `GET /health` veritabanı cevap verirse `{ "status": "ok" }` döner. Socket.IO aynı porttadır. TLS vekilin işidir.

Node sürecini yalnız Nginx’in göreceği arayüze bağla. `TRUSTED_PROXIES` boşsa `X-Forwarded-For` yok sayılır. Yerel Nginx için `TRUSTED_PROXIES=127.0.0.1,::1`. Nginx, Cloudflare aralıklarında `real_ip_header CF-Connecting-IP` kullanıp istemci adresini kendisi çözmeli ve Node’a yalnız kendi gördüğü adresi yazmalıdır:

```nginx
proxy_set_header Host $host;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_http_version 1.1;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
```

`/socket.io/` bu başlıklarla vekil edilir ve önbelleğe alınmaz. `/admin/api/` aynı Node sürecine gider ve `Cache-Control: no-store` alır. `/admin` SPA dosyasıdır. API location’ı `try_files` kuralından önce gelmelidir. Ayrıntı `docs/ANALYTICS_DESIGN.md` içindedir. Cloudflare IP aralıkları değişir; liste Nginx’te durur, uygulamaya gömülmez. Bu depoda çalışan bir Nginx veya Cloudflare kurulumu yoktur.

İsteğe bağlı kullanım ölçümü derleme anındaki `VITE_GA_MEASUREMENT_ID` ve `VITE_CF_WEB_ANALYTICS_TOKEN` değişkenlerine bağlıdır. İkisi de boşsa istek yoktur. Geliştirme ve test derlemeleri `VITE_ANALYTICS_FORCE=true` olmadan ölçüm yapmaz. Onay penceresi kabul ve reddi aynı ağırlıkta sunar; Ayarlar’dan geri alınabilir. Oda ve oyun sayıları veritabanında kalır. Tarayıcı olayları katılım ölçümüdür. GA4 mülkünde gelişmiş ölçüm kapatılmalıdır. Cloudflare panosundaki otomatik enjeksiyon kapalı kalmalıdır; beacon `/room` yollarında yüklenmez. Gelecekteki Nginx CSP’si mevcut satır içi tema betiğini ve Ayarlar’daki satır içi `style` özniteliğini bozmadan şunları da kapsamalıdır: `script-src 'self' https://static.cloudflareinsights.com` ve `connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://cloudflareinsights.com`. Ayrıntı `docs/ANALYTICS_DESIGN.md` içindedir.

Yönetici panosu `/admin` adresindedir ve oyuncu menüsünde yoktur. `ADMIN_TOKEN` en az 32 karakter olmalıdır. Boşsa veya yoksa `/admin` 404 döner. Belirteç tarayıcı paketine, adrese ve analitiğe konmaz. Oturum `sy_admin` çerezidir: HttpOnly, `SameSite=Strict`, `Path=/admin`, iki saat. `Secure` yalnız `NODE_ENV=production` iken yazılır. Giriş dakikada beş denemeyle sınırlıdır. Oda sahibi olmak veya oyuncu oturumu yönetici oturumu açmaz. Geliştirmede Vite `/admin/api` yolunu sunucuya vekil eder.

İletişim adresi notdepressedeveloper@gmail.com, geliştirici sitesi https://notdepressedeveloper.github.io/tr/ . Form mesajı veritabanına yazar, e-posta göndermez ve 365 gün sonra silinir. Gizlilik ve kullanım metni hâlâ taslaktır. Kart metinleri kullanıcı incelemesi bekler.
