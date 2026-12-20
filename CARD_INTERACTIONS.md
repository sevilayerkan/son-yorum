# Kart etkileşimleri
Kesin kurallar `DECISIONS.md` dosyasındadır.

| Durum | Sonuç |
|---|---|
| +2 ardından +4 | Bekleyen ceza 6; yeni hedef seçilir |
| +4 ardından +2 | Bekleyen ceza 6 |
| Zincir önceki hedefe döner | Geçerli; aktif hedef yeniden yanıt verir |
| Zincirde Linç Savar | Tüm mevcut ceza sıfırlanır; oynanan kartlar atılır |
| Zincirde Mavi tik | Hedef korunur; toplam ceza artmadan sıra yönündeki ilk uygun oyuncuya geçer. Korunan, bitiren, ayrılan ve bağlantısı kopan atlanır. Uygun kimse yoksa zincir iptal olur. Retweet hafızası değişmez |
| Aynı hedefe ikinci bağımsız saldırı | Geçerli, yeni zincir |
| Mavi tik ve hedefli olumsuz etki | Korunan oyuncu hedef seçilemez (zincir yönlendirmesi dahil); komut reddedilir, kart elde kalır |
| Retweet ve Viral oldu / Retweet / Linç Savar | Kopyalanamaz |
| Gölge ban ve saldırı | Linç Savar ve +2/+4 yönlendirmesi serbest |
| Gündem değişti | Yalnızca özel hamle fazında, yorum seçiminden önce |
| Topluluk notu ve alternatif yok | Çekim hakkı kullanılmamışsa otomatik çekilir; yine yorum yoksa eski yorum kalır |
| Topluluk notu ve Klavye yorumu | Hedef sanal yorum yerine elinden gerçek yorum seçer; giriş artık normal yorum sayılır |
| Flood ve Başa sabitle | Birlikte oynanabilir (Başa sabitle limit dışı); kazanırsa iki yorum + bir ek kart atılır |
| Başa sabitle ve kayıp | Kart tüketilir, yerine kart çekilmez |
| Retweet ve Retweet | İkinci Retweet, ilkinin kopyaladığı etkiyi kopyalar |
| Son kartla saldırı | Saldıran o an derece alır; zincir başka hedeflerle sürer |
| Engelle ve ceza | Atlanan tur için yorum çekme cezası yok; saldırıya hedef olabilir ve savunabilir |
| Hesap çalındı / DM / Takipten çık | Seçime ayrılmış kart dahil olabilir. Etkilenen gizli seçimin tamamı atomik iptal edilir; kart/yorum açılmaz, yeniden seçim yapılabilir, aktif kart hakkı ve cezalar korunur. Son Yorum ve bitiş yeniden kontrol edilir. Başkasının etkisiyle eli 1'e inen bildirmiş sayılır |
| U dönüşü | Yalnız yön değişir ve kalıcıdır; masa yeniden dönmez, aktif kart hakkı yenilenmez. İki oyuncuda da ek sıra doğmaz |
| Takas ve boş deste | Atık dahil kullanılabilir kart yoksa işlem reddedilir; kart kaybolmaz |

Saldırı örneği: A, B'ye +2; B, C'ye +4; C, A'ya +2. A kabul ederse 8 çeker. A Linç Savar oynarsa hiç kimse ceza kartı çekmez. Zincir çözülünce sıra zinciri başlatan A'dan sonraki oyuncuya geçer.

Motor her etki için phase, actor, target, kart sahipliği, durum etkileri, yeterli kart ve bekleyen işlem kontrollerini yapmalıdır. Reddedilen komut hiçbir state değişikliği yaratmamalıdır. Gizli kart içeriği loglanmaz.
