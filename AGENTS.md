# Son Yorum! proje talimatları

Bu depo mevcut bir projedir. Baştan yazma, çalışan davranışı koru ve değişiklikleri küçük, geri alınabilir adımlarla yap.

## Kaynakların önceliği

1. Kullanıcının güncel ve açık talimatı.
2. `GAME_DESIGN_V1.md` içindeki onaylı sıra oyunu. Bu belge, faz motorunu anlatan `DECISIONS.md` maddelerinin yerini alır.
3. `DECISIONS.md` içinde V1’in değiştirmediği oda, gizlilik ve ürün kararları.
4. `GAME_DESIGN.md`, `CARD_CATALOG.md` ve `CARD_INTERACTIONS.md`.
5. `TECHNICAL_DESIGN.md`, `UI_UX_DESIGN.md`, `TEST_PLAN.md` ve `IMPLEMENTATION_PLAN.md`.

`OPEN_DECISIONS.md` onaylanmış davranış değildir. Belgelenmemiş veya çelişkili bir oyun kuralını kendiliğinden çözme; mevcut davranışı ve seçenekleri bildir, kullanıcı onayı iste.

## Değişmez ürün kararları

- Kullanıcıya görünen bütün metinler Türkçe ve İngilizce sunulur; varsayılan dil Türkçedir (yalnız itch.io paketi İngilizce açılır). Türkçe metin kaynakta kalır ve `t('…')` ile çağrılır, İngilizcesi `apps/web/src/i18n/en.ts` içindedir. Yönetici ve geliştirici sayfaları yalnız Türkçedir. Kod tanımlayıcıları İngilizce olmalıdır.
- Arayüz dili oyuncunun kendi tercihidir. Kart destesinin dili odaya aittir ve lobide oda sahibi seçer.
- Oyun 2–16 oyuncuyu desteklemelidir.
- Onaylı 17 özel kart türü ve katalog adetleri korunmalıdır.
- Varsayılan bütün süreler sınırsızdır (`null`).
- Oyuncu elleri ve açıklanmamış yorum seçimleri gizlidir. İstemciye hiçbir zaman tam oyun state'i gönderilmez.
- Oyun geçmişi/olay listesi yalnız güncel oda sahibine gösterilir. Normal oyuncular için kalıcı etkinlik kenar çubuğu eklenmez.
- Oda sahibi başka oyuncuların ellerini göremez.
- Sunucu otoriterdir; istemci yalnız niyet gönderir.
- İşlevsel oyun değişiklikleri ve görsel değişiklikler kullanıcı onayı olmadan uygulanmaz.
- Gereksiz bağımlılık ekleme, kapsamı büyütme ve çalışan özelliği yeniden yazma.

## Mimari sınırlar

- `apps/web`: React/Vite/Tailwind istemcisi. Ağ state'i `GameContext`, oyun masası `PlayPage` ve `game/table` bileşenlerindedir.
- `apps/server`: Node/Socket.IO, oda yönetimi, güvenlik, PostgreSQL persistence ve HTTP uçları.
- `packages/engine`: Saf ve deterministik oyun motoru. RNG ve saat dışarıdan enjekte edilir.
- `packages/shared`: Socket sözleşmeleri ve Zod doğrulaması.
- `packages/content`: Türkçe destede 164 tweet ve 558 yorum (86’sı caps), İngilizce destede (`en/`) 100 tweet ve 288 yorum, iki deste için ortak 17 özel kart türünden 60 kopya. Her maç 240 yorum örneği ile 60 özel kartı kullanır.

Motor değişikliklerinde giriş state'ini mutate etme. Reddedilen komut state'i değiştirmemeli. Fiziksel kart ve tweet korunumunu sürdür. Oda komutları seri, sürümlü ve `commandId` ile idempotent kalmalı. Snapshot, olaylar ve başarılı receipt aynı transaction içinde yazılmalı.

Public projection yalnız açık bilgileri; private projection yalnız ilgili oyuncunun elini ve izinli eylemlerini içermelidir. Gizli kart içeriğini olaylara veya loglara ekleme. Reconnect token'ını düz metin saklama. Oda kodunu kimlik doğrulama kabul etme.

## Oyun kuralı çalışma biçimi

- Kural değişikliğinden önce `DECISIONS.md` ve ilgili kart etkileşimlerini yeniden oku.
- Bir davranış açıkça onaylı değilse varsayım yapma.
- Her kural değişikliğine pozitif, yanlış faz/hedef, idempotency ve uygun korunum testlerini ekle.
- 17 kartın kimliğini, gizli seçimleri, saldırı zincirini, Son Yorum hesabını ve sıralama sırasını koru.
- Geçici playtest kararlarını kalıcı kural diye sunma.

## UI ve oyun hissi

Görsel çalışma mevcut masa yapısını ilerletmelidir: fiziksel kart estetiği, 17 karta özgü tasarım, markalı arka yüz, genişliğe uyarlanan yelpaze, çekme/oynama/çevirme/açılma animasyonları, saldırı-savunma efektleri, bağlamsal aksiyonlar, belirgin faz bilgisi, isteğe bağlı ses ve desktop/mobile responsive düzen.

Erişilebilirliği koru: klavye kullanımı, görünür focus, yeterli kontrast, screen-reader duyuruları ve `prefers-reduced-motion`. Renk hiçbir zaman tek anlam taşıyıcı olmasın. Mobilde 360 px ve 16 oyuncu senaryosunu ayrıca doğrula.

## Doğrulama ve teslim

Değişikliğin kapsamına göre şu komutları çalıştır:

```text
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Sunucu testleri gerçek PostgreSQL kullanır ve test veritabanını yeniden oluşturur. Test çalıştırılmadıysa veya ortam nedeniyle çalışmadıysa açıkça belirt. Başarısız sonucu gizleme. Deploy yalnız kullanıcı açıkça isterse yapılır. Secret commit etme; `.env.example` dışında kimlik bilgisi ekleme.

`PROJECT_STATUS.md` mevcut denetim taban çizgisidir. Yeni çalışma başlamadan önce ilgili açık riskleri kontrol et; onaylanan davranış değişirse belgeleri de aynı değişiklikte güncelle.
