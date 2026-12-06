# UI/UX
Onaylanan masaüstü düzeni: koyu oyun masası, sol oyuncular, merkez tweet ve desteler, sağ olay geçmişi (yalnız oda sahibi), alt el ve hamle butonları. Mor vurgu; yorum yeşil, saldırı kırmızı, özel efekt mor/mavi; renk tek başına anlam taşımaz.

```
+ SON YORUM! ---------------- Tur / Oda / Ayarlar +
| Oyuncular |       Ortak tweet       | Oyun logu |
| sıra, el  |       çek / atık        | olaylar   |
|-----------+-------------------------+-----------|
| Elindeki kartlar (yatay)          Çek / Pas     |
+-------------------------------------------------+
```
Mobil: üst başlık, yatay oyuncular, tweet, durum/log açılır paneli, yatay el, alt sabit aksiyonlar. 16 oyuncu için scroll. Kart detay modalı, hedef seçici, saldırı yanıtı modalı, Son Yorum ve ihbar kontrolleri, reveal sonrası isimli yorumlar, sahip kazanan/skip kontrolleri, seyirci modu. Geç katılım onayı ve reconnect göstergesi. Animasyon/ses kapatılabilir; reduced motion, klavye erişimi, görünür focus, kontrast, screen reader durum duyuruları. Koyu/açık tema.

## Sayfalar
| Route | İçerik |
|---|---|
| / | Hero, kart örnekleri, oda oluştur/katıl, 2–16 kişi, üyelik yok, nasıl oynanır, footer |
| /create | Takma ad, oda ayarları, varsayılan sınırsız süre |
| /join | Kod, takma ad, onay bekleme |
| /room/:code | Lobi, kopyalanabilir davet, oyuncular, sahip başlatır |
| /room/:code/play | Oyun masası |
| /room/:code/results | Dereceler, kalan kartlar, rövanş; istatistikler öneri |
| /rules | Hızlı başlangıç, tur, saldırılar, Son Yorum, ev kuralları |
| /cards | 17 kartın açılır detayları ve etkileşimleri |
| /faq | Sık sorulan sorular |
| /about | Proje hikayesi, geliştirici, teknoloji; linkler onaylıysa |
| /contact | Hata, kart, özellik, içerik, diğer; opsiyonel e-posta, mesaj |
| /privacy, /terms | Gerçek veri işleme ve koşullar; yayın öncesi doğrulama |
| /changelog | Sürüm geçmişi |
| * | 404: Aradığın gönderi sahibi tarafından silinmiş olabilir. |

Landing hero: “Herkesin bir fikri var. Senin bir de kartların var.” CTA: Oda oluştur / Odaya katıl. Üç adım: Tweeti oku, yorumunu seç, ortalığı karıştır. Footer kurallar, hakkında, iletişim, gizlilik, koşullar. Kurallar oyun içi modalda da erişilebilir. İçerik önerileri otomatik desteye eklenmez. Hata, yükleme, boş durum, bağlantı kopması ve yeniden bağlanma tasarlanır. Tasarım taslakları uygulama değil; mobil ve landing ayrıntıları öneridir.
