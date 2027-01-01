# Oyun tasarımı
## Oda ve başlangıç
- 2–16 oyuncu, takma ad, özel kod/link. Oda sahibi başlatır, grup kararını kaydeder, turu ilerletir; başkalarının elini göremez. Sahiplik elle veya onaylı kopma kuralıyla devredilebilir.
- Her oyuncuya varsayılan 5 yorum + 1 özel kart; oda sahibi yorum sayısını lobide 3–8 arasında seçer (`GAME_DESIGN_V1.md` 23. karar). İlk dağıtım ayrı tür havuzlarından; ardından kalan yorum ve özel kartlar tek çekme destesine karıştırılır. Tweet destesi ayrıdır. Fiziksel kart kimlikleri benzersizdir; aynı metnin farklı kopyaları olabilir.
- Çekme destesi biterse atık karıştırılır; eldeki veya çözülmekte olan kartlar dahil edilmez.
- Geç katılım oda sahibi onayıyla, sonraki turda 5+1 kartla; ilk derece verildikten sonra kapanır. Yeniden bağlanma yeni katılım değildir. Kopan oyuncu elini korur; sahiplik 30 saniye sonra otomatik devredilir, sahip elle de devredebilir.
## Tur
Kesin kurallar ve limitler `DECISIONS.md` dosyasındadır.
1. Ortak tweet açılır.
2. Mor özel kart ve yeşil yorum ilk elden, aynı anda, elin içinden atılır. Sıra beklenmez. Yorum gizlidir. Gündem değişti burada oynanır. Saldırı zinciri bitmeden başka özel kart oynanmaz. U dönüşü yalnız yönü değiştirir. Pencere, herkes bir mor kart oynayınca ya da pas geçince biter. Oyuncu başına turda 1 aktif özel kart. Klavye delikanlısı, Flood ve Başa sabitle yorumla birlikte gizli oynanır. Yorumunu bu pencerede kilitlemeyenler, pencere bitince seçer. Oyuncu tur başına bir kez gönüllü kart çekebilir veya takas yapabilir; yeni kart uygunsa aynı turda oynanabilir, aksi halde saklanır.
3. Yorumlar isimleriyle birlikte açıklanır. Topluluk notu için ayrı oyna/geç penceresi açılır. Oyuncular sesli/yüz yüze tartışır. Oda sahibi grup kararına göre kazananı işaretler veya kazanan yok seçer.
4. Kazananın yorum kartı atılır, yerine kart verilmez. Kaybedenlerin oynadığı yorumlar atılır ve aynı sayıda rastgele kart çekilir. Kazanan yoksa bütün oynanan yorumlar yenilenir. Flood iki yorumla tek yarışma girdisi oluşturur.
5. Son Yorum ihlalleri, bekleyen etkiler, sıralama ve yeni katılımcılar çözülür; yeni tur başlar.
## Takas ve saldırılar
Herhangi bir özel kart atılıp yerine rastgele kart çekilebilir; tur başına bir kez, gönüllü çekme hakkını tüketir, el sayısı değişmez. Yeni kart koşulları uygunsa oynanabilir.
Linç +2 ve Viral oldu +4 birlikte zincirlenebilir. Hedef başka bir oyuncuya yönlendirebilir; zincir önceki hedefe dönebilir. Linç Savar bütün mevcut zinciri iptal eder; aksi halde son hedef toplamı çeker. Aynı oyuncuya ayrı saldırılar yapılabilir. Mavi tik süresince koruma sağlar.
## Bitiş
Bir kart kaldığında Son Yorum! bildirimi yapılır; yakalanırsa +2 ceza, yanlış ihbar eden +2 çeker. Özel kartlar da el sayısına dahildir. Geçerli son özel kartla bitilebilir. Elini bitiren oyuncu derece alır ve seyirci olur; hedef veya yarışmacı olmaz. Son aktif oyuncu kalınca oyun biter. Oda sahibi derece alsa da yönetir. Bitmiş oyunda sahip onayıyla kapasite dahilinde yeni oyuncu alınabilir; bitmiş sıralama değişmez. Rövanş aynı oda ve ayarlarla, taze oyun state'iyle yapılır. Onaylı ayrıntılar `DECISIONS.md` dosyasındadır.
## Zaman ve gizlilik
Varsayılan tüm zamanlayıcılar sınırsız. Oda ayarlarında özel hamle, seçim, saldırı yanıtı, tartışma süreleri özelleştirilebilir. Herkes koptuğunda süreli bekleyişlerin kalan süresi korunur. Yalnızca kendi elin görünür; diğer oyuncuların toplam kart sayısı açık. Blöf serbest, uygulama gizli kartları ve iptal edilen seçimleri ifşa etmez.
