# Son Yorum! playtest listesi

Bu liste V1 oynanış denemesidir. Üretim yayını değildir. Katalog 164 tweet ve 558 yorumdur (86’sı caps). Her maçın oynanabilir destesi 300 karttır: rastgele 240 yorum ve 60 özel kart. Tweet destesi 164 karttır.

## Yerelde açma

Gerekenler: Node.js 24+, pnpm 11+, Docker.

```text
pnpm install
cp .env.example .env
docker compose up -d
pnpm dev:server
pnpm dev:web
```

Web: `http://localhost:5173`. Sunucu: `http://localhost:3001`. İstemci, `VITE_SERVER_URL` yoksa bu adrese bağlanır. PostgreSQL `127.0.0.1:5432` üzerinde `son-yorum-postgres-1` olmalıdır. `GET /health` veritabanı cevap verirse `{ "status": "ok" }` döner.

İki komut ayrı terminallerde kalır. Durdurmak için o terminallerde Ctrl+C.

## Çok oyunculu bağlanma

1. Birinci sekmede oda kur. Kod altı karakterdir.
2. İkinci sekmede aynı kod ve farklı bir rumuzla katıl. Oturum sekmenin kendi `sessionStorage` kaydındadır, bu yüzden aynı tarayıcıda iki sekme iki oyuncudur.
3. Oda sahibi katılımı onaylar ve oyunu başlatır. En az iki oyuncu gerekir. Üst sınır 16.
4. Sayfayı yenilemek aynı sekmeyi aynı ele geri bağlar. Aynı hesabı yeni bir sekmede açmak eski sekmeyi kapatır; eski sekme “Bu hesap başka bir sekmede açıldı.” der ve kayıtlı oturumu silmez.

## İki oyunculu duman testi

- Oyun `Sıra` fazında açılır. İlk oyuncu rastgeledir. Yön düz başlar.
- Sırası gelen bir yorum oynar. Diğeri de oynar. Yorumlar bu sırada karşı tarafta görünmez.
- İkisi de yollayınca yorumlar birlikte açılır. Oda sahibi bir yoruma “Bu yorum kazansın” der.
- Sonraki tweet kendiliğinden açılır. “Sonraki tur” veya “Kazanan yok” düğmesi yoktur.
- Elde tut, çek, hedef seç, Vazgeç ve Onayla çalışır. Geçersiz hedef Türkçe bir uyarı verir.
- Pas, takas ve yorum pası görünmez.

## Üç oyunculu duman testi

- Üçüncü oyuncu onaylanır ve oyun başlar.
- Yorumunu yollayan oyuncu normal sırayı atlar. Saldırı hedefi olabilir.
- Üç yorum açılınca sahibi birini seçer. Kaybedenler yorum başına bir kart çeker. Kazanan çekmez.
- Biri ayrılırsa oyundan düşer ve sıralamada sona yazılır. Masada tek rakip kalırsa oyun biter.
- Oyun bitince rövanş aynı odada, aynı süre ayarlarıyla yeni bir el açar.

## Özel kart senaryoları

Her kart bir normal hamledir. Saldırı yanıtı normal sırayı harcamaz.

- Linç veya Viral oldu: hedef yığabilir, Linç Savar ile tüm zinciri iptal edebilir veya cezayı kabul eder. İptal edilen zincir Retweet hafızasını değiştirmez. Kabul edilen zincir son saldırı türünü hatırlar.
- Retweet, hafızadaki etkiyi kopyalar. Hafıza yoksa ve bu son kart değilse oynanamaz. Kendini kopyalamaz.
- Engelle, hedefin sonraki normal sırasını bir kez atlatır. İkinci Engelle yığılmaz.
- Edit, en fazla iki başka kart değiştirir. Hiç seçmeden onaylanabilir.
- DM kutusu rastgele bir kart değiştirir. Eli boş olan hedeflenemez. Son kartsa takas yapılmaz ve oynayan biter.
- Gündem değişti yeni tweete geçer ve kilitli fiziksel yorumları aktif sahiplerine geri verir.
- Klavye delikanlısı en fazla 280 karakterlik yazıdır. Süre 90 saniyedir.
- Başa sabitle tek yorumla oynanır. Kazanırsa bir kart daha, etkisiz, atılır.
- Gölge ban bu tweette normal özel kartı ve yorum desteğini keser. Saldırı yanıtı durur.
- Takipten çık bir kart verir. Hesap çalındı elleri değiştirir. Son kartta ikisi de takası atlar.
- Topluluk notu, yorumu kilitlenmiş bir oyuncunun yorumunu geri alır.
- Mavi tik bu tweette hedefli özel kartı durdurur. Son Yorum ihbarını durdurmaz.
- U dönüşü yönü çevirir. Tam iki rakip varken sıra yine oynayana döner.
- Flood iki yorum ister. İkisinden biri kazanırsa ikisi de harcanır.

## Yeniden bağlanma ve süre

- Lobide üç süre vardır: normal sıra, saldırı yanıtı, değerlendirme. Varsayılan sınırsızdır. Oyun başladıktan sonra değişmez.
- Normal süre dolunca sunucu bir kart çeker ve sırayı bitirir.
- Saldırı süresi dolunca ceza kabul edilir.
- Değerlendirme süresi kazananı kendi seçmez.
- Hedef, Edit ve Başa sabitle seçimi 15 saniyedir. Kopunca da geçerli bir seçim tamamlanır.
- İki kişilik oyunda biri koparsa masa durur. İkisi de dönünce kalan süre korunur. Üç kişide biri koparsa 30 saniye sonra normal sırası atlanır ve eli büyümez.
- Sayfayı yenilemek eli ve açık fazı geri getirir.

## Tek oyunculu duman testi

Ana sayfada “Tek oyunculu” ve “Botlara karşı oyna.” durur. “Oda oluştur” ve “Odaya katıl” yerinde kalır.

- Takma ad, bot sayısı 1–15, zorluk ve hız seçilir. Varsayılan 2 bot, Normal ve Normal hızdır. Süreler sınırsız başlar. Düğme “Oyunu başlat”tır.
- Masada botun koltuğunda “Bot” yazar. İnsan sahip ve jüridir. Başka bir insan odaya katılamaz.
- Bot kendi sırasında yorum veya özel kart oynar. İnsan kendi sırasında kart oynar veya çeker.
- Yorumlar birlikte açılır. Kazananı insan seçer; kendi yorumunu da seçebilir. Bot kazanan seçmez.
- İnsan elini bitirince sonuç hemen açılır. Daha önce biten botların sırası durur. Bitmemiş botlar kalan kart sayısına göre dizilir. Eşit sayıda kart aynı sırayı paylaşır. “Kalan kart” yazısı, o botun son kartını oynadığı anlamına gelmez.
- Sayfayı yenilemek aynı eli geri getirir. İnsan kopunca botlar oynamaz. Dönünce maç kaldığı yerden sürer.
- Rövanş aynı bot sayısı, zorluk, hız ve sürelerle yeni bir el açar.
- Ayrıl önce onay ister. Onaylanınca oda kapanır ve botlar oynamaz.

10 Aralık 2026 kontrolü: oda `BZZFRA`, Ada, 1 bot, Normal, Hızlı. Gökçe “Bot” çipi ile oturdu. Ada yorum kilitledi. Gökçe yorumunu Başa sabitle ile kilitledi. Ada kendi yorumunu kazanan seçti. Gökçe bir kart çekti. Tur 2 açıldı. Yenileme eli ve olayları geri getirdi. Ayrıl onayı “Vazgeç” ile kapandı. 360 px genişlikte araçlar, tweet, desteler ve koltuklar sığıyor. Çok oyunculu oda `878B38` bot olmadan açıldı.

Bu turda tarayıcıda görülmeyenler: saldırı yanıtı, diğer özel kartlar, insanın maçı bitirmesi, sonuç sırası, rövanş, ses ve 360 px el yelpazesi. Kopunca durma sunucu testiyle doğrulandı.

## Bilinen sınırlar

- Kart yüzündeki kısa yazılar durur. Etki, kategori ve neden oynanamadığı yazısı kartın dışındadır: masaüstünde üzerine gelme ve klavye odağı, mobilde uzun basış. Uzun basış kartı oynatmaz.
- Kart uçuşu 420 ms’dir. Dağıtma, açılma, saldırı ve yön işaretleri kısa CSS hareketleridir. Animasyon ve ses ayarı bu tarayıcıda saklanır. Ses varsayılan kapalıdır.
- Oda sahibi sayfayı yenileyince etkinlik listesi kayıtlı olaylardan geri gelir. Diğer oyuncular bu listeyi görmez.
- Geçersiz ve korunan oyuncular hedef düğmesi olarak çıkmaz. Bağlantı kurulunca eski bağlantı uyarısı silinir.
- Klavye taslağı alan odaktan çıkınca kaydolur. Odaktan çıkmadan yenilemek yazılmamış harfleri düşürebilir.
- Eski faz oyunuyla kaydedilmiş oda bu sürümde açılmaz.
- 9 Aralık 2026 tarayıcı kontrolü: oda XGG6JM, iki sekme, onay, Bora’nın gizli yorumu, sıra Ada’ya geçti. Kart yardımı kartın dışında kategori ve nedeni gösterdi. Oda sahibi sayfayı yenileyince olay listesi duruyordu. Üçüncü sekme o kontrolde açılmadı. Sonraki üç oyunculu kontrol oda BRR4B3’tür; kazanan düğmeleri elin üstündedir, üçüncüsü orta sütunda kayar.

## Oyun hissi

Üç oyuncuyla aynı odada dene. Sunucu otoriterdir; animasyon bitmeden komut beklemez.

- Oyun açılınca kartlar çekme destesinden koltuklara kısa bir dağıtmayla gider. Yalnız kendi kartların yüzü açık. Sayfayı yenilemek dağıtmayı tekrar oynatmaz.
- Bir kart çek ve bir yorum oyna. Çoklu çekişte toplam sayı görünür; başkasının çektiği kartın yüzü görünmez.
- Üç yorum kilitlenince yüzler açılır. “Bu yorum kazansın” düğmeleri el panelinin üstünde kalır. Üçüncü yorum orta sütunun içinde kaydırılarak seçilir.
- Linç veya Viral oldu açıkken hedef, zincir toplamı ve +2 veya +4 aynı bantta durur. Linç Savar bandı kaldırır. Tepki düğmeleri yerinde kalır.
- DM kutusu, Takipten çık ve Hesap çalındı kapalı kart hareketiyle gösterilir. Karşı tarafın kart kimliği yazılmaz.
- Elinde tam bir kart kalınca mevcut Son Yorum düğmesi kısa süre vurgulanır. Süre metni sunucunun yayımladığı süreye bağlıdır.
- Oda sahibi bir yorum seçince sonraki tweet kendiliğinden açılır. Oyun bitince sonuç ekranı aynı sıralama ve rövanş düğmeleriyle açılır.
- Ayarlardan Animasyon ve Ses kapatılınca masa oynanır kalır. Ses düzeyi kaydı durur.
- 360 px genişlikte tweet, oyuncular ve el kaydırılarak erişilir. Sayfa yatay kaymaz. Olay listesi yalnız oda sahibindedir.

## Geliştirme önizlemesi

`/dev/game-feel` yalnız geliştirme derlemesindedir. Üretim menüsünde ve üretim paketinde yoktur. Yerel üç oyunculu masadır. Sunucu, oda ve yeniden bağlanma gerektirmez. Buradaki görüntü çok oyunculu olayın, yeniden bağlanmanın veya otoriter kuralın kanıtı değildir.

Her satır Hareket, Ses veya İkisi ile tekrarlanır. Sıfırla, animasyon, ses, azaltılmış hareket, el boyu, masa genişliği, ses düzeyi, tümünü durdur, hızlı olay ve üst üste olay vardır. AudioContext durumu yazılır. Yorum gönderme, tweet değişimi ve oyuncu bitişinde oyun ses çalmaz.

- Açılış dağıtımı, tek ve çoklu kart çekme, yorum gönderme, yorumların açılması
- Özel kart, Linç, Viral oldu, saldırı yığılması, Linç Savar, saldırı cezası
- Kart değişimi, kart aktarımı, tweet değişimi, yön değişimi
- Son Yorum, başarılı Son Yorum ihbarı, tur kazananı, oyuncu bitişi, oyun sonu
- Ayrıca Mavi tik ve Başa sabitle atışı

10 Aralık 2026 kontrolü: sayfa açıldı, dağıtma 18 kart kurdu, çekiş uçtu, yorum açıldı, Linç hedefi vurgulandı, yön tersine döndü, oyun sonu yazısı geldi. Azaltılmış harekette dağıtma kartı kurulmadı. Ses düzeyi 0.4 oldu ve kayıtlı tercih değişmedi. 360 px görünür alanda şerit satır oldu. Üretim paketinde sayfa metni yoktu. Çoklu çekme, özel kart, Viral oldu, yığılma, Linç Savar, ceza, değişim, aktarım, tweet, Son Yorum, ihbar, kazanan, bitiş, Mavi tik ve sabitleme bu turda tarayıcıda tek tek basılmadı; olayları birim testindedir.

## Hata bildirimi

Kısa bir not yeter. Mümkünse şunları yaz:

- Oda kodu ve oyuncu sayısı
- Sıra kimdeydi, faz neydi
- Hangi karta basıldı ve beklenen sonuç
- Ekranda görünen Türkçe uyarı
- Sayfa yenilendi mi, biri koptu mu
- Tarayıcı ve yaklaşık saat
