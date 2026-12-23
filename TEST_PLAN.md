# QA test planı
Vitest: saf motor, seeded RNG, fake clock, property/invariant testleri. Integration: gerçek Socket.IO + test PostgreSQL. Playwright: ayrı browser context ile 2/3/16 oyuncu. Her test bağımsız fixture; DECISIONS.md kuralları test edilir, OPEN_DECISIONS kuralları pending olarak işaretlenir.

| ID | Given / When | Then | Öncelik |
|---|---|---|---|
| T01 | 2, 3, 16 oyuncu başlatır | Her elde 5 yorum +1 özel, benzersiz instance | P0 |
| T02 | 1 veya 17 oyuncu | Başlatma/katılım reddi | P0 |
| T03 | Sahip olmayan başlatır/sonuç seçer | Yetki reddi, state aynı | P0 |
| T04 | Yorum seçilir | Reveal öncesi diğer socketlerde içerik yok | P0 |
| T05 | Kazanan seçilir | Kazanan -1; kaybeden oynadığı kart yerine 1 çeker | P0 |
| T06 | Kazanan yok | Oynayan herkesin yorumları yenilenir | P0 |
| T07 | Gönüllü çekim | Yeni kart oynanabilir; ikinci gönüllü çekim reddi | P1 |
| T08 | Takas | El sayısı sabit, çekim hakkı tüketilir | P0 |
| T09 | +2/+4/+2 zinciri | Son hedef +8; önceki hedefe dönüş mümkün | P0 |
| T10 | Linç Savar | Tüm zincir iptal, ayrı saldırı mümkün | P0 |
| T11 | Flood kazanır/kaybeder | İki yorum eksilir/iki yeni kart | P0 |
| T12 | U dönüşü | Yön ters ve kalıcıdır. Yeni tur açılmaz, aktif kart hakkı yenilenmez, masa dönmez. Sonraki turun başlatıcısı ve Topluluk notu sırası yeni yöne göredir | P0 |
| T13 | Son kart geçerli oynanır | Bekleyen etkiler sonrası derece, seyirci | P0 |
| T14 | Son Yorum çağrısı unutulur ve yakalanır | +2 ceza; yanlış ihbarda ihbar eden +2; faz geçişinde pencere kapanır; başkasının etkisiyle 1'e inen bildirmiş sayılır | P0 |
| T15 | Tek aktif kalır | Oyun biter, sıralama tam | P0 |
| T16 | Sahip derece alır | Sonuç yönetebilir, kart oynayamaz | P0 |
| T17 | Geç katılım onay/red | Onaylı oyuncu sonraki tur 5+1; reddedilen giremez | P0 |
| T18 | Bağlantı kopar/döner | Aynı kimlik/el; çift oyuncu oluşmaz. Herkes koparsa süreli bekleyişin kalan süresi çoklu kopma döngülerinde ve kontrollü restartta korunur | P0 |
| T19 | Sahip kopar | Yetki güvenli devredilir | P0 |
| T20 | Deste biter | Atık karışır, kart kopyalanmaz | P0 |
| T21 | Aynı commandId iki kez | Tek etki; eski version reddi | P0 |
| T22 | İki eşzamanlı komut | Seri ve deterministik sonuç | P0 |
| T23 | Başkasının kart ID'siyle komut | Reddedilir; veri sızmaz | P0 |
| T24 | Sınırsız süre | Otomatik pas/ceza yok | P0 |
| T25 | Server restart | Snapshot ile aynı oyun geri gelir | P1 |
| T26 | Mobil 360px / desktop / 16 kişi | Kontroller erişilebilir, taşma yok | P1 |
| T27 | İletişim formu XSS/spam | Güvenli render, validation/rate limit | P1 |
| T28 | Rövanş | Eski efekt/puan/eller taşınmaz; bitmiş oyunda yeni oyuncu sahip onayıyla alınabilir, eski sıralama onaya rağmen değişmez ve oda ayarları korunur | P1 |
| T29 | Turda ikinci aktif özel kart | Reddedilir; zincir yanıtı, Linç Savar ve Başa sabitle limit dışı | P0 |
| T30 | Yorum fazında pas / elinde yorum yok | Pas geçen yarışmaz ve çekmez; yorumsuz oyuncu çekim hakkını kullanabilir | P0 |
| T31 | Kopuk oyuncu | Özel kartı ve yorum seçimi otomatik pas geçer, saldırı otomatik kabul edilir; el aynı kalır | P0 |
| T32 | Tweet destesi biter | Kullanılmış tweet'ler karışır, tweet kopyalanmaz | P1 |
| T33 | Atık dahil kart kalmaz | Kısmi çekim, kalan borç silinir, logda görünür | P0 |
| T34 | Eşzamanlı sıfır kart | Hamle sırasında önce olan üst derece | P1 |
| T35 | Özel hamlede pas veren oyuncu yeniden aktif kart dener | Sunucu reddeder ve private projection kartı oynanabilir göstermez; saldırı zincirindeki reaktif savunma açıktır | P0 |
| T36 | DM/Takipten çık/Hesap çalındı ayrılmış kartı etkiler | Normal/Flood/Klavye/Başa sabitle seçimi atomik iptal; yeniden seçim açık; aktif hak/ceza korunur; gizli kart kimliği public event/projection'a sızmaz | P0 |
| T37 | Authoritative seçim/tur değişir veya taslak kart elden çıkar | İstemci comments/useKeyboard/floodId/pinId/draft state'ini uzlaştırır; eski ID sonraki komuta sarkmaz | P0 |
| T38 | Oylama modu (FEATURE-002) | En az 3 bağlı insan; tek ve değişmez oy; yalnız oy sayısı açık, toplamlar sonra; seçim kimseye gitmez; eşitlikte sahip yalnız eşitlerden seçer; süre dolunca verilen oylar sayılır, sıfır oyda sahip seçer; kopan oy vermemiş oyuncu muaf, dönen oy verebilir; duraklamada oy yok; ayrılanın yorumu ve oyu kalır; restart ve eski snapshot; eşzamanlı oylar aynı commandId ile tekrar | P0 |
| T39 | Tek yorum kalır | İki modda da kendiliğinden kazanır, analitikte kazanç sayılır | P0 |

Her 17 kart için ayrıca pozitif, yanlış faz, yanlış hedef, yetersiz kart, tekrar komut, son kart ve koruma etkileşimi testleri yaz. Özellikle Edit, DM, Hesap çalındı, Takipten çık için kart korunumunu; Engelle/Gölge ban/Mavi tik için başlangıç/bitiş turunu; Retweet için kopyalama sınırını; Gündem/Topluluk notu için seçim resetini; Klavye/Başa sabitle için sonuç muhasebesini test et.

Invariant: tüm fiziksel kartlar tam bir bölgede (el/deste/atık/bekleyen); oynanabilir kart ve tweet toplamları korunur. Toplamlar maç destesinden hesaplanır, sabit yazılmaz (maç destesi 240 seçilmiş yorum + 60 özel kart, tweet destesi 166). El negatif olmaz. Topluluk notu penceresinde sırası gelen oyuncu aktiftir; özel kart penceresinde sıra yoktur. Derece alan hedef olmaz, gizli projection sızmaz. Release gate: P0 testleri yeşil, lint/typecheck/build başarılı, 3 kişi gerçek tarayıcı playtesti, açık P0 bug yok. 16 kişilik benzersiz el ve kopan oyuncunun aynı elle dönmesi sunucu testinde geçti. 16 kişilik masa tarayıcıda sayfayı taşırmaz; oyuncu listesi kayar, 360px genişlikte Çek ve Pas görünür, sahip sayfayı yenileyince aynı ele döner. Gizlilik ve kullanım metni onaylanmadan public release yok. İletişim adresi ve 365 günlük form saklama süresi kararlaştırıldı.
