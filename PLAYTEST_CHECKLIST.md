# Son Yorum! playtest listesi

Bu liste V1 oynanış denemesidir. Üretim yayını değildir. Katalog 156 tweet ve 427 yorumdur. Her maçın oynanabilir destesi 300 karttır: rastgele 240 yorum ve 60 özel kart. Tweet destesi 156 karttır.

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

## Bilinen sınırlar

- Kart yüzündeki kısa yazılar durur. Etki, kategori ve neden oynanamadığı yazısı kartın dışındadır: masaüstünde üzerine gelme ve klavye odağı, mobilde uzun basış. Uzun basış kartı oynatmaz.
- Gelişmiş animasyon ve uyarlamalı yelpaze yok. Çekme ve oynama uçuşu 420 ms’dir.
- Oda sahibi sayfayı yenileyince etkinlik listesi kayıtlı olaylardan geri gelir. Diğer oyuncular bu listeyi görmez.
- Geçersiz ve korunan oyuncular hedef düğmesi olarak çıkmaz. Bağlantı kurulunca eski bağlantı uyarısı silinir.
- Klavye taslağı alan odaktan çıkınca kaydolur. Odaktan çıkmadan yenilemek yazılmamış harfleri düşürebilir.
- Eski faz oyunuyla kaydedilmiş oda bu sürümde açılmaz.
- 9 Aralık 2026 tarayıcı kontrolü: oda XGG6JM, iki sekme, onay, Bora’nın gizli yorumu, sıra Ada’ya geçti. Kart yardımı kartın dışında kategori ve nedeni gösterdi. Oda sahibi sayfayı yenileyince olay listesi duruyordu. Üçüncü sekme açılmadı. Kazanan düğmesi el panelinin altında kalırsa orta sütunu kaydır.

## Hata bildirimi

Kısa bir not yeter. Mümkünse şunları yaz:

- Oda kodu ve oyuncu sayısı
- Sıra kimdeydi, faz neydi
- Hangi karta basıldı ve beklenen sonuç
- Ekranda görünen Türkçe uyarı
- Sayfa yenilendi mi, biri koptu mu
- Tarayıcı ve yaklaşık saat
