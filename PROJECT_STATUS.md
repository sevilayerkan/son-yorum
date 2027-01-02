# Son Yorum! proje durum raporu

## itch.io paketi (2 Ocak 2027)

`pnpm --filter @son-yorum/web build:itch` arayüzü `apps/web/itch/dist/game` klasörüne derler (Git dışında). ZIP için `index.html` arşivin kökünde olmalı; `apps/web/itch/dist/game` içinde çalıştır:

```text
C:\Windows\System32\tar.exe -a -c -f ../son-yorum-itch.zip *
```

- Paket canlı sunucuya bağlanır. Siteden ve itch.io'dan girenler aynı odada oynar. Davet bağlantısı siteyi açar.
- Yalnız bu paket İngilizce açılır ve yeni odada İngilizce desteyle başlar (kullanıcı kararı). Site Türkçe açılmaya devam eder; oyuncunun seçtiği dil saklanır.
- Dosya yolları görelidir, sayfa yolu bellekte tutulur. Yenileyen oyuncu odasına döner. Analitik ve yönetici sayfası pakette yoktur.
- Sunucu sözleşmesini değiştiren her yayından sonra ZIP yeniden yüklenmelidir; yoksa eski istemci yeni sunucuya bağlanır.
- **Açık iş.** WebSocket `CORS_ORIGINS` olmadan da bağlanır. Uzun yoklama yedeği ve iletişim formu için itch.io'nun oyun adresi canlı `CORS_ORIGINS` değerine eklenmelidir. Adres ilk taslak yüklemede doğrulanacak.

Doğrulama: paket, başka sitenin çerçevesinde ve alt klasörden, yerel sunucuya bağlı kopyayla denendi. Tek oyunculu tur, yenileme, caps görselleri ve davet kopyalama çalıştı. itch.io'nun kendisinde henüz denenmedi.

## Masa görünüm düzeltmeleri (2 Ocak 2027)

Kullanıcı onayıyla uygulandı. Oyun kuralı değişmedi.

- Küçük kart yüzünde yazılar iç çerçevenin içinde kalır.
- 768 px altında eldeki kartlar yan yana durur ve kaydırılır; kart komşusunun yorumunu örtmez (`READABLE_STEP_PX` 148).
- Özel kart seçim paneli masaüstünde tek satıra indi. Elin altına giren masa içeriği kesilmek yerine solar.
- Kısa ekranda sıra ipucu artık ezilip boş çizgiye dönüşmez.

## Arama motoru görünürlüğü (2 Ocak 2027)

- Derleme, `apps/web/src/site/seo.ts` listesindeki her herkese açık sayfa için ayrı `index.html` ve `sitemap.xml` yazar. Başlık, açıklama ve kanonik adres JavaScript çalışmadan okunur. Yeni bir herkese açık sayfa bu listeye eklenmelidir.
- Nginx bu sayfaları sonunda `/` olan adreste sunar; `/rules` isteği `/rules/` adresine 301 ile gider. Nginx ayarı değişmedi.
- Oda, yönetici, geliştirici ve bilinmeyen adresler tarayıcıda `noindex` alır. Oda oluşturma ve katılma sayfaları ana sayfayı kanonik gösterir.
- Arama sonuçları yalnız Türkçedir, çünkü dil tarayıcı tercihidir ve ayrı adresi yoktur.

## Lisans, caps modu ve videolu gönderi (1 Ocak 2027)

`feat/caps-video-license` dalında uygulandı. Lisans, tekrar kuralı ve videonun yeri kullanıcıyla netleştirildi.

- **Lisans.** `LICENSE` resmî AGPL-3.0 metnidir; `package.json`, README ve SSS de bunu söyler. Kart metinleri ve medya lisans dışıdır, bütün hakları saklıdır (`LICENSE-CONTENT.md`).
- **Yalnız caps modu.** Motor, sunucu, lobi ve tek oyunculu hazır (`GAME_DESIGN_V1.md` 25. karar). Türkçe destede 86 caps var, seçenek görünür. İngilizce destede caps yok, seçenek gizli.
- **Videolu gönderi.** Ortadaki gönderi kısa `mp4` oynatabilir (`CARD_CATALOG.md`). Katalogda henüz video yok.
- **Açık iş.** `meme-review/` içindeki 107 caps gözden geçirilecek. Görsellerin kullanım izni alınmadı. Video dosyalarını kullanıcı verecek.

Doğrulama: biçim, lint, tip denetimi, derleme ve PostgreSQL dahil bütün testler geçti. Lobi ve tek oyunculu masa, 360 px’te geçici test görselleri ve klibiyle denendi; bu dosyalar silindi. 86 caps eklendikten sonra bütün denetimler yeniden geçti; tek oyunculu caps modu gerçek kartlarla 1280 px ve 360 px’te birer tur denendi. Gerçek telefonda denenmedi.

## İngilizce arayüz ve İngilizce deste (1 Ocak 2027)

`feat/playtest-feedback-3` dalında uygulandı. Mizah tonu, deste dilini kimin seçeceği ve kart adları kullanıcıyla netleştirildi.

- **Arayüz.** Üstteki TR/EN düğmesi ve Ayarlar penceresi dili değiştirir; seçim tarayıcıda saklanır, varsayılan Türkçedir. Yeni bağımlılık yok. `i18n.test.ts` çevrilmemiş metni yakalar. Yönetici ve geliştirici sayfaları Türkçe kaldı.
- **Deste.** 100 tweet ve 288 yorumluk yeni İngilizce deste (`CARD_CATALOG.md`). Dili oda sahibi lobide, tek oyunculuda oyuncu seçer (`GAME_DESIGN_V1.md` 24. karar). İngilizce odada bot adları da İngilizcedir. Eski oda kayıtları Türkçe sayılır; veritabanı geçişi gerekmez.
- **Düzeltme.** Tek oyunculu kurulumda seçilen başlangıç kart sayısı maça aktarılmıyordu (`0e3f2de` ile gelen hata). Düzeltildi; `soloSettings.test.ts` bu yolu dener.

Doğrulama: biçim, lint, tip denetimi, derleme, motor, içerik, paylaşılan, bot ve web testleri ile sunucunun PostgreSQL testleri dahil bütün testleri (139) geçti. Lobi, iki oyunculu tur ve 16 kişilik tek oyunculu masa tarayıcıda, geçici bellek içi depoyla çalışan gerçek oyun sunucusunda denendi.

## Playtest geri bildirimleri 3 (1 Ocak 2027)

`feat/playtest-feedback-3` dalında, yayındaki `main` üzerinden uygulandı. Kararlar kullanıcıyla netleştirildi.

- **Tweet.** `tweet_125` (Çağlayan Metrobüs) kullanıcının verdiği tam metne çevrildi; kimlik ve katalog sayıları aynı.
- **Başlangıç kart sayısı.** Oda sahibi lobide, tek oyunculuda oyuncu, 3–8 yorum seçer; varsayılan 5, özel kart hep 1 (`GAME_DESIGN_V1.md` 23. karar). Geç katılan aynı sayıda kart alır, rövanşta ayar korunur, eski kayıtlar 5 kullanır.
- **Anasayfa.** Oyundaki kurallar penceresinin “Dört adımda oyunu öğren” ve “Örnek bir tur” bölümleri (`HowToSteps`, `ExampleRound`) anasayfada da görünür.
- **Kaynak kodu ve iletişim.** İletişim üst menüde. Anasayfada ve İletişim sayfasında GitHub Issues bağlantısı ve pull request kabul edilmediği notu var (`ContributeNote`). Altta GitHub bağlantısı var. Form mesajları GitHub’a aktarılmaz. Depoda LICENSE dosyası yok; lisans kararı açık.
- **Caps ve fotoğraflı gönderi.** Altyapı hazır (`CARD_CATALOG.md`), katalogda henüz görsel yok. Yalnız caps ile oynama seçeneği yeterli görsel gelince, kısa video sonraki adımda ele alınacak.
- **İngilizce.** Aşağıdaki bölümde, aynı dalda yapıldı.
- SSS ve sürüm notlarındaki eski katalog sayıları 164/472 olarak düzeltildi.

Doğrulama: biçim, lint, tip denetimi, derleme, motor, içerik, paylaşılan, bot ve web testleri ile sunucunun veritabanı gerektirmeyen testleri geçti. Docker motoru bu makinede açılmadığı için sunucunun PostgreSQL testleri ve canlı masa denemesi yapılmadı. Anasayfa, İletişim ve tek oyunculu formu tarayıcıda, anasayfa 360 px’te denendi.

## Playtest geri bildirimleri 2 (28 Aralık 2026)

Dokuz geri bildirim `feat/playtest-feedback-2` dalında uygulandı. Yayıncı modu, oyunu durdurma ve ikon biçimi kullanıcıyla netleştirildi. Commit, push ve deploy yapılmadı.

- **Katalog.** `tweet_074` (“Bence düğünlerde gelin ve damat yerine konuklar oylamayla seçilmeli.”) ve `tweet_137` (“Waow FIFA paylaşmış.”) çıkarıldı. Kimlikler `tweet_142` gibi emekliye ayrıldı. Katalog 164 tweet, 472 yorum; belgelerdeki sayılar güncellendi.
- **Son açık kart açıklaması.** Atık destesinin üstündeki özel kart artık odaklanabilir bir düğme. Fareyle üzerine gelince, klavyeyle odaklanınca veya dokununca kartın adı, kategorisi ve tam açıklaması (`pileCardHelp`) ipucu olarak görünür.
- **Emoji.** Tweet ve yorum metnindeki emoji kümeleri (ten rengi, ZWJ ve bayraklar dahil) `EmojiText` ile metinden 1,3 kat büyük çizilir. Ekran okuyucu metni aynen okur.
- **Klavye delikanlısı.** Açılan yazı artık yorum kartı boyutunda okunur; kart adı altta küçük etiket olarak kalır (`CardFace` `written`).
- **Saldırıyı yönlendir.** Hedef seçici, oyuncu artık saldırıya cevap veremediğinde (saldırı çözüldü veya başkasına geçti) kendiliğinden kapanır (`keptRedirectId`). Ayrıca `Vazgeç` düğmesi var.
- **İkonlar.** Site başlığında Ayarlar dişli ikon. Masadaki araç çubuğunda Ayarlar, Kurallar ve Ayrıl her zaman ikon (dişli, kitap, çıkış); kurallar penceresinin üstündeki Kapat ✕ ikonu. Her ikonun ekran okuyucu etiketi ve ipucu kendi adıdır. Genişliğe göre yazı/ikon seçen ölçüm (`toolbarUsesIcons`) artık gereksiz olduğu için kaldırıldı. Temalar yazılı liste yerine renk kutucukları; ad ipucunda ve etikette, seçili tema ✓ ve kalın kenarla, adı da başlığın yanında yazılı.
- **Yayıncı modu.** Ayarlar'da yerel bir aç/kapa (`son-yorum:streamer`, varsayılan kapalı). Açıkken lobi, masa, bekleme ekranı ve sonuç ekranındaki oda kodu `••••••` olarak görünür; lobide `Kodu göster` ile anlık açılır. Davet linkini kopyalamak çalışır. Tarayıcının adres çubuğundaki `/room/KOD` yolu gizlenmez.
- **Oyunu durdurma.** Yalnız güncel oda sahibi, oyun sürerken `room:pause` ile durdurur ve sürdürür (`GAME_DESIGN_V1.md` 22. karar). Durunca oyun komutları, otomatik zaman aşımları, bağlantı düşmesi ve oy tamamlanması `GAME_PAUSED` ile reddedilir; bütün süreler donar ve devam edince donuk süre her saate eklenir. Ayrılma, onay ve sahiplik devri çalışır. Durum anlık görüntüde `hostPausedAt` olarak saklanır, rövanşta temizlenir; sunucu yeniden başlarsa duraklama başlangıcı korunur. Herkese `Oyun durduruldu.` bandı görünür, oda sahibine `Devam et` düğmesi ve araç çubuğunda durdur/sürdür ikonu çıkar. Masadaki geri sayım oda duraklıyken (bağlantı kaynaklı duraklama dahil) donar.
- **Ayrılınca destek kutusu.** “Oyunu beğendin mi? ☕ Bir kahve ısmarla” kutusu ortak `SupportBox` bileşenine taşındı. Sonuç ekranına ek olarak odadan ayrılınca, çıkarılınca veya oda süresi dolunca çıkan “Odadan ayrıldın.” ekranında da görünür. Katılımı reddedilen veya başka sekmede açılan oturumda görünmez. Bağlantı yine yalnız tıklanınca yeni sekmede açılır.
- **Sıra ipucu mobilde gizli.** “Sıra sende ise bir kart oyna…” ipucu 640 px altında görünmez (`max-sm:sr-only`); ekran okuyucu duyurusu (`role="status"`) sürer. Masaüstünde değişmedi.

Doğrulama: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build` geçti. Motor (110), içerik (7), paylaşılan (13), bot (11) ve web (212) testleri geçti. Sunucuda veritabanı gerektirmeyen testler (`src/**` ve `contentSecurity`, 49 test, yeni `hostPause.test.ts` dahil) geçti. PostgreSQL bu makinede çalışmadığı için sunucunun veritabanlı testleri, yeni `test/hostPause.test.ts` dahil, çalıştırılmadı. Atık kartı ipucu, Klavye delikanlısı ve emoji `/dev/game-feel` üzerinde geçici veriyle, ayarlar paneli ana sayfada tarayıcıda denendi; canlı masada durdurma, yayıncı modu ve 360 px / 16 oyunculu masa denenmedi.

## Bitiş ekranında destek bağlantısı (24 Aralık 2026)

Sonuç ekranında (`ResultsPage.tsx`) düğmelerin altında “Oyunu beğendin mi?” kutusu var. Kutu, oyunun devam etmesi için destek isteyip `☕ Bir kahve ısmarla` bağlantısıyla Buy Me a Coffee sayfasını (`SUPPORT_URL`) yeni sekmede açar. Ekran okuyucuya yeni sekmede açıldığı söylenir. Oyun akışı, rövanş ve sıralama değişmedi; dış siteye yalnız tıklanınca gidilir, sayfa yüklenirken bir istek gönderilmez. `results.test.ts` adresi, metni ve yeni sekme özelliklerini korur.

## İletişim formu başarı mesajı, UX-001 (24 Aralık 2026)

İletişim formu başarıyla kaydedilince artık “Mesajınız başarıyla alındı. Geri bildiriminiz için teşekkür ederiz!” görünür. Eski mesaj (“Mesaj 365 gün saklanır. E-posta kutusuna gönderilmedi.”) gönderimin başarısız olduğu izlenimini veriyordu. Yalnız `ContactPage.tsx` içindeki 201 yanıtı metni değişti. `POST /feedback` sözleşmesi, sunucudaki kayıt ve saklama süresi, yönetici panosu, 429 ve hata mesajları aynı kaldı. Saklama süresi Gizlilik sayfasında yazmaya devam ediyor. Yeni kaynak testi `apps/web/src/pages/contact.test.ts` başarı, sınır ve hata metinlerini korur. Commit, push ve deploy yapılmadı.

## Playtest düzeltmeleri ve sıra süresi sınırı (24 Aralık 2026)

Sohbetle oynanan bir playtest'ten gelen dört geri bildirim düzeltildi. Commit, push ve deploy yapılmadı.

- **El kartı üzerine gelme.** Fare kartın alt kenarına yakınken kart kalkıyor, imleç kartın altında kalıyor, kart iniyor ve yeniden kalkıyordu. Kalkan kartın altına görünmez bir şerit (`.hand-card::after`, `index.css`) eklendi; fare gerçekten ayrılana kadar kart yukarıda kalır. Yerleşim ve animasyon değişmedi. Canlı masada imleç kalkan kartın 16 px altındayken kart sabit kaldı; şerit kapatılınca sorun yeniden görüldü.
- **Oyun içi kurallar penceresi.** Pencerenin dışındaki karartılmış alana tıklayınca kapanır (`dialogBackdrop.ts`); içerideki tıklamalar ve klavye kapatmaz, Escape çalışır. Üstte kaydırınca da görünen bir `Kapat` düğmesi vardır.
- **Oyun içinde aynı açıklama.** Pencere artık Nasıl oynanır sayfasının tamamını (`HowToPlayContent`) gösterir: adımlar, örnek tur, kazanan seçimi, kartlar, Son Yorum ve ayrıntılı kurallar. Oyunda başlık `h2` olur, `Oda oluştur` gizlenir ve Kartlar bağlantıları maçtan çıkmamak için yeni sekmede açılır. Eski düz kural listesi (`RulesContent`) kaldırıldı. Pencere masaüstünde 64 rem genişliktedir, 360 px'te yatay taşma yoktur.
- **En fazla 2 dakikalık sıra.** Normal sıra süresi lobide ayarlanmasa da bir sıra en fazla 2 dakika sürer (`MAX_TURN_MS`, `turnBudgetMs`). Davranış lobideki `2 dk` ayarıyla aynıdır: süre dolunca otomatik kart çekilir ve sıra geçer, isteğe bağlı çekişten sonra 10 saniyelik karar süresi her zaman uygulanır. Ayar değeri varsayılan olarak `null` kalır. Saldırı yanıtı, değerlendirme ve oylama ayarlanmazsa yine sınırsızdır. Lobide normal sıranın boş seçeneği `Ayarsız (en fazla 2 dk)` diye görünür. `GAME_DESIGN_V1.md`, ayrıntılı kurallar ve SSS buna göre güncellendi. Motor testi `turnCap.test.ts` sınırı, ayarlı süreyi, karar süresini, süre dolmasını ve dondurup sürdürmeyi korur.

Kalan risk: `AGENTS.md` içindeki “Varsayılan bütün süreler sınırsızdır (`null`)” maddesi değer olarak hâlâ doğru, ama normal sıra için artık tam sınırsız değildir; madde güncellenmedi.

## Nasıl oynanır yeniden tasarımı, UX-002 (24 Aralık 2026)

`/rules` sayfası yeniden tasarlandı ve PR #12 ile birleştirildi. Sayfada amaç anlatılır; dört resimli adım (kartlarını al, sıran gelince oyna, kazanan yorumu belirle, kartlarını ilk sen bitir), gerçek katalogdan örnek tur (`tweet_015` ve üç yorum), oda sahibi seçimi ile oylama, Linç, Linç Savar ve Gündem değişti vitrini, Kartlar sayfası bağlantısı ve vurgulu Son Yorum kutusu vardır. Ayrıntılı kurallar, kapalı başlayan yerel `details` akordeonlarıdır. Kural metinleri sade Türkçeyle yeniden yazıldı; “+2”, “zincir”, “Retweet hafızası” gibi kısaltmalar kalktı, “Ev kuralları” bölümü “Süreler ve bağlantı” oldu. Kural anlamı değişmedi; oylama, tek yorumun kendiliğinden kazanması ve son kart olarak Linç Savar V1'e göre eklendi. `rules.test.ts` eski bütün kural bilgilerini, V1 maddelerini, katalog kimliklerini ve sayfa yapısını korur. Masaüstü 1280 ve mobil 360 px tarayıcıda denendi.

Kalan risk: SSS'de “İlk derece verilince geç katılım kapanır” cevabı V1'in 15. kuralıyla çelişir ve katalog sayıları eskidir (156/427 yerine 166/472).

## İsteğe bağlı oylama, FEATURE-002 (23 Aralık 2026)

Çok oyunculu lobide oda sahibi kazanan seçimini belirler: `Oda sahibi seçer` (varsayılan) veya `Oylama`. Kurallar `GAME_DESIGN_V1.md` içindeki 19–21. kararlar ve "Evaluation and voting" bölümündedir. Commit, push ve deploy yapılmadı.

- **Motor.** `EVALUATION` fazı ve ortak kazanan çözümü (`resolveWinner`) korunur. Oylama `vote` alanında aşama (`voting`, `tieBreak`, `hostPick`) ve oyları tutar; son sonuç `lastVote` içinde yalnız yorum başına toplamlardır. Yeni komutlar `castVote` ve yalnız sistemin gönderdiği `syncVote`. Oy veren kimliği ve seçimi hiçbir olaya, public projection'a veya loga girmez; oyuncu yalnız kendi oyunu (`myVote`) görür. Oy tamamlanması kopma, ayrılma, varış ve duraklama sonrası yeniden denetlenir; aşama tek reducer çağrısında değiştiği için kazanan bir kez çözülür.
- **Tek yorum.** Kalan tek yorum iki modda da kendiliğinden kazanır. Açılıştan ayrı, süresi sıfır sistem adımı (`autoAct`) olarak çalışır; böylece analitik değerlendirme ve kazanç kayıtları değişmez.
- **Değerlendirmede ayrılma (BUG-011).** Açılıştan sonra ayrılan oyuncunun eli atılır, açılmış yorumu ve oyu kalır. Önceden yorum kaldırılıyordu; yorum gönderen tek oyuncu ayrılınca, en az iki rakip kalsa da oda sahibi seçim yapamıyordu ve masa kilitleniyordu. Artık o yorum kalır ve tek yorum olarak kendiliğinden kazanır. Bu senaryo iki modda da kalıcı motor testiyle korunur (`BUG-011: resolves the evaluation when the only submitter leaves`).
- **Sunucu.** Oylama için başlangıçta ve rövanşta en az 3 bağlı insan oyuncu gerekir (`NOT_ENOUGH_VOTERS`). Tek oyunculu oda oylamayı seçemez. Oy hakkı oturan insan oyunculara verilir; botlar, onay bekleyenler ve izleyiciler oy vermez. Mevcut snapshot'lar şema değişmeden açılır; eksik alanlar oda sahibi modu sayılır.
- **İstemci.** Lobide kazanan seçimi ve oylama süresi; masada oy düğmesi (`Oyumu ver`, `Oy değiştirilemez.`), oy veren sayısı, eşitlikte yalnız eşit yorumlar seçilebilir, kapanınca yorum başına toplamlar. Bayat sürümle reddedilen oy, aynı `commandId` ile en çok 3 kez yeniden gönderilir; istek ve yeniden denemeler sürerken oy düğmesi kilitlidir, son ret kilidi açar. Oda sahibinin oylamadaki seçimi eşitlik veya sıfır oy aşamasına taşınmaz. Kurallar ve SSS metni güncellendi; Nasıl oynanır yeniden tasarımı ertelendi.

Kalan riskler: Oylama arayüzü yalnız birim ve kaynak testleriyle doğrulandı, gerçek tarayıcıda 360 px ve 16 oyunculu masada denenmedi. Oy veren sayısı her oyda değiştiği için kimin oy verdiği zamanlamadan tahmin edilebilir. Analitik raporu oylama modunu ayrıca saymaz.

## Resmî GA4 etiketi (23 Aralık 2026)

Elle kurulan `/g/collect` istekleri yerine Google’ın resmî etiketi (`gtag.js`) temel onay modunda kullanılıyor. Onaydan önce betik, `dataLayer`, çerez ve istek yoktur. Onaydan sonra reklam depolaması, reklam kullanıcı verisi ve reklam kişiselleştirmesi reddedilmiş, yalnız `analytics_storage` verilmiştir. Google sinyalleri ve reklam kişiselleştirme sinyalleri kapalıdır. `send_page_view: false` ile sayfa görüntülemesi her yol değişiminde elle bir kez gider.

Her olay ve sayfa genelindeki etiket `{origin}/a/{page_name}` adresini, temizlenmiş yönlendireni (boşsa site kökünü) ve sabit `Son Yorum` başlığını taşır; otomatik olaylar da bunları kullanır. Oda yolu, oda kodu ve `code=` sorgusu hiçbir komuta girmez. Olay izin listesi değişmedi. Kullanıcı ve oturum, onaydan sonra Google’ın yalnız bu ana makineye yazılan `_ga` çerezleriyle tanınır; bellekteki geçici kimlikler kaldırıldı.

`/admin` ve `/dev` ölçüm kabuğunun dışındadır. Kabuk kalkınca Google’ın `ga-disable-<id>` bayrağı açılır; sabit sayfa adı olmayan yolda olay gitmez. Vazgeçmek depolama iznini geri çeker, bayrağı açar, `_ga` çerezlerini ana makine ve üst alan adlarında siler ve betiği kaldırmak için sayfayı bir kez yeniler. Odadaysan yenileme, odadan çıkılan ilk yol değişimine kadar bekler.

Görünüm anlık görüntüsü artık onay kayıtlıyken her sayfa yüklemesinde bir kez gider (önceki sürümde yalnız onay anında gidiyordu).

Cloudflare Web Analytics’in kum havuzlu `srcdoc` çerçevesi kaldırıldı. CSP’de `script-src`, `connect-src` ve `img-src` Google etiketi alanlarına göre güncellendi, Cloudflare alanları çıkarıldı; açılış betiği hash’i değişmedi. Dockerfile ve iş akışları değişmedi; `VITE_CF_BEACON` artık okunmuyor.

Üretimde etkinleştirmeden önce GA4 akışında gelişmiş ölçüm tamamen kapatılmalı, Google etiketi ayarlarında kullanıcı tarafından sağlanan verinin otomatik algılanması kapatılmalı ve e-posta ile `code` sorgu parametresi için veri gizleme açılmalıdır. Ayrıntı `docs/ANALYTICS_DESIGN.md` içindedir.

## Twit teması (23 Aralık 2026)

Yeni `twit` teması eklendi ve yeni oturumların varsayılanı oldu. Palet: arka plan `#15202B`, panel `#192734`, kart (`--sy-elevated`) `#22303C`, çizgi `#38444D`, vurgu `#1DA1F2`, birincil metin `#F7F9F9`, ikincil metin `#8899A6`. Diğer altı tema ve kayıtlı `son-yorum:theme` tercihleri değişmedi; yalnız kaydı olmayan veya geçersiz değer taşıyan oturum Twit açılır. Yılbaşı süsleri temadan bağımsız kaldı.

- Açılış betiği (`apps/web/index.html`) `twit` değerini tanır ve yedek olarak onu yazar. CSP özeti `sha256-Wq1QhA8antdvwOW3tc2/5Vq9JFpVhS2751bE+pQJMPI=` olarak güncellendi.
- Analitikte `matches_defaults` artık Twit temasıyla eşleşir; Gece seçen kullanıcı varsayılan dışında sayılır.
- Kontrol kenarları diğer temalarla aynı kuralla `--sy-line` değerini metne doğru karıştırır (3:1 kontrast).

Doğrulama: web testleri (29 dosya, 154 test), web `tsc`, ESLint, `pnpm format:check` ve `contentSecurity.test.ts` (6/6, veritabanı kurulumu olmadan) geçti. Sunucunun diğer testleri PostgreSQL kapalı olduğu için çalıştırılmadı.

## Katalog güncellemesi (23 Aralık 2026)

Tweet ve yorum katalogları verilen metinlerle güncellendi. Metinler küfür, büyük-küçük harf, noktalama, emoji ve yazım hataları dahil olduğu gibi duruyor. Özel kart kataloğu, kopya ağırlıkları, deste örneklemesi ve oyun kuralları değişmedi.

- Çıkarıldı: `tweet_142` (“Yağladık bekliyoruz”). Kimlik emekliye ayrıldı ve yeniden kullanılmaz; analitikte saklanan `tweet_142` kayıtları başka bir tweete bağlanmaz.
- Eklendi: `tweet_157`–`tweet_167` (11 tweet) ve `comment_428`–`comment_472` (45 yorum).
- Aynı metin artık hem tweet hem yorum kataloğunda ayrı kimlikle bulunabilir (ör. `tweet_165` ve `comment_428`). Metin tekliği her kataloğun kendi içinde denetlenir.
- Atlanan tekrarlar: “beni herhangi bir konuda 1 ay kampa…” zaten `tweet_156`; “Tatil olacak mı ona göre çocuğu yıkayacağım” zaten `tweet_104` (yorum olarak `comment_431` eklendi).
- Yeni girdilerin etiketleri verilmediği için içerikten seçildi; her girdide tek desteklenen etiket var.

Katalog: 166 tweet (`tweet_001`–`tweet_167`, `tweet_142` hariç), 472 yorum (`comment_001`–`comment_472`) ve 17 özel kart türünden 60 kopya. Her maç 472 yorumdan 240 benzersiz yorum seçer; 166 tweetin tamamı tweet destesine girer.

Bilinen sınır: Tweet örnekleri yalnız içerik kimliği tutar. `tweet_142` dağıtılmış kayıtlı bir maç veya yönetici görünümü bu tweetin metnini artık bulamaz; yönetici görünümü metni boş gösterir.

Doğrulama: `@son-yorum/content` testleri (7/7), `tsc`, Prettier ve ESLint geçti. Motor, sunucu ve web test takımları bu değişiklikte çalıştırılmadı.

## Üretim CD güvenlik düzeltmeleri (15 Aralık 2026)

Statik güvenlik incelemesindeki P0/P1 kusurları giderildi. Mimari korundu. Commit, push, birleştirme, üretim VM, GCP IAM/WIF ve canlı sır yok. Üretim onayı bekleniyor.

- CD-BUG-001: Socket.IO yoklama URL’si `%q` ile tek uzak kabuk argümanı; gerçek `bash -c` argv regresyon testi var.
- CD-BUG-002: `validate-image-archive.py` `docker load` öncesi arşivi doğrular; beklenen tek etiket, güvenli üyeler, özet tutarlılığı, boyut sınırları. Kısmi load sonrası korunan etiketler geri yazılır. Ayrı Docker entegrasyon testi var.
- CD-BUG-003: `intake-archive.py` `O_NOFOLLOW` + `fstat` ile staging alır; checksum/metadata okunmaz. Yarış testleri var. Staging mod 700.
- CD-BUG-004: CI sudoers örneğinden rollback kaldırıldı. Onaylı yerel arıza kurtarma `son-yorum-deploy` kilidi içinde. Runner rollback çağırmaz.
- CD-BUG-005: Yerel SHA etiketi ve kalıcı kimlik load öncesi; atomik yazım; çakışan kimlik reddi.
- CD-BUG-006: Staging temizliği, 3 gün artifact saklama, `docker system prune` yok; current/previous imaj, ön yüz ve PostgreSQL yedekleri korunur.
- CD-BUG-007: SSH/IAP, eksik probe, genel bağlantı ve onaylı yerel arıza ayrıldı; eksik çıktı uygulama arızası sayılmaz.
- CD-BUG-015/016: Doğrulanmış arşiv config digest’i, yerel Docker ID, registry manifest digest ve arşiv checksum’u ayrıldı. Registry ve store’lar arası kimlik config digest ile doğrulanır; classic ve Docker 29 containerd save/load entegrasyonları vardır.

Aşama B: özel Son Yorum dağıtım servis hesabı ve onaylı `production` ortamına bağlı WIF gerekir. Bu depo IAM/WIF değiştirmez. Güvenilen betiklerin tümü (`intake-archive.py`, `validate-image-archive.py`, `lib.sh`, `deploy.sh`, `rollback.sh`, giriş noktaları) yeniden kurulmalıdır.

## Üretim teslim hattı, Aşama A (14 Aralık 2026)

Elle onaylanan bir teslim hattı eklendi. Oyun kuralı, şema, Nginx site dosyaları, IAM, güvenlik duvarı, DNS ve üretim ortam dosyaları duruyor. Üretim kurulumu yapılmadı. Google Cloud’a ve sanal makineye bağlanılmadı. Commit ve push yok. `son-yorum-deploy.tar.gz` sürüme alınmadı.

`main` dalına push artık `ci.yml` dosyasını doğrudan başlatmaz. Kalite kapısı `production.yml` içinden bir kez çalışır. Çekme isteği, elle imaj dışa aktarma ve sürümlü yayın kendi çağrılarını korur. Yayın işi tek `linux/amd64` imaj kurar, GHCR’ye yalnız `sha-<commit>` basar, `latest` basmaz ve aynı imajı gzip ile dışa aktarır. Mevcut bir SHA etiketi farklı bir imajı gösteriyorsa basım durur. Artifact 3 gün tutulur. Elle dışa aktarma bir gün olarak kalır.

Üretim işi `production` ortamını adlandırır. Bu satır zorunlu incelemeyi açmaz. `SON_YORUM_DEPLOY_AUTHORIZATION=installed` yazılmadan iş Google Cloud kimliği almaz. Ortam, incelemeci ve `main` dal sınırı elle kurulmalıdır. İş, onaydan sonra commit’in hâlâ `main` ucu olduğunu kontrol eder. `id-token: write` yalnız bu iştedir. Çekme isteği iş akışları üretim kimliği almaz. Eşzamanlılık çalışan üretimi iptal etmez. Bekleyen bir onay, daha yeni bir push ile yer değiştirebilir.

Sunucu girişi `deploy/production-entry.sh` ve `deploy/production-rollback.sh` içindedir. Kurulum yolu `/usr/local/sbin/son-yorum-deploy` ve `/usr/local/sbin/son-yorum-rollback` olur. Depodaki kopya çalışmaz. CI kullanıcısı yalnız `son-yorum-deploy` için sudo alır; rollback yöneticiye aittir. Örnek sudoers kurulmadı. Giriş, staging arşivini fd tabanlı intake ile kök kontrollü alana kopyalar, arşivi `docker load` öncesi doğrular, sağlama toplamını aktarım bütünlüğü olarak denetler, doğrulanmış config digest kimliğini kalıcı kaydeder, `linux/amd64` ve `/app/RELEASE` değerini üretim değişmeden doğrular. Sonra `deploy.sh` dosyasını `DEPLOY_MODE=offline` ile çağırır. Onaylı yerel arıza aynı kilit altında kurtarılır. Kayıtlı bir SHA için farklı config digest reddedilir; eski `image-ids` kayıtları geçiş sırasında korunur. Sağlama toplamı imajın kimliğini kanıtlamaz. Onaylanan imaj uygulama kodunu çalıştırır ve veritabanı kimlik bilgilerine erişir.

Yedek, uygulama durmadan önce `PGDMP` başlığıyla denetlenir. Önceki imaj ve ön yüz durur. Uygulama değiştikten sonra başarısız başlangıç, sağlık, sürüm, ön yüz, Nginx veya `release-state` yolu önceki sürümü geri yüklemeye çalışır. Geri yükleme sağlık, iki sürüm kimliği ve durum dosyasını doğrular. `DEPLOYMENT_FAILED_RECOVERY_OK` yine çıkış 1 döner. `ROLLBACK_FAILED` geri yüklemenin başarısız olduğunu ayırır. Veritabanı kendiliğinden geri yüklenmez. Migration geri alınmaz. `SIGKILL` veya güç kaybı hata kapanı tarafından onarılmaz. Nginx yenilemesi konak genelindedir ve önce `nginx -t` çalışır. Sıfır kesinti iddiası yoktur.

Duman sınıfları yerel sağlık, genel HTTPS, genel ön yüz, `release.json`, Socket.IO yoklaması, eksik probe ve `notdepressed.dev` sonucunu ayırır. Geçici dış bağlantı, SSH/IAP kaybı veya diğer sitenin kapalı olması sağlıklı uygulamayı geri almaz. Runner rollback çağırmaz.

Doğrulama (15 Aralık 2026, bu makine): ShellCheck temiz; `bash -n` temiz; `bash deploy/test/deploy-mode.test.sh` 39 geçti, 0 kaldı; `bash deploy/test/production-cd.test.sh` 35 geçti, 0 kaldı. `bash deploy/test/docker-archive.integration.sh` NOT RUN (özel `dockerd` için root gerekir): `sudo bash deploy/test/docker-archive.integration.sh`. `pnpm format:check`, `pnpm lint`, `pnpm typecheck` çıkış 0. `pnpm test` çıkış 0: engine 51 (7), content 7 (1), shared 10 (2), bots 8 (1), web 143 (27), server 104 (21); 59 dosya, 323 test. `pnpm build` çıkış 0. Canlı üretim VM/GCP yok. Aşama B yönetici komutları `docs/DEPLOYMENT_GUIDE.md` içindedir ve bu oturumda çalıştırılmadı.

## Çevrimdışı imaj kurulumu (14 Aralık 2026)

GHCR’ye erişemeyen IPv6-only makine için ikinci bir kurulum yolu eklendi. Uygulama mimarisi, oyun kuralı, şema, Nginx site dosyaları ve bağımlılıklar duruyor. Üretim kurulumu yapılmadı. Otomatik commit yok.

`DEPLOY_MODE` varsayılanı `registry`. `offline` daha önce `docker load` ile yüklenmiş imajı kullanır. `docker pull` çağırmaz. Compose çağrılarına `--pull never` ekler ve `postgres:17-alpine` dahil imaj çekmez. `latest` ve etiketsiz ad reddedilir. Çevrimdışı referans `son-yorum:sha-<40 hex>`, 40 hex etiket veya `sha256` özetidir. `SON_YORUM_ALLOW_LOCAL` laboratuvar anahtarı olarak durur; çevrimdışı kuralları gevşetmez.

Aday imaj, veritabanı yedeğinden ve uygulamanın durdurulmasından önce doğrulanır. Ön yüz geçici dizine çıkar, `/app/RELEASE` ile `release.json` karşılaştırılır ve aynı dosya sisteminde `mv` ile yayınlanır. Etkin sürüm dizini silinmez. Aynı sürümün yeniden kurulumu o dizine dokunmaz. `current` sembolik bağı geçici bağ ve `mv -Tf` ile değişir. Süreç açılmazsa, sağlık kontrolü veya sürüm eşlemesi bozulursa ya da Nginx yenilemesi başarısız olursa önceki imaj yeniden başlatılır; bağ gerekirse eski sürüme döner. `release-state` yalnız başarıdan sonra, atomik olarak yazılır. Ön dağıtım yedeği silinmez. İmaj geri alma migration’ı geri almaz. Kurulum süreç durduğu için sıfır kesinti değildir. `flock` eşzamanlı deploy ve rollback’i reddeder. Rollback ikinci kilit almaz; asıl kilit `deploy.sh` içindedir.

`measure-proxy-peer.sh` uygulamayı `127.0.0.1` üzerinde ölçer. `::ffff:a.b.c.d` adresini `a.b.c.d` yapar. Ağ geçidi ve doğrudan konteyner yoklaması tanı amaçlıdır, başarısız olabilir ve `TRUSTED_PROXIES` değeri olmaz. Konteyner adresi veya Docker alt ağı yazılmaz. Betik imaj çekmez. Geçici konteyner ve bu betiğin oluşturduğu ağ çıkışta silinir.

`.github/workflows/release-image.yml` GHCR yayınını korur. Yeni `.github/workflows/export-image.yml` yalnız `main` dalında elle çalışır, mevcut kalite kapılarını çalıştırır, `linux/amd64` imajını `son-yorum:sha-<commit>` olarak kaydeder, gzip ve SHA-256 üretir, artifact’ı bir gün saklar. GCP kimliği, IAP ve otomatik kurulum yoktur.

`.env.production` ve `release-state` kaynaklandığı için güvenilen yönetici dosyalarıdır. Kök sahip, mod 600, sembolik bağ değil. Durum dizini mod 700’dür. Betikler grup veya diğerlerine açık dosyayı reddeder. Üst dizinleri, betik ağacını ve Compose dosyasını denetlemezler. GCP kurulum yolu belgelerde `/opt/apps/son-yorum` olarak durur; bu dizinler `root:root` ve 755 olmalıdır.

Çalışan imaj, önceki imaj ve her ikisinin kurulum kipi yalnız `release-state` içindedir. `.env.production` imaj referansı taşımaz. `deploy/compose.sh` bu dosyayı okur. Doğrudan `docker compose` çağrısı `SON_YORUM_ACTIVE_IMAGE` olmadığı için kapanır. Eski `release-state` kip alanı taşımaz; o komut `LEGACY_DEPLOY_MODE` ister. Yükleme, yetkisiz hesabın yazdığı gelen kutusundan kök sahibi `/opt/apps/son-yorum` ağacına kopyalanır.

Doğrulama Ubuntu 24.04 konteynerinde yapıldı. ShellCheck, değişen deploy betiklerinde ve `deploy/test/deploy-mode.test.sh` içinde temiz. `bash -n` aynı betiklerde temiz. `bash deploy/test/deploy-mode.test.sh`: 30 test, 0 hata. Kapsam önceki çevrimdışı kurulum testlerine ek olarak ilk kurulum, kayıtlı kipin başarısız kurulumda geri gelmesi, kipin rollback ile kalması, eski `release-state`, bayat ortam değişkeni, `compose.sh`, yedek ve geri yüklemedir. `pnpm format:check` temiz. `pnpm lint`, `pnpm typecheck`, `pnpm test` ve `pnpm build` bu kip değişikliğinde yeniden çalıştırılmadı.

14 Aralık 2026 denetiminde, bu makinede: `pnpm lint` çıkış 0, `pnpm typecheck` çıkış 0, `pnpm test` çıkış 0 (engine 51, content 7, shared 10, bots 8, web 143, server 104; 59 dosya, 323 test), `pnpm build` çıkış 0. GitHub Actions dışa aktarma işi ve Compute Engine kurulumu çalıştırılmadı.

## Üretim deposu hazırlığı (13 Aralık 2026)

Depoda üretim imajı, üretim Compose dosyası, Nginx şablonları, yedek betikleri ve elle çalışan `deploy/deploy.sh` var. GHCR iş akışı kalite kapılarından sonra imaj basar; sanal makineye kurmaz. Bulut kaynağı açılmadı, sertifika alınmadı, Cloudflare değişmedi ve commit atılmadı. Ayrıntı `docs/DEPLOYMENT_GUIDE.md` içindedir.

Kapanmış oda analitiğinin varsayılan saklama süresi 365 gündür. Süre `closed_at` ile başlar. `ANALYTICS_RETENTION_DAYS` bu varsayılanı değiştirir. Açık odalar ve 365 günden genç kapanmış kayıtlar durur. Geri bildirim, oda, oturum ve yedek saklama süreleri aynıdır.

Oyun kuralı, katalog, oyuncu metinleri, temalar, animasyon ve ses duruyor. İstemci önce WebSocket dener, olmazsa HTTP uzun yoklamasına döner. Boş analitik derleme değişkenleri imaja yazılmaz; ölçüm kapalı kalır. OBS-002 açıktır.

Yerel Docker Desktop doğrulaması Ubuntu kurulumu değildir. Ölçülen vekil eşi `172.30.120.1`. PostgreSQL portu yayımlanmıyor. Uygulama `127.0.0.1:3001`. Bu makinede geliştirme süreci ayrıca `0.0.0.0:3001` dinliyordu; LAN’daki 3001 bağlantısı ona gitti. Nginx konteyneri ön yüzü, soketi, sağlık ucunu ve yönetici ucunu sundu. İki konteyner aynı sahte `X-Forwarded-For` ile ayrı hız kovası aldı. Uygulamaya doğrudan giden sahte başlık yok sayıldı. İki tarayıcı sekmesi `6CVJKG` odasını kurdu, onayladı, bir yorum oynadı ve `SIGTERM` sonrası aynı tura döndü. Yönetici çerezi laboratuvar HTTPS’inde `Secure` ve `HttpOnly` idi; çıkıştan sonra uç 401 döndü. Yedek 33203 bayt ve `PGDMP` idi. `son_yorum` üzerine geri yükleme reddedildi. `son_yorum_restore_drill` aynı oda, analitik ve geri bildirim sayılarını verdi, sonra silindi. Boşta örnek: uygulama 42.52 MiB, PostgreSQL 76.21 MiB, Nginx 12.55 MiB. Bu örnek `e2-micro` yeterliliği değildir. Windows’ta `ln -s` sembolik bağ kurmadı; betik artık bağ olmayan `current` ile durur. Ubuntu’da bu bağ ve Certbot denenmedi.

`pnpm format:check`, `pnpm lint` ve `pnpm typecheck` temiz. `pnpm test`: 59 dosya, 323 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 143 (27), sunucu 104 (21). PostgreSQL sunucu testleri geçti. `pnpm build` geçti. Web `index-DgkLiOUY.js` 602.19 kB (gzip 181.41 kB), yönetici parçası `AdminApp-MHMmTwa9.js` 25.17 kB (gzip 7.39 kB), `index-h9MA_CCC.css` 41.87 kB (gzip 9.28 kB). Parça boyutu uyarısı duruyor. Sunucu `dist/index.js` 345.38 KB. `pnpm audit --prod` bilinen açık bildirmedi. Bu kapı, boş analitik değişkenlerini Vite görmeden kaldıran son Dockerfile satırlarından öncedir. O satırlardan sonra imaj yeniden kuruldu. `/app/RELEASE` ve `release.json` ikisi de `local`. Paketteki betik `index-sOP7w9QJ.js` ve `measurementId:void 0`. Sağlık ucu yeniden oluşturmadan sonra 200 döndü. `contentSecurity.test.ts` bu Dockerfile ile yeniden geçti: 6 test. Son ağaçta `prettier --check` temiz. Saklama varsayılanı 365 güne çekildikten sonra aynı kapılar yeniden geçti: 59 dosya, 323 test. Web `index-DgkLiOUY.js` 602.19 kB ve sunucu `dist/index.js` 345.38 KB aynı kaldı. İmaj CSS’i `index-BovvM4GC.css`, 41.71 kB. Ana makine `pnpm build` CSS’i 41.87 kB; fark, Tailwind’in `themes.test.ts` içindeki `bg-purple-600` sözünü de taramasından. İmaj test dosyalarını kopyalamaz.

## Yönetici panosu (12 Aralık 2026)

`/admin` mevcut React uygulamasında, `/admin/api` mevcut Node sürecindedir. Ayrı analitik sunucusu, veritabanı veya bağımlılık eklenmedi. Oyun kuralı, kart etkisi, bot, süre, yeniden bağlanma, yetki ve oyuncuya görünen arayüz değişmedi. Yayın yok. Otomatik commit yok. `ANALYTICS_RETENTION_DAYS` varsayılanı 365 gündür.

`ADMIN_TOKEN` yalnız sunucu ortamındadır. En az 32 karakterdir. Boşsa `/admin` 404 döner. Karşılaştırma SHA-256 ve `timingSafeEqual` kullanır. Belirteç paket, adres, günlük ve analitik içinde yoktur. `sy_admin` çerezi HttpOnly, `SameSite=Strict`, `Path=/admin` ve iki saattir. `Secure` yalnız üretimde yazılır. Giriş CSRF ister ve IP başına dakikada beş denemeyle sınırlıdır. Çıkış ve süre dolması oturumu kapatır. Her rapor ucu oturumu kendi denetler. Oda sahibi olmak veya yeniden bağlanma belirteci yönetici oturumu açmaz. Yanıtlar `Cache-Control: no-store` ve allowlist alanlardır. Okuyucular `rooms` tablosuna katılmaz ve anlık görüntü okumaz.

Bölümler: Genel, Odalar, Oyunlar, Kartlar, Görünüm, Sistem, Geri bildirim. Tarih süzgeçleri bugün, son 7 gün, son 30 gün, özel aralık ve tutulan verinin tümüdür. Aralık yarı açık UTC’dir ve ekranda UTC yazar. Mod tümü, çok oyunculu ve tek oyunculudur. Canlı sayılar tarih süzgecine uymaz. Birincil oda boyutu başlamış çok oyunculu odadır. Oluşturulan bütün çok oyunculu odalar ayrı yazılır. Oyun rövanş oranı sınırlıdır. Tamamlanan süre duraklatmayı içerir. Görünüm yüzdeleri yoktur; bölüm GA4 bağlantısı gösterir. GA4 Data API kimliği eklenmedi. Sistem sayaçları süreç açılınca sıfırlanır, süreç CPU’su ana makine CPU’su diye yazılmaz, hizmet kullanılabilirlik yüzdesi yoktur. Sayaçlar yalnız Sistem görünürken 15 saniyede bir istenir ve ayrılınca zamanlayıcı temizlenir. Geri bildirim sayfalıdır, düz metindir, düzenlenmez ve silinmez.

Tutulmayanlar: yorum metni bazında gönderim sırası, tweet bazında değişim sırası, duraklatma çıkarılmış süre, birleşik ziyaretçi toplamı, ana makine kaynağı.

Yerel duman: bir tek oyunculu oyun kaydedildi. Son 7 gün UTC penceresinde pano ve `analytics_rooms` / `analytics_games` aynı sayıyı verdi: 1 oda, 1 başlayan tek oyunculu oyun, 0 tamamlanan, 1 süren, ortalama 2 bot, normal zorluk, normal hız, sınırsız süreler. Çok oyunculu süzgeç 0 başlayan oyun gösterdi. Yönetici JSON’unda takma ad ve oda kodu yoktu. Çıkıştan sonra genel bakış 401 ve yalnız `{ "error": "unauthorized" }` döndü. 360 pikselde ızgara tek sütundu. Sistem’den çıkınca 16 saniye boyunca yeni `/admin/api/system` isteği olmadı. `/admin` Google Analytics veya Cloudflare adresine istek atmadı.

OBS-002 açıktır. Bu duman bir sağlayıcı kaydı göstermez. Üretim Nginx vekili, TLS arkasında `Secure` çerez ve sunucudaki `ADMIN_TOKEN` hâlâ DEP-001 ile açıktır. Belirteç ayarlı değilse rota kapalıdır.

`pnpm format:check`, `pnpm lint` ve `pnpm typecheck` temiz. `pnpm test`: 58 dosya, 317 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 143 (27), sunucu 98 (20). PostgreSQL sunucu testleri geçti. `pnpm build` geçti. Web `index-_2NRNZsl.js` 602.18 kB (gzip 181.40 kB), yönetici parçası `AdminApp-DVd5G6ER.js` 25.17 kB (gzip 7.39 kB), `index-h9MA_CCC.css` 41.87 kB (gzip 9.28 kB). Parça boyutu uyarısı ve uzantısız Vite yapılandırma uyarısı duruyor. Sunucu `dist/index.js` 345.38 KB. `pnpm audit --prod` bilinen açık bildirmedi.

## Dış ölçüm hazırlığı (11 Aralık 2026)

Birinci taraf oda boyutu ve rövanş formülleri düzeltildi. İsteğe bağlı GA4 ve Cloudflare Web Analytics hazırlığı, Türkçe onay ve görünüm tercihi ölçümü eklendi. Oyun kuralı, kart etkisi, bot, süre, yeniden bağlanma ve yetki değişmedi. Tema, animasyon, ses ve masa yerleşimi duruyor. Yönetici panosu yok. Yayın yok. Bulut kaynağı açılmadı. Otomatik commit yok. Yeni bağımlılık yok. `ANALYTICS_RETENTION_DAYS` varsayılanı 365 gündür.

Oda boyutu: `multiplayerRoomSize` bütün oluşturulan çok oyunculu odaları tutar. `startedMultiplayerRoomSize` aynı kohorttan oyunu başlamış odalardır ve gelecekteki panonun birincil oda boyutu göstergesidir. Ortalama, medyan, en sık boyut, en büyük boyut ve 2–16 dağılımı ikisinde de vardır. Huni duruyor. Bekleyen lobiler ile başlamadan kapanan odalar ayrı sayılır.

Oyun rövanş oranı `completedFollowedByRematch / completed` oldu. Sonuç en fazla 1’dir. Tamamlanan oyun yoksa null’dır. `rematchCount` hâlâ `ordinal > 1` ham sayısıdır ve 1’i aşabilir. Oda hunisindeki `completedToRematch` ayrı durur.

GA4, `VITE_GA_MEASUREMENT_ID` yoksa, biçimi geçersizse, geliştirmede ve testte kapalıdır. `VITE_ANALYTICS_FORCE=true` yalnız yerel önizleme içindir. `gtag.js` yüklenmez. Onaydan önce istek yoktur. Sayfa yolu `{origin}/a/{sabit ad}` olur. `/admin` ve `/dev` gönderilmez. Olay adları ve parametreler `docs/ANALYTICS_DESIGN.md` içindeki allowlist ile sınırlıdır. Oda kodu, takma ad, token, el, taslak, iletişim metni ve e-posta gitmez. Tarayıcı kimliği kalıcı saklanmaz. GA4 olayları katılım ölçümüdür. Oda ve oyun toplamları veritabanında kalır.

Görünüm anlık görüntüsü onaydan sonra bir kez, sayfa yenilenince yeniden gider. Sonraki değişiklikler `theme_changed` ve `appearance_setting_changed` olur. Bu sayılar kişi sayısı değildir. Standart GA4, kalıcı kullanıcı kimliği olmadan son tercihin dağılımını vermez. Bu kimlik eklenmedi.

Cloudflare beacon’ı `/room`, `/admin`, `/dev`, bilinmeyen yol ve `code=` sorgusu taşıyan adreste yüklenmez. Diğer genel sayfalarda `spa: false` ile kum havuzlu `srcdoc` çerçevesindedir. Otomatik pano enjeksiyonu kapalı kalmalıdır. Beacon’ın yolu silen bir API’si belgelerde yoktur.

Onay penceresinde Kabul et ve Reddet aynı düğme ağırlığındadır. Vazgeçmek Ayarlar’dan da yapılır. Vazgeçince yeni istek durur, çerçeve kalkar, `_ga` çerezleri silinmeye çalışılır. Yoldaki istek geri alınamaz. Üçüncü taraf betiği başladıysa sayfayı yenilemek durduğunu kesinleştirir. Gizlilik sayfası bunu anlatır ve hukuki uygunluk iddiası kurmaz. GA4 mülkünde gelişmiş ölçüm kapatılmalıdır.

OBS-002 açıktır. Test kimliğiyle tarayıcının attığı GA4 adresleri görüldü: onaydan önce istek yoktu; `/a/play` ve `/a/join_room` oda kodunu taşımıyordu; adres çubuğu `/join?code=K7M2QX` iken giden istekte kod yoktu. Tema ve kar değişiminin giden parametreleri de görüldü. Bu, Google’ın veya Cloudflare’in kaydı değildir. Kum havuzlu çerçevenin kendi beacon gövdesi üst sayfanın kaynak listesinde görünmedi. Gerçek ölçüm kimliği depoda yok. Son üretim derlemesi test kimliğini içermez.

`pnpm format:check`, `pnpm lint` ve `pnpm typecheck` temiz. `pnpm test`: 54 dosya, 296 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 138 (26), sunucu 82 (17). PostgreSQL sunucu testleri geçti. `pnpm build` geçti. Web `index-BfkqEWmc.js` 600.14 kB (gzip 180.54 kB), `index-ClX5a8I8.css` 41.39 kB (gzip 9.19 kB). Parça boyutu uyarısı ve uzantısız Vite yapılandırma uyarısı duruyor. Sunucu `dist/index.js` 325.37 KB. `pnpm audit --prod` bilinen açık bildirmedi.

## Birinci taraf analitik temeli (11 Aralık 2026)

OBS-001 ile OBS-003 ve OBS-004’ün veri toplama kısmı uygulandı. Oyun kuralı, kart etkisi, bot, süre, yeniden bağlanma, yetki, tema, animasyon, ses ve oyuncuya görünen arayüz değişmedi. GA4, Cloudflare Web Analytics ve yönetici ekranı yok. Yayın yok. Otomatik commit yok. Yeni bağımlılık yok.

Kalıcı kayıt `003_analytics` migration’ıdır. Geriye dönük satır üretilmez. Oda kimliği iç UUID’dir; oda kodu yazılmaz. Her oyun başlangıcı yeni bir oyun UUID’si alır. Rövanş aynı oda satırında kalır ve yeni bir oyun satırı ekler. Analitik tabloların `rooms` tablosuna yabancı anahtarı yoktur. Oda silinince sayılar durur. Alt satırlar yalnız analitik tablolardan silinir.

Başarılı oda ekleme, başarılı komut ve oda silme analitiği aynı transaction’da yazar. Analitik yazımı hata verirse oda değişikliği de geri alınır. Reddedilen komut ve kayıtlı `commandId` tekrarı sayaç artırmaz. Analitik satırı olmayan eski oda atlanır. Kapanmış analitik odalar `ANALYTICS_RETENTION_DAYS` sonunda silinir. Varsayılan 365 gündür, alt sınır 1’dir ve süre `closed_at` ile başlar. Açık odalar tutulur.

Oda ölçümleri: oluşturulan, çok oyunculu ve tek oyunculu sayıları; açık oda ve bekleyen lobi; oda başına oyun; çok oyunculu tepedeki oturan insan için ortalama, medyan, en sık boyut, en büyük boyut ve 2–16 dağılımı; oyun başındaki ortalama insan; lobi bekleme süresi; beş adımlı dönüşüm hunisi. Oda boyutu, aynı anda koltuğa oturmuş insanların tepesidir. Bot ve bekleyen katılma isteği sayılmaz. Yeniden bağlanma bu sayıyı artırmaz. Tek oyunculu odalar bu boyut hesabının ve huninin dışındadır. Hiç başlamamış lobi, terk edilmiş oyun değildir. Bekleyen lobiler huninin paydasındaki başarısız dönüşüme girmez.

Oyun ölçümleri: başlayan, biten, terk ve süren; insan ve bot; başlangıç ve tepe oyuncu; duvar saati süresi; ilk bitiş; tur; başlangıç oyuncu sayısına göre süre; tamamlama ve terk oranları; rövanş; tek oyunculu bot sayısı, zorluk ve hız; normal tur, tepki ve değerlendirme süre tercihleri. Oyun süresi lobi bekleyişini içermez ve duraklatmayı içerir. Terk süresi, silme anına kadardır ve boş oda TTL bekleyişini içerir. Duraklatma çıkarılarak hesaplanan süre yoktur.

Kart ölçümleri: özgün türe göre ham kullanım, Retweet dahil etkili kullanım, açılış ve çekilen kopyalar, katalog yorumu ve galibiyeti, değerlendirilen gönderime göre kazanma oranı, tweet sunumu, Gündem değişti değişimi ve oranı, saldırı zinciri uzunluğu ve ceza toplamı, Linç Savar, Son Yorum fırsatı, çağrısı, kaçırılması ve cezası, Klavye Delikanlısı sayısı. Özel yorum metni saklanmaz. Kazanan yorum, `chooseWinner` sonrası `lastRoundResult.commentInstanceId` ile önceki gönderimden bulunur. Flood’da seçilen kartın katalog kimliği yazılır. Kazanan oyuncu kimliğinden kart tahmin edilmez. Ham sayılar ile oranlar ayrıdır. Edinme, kart kopyasıdır; ayrı oyuncu sayısı değildir.

Operasyon ölçümleri süreç belleğindedir: soket, bağlı oturan insan, aktif ve duraklatılmış oda, bekleyen lobi, yeniden bağlanma, beklenmeyen kopma, kabul ve red, iç hata, sabit gecikme histogramı, Node süreci CPU ve bellek, node-pg havuzu, süreç çalışma süresi. Hizmet kullanılabilirlik yüzdesi, ana makine CPU ve ana makine bellek yoktur. Süreç çalışma süresi, tarihsel uptime değildir. Sayaçlar süreç açılınca sıfırlanır. Gecikme için veritabanı satırı yazılmaz.

Gizlilik: analitik satırlarında takma ad, oda kodu, token, el, klavye metni, e-posta, ham IP ve anlık görüntü yoktur. `roomReport`, `gameReport` ve `cardReport` HTTP veya Socket.IO üzerinden açılmaz. `GET /analytics` 404 döner. Tarayıcıya kalıcı izleme kimliği konmadı.

Ek yük yük testiyle ölçülmedi. Kod yolunda her başarılı komut, zaten açılan transaction’a birkaç sayaç güncellemesi ekler. Oyun komutu değişen özel kart, galibiyet ve tweet satırlarını da yazar. Histogram 14 sabit kovadır.

PostgreSQL testleri şunları doğruladı: oda kilometre taşları ve huni, bekleyen lobi, çok oyunculu boyut, bot ve bekleyen üyenin dışlanması, geç katılma, yeniden bağlanma, ikinci oda açmadan rövanş, yinelenen komut kimliği, eski sürüm, reddedilen komut, tamamlama, terk, lobinin oyun sayılmaması, kapanışta terk yazılmaması, oda silinince verinin kalması, yeniden başlatmada çift sayım olmaması, Flood’da seçilen kart, özel metnin yazılmaması, Retweet, Son Yorum, boş aralık, mod filtresi, sınırlı operasyon sayaçları ve transaction geri alınması. Mevcut oyun ve yetki testleri aynı turda geçti.

Doğrulanmayanlar: tarayıcı geçişi, yük testi, gerçek vekil, SIGKILL, ana makine kaynağı. Duraklatma hariç süre ölçülemez. Birden fazla çekenin olduğu tek commit’te çekilip harcanan özel kart kaçabilir. Kopyalanacak kartı olmayan son kart Retweet’i sayılmaz. Odası kalmamış veya üyeliği bitmiş komut, komut toplamına girmez.

OBS-002 açıktır. Yönetici belirteci ve pano güvenliği yapılmadı. Ayrıntı `docs/ANALYTICS_DESIGN.md` ve `PRODUCTION_READINESS_AUDIT.md` içindedir.

Değişen yerler: `apps/server/src/analytics/`, `apps/server/test/analytics.test.ts`, `migrations.ts`, `store.ts`, `manager.ts`, `socket.ts`, `server.ts`, `config.ts`, `config.test.ts`, `.env.example`, `docs/ANALYTICS_DESIGN.md`.

`pnpm format:check`, `pnpm lint` ve `pnpm typecheck` temiz. `pnpm test`: 53 dosya, 281 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 124 (25), sunucu 81 (17). PostgreSQL sunucu testleri geçti. `pnpm build` geçti. Web `index-D6H4bwTS.js` 586.73 kB (gzip 176.45 kB), `index-jjBUHWhq.css` 41.21 kB (gzip 9.15 kB). Parça boyutu uyarısı ve uzantısız Vite yapılandırma uyarısı duruyor. Sunucu `dist/index.js` 324.78 KB. `pnpm audit --prod` bilinen açık bildirmedi.

## Beta öncesi güvenlik sertleştirmesi (11 Aralık 2026)

REL-001, SEC-001, SEC-004 ve DEP-002 uygulandı. Oyun kuralı, katalog, arayüz, tema, animasyon ve ses değişmedi. Analitik ve yönetici ekranı yok. Bulut kaynağı açılmadı. Otomatik commit yok.

REL-001: `createPool` boşta kalan veritabanı istemcisinin hatasını dinler ve süreci düşürmez. Günlük satırı bağlantı dizesini ve parola parametresini çıkarır. Test, bir boşta bağlantıyı `pg_terminate_backend` ile keser; ardından `GET /health` 200 döner ve yeni `SELECT 1` çalışır. Postgres sürecinin kendisi durdurulmadı. Transaction ve SIGTERM kapanışı duruyor. Süreci yeniden başlatan bir gözetmen hâlâ depoda yok.

SEC-001: İstemci adresi varsayılan olarak TCP eşidir. `X-Forwarded-For` yalnız `TRUSTED_PROXIES` içindeki eşten okunur; sağdaki güvenilmeyen atlama alınır. Bozuk adres yok sayılır. IPv4 ve IPv6 tek biçime çekilir. Aynı çözüm oda açma, katılma, sürdürme, tek oyunculu ve geri bildirime uygulanır. Hız limitleri ve yetki kontrolleri aynı kaldı. Nginx’in `CF-Connecting-IP` adresini çözüp `X-Forwarded-For $remote_addr` yazması README’de. Gerçek bir vekilden istek gönderilmedi.

DEP-002: Üretimde boş `VITE_SERVER_URL` sayfa origin’idir. `localhost`, `127.0.0.1` ve `::1` üretim yapılandırmasını reddeder. Geliştirme varsayılanı `http://localhost:3001` durur. Derlenen `index-D6H4bwTS.js` içinde `localhost:3001` yoktur. Geri bildirim aynı köke `/feedback` olarak gider. Socket.IO boş dizede sayfa origin’ini kullanır.

SEC-004: `pnpm-workspace.yaml` içinde `ws` `8.23.1` olarak sabitlendi. `engine.io-client` de bu sürüme bağlanır. Başka paket yükseltilmedi. `pnpm audit --prod` bilinen açık bildirmedi.

Eklenen testler: `clientIp.test.ts`, `dbError.test.ts`, `serverUrl.test.ts`, `clientAddress.test.ts`, `poolResilience.test.ts` ve `config.test.ts` içindeki vekil ayrıştırması.

Değişen yerler: `db.ts`, `dbError.ts`, `config.ts`, `app.ts`, `socket.ts`, `server.ts`, `clientIp.ts`, `serverUrl.ts`, `serverEndpoint.ts`, `GameContext.tsx`, `ContactPage.tsx`, `vite.config.ts`, `harness.ts`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.env.example`, `README.md`.

`pnpm format:check`, `pnpm lint` ve `pnpm typecheck` temiz. `pnpm test`: 48 dosya, 260 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 124 (25), sunucu 60 (12). PostgreSQL sunucu testleri geçti. `pnpm build` geçti. Web `index-D6H4bwTS.js` 586.73 kB (gzip 176.45 kB), `index-jjBUHWhq.css` 41.21 kB (gzip 9.15 kB). Parça boyutu uyarısı duruyor. Vite, yapılandırma içe aktarmasının uzantısız olduğunu gelecek yükleyici için uyardı; TypeScript `.ts` uzantısını bu ayarla kabul etmediği için uzantı eklenmedi. Sunucu `dist/index.js` 264.32 kB. `pnpm audit --prod` temiz.

Açık beta engelleri: DEP-001 (imaj, Compose, Nginx, sertifika, GHCR), SEC-002 (güvenlik başlıkları), DEP-004 (yedek). OBS-001–OBS-004 analitik aşamasına kadar açık. SEC-001’in vekil kurulumu DEP-001 ile birlikte doğrulanacak; şu an yalnız uygulama testleri var.

## Üretim hazırlığı denetimi (11 Aralık 2026)

Denetim yalnız rapordur. Oyun kodu, bağımlılıklar, arayüz ve kurallar değişmedi. Ayrıntı `PRODUCTION_READINESS_AUDIT.md` içindedir.

Tek süreçlik sunucu, oda kuyruğu, komut makbuzu, sürümlü transaction ve ele yalnız sahibine giden projeksiyon küçük bir özel beta için uygun çekirdektir. Hedeflenen Compute Engine, Nginx, Certbot, Cloudflare proxy ve GHCR düzeni depoda yoktur. Compose yalnız Postgres çalıştırır. Üretim web derlemesi `VITE_SERVER_URL` verilmezse `localhost:3001` adresine bağlanır. Cloudflare proxy arkasında giriş limiti TCP adresine bakıyor; bütün oyuncular tek kovada birleşir. Postgres havuzunda boşta bağlantı hatası dinleyicisi yok. İletişim e-postası için yedek komutu yok.

Oyun analitiği aynı veritabanına yazılabilir. `room_events` başlangıç, bitiş ve özel kartı tutar; bot `members[].bot` ile ayrılır. Oda silinince bu satırlar da gider. Canlı insan sayısı bellektedir. GA4 ve Cloudflare Web Analytics, yol olduğu gibi giderse oda kodunu kaydeder. El, takma ad ve özel yorum metni bu araçlara ve bir yönetici ekranına konmamalıdır.

`pnpm format:check`, `pnpm lint` ve `pnpm typecheck` temiz. `pnpm test`: 43 dosya, 240 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 120 (24), sunucu 44 (8). `pnpm build` geçti. Web `index-C7MGShKP.js` 586.08 kB (gzip 176.22 kB), `index-jjBUHWhq.css` 41.21 kB (gzip 9.15 kB). Parça boyutu uyarısı duruyor. Sunucu `dist/index.js` 258.33 kB. `pnpm audit --prod` bir yüksek uyarı verdi: istemci zincirindeki `ws` 8.21.3 (GHSA-37g9-w4hg-h9qr). Sunucunun `ws` kopyası 8.23.1.

Özel beta öncesi engeller: süreç gözetimi ve havuz hata dinleyicisi, tek uygulama imajı ve Nginx WebSocket vekili, derlemede `VITE_SERVER_URL`, Cloudflare istemci adresi, veritabanı yedeği. Analitik etiketleri ve yönetici ekranı, oda kodu ve gizli el ayrılmadan açılmamalı. İkinci sunucu süreci desteklenmez.

## Dikey masa yerleşimi UI-018 (11 Aralık 2026)

Kök neden: masa kabuğu `h-dvh` ve `overflow-hidden` ile iki satırlı ızgaradır. İkinci satır el paneli ve `auto` yüksekliğindedir; birinci satır kalan alanı alır. Oyuncu koltuğu 32 px avatar, dikey yığılmış ad ve `py-2` dolgu ile yaklaşık 147 px tutuyordu. El paneli durum satırı, ayrı düğme satırı, yelpazenin 2.25 rem üst boşluğu ve 176×144 kartlarla birlikte alta yapışıyordu. Çekilen kart kararında “Elde tut” ve “Çekilen kartı oyna” ikinci bir satır ekliyordu. Ortadaki gönderi ve desteler bu iki bloğun arasında sıkışıp görüntü alanının altına iniyor veya kesiliyordu. Belge taşması gizlenerek, gönderi kaldırılarak veya yeni bir sabit panel eklenerek çözülmedi.

Düzeltme: koltuk yatay ve daha sıkı (avatar 24 px, şerit yaklaşık 77 px). Durum etiketleri ayrı ve sarılı durur. Eldeki durum ve düğmeler tek `.hand-actions` satırındadır; düğme yüksekliği 2.25 rem. Yelpaze üst boşluğu 1.5 rem. 768 px ve üzerinde, görüntü yüksekliği 820 px ve altındayken `--hand-scale: 0.84` kartı, desteyi ve yelpaze boşluğunu orantılı küçültür. Dönüş, aralık ve hover aynı transform kuralında kalır. 767 px ve altında kabuk `height: auto` olur, sayfa doğal kayar. Gönderi gövdesi satırla kısıtlanmaz. Değerlendirme onayı, kapalı el ve yapışkan olmayan gönderi durur.

Canlı oda `29U9ZK`, 4 oyuncu, tur 7, çekmeden önce ve “Elde tut” / “Çekilen kartı oyna” açıkken ölçüldü. Belge `scrollWidth` her ölçüde `clientWidth` ile aynıydı. Gönderi ve desteler el panelinin üstünde kaldı; panel onları örtmedi. İki karar düğmesi aynı satırdaydı.

| Ölçü | Çekmeden önce | Çekilen kart kararı |
| --- | --- | --- |
| 1024×768 | Gönderi 195–283, desteler 291–432, el 546 | Düğmeler üst 553, el 546, örtüşme yok |
| 1175×750 | Gönderi 195–283, desteler 291–432, el 528 | Düğmeler üst 535, el 528, örtüşme yok |
| 1366×768 | Gönderi 195–283, desteler 291–432, el 546, şerit 77 | Düğmeler üst 553, örtüşme yok |
| 1440×900 | Aynı turda çekmeden ayrı ölçülmedi | Ölçek 1, orta alan kayması 0, gönderi 214–302, desteler 310–472 |
| 1920×1080 | Aynı turda çekmeden ayrı ölçülmedi | Ölçek 1, kart 144×176, orta alan kayması 0 |

768 px yükseklikte oda sahibinin oyun geçmişi orta kaydırıcının sonuna yaklaşık 29 px taşar. Gönderi, desteler, düğmeler ve el sayfa kaydırması olmadan görünür. 1440×900 ve 1920×1080 ölçülerinde orta alan da kaymaz. 360×640’ta kabuk yüksekliği 977 px, `overflow-y: visible`, belge kayar ve gönderi kaydırınca tam görünür. Kısa masaüstünde kart yaklaşık 0.84 ölçekte, 900 ve 1080 px yükseklikte tam 144×176 px. Yelpaze dönüşü durur.

Değerlendirme ekranı bu turda yeniden açılmadı. Kapalı el, yorum içi seçim ve onayın kardeş yerleşimi bu turda değiştirilmedi. 2, 8 ve 16 oyuncu, uzun bir gönderi ve Flood bu turda canlı kurulmadı. Görsel kabul proje sahibine aittir. Oda, çekilen kart kararında bırakıldı.

Çekim: `docs/theme-verification/ui-polish/play-1175-drawn.png`.

Değişen yerler: `PlayPage`, `PlayerRail`, `Piles`, `TweetPost`, `handLayout`, `index.css`, `handLayout.test.ts`.

`pnpm format:check`, `pnpm lint` ve `pnpm typecheck` temiz. `pnpm test`: 43 dosya, 240 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 120 (24), sunucu 44 (8). PostgreSQL sunucu testleri geçti. `pnpm build` geçti. Web `index-C7MGShKP.js` 586.08 kB (gzip 176.22 kB), `index-jjBUHWhq.css` 41.21 kB (gzip 9.15 kB). Parça boyutu uyarısı duruyor. Sunucu `dist/index.js` 258.33 kB.

## Arayüz düzeltmeleri UI-004 – UI-017 (11 Aralık 2026)

Bu tur hedefli bir düzeltmedir. Ana sayfa, oda ekranları, katalog düzeni, SSS, altı palet, normal yelpaze, kart çizimi ve masaüstü ışık kablosunun rengi durur. Kar yeniden yazılmadı. Oyun kuralı, bot, süre, yetki, katalog dağılımı, soket ve kalıcılık değişmedi. Yeni bağımlılık yok. Otomatik commit yok. Görsel kabul proje sahibine aittir.

UI-004 yalnız gerileme kontrolüdür. Canlı masada 28 tane vardı ve animasyon adı `season-fall` idi. Kar katmanı değiştirilmedi.

UI-005: Şapka, sayaçla aynı kutunun `::after` öğesiydi. Sayaç destenin sağ üstünde, şapka ise kutunun solundaydı; ikisi aynı yığılma alanında çakışabiliyordu. Şapka artık en üst kartın sol üstüne (`draw-card-hat`) bağlıdır. Sayaç destenin sağ üstünde durur. Mevcut `hat.svg` durur. Ana sayfadaki şapka sağ üstte kaldı. 1440 ve 360 ölçüsünde şapkanın sağı ile sayacın solu arasında 29 px boşluk ölçüldü.

UI-006 / UI-010: Kök neden, oyuncu şeridinin ve yelpazenin asgari içerik genişliğinin üst kutulara çıkmasıydı. `shrink-0` şerit sarmalayıcısının genişliği içeriğe göre büyüyor, yelpazenin `max-width: %100` değeri belirsiz üst genişlikte yok sayılıyordu. Düzeltme `min-width: 0`, şerit ve kaydırma kuşağında `table-band`, yelpazede `width: 100%` ve kabukta `contain: inline-size`. Belge `overflow` gizlenmedi. Kabuktaki mevcut `overflow-x: clip` boyamayı keser; genişlik hesabı bu değildir. El veya oyuncu sayısı kabuğu büyütmez. Sığmayan şerit ve yelpaze yalnız kendi kutusunda yatay kayar.

UI-007 / UI-008 / UI-011: Değerlendirmede sıra araç çubuğu, ortalanmış oyuncu şeridi, gönderi, yönerge, yorumlar, onay ve kapalı eldir. Desteler “Çekme · 267 · Yorumlar · 4 · Atık · 10” satırına iner. Yorum ızgarası 1024 px altında tek sütundur. El kapalı başlar; “Elin · 7 kart” ve “Eli göster” vardır. Tur normale dönünce yelpaze kendiliğinden açıldı. Onay çubuğu kaydırma alanının kardeşidir. Yapışkan gönderi denendi ve yorumun üstünü kapattığı için kaldırıldı. 1440’ta son yorumun düğmesi kaydırınca onayın üstünde kaldı (düğme altı 527, onay 702). 360’ta düğme kaydırma kutusunun içinde, onay kutunun altındaydı.

UI-009: Seçim düğmesi yorum kartının içindedir. Canlı turda Flood yoktu. Ada’nın yorumu seçilince yazı “Seçildi” oldu, diğer üç düğme “Bu yorumu seç” kaldı, onay “Ada” ve yorum metnini gösterdi, “Kazananı onayla” açıldı. Onaydan sonra kayıt “Son tur: Ada kazandı” dedi. Flood’da “Yorum 1 / Yorum 2” ve ikinci yorumun kimliği birim testindedir; canlı Flood masası kurulmadı. Motor ve protokol değişmedi.

UI-012: “Sen · Sahip · Gön…” zinciri kalktı. Ayrı sarılan etiketler: Sen, Oda sahibi, Bot, Sıra sende, Oynuyor, Gönderdi, Bekliyor, Bağlantı koptu, Bitirdi. Canlı kartlarda Sen, Oda sahibi, Sıra sende, Bot ve Gönderdi görüldü. Uzun takma ad kart genişliğini bozmaz; durum yazısı kesilmez.

UI-013: Ses düzeyi yüzde olarak yazılır. Kayıtlı değer 0–1 durur. Canlı panel “100%” gösterdi. Ses kapatılınca kaydırıcı kapandı, sonra yeniden açıldı. 360×800 panelinde kutu sol 8, sağ 296, üst 8, alt 695 px idi ve belge genişliği 360 kaldı.

UI-014: Ampuller `preserveAspectRatio="none"` ile 1200 px’lik çizimi ekrana geriyordu. Aynı kablo ve renkler 300×42 karolara bölündü. Dar ekranda daha az ampul görünür, oran bozulmaz. 360’ta bir karo 300×42 ölçüldü. Işık şeridinin kendi `scrollWidth` değeri 3000’dir; belge genişliğini büyütmez.

UI-015: Belge `scrollWidth` ölçülen her genişlikte `clientWidth` ile aynıydı. Düzenleyicinin 360 öykünme çekimleri, 360’lık sayfayı daha geniş bir tuvalin solunda bırakıyor; sağ taraf boş görünüyor. Bu, sayfanın yatay taşması değildir. Sabit ışık şeridinin iç taşması da belgeyi büyütmez. Yerleşim bu çekim aracına göre değiştirilmedi. Kanıt, görüntü alanı çekimi ve ölçüdür.

UI-016: Ana sayfa, katalog, hakkında ve iletişim girişleri istenen metne geçti. Hakkında sayfasında React, TypeScript, Socket.IO ve PostgreSQL yok. İletişim formu `POST /feedback` ile sunucuya yazar ve e-posta göndermez; düğme “Geri bildirim gönder”, adres ve geliştirici sitesi durur. Değerlendirme yönergesi oda sahibinde “Yorumlar açıldı. Kazanan yorumu seç.” oldu. Süre yokken otomatik seçim cümlesi çıkmadı. Konuk cümlesi ikinci bir istemcide açılmadı. Kurallardaki “yorum borcu”, “elin boşalırsa” ve katalogdaki “adetler katalogdadır” kalktı.

UI-017: Ağaç ve Noel Baba 1280 px altında ve masa yolunda gizliydi. Ana sayfada, 80 rem altında, kahraman kartların soluna küçük ağaç ve sağına Noel Baba kondu. 360’ta ikisi de 48 px, başlık onların altında, belge genişliği 360. Masaüstü köşe yerleşimi durur. Masada süs çizilmez. Kar, ışık ve süs temadan ayrı durur.

Ölçülen genişlikler, belge `scrollWidth` = `clientWidth`: 360×800, 390×844, 768×1024, 1024×768, 1175×750, 1366×768, 1440×900, 1920×1080. Canlı oda `29U9ZK`, 4 oyuncu. 360 ve 390’da şerit 336/366 içinde 496 kaydı. Yelpaze 7–8 kartta 360/390/768 içinde kaydı, belge büyümedi. 1440 ve üzerinde bu el kaymadan sığdı.

Bu turda canlı kurulmayanlar: 2, 8 ve 16 oyuncu; 1, 12, 20 ve 30+ kart; Flood’lu açılım; ikinci istemcide konuk değerlendirmesi; altı temanın masada ayrı ayrı boyanması; karın ve ışığın kapatılıp açılması; azaltılmış hareket. Bunlar görsel kabul sayılmadı.

Çekimler `docs/theme-verification/ui-polish/`: `eval-1440.png`, `eval-1440-selected.png`, `eval-360.png`, `settings-360.png`, `home-360.png`, `draw-pile-1440.png`, `draw-pile-360.png`.

Değişen yerler: `PlayPage`, `RevealBoard`, `revealSelection`, `PlayerRail`, `Piles`, `handLayout`, `phaseNotice`, `toolbarLayout`, `GameToolbar`, `SettingsButton`, `SeasonalLayer`, `HomePage`, `AboutPage`, `ContactPage`, `CardsPage`, `FaqPage`, `RulesContent`, `index.css` ve ilgili testler.

`pnpm format:check`, `pnpm lint` ve `pnpm typecheck` temiz. `pnpm test`: 43 dosya, 240 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 120 (24), sunucu 44 (8). PostgreSQL sunucu testleri geçti. Bu sayı, yapışkan gönderi sınıfı silinmeden öncedir. O sınıf yorumun üstünü kapattığı için silindi. Ardından `pnpm format:check` yeniden temiz geçti. Testler o tek satırdan sonra yeniden çalıştırılmadı. Son `pnpm build` o satırdan sonradır ve geçti. Web `index-y-AhMOUm.js` 585.84 kB (gzip 176.17 kB), `index-BdvRQbvD.css` 40.57 kB (gzip 8.96 kB). Parça boyutu uyarısı duruyor. Sunucu `dist/index.js` 258.33 kB.

## Değerlendirme yerleşimi ve kar (11 Aralık 2026)

Kar taneleri boş `<i>` öğeleriydi; referanstaki `•` karakteri yoktu ve `overflow: hidden` onları görünmez bırakıyordu. Taneler artık 28 adet, `pointer-events: none`, temadan bağımsız. Hareket kapalıyken veya `prefers-reduced-motion` varken animasyon durur ve taneler `--static` konumunda kalır. Kar kapatılınca katman çizilmez. Işık kablosu değiştirilmedi.

Şapka çekme destesinin sol üstündedir. Sayaç sağ üstte durur. 360, 768 ve 1366 ölçülerinde şapka ile sayaç arasında yaklaşık 34 px boşluk vardı.

Oyuncu şeridi kayan yorum alanının dışında, sabit yükseklikte. Değerlendirmede koltuk yüksekliği 115 px, şerit 127 px; koltuk şeridin içinde. Dört oyuncu 360 ve 390 genişlikte yatay kayıyor, 768 ve üzerinde sığıyor. Yorum ızgarası şeridi küçültmüyor.

Kazanan onayı yorumların üzerinde yapışmıyor. Kaydırma alanı onay çubuğunun bittiği yerde bitiyor. Canlı masada listenin sonuna kaydırınca son yorumun altı 549 px, alanın altı 702 px idi. Düğme yalnız oda sahibine çiziliyor.

Değerlendirmede el kapanıyor. Görünen yazı “Elin · 7 kart” ve “Eli göster”. El paneli 121 px. Normal tura dönünce yelpaze kendiliğinden açılır. Kart boyutu ve yelpaze hesabı duruyor.

Canlı oda `29U9ZK`, dört oyuncu, değerlendirme. Belge yatay taşması yok: 360×800, 390×844, 768×1024, 1024×768, 1366×768, 1440×900, 1920×1080. Kar taneleri ekranda ölçüldü; animasyon `season-fall`. Hareket kapatılınca animasyon adı `none` oldu. Masaüstü çekim `docs/theme-verification/ui-v03/play-1440x900-evaluation-after.png`. 360 px boyama karesi, pencere gizli olduğu için alınamadı; yerleşim ölçüldü. 8 ve 16 oyuncu ile 6, 12 ve 30 kartlık el bu turda canlı kurulmadı. Dört oyuncu ve yedi kartlık kapalı el kuruldu.

`pnpm format:check`, `pnpm lint` ve web `typecheck` son kodda temiz. `pnpm test`: 41 dosya, 234 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 114 (22), sunucu 44 (8). `pnpm build` geçti. Sunucu `dist/index.js` 258.33 kB. Parça boyutu uyarısı duruyor.

## Onaylı v0.3 arayüz bütünleştirmesi (11 Aralık 2026)

Bu tur onaylı v0.3 referans paketinin yerleşimini, gezinmesini, altı temasını ve yılbaşı süsünü üretim uygulamasına bağlar. Oyun kuralı, kart etkisi, tur yönetimi, sunucu süreleri, soket komutları, veritabanı, deste, katalog metni, bot, yeniden bağlama, rövanş, oda sahibi yetkisi ve dağıtım yapılandırması değiştirilmedi. Yeni bağımlılık yok. Otomatik commit yok.

Üretim kart yüzü, çift çerçeve, renk, ikon, özel kart çizimi ve `handLayout` adım hesabı duruyor. Referans HTML’deki düz kart ızgarası ele alınmadı. Yedi kartlık canlı elde masaüstü yelpaze −4° ile +4° arasındadır, kaydırma yazısı çıkmaz. 360 px genişlikte aynı el `data-hand-scroll="true"` ile kayar; kap 336 px, içerik 928 px. Kartların alt kenarı 785 px’de, görüntü yüksekliği 800 px’dedir.

Ekranlar: ana sayfa, oda oluşturma, katılma, tek oyunculu, lobi, masa, yorum değerlendirme, sonuç, kart kataloğu, nasıl oynanır, SSS, hakkında, iletişim, gizlilik, kullanım koşulları ve sürüm notları. Genel site gezinmesi masanın üstüne çizilmez. Ayarlar, tetik düğmesine bağlı sabit paneldir; 360×800 ölçüsünde sol 60, sağ 348, üst 100, alt 782 px ve sayfa genişliğini değiştirmez. Görünüm seçimi ana sayfa gövdesinde değildir.

Altı tema: Gece, Zümrüt, Sosyal kaos, Retro internet, Geç saat, Yılbaşı. Kayıtlı `casino` değeri Zümrüt’e yazılır. Yılbaşı süsü temadan ayrıdır ve `son-yorum:seasonal` anahtarında tutulur: kar, renkli ışık, süs. Işıklar kavisli kablo ve asılı ampuldür. Şapka, çekme destesi ve ana sayfadaki kart destesindedir. Ağaç ve Noel Baba yalnız 1280 px ve üzerinde, oyun masası dışında görünür. Süs katmanı işaretçi olayını almaz.

Yeniden kullanılan üretim parçaları: `PlayingCard`, `CardBack`, `CardFace`, `handLayout`, `GameToolbar`, `TargetPicker`, `RulesContent`, mevcut oda komutları ve yasal metinler. Değişen başlıca parçalar: `SiteLayout`, `HomePage`, form sayfaları, `LobbyPage`, `ResultsPage`, `CardsPage`, `FaqPage`, `PlayPage`, `PlayerRail`, `ActivityLog`, `Piles`, `RevealBoard`, tema ve mevsim katmanı, `index.css`, `index.html`.

Canlı masa `29U9ZK`, dört oyuncu, değerlendirme, elde yedi kart. Masaüstü 1440×900 ve mobil 360×800 ölçüldü. Belge yatay taşmadı. Tweet 672 px genişlikte ve ortadadır. Desteler: Çekme 267, Yorumlar 4, Son açık kart 10. Oyuncu şeridi tek satırdır; dört koltuk 360 px’de yatay kayar. Kazanan onayı, ana alanı kısa kaydırınca altta yapışır. Başsız Chrome’da ana sayfa 360, 390, 768, 1024, 1175, 1440 ve 1920 genişliklerinde `scrollWidth` görüntü genişliğine eşitti. Kartlar, SSS, tek oyunculu, oda oluşturma, katılma, kurallar, hakkında ve iletişim sayfalarında da yatay taşma ölçülmedi.

Çekimler `docs/theme-verification/ui-v03/` altındadır: `home-360-seasonal.png`, `home-1440-seasonal.png`, `home-768x1024.png`, `home-1175x750.png`, `home-1920x1080.png`, `cards-1440x900.png`, `solo-360x800.png`, `settings-360x800.png`, `play-1440x900-evaluation.png`, `play-360x800-evaluation.png`.

Bu turda canlı kurulmayanlar: 2, 8 ve 16 oyuncu, 1, 12, 20 ve 30 kartlık el, altı temanın masa üzerinde ayrı ayrı boyanması, kar tanesinin tek başına görsel kabulü, azaltılmış hareketin durağan süsü, lobi, rövanş, bireysel bitiş ve podyum. El adımının dar ve geniş kap kuralları birim testindedir. Ağaç ve Noel Baba dar ekranda ve masada yoktur. Koltuk kartındaki uzun durum satırı `…` ile kesilir; tam metin erişilebilir addadır.

Beş kapı geçti. `pnpm format:check` ve `pnpm lint` temiz. `pnpm typecheck` temiz. `pnpm test`: 41 dosya, 233 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 113 (22), sunucu 44 (8). PostgreSQL sunucu testleri geçti. `pnpm build`: `index-Dkezr5b6.js` 581.74 kB (gzip 175.05 kB), `index-Bxb73_ba.css` 39.49 kB (gzip 8.77 kB), `index.html` 1.78 kB (gzip 0.67 kB). Parça boyutu uyarısı duruyor. Sunucu `dist/index.js` 258.33 kB. `ui-reference` biçim ve lint dışında bırakıldı; onaylı prototip kaynak dosyasıdır.

## Arayüz yerleşimi (10 Aralık 2026)

Bu tur görünümü ve yerleşimi sabitler. Oyun kuralı, bot kararı, soket sözleşmesi, kalıcılık şeması, katalog ve kart yüzlerinin anlamsal renkleri değişmedi. Yeni bağımlılık yok. Otomatik commit veya push yok.

Kök nedenler:

- Kart açıklaması daha önce belge akışındaydı; o düzeltme duruyor. Bu turda kaydırma hareketi, 10 px eşiğini geçince tıklamayı ve uzun basışı bastırır. Uzun basış kartı oynatmaz. Açıklama `position: fixed` kalır, aynı anda tektir ve kart kutusunu değiştirmez.
- El adımı kabın genişliğinden gelir. Kart 144 px’dir. Sığıyorsa adım 156 px’dir ve kartlar örtüşmez. 768 px ve üzerindeki kapta adım 96 px’nin altına inmez; daha kalabalık el ancak o zaman daha çok örtüşür. 768 px altındaki kapta adım 128 px’de kalır ve el yatay kayar. Genel tabanı 128 yapmak, 1440 px’de 12 ve 20 kartı aynı adıma düşürdüğü için dar ve geniş kap ayrı tutuldu.
- Oynanamayan kartın saydamlığı alttaki yazıyı gösteriyordu. Kart opak kaldı. Seçilemeyen durum, halkanın üstüne binmeyen iç çerçeveyle belirtilir. Yükseltme yalnız dönüşümledir.
- Üç deste satırı `gap-8` ve `px-4` ile 360 px’de sayfayı yatay taşıyordu. Dar genişlikte aralık `gap-2` ve `px-2` oldu. Gönderilen yorum yuvası boşken etiketsiz durur; yorum gelince aynı 96 px sütunda görünür. Bu, sayfa taşmasını gizlemek için eklenen genel `overflow` kuralı değildir.
- Yönerge bandı dar ekranda iki satıra kısılır. El paneli içeriği kadar yüksektir. Kaydırılan elde “Kartları yana kaydır.” yazar.
- Ayarlar simgesi parlaklık ışınlarıydı. Yerine dişli çark geldi. Metinli küme sığmazsa düğmeler 44 px simge olur. Panel sabit konumdadır. Ses kapalıyken düzey kaydırıcısı kapalıdır.
- Olay listesi dar ekranda da açık ve `max-h-48` idi. Başlangıç kapalıdır. Son olay satırı görünür. “Geçmiş” tam listeyi açar. `lg` genişliğinde liste açık ve kendi içinde kayar. Liste yalnız oda sahibine çizilir.
- Ana sayfadaki görünüm listesi dikey ve oyun girişinden daha uzundu. Seçici, Tek oyunculu kartının altında yatay sarılan bir satır oldu. Ad, renk önizlemesi ve “Seçili” durumu durur.
- Casino adı ve `casino` kimliği Zümrüt ve `emerald` oldu. Yeşil ve altın palet aynıdır: `#0c211a`, `#17382b`, `#d9b56d`, `#f5edda`, `#a6b9a8`, `#3e5947`. Kayıtlı `casino` değeri okununca `emerald` yazılır. `index.html` içindeki boyama öncesi betik de aynı geçişi yapar. Diğer temaların adı ve paleti değişmedi.
- Tek oyunculu zorluk ve bot hızı, 44 px’lik bölünmüş seçenek oldu. Radyo düğmeleri görsel olarak gizlidir. Üç süre alanı tek sütunda, aynı genişliktedir. Aynı süre bileşeni lobidedir.
- Ses laboratuvarı `/dev/sounds` zaten üretim `playCue` yolunu kullanıyordu. İkinci bir sayfa veya sahte ses eklenmedi. Rota `import.meta.env.DEV` ile tembel yüklenir. Üretim paketinde “Ses laboratuvarı”, `/dev/sounds` ve `SoundLabPage` yoktur.
- Uçuş katmanı sabit konumda, işaretçi olayını almaz ve ölçülen kutulardan hesaplanır. Bu turda animasyon kodu değiştirilmedi. Tema değişimi ve yeniden bağlama ayrı olay kimliği üretmediği için geçmiş hareketi yeniden oynatmaz. Bu davranış mevcut `motion`, `dealWitness` ve ses politikası testlerindedir; yeni bir tekrar testi eklenmedi.

Tarayıcıda bu turda çalıştırılanlar, `http://localhost:5173`, başsız Chrome:

- Ana sayfa 1440×900 ve 360×800, beş tema. Seçili etiketler Gece, Zümrüt, Sosyal kaos, Retro internet ve Geç saat oldu. Sayfa yatay taşmadı. Kompakt seçici oyun girişlerinin altında kaldı.
- `localStorage` değeri `casino` iken sayfa yenilendi. Boyamadan sonra `data-theme` ve kayıt `emerald` oldu. Seçili yazı “Zümrüt Seçili” idi.
- Düzenleyicideki sekmede Zümrüt düğmesi basılı duruma geçti.
- Tek oyunculu ayar 1440×900, Zümrüt. Altı radyo `sr-only`. Gruplar Zorluk, Bot hızı ve Süreler.
- Oda `48AVYV`, Ada ve iki bot, tur 1, elde 6 kart. Masaüstü araçları “Ayarlar”, “Kurallar”, “Ayrıl” yazdı. Olay listesi sağda açıktı. Altı kart örtüşmedi. “Kartları yana kaydır.” çıkmadı. Sayfa yatay taşmadı.
- Aynı oda 360×1280. Araç kipi `icons`. Dişli, kurallar ve ayrıl simgeleri göründü. Olaylar `aria-expanded="false"` ve son satır “Sıra Canan oyuncusunda.” idi. Elde kaydırma yazısı vardı. Üç deste kutusu ölçüldü. Sayfa yatay taşmadı.

Güncel çekimler `docs/theme-verification/` içindedir: `home-desktop-*`, `home-mobile-*`, `solo-desktop-emerald.png`, `play-desktop-emerald.png`, `play-mobile-emerald.png`. Eski `play-desktop-retro-settings.png` hâlâ Casino yazar; o kare bu turda yenilenmedi.

Bu turda tarayıcıda kurulmayanlar: 390, 768, 1024, 1175 ve 1920 ölçüleri, normal oyuncunun olay listesini görmemesi, 2, 8 ve 16 oyuncu, 1, 5, 7, 8, 12, 20 ve 30 kartlık el, açıklamanın yeni düzende üzerine gelme ve uzun basış, maç sırasında tema değişimi, ses kaydının yenilemeden geri gelmesi, saldırı, yorum gönderme ve açılma, kazanan seçimi, Son Yorum, rövanş, yeniden bağlama. Bunlar geçildi sayılmadı. 9 Aralık araç ve el ölçümleri ile görünüm turundaki Retro açıklama ölçümü daha eski kodadır.

Beş kapı bu turda yeniden geçti. Biçim, lint ve tür denetimi temiz. Testler 38 dosya, 227 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 107 (19), sunucu 44 (8). PostgreSQL sunucu testleri geçti. Derleme `index-AS7ogzzb.js` 563.37 kB (gzip 169.37 kB) ve `index-2Jv0RpUE.css` 33.96 kB (gzip 7.66 kB). `index.html` 0.91 kB (gzip 0.47 kB). Parça uyarısı duruyor. Sunucu `dist/index.js` 258.33 kB.

Değişen ve eklenen yerler: `apps/web/src/theme`, `index.html`, `index.css`, `HomePage`, `SoloPage`, `PlayPage`, `TimerFields`, `ActivityLog`, `GameToolbar`, `Piles`, `PlayerRail`, `PlayingCard`, `CardBack`, `handLayout`, `cardPress`, ilgili testler ve bilgi sayfalarındaki belirteç sınıfları. `docs/theme-verification` ekran görüntülerini tutar.

## Çoklu görünüm (10 Aralık 2026)

Mor tek renk yönü kalktı. Kökte `data-theme` ve CSS değişkenleri var. Aynı bileşenler beş temayı kullanır. Varsayılan Gece’dir. Güncel seçenekler: Gece (`midnight`), Zümrüt (`emerald`), Sosyal kaos (`social`), Retro internet (`retro`), Geç saat (`after-hours`). Retro açık düzendir; diğerleri koyu. Kayıtlı `casino` değeri `emerald` olur. Ad değişikliği ve yerleşim turunun kapı sonucu yukarıdadır.

Onaylı palet durur. İki okunabilirlik türevi vardır. Retro’nun onaylı soluk rengi `#736c61`, zemin `#e9e5d9` üzerinde 4,12:1 kaldığı için metin soluğu `#6a645a` oldu (zemin 4,65:1, yüzey 5,47:1). Onaylı kenarlar yaklaşık 1,5:1 olduğu için kenar belirteci, onaylı çizginin %62’si ile metnin %38’inin karışımıdır; kontrol kenarı yaklaşık 3:1 olur. Vurgu üstündeki yazı, temanın zemin rengidir. Retro’da bu çift 4,67:1’dir.

Yorum, saldırı, savunma ve araç yüzleri aynı yeşil, kırmızı, mavi ve mor doldurmayı kullanır. Kart yazısı temadan bağımsız `#f5f3fa` kaldı. Kart arkası markalı mor çizimini korur. Saldırı halkası `#a33e49`, savunma halkası `#346b99` durur. Oyun yerleşimi ve tıklama davranışı değişmedi.

Görünüm seçici ana sayfada ve masa Ayarlar panelindedir. Etiketi “Görünüm”dür. Beş önizleme ve “Seçili” durumu vardır. Değişiklik anında uygulanır. Kayıt `localStorage` anahtarı `son-yorum:theme` içindedir; sayfa boyanmadan `index.html` içindeki betik bunu okur. Hareket, ses ve rövanş kaydına yazılmaz. Soket, oda sahibi onayı ve rövanş sıfırlaması yoktur. `data-season` ayrı bir süs katmanıdır ve tema belirteçlerini değiştirmez. Yılbaşı süsü bu turda yok.

Ekran görüntüleri `docs/theme-verification/` altındadır. Ana sayfa, tek oyunculu ayar ve masa için masaüstü 1440×900 ve mobil çekimler beş temadadır: `home-desktop-*`, `home-mobile-*`, `solo-desktop-*`, `solo-mobile-*`, `play-desktop-*`, `play-mobile-*`. Mobil masa 360×1280 ölçüsündedir; dar genişlikte yığılan masa sığsın diye. Ek çekimler: `play-desktop-retro-settings.png`, `play-desktop-retro-rules.png`, `play-desktop-retro-tooltip.png`, `play-desktop-retro-refresh.png`, `feel-desktop-midnight-attack.png`, `feel-desktop-retro-defense.png`. Ölçüler `verification.json` içindedir.

Masaüstü oda `JH6492`, tur 1, elde 6 kart. Beş temada araç çubuğu, el alanı, oyuncu şeridi ve olay başlığının kutuları aynı kaldı. Oda kodu, tur ve kart sayısı değişmedi. Yenilemeden sonra Retro, aynı oda ve 6 kart geri geldi. Ayarlar panelinde ses kapalıyken düzey kaydırıcısı kapalıydı; Retro “Seçili” idi. “Olaylar” görünüyordu. Kurallar diyaloğu Retro’da açıldı. Kart açıklaması Retro’da “Yorum. Sıra sende değil.” yazdı; yazı rengi `#302c27`. Kart yüzü yazısı bütün temalarda `rgb(245, 243, 250)` kaldı. 360 genişlikte araçlar beş temada da simgeye indi. Canlı masada saldırı penceresi yoktu. Üretim koltuk halkası oyun hissi laboratuvarında ölçüldü: Linç `rgb(163, 62, 73)`, Linç Savar `rgb(52, 107, 153)`.

Sınırlar: yılbaşı çizimi yok. 360 genişlikte el hâlâ yatay kayar. Mobil kareler arasında bot oynamaya devam etti; donmuş yerleşim karşılaştırması masaüstü ölçümüdür. Oyun kuralı, bot kararı, soket sözleşmesi, kalıcılık şeması ve katalog değişmedi. Yeni bağımlılık yok.

Beş kapı geçti: biçim, lint, tür denetimi, test ve derleme. Testler 37 dosya, 225 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 105 (18), sunucu 44 (8). Derleme `index-DdteA-1b.js` 561.90 kB (gzip 168.70 kB) ve `index-pFOZz2aC.css` 33.13 kB (gzip 7.51 kB). Parça uyarısı duruyor. Sunucu `dist/index.js` 258.33 kB.

## Tek oyunculu mod (10 Aralık 2026)

Ana sayfadaki çok oyunculu girişler duruyor. Altlarına “Tek oyunculu / Botlara karşı oyna.” eklendi. Ayar ekranı takma ad, 1–15 bot (varsayılan 2), Kolay / Normal / Zor (varsayılan Normal), Hızlı / Normal / Yavaş (varsayılan Normal) ve mevcut süre alanlarını içerir. Başlatma düğmesi “Oyunu başlat”tır. Bot adları sabit bir Türkçe havuzdan, insanın adıyla çakışmadan seçilir. Koltukta kısa bir “Bot” çipi vardır.

Bot kararı `@son-yorum/bots` paketindedir. Motor, soket, arayüz, kalıcılık ve zamanlayıcıdan ayrıdır. Sunucu her bot komutunu insan komutuyla aynı `reduce` yolundan geçirir. Botun soketi yoktur. Oda tek oyunculudur; dışarıdan katılım `SOLO_PRIVATE` ile reddedilir. Bot oda sahibi olamaz. Çok oyunculu lobiye bot ekleme bu turda yoktur.

Bot yalnız şunları görür: kendi eli, açık oyuncu bilgisi, açık kart sayıları, güncel tweet, açık atık bilgisi, açık durumlar, saldırı zinciri, açılmış yorumlar, açık oyun geçmişi ve kendi yasal eylemleri. Başka el, kilitlenmemiş yorum, başkasının klavye taslağı, deste sırası ve gizli rastgele sonuç gözleme girmez. Zorluk bilgiyi veya deste dağıtımını değiştirmez. Yorum puanı Türkçe sadeleştirme, kelime kesişimi ve mevcut etiketlerdir. Bu bir espri anlayışı değildir. Dış yapay zeka servisi yoktur.

Kolay, yasal yorumlar arasından rastgele seçer, özel kartı seyrek dener, Son Yorum’u sık kaçırır ve savunmayı kararsız kullanır. Normal, tweete yakın yorumu öne alır; özel kartı el ve masa durumuna göre, saldırıyı daha az kartı olan rakibe karşı kullanır. Zor, saldırı riskini, açık el sayılarını, durum etkilerini, el değişimini, Retweet’in o anki kopyasını ve bitirme fırsatını puanlar. Son Yorum’u çağırır ve uygun ihbarı yapar. On yedi özel kartın hepsi mevcut motor kurallarıyla oynanır. Klavye metni katalogdaki bir yorumdan kırpılır; desteye kart eklenmez veya çıkarılmaz.

Hız bantları: Hızlı 250–500 ms, Normal 600–1200 ms, Yavaş 1200–2000 ms. Oda başına tek zamanlayıcı vardır. Eski bilet, biten maç, kapanan oda ve insanın kopması bekleyen bot eylemini düşürür. İnsan kopunca ilerleme durur; durum ve kalan süreler kalır. İnsan dönünce oyun sürer. Botlar kopuk insan sayılmaz.

İnsan her zaman oda sahibi ve jüridir. Kazananı, kendi yorumu dahil, kendisi seçer. Bot değerlendirmede komut üretmez. Jüri bir bota geçmez.

Tek oyunculuya özel bitiş: insan elini yasal olarak boşaltınca maç hemen biter. Daha önce biten botların dereceleri durur. İnsanın derecesi doğal bitiştir. Kalan botlar artan el sayısına göre sıralanır; eşit eller aynı dereceyi paylaşır ve bu dereceler `cards` olarak işaretlenir. Oynanmamış son kart varmış gibi yazılmaz. Bekleyen bot eylemi, süre, saldırı ve seçim kapanır. Maç bittikten sonra ceza veya çekiş uygulanmaz. Tek rakip kalınca mevcut otomatik bitiş durur. Çok oyunculu sıralama değişmedi.

Rövanş aynı takma adı, bot sayısını, zorluğu, hızı ve süreleri tutar. Eller, desteler, sıralama, yön, Retweet hafızası, durumlar, seçimler, saldırılar, Son Yorum olayları ve bot zamanlayıcısı sıfırlanır. Yorum destesi katalog kuralıyla yeniden örneklenir.

100 tohumlu simülasyon, her biri 25 maç olmak üzere 1, 2, 7 ve 15 botla, eylem sınırı 1500, hepsi bitti. Yasadışı komut, kart korunumu bozulması, kilitlenme veya düşen tohum yok. Jüri yalnız test sürücüsündedir; üretim jürisi otomatik değildir.

Tarayıcı, `http://localhost:5173`, oda `BZZFRA`. Ada, 1 bot, Normal, Hızlı. Bot Gökçe “Bot” çipi ile göründü. Ada bir yorum kilitledi. Gökçe yorumunu Başa sabitle ile kilitledi. İki “Bu yorum kazansın” çıktı. Ada kendi yorumunu seçti. Gökçe bir kart çekti. Tur 2 açıldı. Yenileme aynı eli, turu ve olayları geri getirdi. “Ayrıl” onay istedi; “Vazgeç” masayı kapamadı. 360 px genişlikte araçlar, tweet, desteler ve iki koltuk sığıyor. El yelpazesinin 360 px karesi bu turda ayrıca doğrulanmadı. Çok oyunculu oda `878B38` açıldı: 1/16, bot yok.

Tarayıcıda kurulmayanlar: saldırı yanıtı, Başa sabitle dışındaki özel kartlar, insanın eli bitirmesi, sonuç sıralaması, rövanş, ses, kalıcı ayrılma ve 360 px el yelpazesi. Kopma sırasında ilerlemenin durması sunucu testindedir.

Beş kapı geçti. Testler 36 dosya, 221 test. Motor 51 (7), içerik 7 (1), ortak 10 (2), bot 8 (1), web 101 (17), sunucu 44 (8). Derleme `index-tCXZmz73.js` 559.78 kB (gzip 168.00 kB) ve `index-BgTVqzdi.css` 32.77 kB (gzip 7.30 kB). Parça uyarısı duruyor. Sunucu `dist/index.js` 258.33 kB. Katalog ve çok oyunculu bitiş kuralı değişmedi.

Değişen ve eklenen yerler: `packages/bots`, `packages/engine` tek oyunculu bitiş, `packages/shared` sözleşmesi, `apps/server` oda ve zamanlayıcı, `apps/web` ana sayfa, `/solo`, masa çipi ve ayrılma onayı, `pnpm-lock.yaml`.

## Oyun hissi laboratuvarı (10 Aralık 2026)

Geliştirme sayfası `/dev/game-feel`. Üç oyunculu yerel masa, üretim bileşenlerini kullanır: `DealLayer`, `DrawFlightOverlay`, `RevealBoard`, `PlayerRail`, `TweetPost`, `Piles`, `PlayingCard`, `planTableVisuals`, `planDeal`, `reportVisual`, `soundsToPlay` ve `playCue`. Ses laboratuvarındaki `useSoundBench` burada da durur. Rota `import.meta.env.DEV` içinde tembel yüklenir ve `GameProvider` dışındadır. Site menüsünde bağlantı yoktur.

Önizlemeler: Açılış dağıtımı, Tek kart çekme, Çoklu kart çekme, Yorum gönderme, Yorumların açılması, Özel kart, Linç, Viral oldu, Saldırı yığılması, Linç Savar, Saldırı cezası, Kart değişimi, Kart aktarımı, Tweet değişimi, Yön değişimi, Son Yorum, Son Yorum ihbarı, Tur kazananı, Oyuncu bitişi, Oyun sonu. Planlayıcının ayrıca ürettiği Mavi tik ve Başa sabitle atışı da listelenir. Her satırda Hareket, Ses ve İkisi vardır. Yorum gönderme, tweet değişimi ve oyuncu bitişinde üretim sesi yoktur; Ses kapalıdır.

Kontroller: sıfırlama, animasyon, ses, azaltılmış hareket, el boyu, masa genişliği, ana ses düzeyi, tümünü durdur, hızlı olay, üst üste olay ve AudioContext durumu. Düzey kaydı oyunun saklanan tercihini yazmaz.

Tarayıcıda `http://localhost:5173/dev/game-feel` açıldı. Üç koltuk ve altı kart vardı. Açılış 18 dağıtma kartı kurdu. Jestten sonra AudioContext “Çalışıyor” oldu. `:3001` isteği yoktu. Tek çekiş uçuşu dönüştü. Yorum hareketi, açılma (Ada, Bora, Cem), Linç (“Linç +2. Zincir +2.”, Cem nabzı ve Hedef), yön (“Yön ters.”), oyun sonu (“Oyun bitti.”) ve üst üste olay çalıştı. Azaltılmış harekette `data-motion` kapandı ve dağıtma kartı kurulmadı. Yalnız ses, uçuş kurmadan bildirimi güncelledi. Durdurma “Çalan sesler durduruldu.” yazdı. Sıfırlama “Önizleme sıfırlandı.” yazdı. Düzey 0.4 oldu; kayıtlı tercih 1.0 kaldı. 12 kart ve 360 px masa kabında adım 96 px oldu. 360 px görünür alanda oyuncu şeridi satır, elde 6 kart, adım 96 px oldu. Sayfa taşması 4 px kaldı.

Birim testi bütün senaryoların üretim olayını ve her görsel türü doğrular. Tarayıcıda tek tek basılmayanlar: çoklu çekme, özel kart, Viral oldu, yığılma, Linç Savar, ceza, değişim, aktarım, tweet, Son Yorum, ihbar, tur kazananı, oyuncu bitişi, Mavi tik, Başa sabitle, hızlı olay, hızlı tekrar, üst üste çal ve sessize alma. Masa genişliği kabı daraltır; şeridin satır ya da sütun olması tarayıcı genişliğine bağlıdır. Bu sayfa çok oyunculu olayı, yeniden bağlamayı ve otoriter kuralı kanıtlamaz.

Üretim paketinde `/dev/game-feel`, `/dev/sounds`, “Oyun hissi laboratuvarı” ve “Ses laboratuvarı” yok. Beş kapı geçti. Testler 33 dosya, 205 test. Web 101 (17 dosya). Derleme `index-C2lAlc1I.js` 554.78 kB (gzip 166.77 kB) ve `index-CoSTD6ht.css` 32.67 kB (gzip 7.29 kB). Parça uyarısı duruyor. Sunucu `dist/index.js` 219.87 kB. Oyun kuralı, sözleşme, katalog ve kalıcılık değişmedi.

## Oyun araç çubuğu (9 Aralık 2026)

Üst şerit `flex-wrap` idi. Animasyon, ses, ses düzeyi, Kurallar ve Ayrıl aynı satırda durmuyordu. 360×800 ölçüsünde kontroller iki sağa yaslı satıra bölündü ve şerit 140 px oldu. 1024×768 oda sahibi düzeninde orta sütun 480 px’e indi; Ayrıl tek başına ikinci satıra düştü, şerit yine 140 px oldu. 768×1024 ölçüsünde beş kontrol geniş bir şerit kaplıyordu.

Animasyon, ses ve düzey artık tek Ayarlar düğmesinin sabit panelindedir. Panel belge akışının dışındadır; açılınca şerit yüksekliği değişmez. Kayıt aynı `rememberPrefs` yolunu kullanır. Ses kapalıyken düzey kaydırıcısı kullanılamaz. Değişiklik anında yazılır. Araçlar, şeridin kendi genişliği metinli kümeyle birlikte oda özetine yetmezse 44 px’lik simgeye iner. Bu genişlik yan sütunları da hesaba katar. Ayrıl yine onay sormadan `room:leave` gönderir.

Canlı oda `BRR4B3`. Oda sahibi Bora, normal oyuncu diğer sekme. Şerit yüksekliği 360 ve 390’da 64 px, diğer ölçülerde 44 px oldu. Düğmeler tek satırda kaldı. Sayfa genişliği görünür alanı aşmadı. 768’de `scrollWidth` 753, görünür genişlik 768’di.

| Ölçü | Oda sahibi | Normal oyuncu |
|---|---|---|
| 360×800 | Simge, 64 px | Simge, 64 px, olay listesi yok |
| 390×844 | Simge, 64 px | Simge, 64 px, olay listesi yok |
| 768×1024 | Metin, 44 px | Metin, 44 px, olay listesi yok |
| 1024×768 | Simge, 44 px, orta sütun 480 px | Metin, 44 px, orta sütun 768 px |
| 1175×750 | Metin, 44 px, şerit 584 px | Metin, 44 px, orta sütun 919 px |
| 1440×900 | Metin, 44 px | Metin, 44 px |
| 1920×1080 | Metin, 44 px | Metin, 44 px |

Ayarlar paneli `position: fixed` ve `body` altında. 360’ta şerit 64 px kaldı. Escape odağı Ayarlar’a geri verdi. Dışarı tıklamak paneli kapattı. Tab uçlarda döndü. Ses kapanınca kaydırıcı kapandı; açılınca yerel ve oturum kaydı `on` oldu. Düzey 0.3 yazıldı ve 1’e geri alındı. Animasyon anahtarı da eski kayda döndü. Kurallar diyaloğu açılıp kapandı. Ayrıl tıklanmadı.

360’ta açık panel ilk açık kartın üstünü örttü. Kazanan düğmesi panelin altında görünür kaldı. El paneli örtülmedi. Saldırı penceresi bu turda yoktu; masa değerlendirmedeydi.

Beş kapı geçti. Testler 32 dosya, 201 test. Web 97 (16 dosya). Derleme `index-vroZfruT.js` 554.78 kB (gzip 166.76 kB) ve `index-BRU3G_WT.css` 32.60 kB (gzip 7.28 kB). Parça uyarısı duruyor. Oyun kuralı değişmedi.

## El düzeni (9 Aralık 2026)

Üç ayrı neden vardı. Yedi ve daha kalabalık eller, sığsalar bile adım 72 px ile sıkıştırılıyordu; kartlar ortaya yığılıyor, alttaki yazı görünüyordu. Oynanamayan kartın tamamı %70 saydamdı. Masaüstü el satırı `46vh` ile ayrıldığı için panel yüksekliği karttan bağımsız büyüyor, çekme ve atık destesi orta sütunda kesiliyordu.

Adım artık kabın genişliğinden gelir. Kartlar sığıyorsa aralarında 12 px boşluk kalır ve satır daha da açılmaz. Sığmayan el, adımı 96 px’e kadar indirir; daha sıkışık el yatay kayar. Kart genişliği 144 px’dir. Oynanamayan kart opak kalır, imleci değişir ve açıklaması açılır; yasadışı oyun yine reddedilir. Üzerine gelmek dönüşümle kartı öne alır, komşuların yerini değiştirmez. El satırı içeriği kadar yüksektir. Açıklama hâlâ sabit katmandadır ve panel boyunu değiştirmez.

Canlı masa `BRR4B3`, elde 6 kart. 1176 px genişlikte adım 156 px, panel 255 px, çekme destesi görünür, dikey kaydırma yoktu. Aynı ölçüler 1440×900 ve 1920×1080 için de geçti; 1920’de grup 936 px kaldı, satır iki yana gerilmedi. 768×1024 adımı 115 px oldu ve yatay kaydırma gerekmedi. 360×800 ve 390×844 adımı 96 px oldu, el yatay kaydı, sayfa yatay taşmadı. Bora’da oynanamayan Takipten çık kartının opaklığı 1’di, tıklama kartı oynatmadı, açıklama açıldı, olay listesi yoktu. Animasyon kapanınca opaklık ve panel yüksekliği değişmedi. Açıklama açıkken panel 255 px kaldı.

1024×768 oda sahibi düzeninde çekme destesinin alt kenarı orta sütunu yaklaşık 19 px aştı; sütun 87 px kaydı. Aynı ölçüde normal oyuncunun destesi tam görünüyordu. 1175×750 oda sahibinde deste tam, orta sütun 35 px kaydı.

Tarayıcıda kurulmayanlar: 1, 5, 7, 8, 12, 20 ve 30 kart, saldırı penceresi ve değerlendirme. Bu el boyutları birim testindedir. Pencere küçük olduğu için ekran görüntüsü alınamadı.

Beş kapı geçti. Testler 30 dosya, 191 test. Web 87 (14 dosya). Derleme `index-DTl4wmnt.js` 548.68 kB (gzip 165.00 kB) ve `index-DyHzEq7X.css` 31.31 kB (gzip 7.03 kB). Parça uyarısı duruyor. Oyun kuralı değişmedi.

## Kart açıklaması (9 Aralık 2026)

Kartın üzerine gelince çıkan açıklama, el panelinin içinde normal akışta duran bir paragraftı. Metin belirince panelin yüksekliği, masa ızgarası ve kartların yeri değişiyor; panel dikey kaydırma çubuğu açabiliyordu.

Açıklama artık kartın dışında, `position: fixed` bir katmanda. Yeri kartın kutusundan hesaplanır, belge akışına girmez ve işaretçi olayını almaz. Sığdığı yerde kartın üstünde durur; taşarsa alta iner ve görünür alanın kenarında kalır. Aynı anda tek açıklama vardır. Kartlar arasında 48 ms’lik geçiş, boş bir ara kare bırakmaz. Metin hâlâ mevcut etki, kategori, Retweet ve oynanamama cümlesidir. Uzun basış kartı oynatmaz.

El ve masa kutuları açıklama açıkken değişmedi. Masaüstü ölçüm 1176×724, el paneli 333 px; 360×740 ölçümde panel 277 px. Kısa yorum, uzun Hesap çalındı metni, ilk ve son kart, klavye odağı, animasyon kapalı ve dokunmatik uzun basış bu yükseklikleri değiştirmedi. Dikey taşma 0 kaldı. Sayfa genişliği 360 px’de yatay taşmadı. Canlı elde 7 kart vardı. 1, 12, 20 ve 30 kartın yerleşim hesabı birim testindedir; bu sayılar tarayıcıda kurulmadı. Pencere küçük olduğu için ekran görüntüsü alınamadı; ölçüler canlı DOM’dan okundu.

Değişen dosyalar: `PlayPage.tsx`, `PlayingCard.tsx`, `index.css`, `cardTooltip.ts`, `cardTooltip.test.ts`, `CardHelpTip.tsx`. Oyun kuralı ve sunucu sözleşmesi değişmedi.

Aynı turda beş kapı geçti. Testler 30 dosya ve 185 testtir; web 81 (14 dosya). Yeni yerleşim testleri `cardTooltip.test.ts` içindedir. Derleme `index-BbwDC3SR.js` 548.79 kB (gzip 165.05 kB) ve `index-B4foms21.css` 31.61 kB (gzip 7.12 kB) üretti. Parça uyarısı duruyor.

## Oyun hissi (9 Aralık 2026)

Sunum katmanı genişletildi. Motor kuralları, kart etkileri, katalog, deste örneklemesi, soket sözleşmesi, projeksiyon ve kalıcılık şeması değişmedi. Katalog 156 tweet ve 427 yorumdur. 17 özel kart türü ve 60 kopya duruyor. Her maç 240 benzersiz yorum ve 60 özel kart kullanır. Açılış eli 5 yorum ve 1 özel karttır.

Animasyonlar onaylı state değişiminden türer. Aynı olay kimliği ikinci kez oynatılmaz. Yenileme ve ilk snapshot geçmiş hareketi tekrarlamaz. Dağıtma, lobi veya bitişten oyuna geçişi gören istemcide bir kez oynar. Rövanş uçuş kuyruğunu, nabızları ve görülen olay kümesini temizler. `prefers-reduced-motion` ve Animasyon anahtarı hareketi kapatınca etiketler, saldırı bandı ve açık kart yüzleri kalır. Komutlar animasyonu beklemez.

Eklenen sunum:

- Açılış dağıtımı çekme destesinden koltuklara gider. Üç ve dört kişide altı kartın hepsi kısa aralıklarla uçar. Daha kalabalık odada oyuncu başına tek kapalı kart ve “6” sayısı vardır. Süre 600–1200 ms aralığına sıkıştırılır.
- Çekme, ceza çekişi, yorum, özel kart, yenileme kartı, atık ve çoklu çekiş mevcut uçuşu kullanır. Çoklu çekişte en fazla üç temsilci kart ve toplam sayı vardır. Süre 420 ms’dir.
- Değerlendirmede yorumlar markalı arka yüzden kısa aralıklarla döner. Kazanan düğmeleri çevirme kutusunun dışındadır. Yeniden bağlanan istemci açık yüzü animasyonsuz görür.
- Linç hedefe kısa vurgu ve “+2” yazar. Viral oldu “+4” yazar. Zincir toplamı tek bantta durur. Linç Savar bandı kaldırır. Mavi tik, Engelle ve Gölge ban mevcut durum çiplerini kısa nabızla işaretler.
- DM kutusu, Takipten çık, Hesap çalındı ve Edit kapalı kart hareketidir. Flood, Klavye delikanlısı ve Başa sabitle kendi kartının kapalı uçuşunu kullanır. Retweet etiketi açık hafızadaki etki adını yazar.
- Gündem değişti eski tweeti çıkarıp yenisini sokar. Sıradan tweet geçişi daha kısadır ve sırayı bekletmez. U dönüşü mevcut yön yazısını oynatır; masa dönmez.
- El tam bir karta inince mevcut Son Yorum düğmesi bir kez vurgulanır. Çağrı süresi, sunucunun yayımladığı en yakın süre açık bir Son Yorum bekleyişiyse düğmede görünür. Başarılı ihbar kapalı kart ve “2 kart” sayısıyla ayrılır.
- Tur kazananı ve bitiren oyuncu kısa vurgu alır. Sonuç ekranı kısa bir girişle açılır. Konfeti yoktur.
- El genişliği ve kart sayısına göre yelpaze adımı, açısı ve kaydırması değişir. Kart genişliği 144 px’de kalır. Altı ve daha az kart sıkıştırılmaz; dar ekranda elin içi yatay kayar. Seçilen kart yükselir. Uzun basış kartı oynatmaz.
- Ses isteğe bağlıdır ve varsayılan kapalıdır. On bir kısa sentez işareti vardır. Ses düzeyi 0–1 aralığında, adım 0.1, yerel olarak saklanır. Aynı adımda en fazla iki farklı işaret çalar. İşaret, kullanıcı hareketinden önce çalmaz.

Yerleşim: masa kabuğu yatay taşmayı keser ve güvenli alan boşluğunu kullanır. Masaüstünde el paneli en fazla %46 görünür yüksekliktir. Değerlendirmede el satırı 15 rem’e iner ve açık yorumlar tweetin üstünde durur. Kazanan düğmeleri `z-10` taşır. Diyalog `dvh` ve güvenli alanla sınırlıdır. Oyuncu şeridi dar ekranda yatay kayar. Olay listesi yalnız oda sahibindedir.

Erişilebilirlik: hareket kapanınca statik gölge, bant ve toast kalır. Anlam yalnız renge, harekete veya sese bağlı değildir. Odak halkası durur. Uçuş katmanları işaretçi olayını almaz. Canlı bölgeler mevcut durum ve uyarılarla sınırlıdır.

Değişen dosyalar:

- `apps/web/src/pages/PlayPage.tsx`, `ResultsPage.tsx`, `App.tsx`, `index.css`
- `apps/web/src/game/table/motion.ts`, `dealWitness.ts`, `DealLayer.tsx`, `RevealBoard.tsx`
- `audioPolicy.ts`, `prefs.ts`, `handLayout.ts`, `sound.ts`
- `drawFlight.ts`, `playFlight.ts`, `DrawFlightOverlay.tsx`
- `PlayerRail.tsx`, `Piles.tsx`, `PlayingCard.tsx`, `TweetPost.tsx`
- Bu dosyaların testleri: `motion`, `dealWitness`, `audioPolicy`, `prefs`, `handLayout`, `drawFlight`, `playFlight`

9 Aralık 2026 doğrulaması, PostgreSQL ayaktayken (`son-yorum-postgres-1`, `127.0.0.1:5432`):

| Komut | Sonuç |
|---|---|
| `pnpm format:check` | Geçti. |
| `pnpm lint` | Geçti. |
| `pnpm typecheck` | Geçti. engine, content, shared, server, web. |
| `pnpm test` | Geçti. 29 dosya, 179 test. Engine 46 (6 dosya), server 41 (7), web 75 (13), shared 10 (2), content 7 (1). |
| `pnpm build` | Geçti. |

Paket boyutları, katalog doğrulamasındaki derlemeye göre:

| Parça | Önce | Sonra |
|---|---|---|
| Web JS | `index-CJQMIl4C.js` 526.41 kB, gzip 158.21 kB | `index-DsOtz0JF.js` 546.64 kB, gzip 164.36 kB |
| Web CSS | `index-CaQZUkN9.css` 27.93 kB, gzip 6.24 kB | `index-D-l2JSfA.css` 31.28 kB, gzip 7.02 kB |
| Sunucu | `dist/index.js` 219.58 kB | `dist/index.js` 219.87 kB |

500 kB parça uyarısı duruyor. `chunkSizeWarningLimit` yükseltilmedi. JS artışı yaklaşık 20.2 kB, gzip 6.2 kB. CSS artışı yaklaşık 3.4 kB, gzip 0.8 kB.

Tarayıcı dumanı, `http://localhost:5173`, oda `BRR4B3`, üç sekme (Ada sahip, Bora, Cem):

- Üç oyuncu onaylandı ve oyun `Sıra` fazında açıldı. Herkes kendi 5 yorumunu ve 1 özel kartını yüzü açık gördü. Diğer eller “6 kart” olarak kapalıydı.
- Olay listesi yalnız Ada’daydı. Bora ve Cem’in ağacında “Olaylar” yoktu.
- Ses kapalı, ses düzeyi 0.5 ve Animasyon açık geldi. Animasyon kapanınca `data-motion` `off` oldu; kartlar ve Çek durdu.
- Ada sayfayı yenileyince dağıtma yazısı geri gelmedi. Eli ve sıra duruyordu.
- Ada, Bora ve Cem birer yorum oynadı. Bora, Ada’nın yorum metnini görmedi. Değerlendirmede üç sahip adı ve üç “Bu yorum kazansın” düğmesi çıktı. İki düğme el ile çakışmadan görünürdü. Üçüncüsü orta sütunun kaydırmasıyla tam olarak sütunun içine geldi. Seçim değerlendirmeyi kapattı ve kaybeden Ada’ya yeni bir özel kart geldi.
- 360×740 ölçümünde sayfa genişliği 360 px idi. Elin içi 336 px görünür alanda 917 px içerik kaydırdı. Kart yazısı okunuyordu. Tweet, oyuncular, Çek ve olay listesi kaydırılarak erişildi.

Doğrulanmayan tarayıcı senaryoları: dağıtma uçuşunun kendisi, saldırı zinciri ve Linç Savar, kart takası, Son Yorum çağrısı ve ihbarı, rövanş, sesin duyulması, animasyonların kapalıyken bir turun oynanması, 390 / 768 / 1024 / 1440 px, 8 ve 16 oyuncu, 20 ve 30 kartlık el. Bunlar birim testlerde hesaplandı; tarayıcıda geçildi sayılmadı.

Sınırlar: `noteTargetId` açık projeksiyonda her zaman boştur. Topluluk notunun dönüşü koltuk hedefi olmadan, kapalı bir hareket ve yazıyla gösterilir. Son Yorum geri sayımı ayrı bir saat değildir; açık bekleyiş varken sunucunun yayımladığı en yakın süre yazılır. Ceza çekişi, saldırı kaybolup önceki hedefin eli büyüyünce “Saldırı cezası” olarak etiketlenir. Başka çoklu çekişler neden uydurmadan “N kart çekildi” der.

Elle deneme listesi `PLAYTEST_CHECKLIST.md` içindeki “Oyun hissi” bölümündedir.

## Ek tweet (9 Aralık 2026)

`tweet_156` eklendi. Etiket `absurd`. Metin olduğu gibi duruyor. Katalog 156 tweet ve 427 yorumdur. Özel kartlar ve oyun kuralları değişmedi. Tweet etiketlerinden `absurd` 26 oldu.

## Katalog genişlemesi (9 Aralık 2026)

Tweet ve yorum katalogları verilen dosyalarla değiştirildi. Metinler, kimlikler, yazım, noktalama ve etiketler olduğu gibi duruyor. Özel kart kataloğu ve kopya ağırlıkları değişmedi. Etiketler dağıtım veya eşleşme için kullanılmaz.

Katalog: 155 tweet (`tweet_001`–`tweet_155`), 427 yorum (`comment_001`–`comment_427`) ve 17 özel kart türünden 60 kopya. Kimlikler ve metinler katalog genelinde tektir. Şema `{id, type, text, tags}` şeklindedir. Her tweet ve yorumda tek etiket vardır: `absurd`, `economy`, `family`, `relationship`, `slang`, `work`.

Tweet etiketleri: absurd 25, economy 15, family 15, relationship 15, slang 70, work 15. Yorum etiketleri: absurd 40, economy 20, family 20, relationship 30, slang 297, work 20.

Her yeni maç ve rövanş, enjekte edilen RNG ile 427 yorumdan 240 benzersiz yorum seçer, bunları 60 özel kartla birleştirir. Oynanabilir deste 300 karttır: yüzde 80 yorum, yüzde 20 özel kart. 155 tweetin tamamı tweet destesine girer. Açılış eli 5 yorum ve 1 özel karttır. Katalog 240 veya daha az yorum içeriyorsa örnekleme yapılmaz; test fikstürleri bu yolu kullanır. Kayıtlı maç yeniden kurulmaz. Snapshot, dağıtılmış kart örneklerini tutar ve devam etme katalogdan deste üretmez.

Biçim denetimi JSON satır sonlarını düzeltti. Ayrıştırılmış kimlik, etiket ve metinler biçimden önce ve sonra aynıdır.

9 Aralık 2026 katalog doğrulaması, PostgreSQL ayaktayken (`son-yorum-postgres-1`, sağlıklı, `127.0.0.1:5432`):

| Komut | Sonuç |
|---|---|
| `pnpm format:check` | Geçti. |
| `pnpm lint` | Geçti. |
| `pnpm typecheck` | Geçti. engine, shared, content, server, web. |
| `pnpm test` | Geçti. 24 dosya, 142 test. Engine 46 (6 dosya), server 41 (7), web 38 (8), shared 10 (2), content 7 (1). |
| `pnpm build` | Geçti. Web JS `index-CJQMIl4C.js` 526.41 kB (gzip 158.21 kB). CSS `index-CaQZUkN9.css` 27.93 kB (gzip 6.24 kB). Sunucu `dist/index.js` 219.58 kB. |

Web derlemesi 500 kB üstü bir parça uyarısı verdi; çıkış kodu 0’dır. Uyarı, katalog metinlerinin istemci paketine girmesinden gelir. Parça bölünmedi.

## İçerik revizyonu (9 Aralık 2026)

Tweet ve yorum metinleri elle yenilendi. Metinler, kimlikler ve etiketler olduğu gibi duruyor; oyun, arayüz, özel kartlar ve animasyonlar değişmedi. Deste hâlâ rastgele karılır. Etiketler dağıtım veya tweet-yorum eşleşmesi için kullanılmaz.

Katalog: 100 tweet (`tweet_001`–`tweet_100`), 240 yorum (`comment_001`–`comment_240`) ve 17 özel kart türünden 60 kopya. Oynanabilir deste 300 karttır. Kimlikler katalog genelinde tektir ve sıradadır. Tweet ve yorum metinleri birbirinden ayrıdır. Şema `{id, type, text, tags}` şeklindedir. Her tweet ve yorumda tek etiket vardır: `absurd`, `economy`, `family`, `relationship`, `slang`, `work`.

Tweet etiketleri: absurd 25, economy 15, family 15, relationship 15, slang 15, work 15. Yorum etiketleri: absurd 40, economy 20, family 20, relationship 30, slang 110, work 20.

Biçim denetimi JSON satır sonlarını düzeltti. Ayrıştırılmış kimlik, etiket ve metinler biçimden önce ve sonra aynıdır.

9 Aralık 2026 içerik doğrulaması, PostgreSQL ayaktayken (`son-yorum-postgres-1`, sağlıklı, `127.0.0.1:5432`):

| Komut | Sonuç |
|---|---|
| `pnpm format:check` | Geçti. |
| `pnpm lint` | Geçti. |
| `pnpm typecheck` | Geçti. engine, shared, content, server, web. |
| `pnpm test` | Geçti. 23 dosya, 136 test. Engine 41 (5 dosya), server 41 (7), web 38 (8), shared 10 (2), content 6 (1). |
| `pnpm build` | Geçti. Web JS `index-C3cDtEsg.js` 502.08 kB (gzip 152.93 kB). CSS `index-CaQZUkN9.css` 27.93 kB (gzip 6.24 kB). Sunucu `dist/index.js` 187.62 kB. |

Web derlemesi 500 kB üstü bir parça uyarısı verdi; çıkış kodu 0’dır. Uyarı, yenilenen metinlerin istemci paketine girmesinden gelir. Katalog playtest için hazırdır.

## Denge ve kullanılabilirlik (9 Aralık 2026)

Sıra motoru duruyor. Bu turda katalog 60 özel karta indi. Oynanabilir deste 300 karttır: 240 yorum ve 60 özel kart. Açılış eli 5 yorum ve 1 özel karttır. Kart etkileri değişmedi.

Hedef listesi motorun `legalTargetIds` alanından gelir. Korunan, çevrimdışı, eli boş, yorumu kilitli olmayan ve ikinci kez engellenen oyuncular düğme olarak çıkmaz. Bağlantı kurulunca eski bağlantı uyarısı silinir. Oda sahibi etkinlik listesi yenilemede kayıtlı olaylardan geri gelir ve 80 olaydan sonra da yeni olayı gösterir. Diğer oyuncular bu listeyi almaz. Klavye taslağı olaylara yazılmaz.

Kart yüzü aynıdır. Etki, kategori ve oynanamama nedeni kartın dışında durur: masaüstünde üzerine gelme ve klavye odağı, mobilde uzun basış. Uzun basış kartı oynatmaz. Kurallar ve kart sayfası üç kategoriyi anlatır. Linç ve Viral oldu hem hamle hem reaksiyondur. Retweet kopyaladığı kategoriyi alır.

9 Aralık 2026 doğrulaması, PostgreSQL ayaktayken (`son-yorum-postgres-1`, sağlıklı, `127.0.0.1:5432`):

| Komut | Sonuç |
|---|---|
| `pnpm format:check` | Geçti. |
| `pnpm lint` | Geçti. |
| `pnpm typecheck` | Geçti. engine, shared, content, server, web. |
| `pnpm test` | Geçti. 23 dosya, 135 test. Engine 41 (5 dosya), server 41 (7), web 38 (8), shared 10 (2), content 5 (1). |
| `pnpm build` | Geçti. Web JS `index-Do_B3el5.js` 498.35 kB (gzip 151.32 kB). CSS `index-CaQZUkN9.css` 27.93 kB (gzip 6.24 kB). Sunucu `dist/index.js` 182.40 kB. |

İki sekmeli masa doğrulandı: oda `XGG6JM`, onay, gizli yorum kilidi, sıra geçişi, kart yardım metni ve yenilemeden sonra oda sahibi olay listesi. Bora’nın yorum metni Ada’nın olay listesinde yoktu. Üçüncü tarayıcı sekmesi açılmadı. Kazanan düğmesi el panelinin altında kalabilir; orta sütun kaydırılır.

## Oynanabilir V1 (8 Aralık 2026)

Canlı oyun sıra motorudur. Fazlar `TURN`, `EVALUATION`, `PIN_BONUS` ve `FINISHED`. Faz reducer’ı, eski soket komutları ve o komutları anlatan motor testleri kaldırıldı. Yeni odalar `schemaVersion: 1` ile yazılır. Damgasız, şema 0 veya eski fazlı bir kayıt reddedilir; satır silinmez ve üzerine yazılmaz.

Katalog bu playtest için değişmedi: 100 tweet, 240 yorum, 66 özel kart. Ağırlık ayarı sonraki iterasyondadır.

8 Aralık 2026 doğrulaması, PostgreSQL ayaktayken (`son-yorum-postgres-1`, `127.0.0.1:5432`):

| Komut | Sonuç |
|---|---|
| `pnpm format:check` | Geçti. |
| `pnpm lint` | Geçti. |
| `pnpm typecheck` | Geçti. engine, shared, content, server, web. |
| `pnpm test` | Geçti. 20 dosya, 110 test. Engine 21 (3 dosya), server 40 (7), web 34 (7), shared 10 (2), content 5 (1). |
| `pnpm build` | Geçti. Web JS `index-s-gzFjtt.js` 494.53 kB (gzip 149.95 kB). CSS `index-CaQZUkN9.css` 27.93 kB (gzip 6.24 kB). Sunucu `dist/index.js` 180.23 kB. |

Faz 1 taban çizgisi 30 dosyada 254 testti. Düşüş, faz oyununu anlatan motor testlerinin V1 testleriyle değiştirilmesinden gelir. Assertion’lar gevşetilmedi ve test kapatılmadı.

Bilerek kaldırılan motor testleri: `specials`, `selection`, `lifecycle`, `special-turns`, `attack`, `ranking`, `resolution`, `setup`, `simulation`, `selection-specials`, `last-call`. Yerine `packages/engine/test/turn.test.ts` (14 test, 17 kartın belirleyici kapsaması) ve yeniden yazılan `snapshot.test.ts` geldi. `rng.test.ts` duruyor.

Sunucu testlerinde eski faz akışı sıra akışıyla değiştirildi: gizli yorum, açıklama, yorum örneğiyle kazanan seçimi, otomatik sonraki tweet, iki kişide duraklatma, süre ve yeniden başlatma. `game:chooseWinner` artık `commentInstanceId` ister.

Aşağıdaki 6 Aralık denetimi faz motorunun o tarihteki taban çizgisidir. Canlı kuralları anlatmaz.

## Yönetici özeti

Proje baştan kurulması gereken bir prototip değildir. Oynanabilir bir uçtan uca V1 omurgası vardır: React istemcisi, Socket.IO sunucusu, saf/deterministik oyun motoru, PostgreSQL snapshot ve event persistence, reconnect, oda sahibi onayı, 17 özel kart ve sonuç ekranı uygulanmıştır.

Onaylı kuralların büyük bölümü motor testleriyle kapsanır. Phase 0'da pas sonrası aktif kart, tüm oyuncular kopukken süre koruması, istemci seçim taslağı uzlaştırması ve seçime ayrılmış kartlarla DM/Takipten çık/Hesap çalındı etkileşimleri düzeltildi; bitmiş odada onaylı yeni oyuncuyla rövanş davranışı regresyon testine alındı. Phase 1 için hazırlanan fiziksel kart prototipi kullanıcı değerlendirmesinde fazla karmaşık bulundu ve görsel katman bütünüyle Phase 0 sonundaki minimalist sürüme geri alındı. Public release kapısı açık değildir: Playwright/E2E paketi yok, içerik ve yasal metin onayı bekliyor ve aşağıdaki release riskleri sürüyor.

Görsel katman yeniden sade, işlevsel masa deneyimi sunan eski tabandadır. Kart aile renkleri, 17 özel kart simgesi, markalı arka yüz, basit el yelpazesi, temel giriş/flip animasyonu ve isteğe bağlı sentezlenmiş ses korunmuştur. On yedi karta özgü fiziksel yüzey kompozisyonları, uyarlamalı el geometrisi, gerçek kart hareketleri, arka-ön yüz flip modeli, saldırı/savunma efektleri ve mobil sabit bağlamsal aksiyon alanı henüz uygulanmış değildir.

İlk denetimde `AGENTS.md` ve bu rapor eklenmiştir. Kullanıcının onayıyla Phase 0 stabilite davranışları artımlı olarak uygulanmıştır. Phase 1 görsel prototipi oyun motoru, kurallar, Socket.IO sözleşmesi veya veri modeli değiştirmeden denenmiş; kullanıcı geri bildirimi üzerine prototip bileşenleri, galerisi, stilleri ve testleri kaldırılarak eski minimalist görünüm geri yüklenmiştir. Phase 2 başlatılmamıştır.

## İncelenen kapsam

- Bütün kök Markdown belgeleri ve `.cursor/rules/project.mdc`
- `apps/web`: route'lar, sayfalar, oyun context'i, masa bileşenleri, kart görselleri, animasyon ve ses
- `apps/server`: HTTP, Socket.IO sözleşmesi, oda yöneticisi, zamanlayıcılar, güvenlik, PostgreSQL persistence
- `packages/engine`: state machine, reducer, 17 kart etkisi, seçim, sonuç, sıralama ve invariant'lar
- `packages/shared`: Zod şemaları ve Socket.IO tipleri
- `packages/content`: içerik şeması ve katalog adetleri
- Motor, shared, content, web ve gerçek PostgreSQL kullanan server testleri
- CI ve production build akışı

## Mimari durum

| Katman | Durum | Not |
|---|---|---|
| Web | Çalışıyor | React 19, Vite 8, Tailwind 4; tüm tanımlı route'lar mevcut. |
| Socket transport | Çalışıyor | Zod doğrulama, ack, rate limit, session binding ve server projection kullanılıyor. |
| Oda yönetimi | Çalışıyor | Oda başına seri promise kuyruğu, owner transfer, reconnect, TTL ve otomatik eylemler var. |
| Oyun motoru | Güçlü/çoğunlukla tamam | Saf reducer, injected clock/RNG, deep-copy mutation, typed error ve invariant kontrolleri var. |
| Persistence | Çalışıyor | JSONB snapshot, olay kaydı ve command receipt; başarılı mutation atomik transaction ile yazılıyor. |
| İçerik | Adet olarak tamam | 100 tweet, 240 yorum, 66 özel kart ve 17 effect ID doğrulanıyor; metin incelemesi bekliyor. |
| Test altyapısı | Güçlü unit/integration, eksik E2E | Vitest ve gerçek PostgreSQL var; Playwright/çoklu gerçek tarayıcı testi yok. |
| Release | Hazır değil | Yasal metin, içerik incelemesi, E2E/playtest ve açık riskler kapanmalı. |

## Onaylı oyun kurallarıyla karşılaştırma

### Tamamlanan temel davranışlar

- 2–16 oyuncu, ilk dağıtımda 5 yorum + 1 özel kart ve tek karışık çekme destesi
- İlk oyuncunun ilk turu başlatması, kalıcı yön ve yöne göre sonraki tur başlatıcısı
- Eşzamanlı özel kart penceresi ve gizli yorum seçimi
- Oyuncu başına turda bir aktif özel kart; zincir yanıtları, Linç Savar ve Başa sabitle istisnaları
- Ayrı ve sıralı Topluluk notu penceresi
- Tur başına ortak gönüllü çekim/takas hakkı
- Yorum pası, kazanan/kaybeden kart muhasebesi ve kazanan yok akışı
- Saldırı zinciri, önceki hedefe dönüş, Linç Savar ve Mavi tik hedef koruması
- Son Yorum çağrısı/ihbarı, yanlış ihbar, fiziksel + masadaki kart sayımı
- El bitince anlık derece, seyirci modu, DNF ve tam sıralama
- Tweet ve oynanabilir kart destesi yeniden karıştırma; kısmi çekim ve borç silme olayı
- Onaylı geç katılım, reconnect, 30 saniye kopukluk eylemleri, owner transfer ve 2 saat TTL
- Rövanşta yeni motor state'i ve aynı oda ayarları
- Varsayılan sınırsız süreler
- Public/private projection ile özel el ve açıklanmamış seçim gizliliği

### 17 özel kartın durumu

| Kart | Durum | Denetim notu |
|---|---|---|
| Linç | Tamam | +2 zinciri, hedef doğrulama ve son kart etkileşimi testli. |
| Viral oldu | Tamam | +4 zinciri ve Retweet yasağı testli. |
| Linç Savar | Tamam | Bütün zinciri iptal eder, aktif limit dışında. |
| Engelle | Tamam | Sonraki tur katılımını atlatır, savunmayı korur. |
| Edit | Tamam | Tam iki ek kart, redraw ve korunum testli. |
| DM kutusu | Tamam | Rastgele takasa seçime ayrılmış kartlar dahildir; isabet eden gizli seçim atomik iptal edilir. |
| Gündem değişti | Tamam | Yalnız özel pencerede tweet değiştiriyor. |
| Klavye delikanlısı | Tamam | 200 grapheme, gizli seçim ve kazanma/kaybetme muhasebesi var. |
| Başa sabitle | Tamam | Limit dışı, Flood ile birlikte, seçim ve timeout fallback var. |
| Gölge ban | Tamam | Sonraki tur özel kartları engeller; zincir savunması ve takas serbest. |
| Retweet | Tamam/geçici kurala bağlı | Açık son etkiyi kopyalar; geçici playtest kararı uygulanıyor. |
| Takipten çık | Tamam | Seçime ayrılmış kart dahil herhangi bir kart verilir; etkilenen seçim atomik iptal edilir. |
| Hesap çalındı | Tamam | Kart tüketildikten sonra kalan eller değişir; iki tarafın mevcut seçimi iptal edilir, aktif hak/cezalar korunur. |
| Topluluk notu | Tamam | Normal, Flood ve Klavye girdisi; otomatik çekim/eskisini koruma testli. |
| Mavi tik | Tamam | Oynayanı sonraki tur bütün hedefli olumsuz etkilerden koruyor. |
| U dönüşü | Tamam | Yön kalıcı, masa dönmüyor ve hak yenilenmiyor. |
| Flood | Tamam | İki yorum, tek giriş, kazanma/kaybetme muhasebesi testli. |

## Tamamlanan ürün özellikleri

- Ana sayfa, oluşturma, katılma, lobi, oyun, sonuç, kurallar, kartlar, SSS, hakkında, iletişim, gizlilik, koşullar, changelog ve 404 route'ları
- Her katılım için oda sahibi onayı
- Oda kodu/linki, Turkish-case nickname benzersizliği ve reconnect token'ı
- Owner-only canlı olay paneli; normal oyuncuda kalıcı olay paneli yok
- Oda ayarlarında dört zamanlayıcı ve sınırsız varsayılanı
- Oyun içi kurallar diyaloğu, bağlantı/kopuk oyuncu göstergeleri ve sonuç/rövanş ekranı
- İletişim formu, server-side validation/rate limit, veritabanı kaydı ve 365 günlük silme işi
- CI'da PostgreSQL servisi, install/format/lint/typecheck/test/build adımları

## Kısmi veya eksik özellikler

### Görsel kalite ve oyun hissi

- Kart yüzleri aile rengi, çerçeve ve simgeyle ayrılır; 17 özel kart için birbirinden özgün kompozisyon/desen sistemi yoktur.
- Markalı arka yüz vardır; ön ve arka yüzlerin oran ve yüzey dili bütünüyle ortaklaştırılmış değildir.
- El yelpazesi basit ve sabit aralıklıdır; konteyner genişliğini ölçüp overlap/açı/ölçek uyarlamaz. Büyük eller yatay scroll oluşturur.
- Gönüllü çekimde kart, onaylı başarıdan sonra çekme destesinden ele 420ms uçar; oynanan özel kart ve kilitlenen yorum da elden merkez alana 420ms uçar, yorum yüzü gizlenir.
- Reveal animasyonu tek yüzü `rotateY(90deg)` başlangıcından açar; gerçek arka-yüz/ön-yüz flip modeli yoktur.
- Saldırı ve savunma için ayrı görsel efekt/rota/impact yoktur.
- Faz rozeti ve izinli eylem düğmeleri var; ancak mobil aksiyon alanı sabit değildir.
- Ses isteğe bağlı ve özgün Web Audio tonlarıyla uygulanmıştır; ses düzeyi oturumda saklanmaz.
- `prefers-reduced-motion` ilk değeri etkiler; animasyon kullanıcı tarafından ayrıca kapatılabilir.
- Koyu tema vardır; dokümanda anılan açık tema yoktur.
- Kart ayrıntısı için ayrı bir diyalog yoktur; erişilebilir ad ve kart kataloğundaki metinler kullanılır.

### Oyun/oda yaşam döngüsü

- Olaylar PostgreSQL'e yazılır ve canlı olarak yalnız güncel sahibe gönderilir. İstemci yenilenince eski olay listesi tekrar yüklenmez; “host-only history” canlı oturum ve DB kaydı düzeyindedir, UI geçmişi olarak kalıcı değildir.
- Tartışma süresi 0'a kadar sayar ve otomatik ilerlemez; ayrı bir “süre doldu” uyarı olayı yoktur.
- Bitmiş odada yeni katılım isteği kabul edilir; sahip 16 kişilik kapasite içinde onaylayabilir. Tamamlanmış sıralama rövanşa kadar değişmez; rövanş taze oyun state'iyle ve korunmuş oda ayarlarıyla başlar.
- Snapshot formatı için schema/version migration stratejisi yoktur; ileride state tipi değişiklikleri eski odaları bozabilir.

### Test kapsamı

- Playwright bağımlılığı veya tarayıcı E2E testi yoktur.
- 360 px, desktop ve 16 oyunculu layout otomatik doğrulanmıyor.
- Gerçek tarayıcıda üç oyunculu playtest otomatik değildir.
- `TEST_PLAN.md` içindeki T26 doğrudan eksik; T24 varsayılan ayar seviyesinde kapsansa da uzun süreli “otomatik eylem yok” server testi yok; T27'nin form validation/spam akışı yalnız kısmen testli; T34 için açık eşzamanlı bitiş testi yok.
- Her 17 kart için istenen pozitif/yanlış faz/yanlış hedef/yetersiz kart/retry/son kart/koruma matrisi tamamen doldurulmuş değildir.
- Unit/integration coverage raporu üretilmiyor.

## Doğrulanmış problemler ve riskler

### Phase 0'da çözülen yüksek öncelikli problemler

1. **Pas sonrası aktif özel kart:** Pas veren oyuncunun yeni aktif kart komutu otoriter olarak reddediliyor ve private projection kartı oynanabilir göstermiyor. Reaktif saldırı savunması açık kalıyor.

2. **Tam kopmada süre koruması:** Son bağlantının kopma anı saklanıyor; süreli bekleyişin kalan süresi çoklu kopma/dönme döngülerinde ve kontrollü restartta korunuyor. Sınırsız varsayılan state/version değiştirmiyor.

3. **İstemci seçim state'i:** Tur ve authoritative seçim değişiminde `comments`, `useKeyboard`, `floodId`, `pinId` ve taslak state'i private snapshot ile uzlaştırılıyor; elde olmayan referanslar temizleniyor.

4. **Ayrılmış kart etkileşimleri:** Ortak motor invalidation yordamı normal, Flood, Klavye ve Başa sabitle seçimlerini atomik temizliyor. DM/Takipten çık/Hesap çalındı onaylı kurala uyuyor; aktif hak ve cezalar korunuyor, public veri sızıntısı oluşturulmuyor.

### Orta öncelik

5. **WebSocket origin kısıtı tam savunma değildir.** Socket.IO CORS ayarı var, ancak istemci yalnız WebSocket transport kullanıyor. Üretimde origin kontrolünün `allowRequest`/reverse proxy katmanında da uygulanması gerekir. Token bilinmeden oda ele geçirilemez; risk daha çok kötüye kullanım ve origin politikasının beklenenden zayıf olmasıdır.

6. **İstemci yalnız WebSocket kullanıyor.** Kurumsal/proxy kısıtlı ağlarda long-polling fallback olmadığı için bağlantı tamamen başarısız olabilir.

7. **Feedback body limitinde bağlantı erken destroy ediliyor.** Limit aşımında request socket'i kapatıldığı için amaçlanan JSON 413 yanıtı istemciye güvenilir biçimde ulaşmayabilir.

8. **Owner event feed yeniden bağlanınca hydrate edilmiyor.** DB event log mevcut, fakat okuma API'si yok. Ayrıca istemci listeyi 80 olayla sınırlar; uzun oyun geçmişi UI'da tam değildir.

9. **Hedef seçici korunan hedefleri önceden elemez.** Mavi tikli oyuncu UI'da seçilebilir; sunucu güvenli biçimde reddeder fakat deneyim gereksiz hata üretir.

10. **Bağlantı hatası bildirimi başarıyla yeniden bağlandıktan sonra kalabilir.** İki oyunculu yerel görsel kontrolde Socket.IO akışı ve oyun devam ettiği hâlde önceki “Sunucuya bağlanılamadı” bildirimi temizlenmedi. Bildirim state'i bağlantı başarısında sıfırlanmalıdır.

### Düşük öncelik / teknik borç

- `PlayPage.tsx` yaklaşık 1.000 satırdır; state, network eylemleri ve bütün masa UI'ı aynı bileşendedir.
- Event tablosu oda silinene kadar büyür; uzun ömürlü odalar için pagination/retention yoktur.
- İstemci event cue takibi liste uzunluğuna dayanır; 80 olaylık ring buffer dolduktan sonra bazı özel toast cue'ları kaçabilir.
- Frontend bundle minimalist sürümde yaklaşık 488 kB minified / 148 kB gzip'tir; şu an hata değildir fakat sonraki görsel özelliklerde code splitting ihtiyacı izlenmelidir.
- Production security header'ları (CSP vb.) bu repoda tanımlı değildir; statik host/reverse proxy sorumluluğu belirsizdir.
- Yasal metinler açıkça taslaktır; içerik metinleri kullanıcı incelemesi bekler.

## Doküman tutarsızlıkları

- `CARD_INTERACTIONS.md` içindeki U dönüşü çelişkisi Phase 0'da giderildi: yalnız yön değişir; masa dönmez ve hak yenilenmez.
- `GAME_DESIGN.md` içindeki “sabit sahip” ifadesi Phase 0'da manuel/otomatik sahip devriyle uyumlu hale getirildi.
- Oyun içi Son Yorum metni, ihbar penceresinin faz geçişinden sonra doğru ihbar verebileceği izlenimini oluşturuyor. Motorda ve onaylı kararda pencere faz geçişinde kapanır; sonra yapılan ihbar yanlıştır.
- `packages/engine/src/types.ts` içindeki eski “sequential special turns” açıklaması Phase 0'da düzeltildi.

## Gerçek doğrulama sonuçları

6 Aralık 2026 tarihinde çalıştırıldı:

| Komut | Sonuç |
|---|---|
| `pnpm test` | Başarılı: 25 dosya, 219 test. Engine 159, server 36, web 14, shared 5, content 5. |
| `pnpm lint` | Başarılı. |
| `pnpm typecheck` | Başarılı; bütün workspace paketleri geçti. |
| `pnpm build` | Başarılı. Web ve server production build oluştu. İlk sandbox denemesi üst dizin erişimi nedeniyle engellendi; izinli doğrulamada aynı komut geçti. |
| `pnpm format:check` | Başarılı. Denetimde bulunan 36 eski biçim farkı depo yapılandırmasıyla mekanik olarak düzeltildi. |

Server testleri gerçek PostgreSQL ile çalıştı. Tarayıcı E2E veya otomatik görsel regresyon testi çalıştırılmadı; projede bu testler mevcut değildir.

### Görsel geri dönüş doğrulaması

- Phase 1'e ait ortak kart kabuğu, özel çizimler, bilgi düğmeleri, durum rozetleri, kart önizlemesi ve geliştirme galerisi kaldırıldı.
- Kartlar, istifler, kart arkası, kart kataloğu ve ilgili stiller Phase 0 sonundaki sade sürüme geri döndürüldü.
- Gerçek Socket.IO odasında iki oyunculu oyun başlatılarak eski minimalist yorum kartları, özel kartlar, markalı deste arkaları ve el görünümü tarayıcıda doğrulandı.
- Phase 0 oyun/stabilite değişiklikleri, gizlilik kuralları ve sunucu sözleşmesi geri dönüşten etkilenmedi.
- Görsel inceleme ekran görüntüsü tarayıcı denetiminde yakalandı; repoya snapshot dosyası eklenmedi.

## Artımlı geliştirme planı

Bu sıra öneridir; hiçbir aşama kullanıcı onayı olmadan uygulanmamalıdır.

### Aşama 0 — Kural ve stabilite kapısı (tamamlandı)

1. Gizli seçime ayrılmış kartların DM/Takipten çık/Hesap çalındı davranışı karara bağlandı ve uygulandı.
2. Bitmiş oda ile rövanş öncesi yeni katılım kuralı belgelendi ve test edildi.
3. Pas sonrası özel kart, pause timer ve seçim UI state sızıntısı düzeltildi.
4. Regresyon testleri eklendi; kalite kapıları aşağıdaki gerçek doğrulama tablosunda raporlandı.

### Aşama 1 — Kart görsel sistemi (prototip geri alındı; yeni yön onay bekliyor)

1. Eski minimalist kart görünümü yeni çalışmalar için onaylı başlangıç noktası olarak korunmalı.
2. Sonraki görsel denemeler tek seferde bütün sistemi değiştirmek yerine küçük, ayrı ve kullanıcı onaylı adımlarla ilerlemeli.
3. İlk adımda yalnız kart oranı, boşluk, tipografi ve çok hafif yüzey hissi ele alınmalı; ek rozet, bilgi düğmesi veya dekoratif motif varsayılan olarak eklenmemeli.
4. On yedi özel kartın kimliği sadelik içinde renk ve mevcut simgelerle korunmalı; yoğun illüstrasyon dili ayrıca onaylanmadan uygulanmamalı.
5. Her görsel adım gerçek oyun masasında desktop ve mobil görünümle karşılaştırılmalı; kullanıcı onayından sonra bir sonraki adıma geçilmeli.

### Aşama 2 — El ve bağlamsal kontroller

1. ResizeObserver/CSS ölçüleriyle kart sayısı ve mevcut genişliğe göre overlap, açı, yükselme ve scroll davranışını ayarla.
2. Mobilde sabit, safe-area uyumlu aksiyon bölgesi; desktop'ta masa altı el bölgesi oluştur.
3. Yalnız geçerli faz ve eyleme uygun düğmeleri öne çıkar; korunan/geçersiz hedefleri seçicide açıkla veya devre dışı bırak.
4. Faz, beklenen oyuncu ve timeout durumunu tek, tutarlı durum bileşeninde göster.

### Aşama 3 — Hareket ve efektler

1. Çekme destesi → el uygulandı; el → masa özel kart ve gizli yorum gönderimi uygulandı. Saldırı efektleri, kazanan kutlaması ve yorum reveal animasyonu yok.
2. Gerçek kart back/front flip ve kademeli yorum reveal uygula.
3. Linç/Viral oldu, Linç Savar, Mavi tik, yön değişimi ve kazanan için farklı fakat kısa efektler ekle.
4. Reconnect sırasında geçmiş animasyonların tekrar oynamamasını ve reduced-motion eşdeğerini koru.

### Aşama 4 — Ses, responsive ve erişilebilirlik

1. Mevcut Web Audio yaklaşımını isteğe bağlı, düşük sesli ve kalıcı ayarlı hale getir.
2. 360 px, tablet, desktop ve 16 oyuncu layout'unu elle ve otomatik doğrula.
3. Klavye sırası, dialog focus yönetimi, live-region duyuruları, kontrast ve dokunma hedeflerini denetle.

### Aşama 5 — E2E ve yayın kapısı

1. Playwright ile 2/3/16 oyuncu, gizlilik, reconnect, responsive ve temel tam tur senaryolarını ekle.
2. Eksik T24/T26/T27/T34 ve 17 kart negatif matrisini tamamla.
3. Üç oyunculu gerçek tarayıcı playtesti yap; geçici dört kuralı yeniden değerlendir.
4. İçerik ve yasal metin onayından sonra bütün CI kapılarını yeniden çalıştır.

## Onay bekleyen konular

- Yasal metinlerin nihai içeriği.
