# Kart kataloğu
164 özgün tweet, 558 yorum kartı (472 yazılı, 86 caps) ve 60 özel kart. Her maç bu yorumlardan 240 tanesini seçer ve 60 özel kartla karıştırır. Oynanabilir deste 300 karttır: yüzde 80 yorum, yüzde 20 özel kart. Tweet destesi katalogdaki 164 tweetin tamamıdır. Viral oldu en fazla 2 kopyadır. İçerik Türkçe; ilişki, aile, ekonomi, iş, absürt gündem ve argo karışık. Gerçek kişilere yönelik saldırı veya kişisel veri kullanma. Aşağıdaki örnek tam içerik destesi değildir.

Görselli içerik: `comments.json` kaydına `"image": "kedi-saskin.webp"` eklenirse kart caps olarak çizilir; `text` görseli anlatır ve ekran okuyucuda okunur. `tweets.json` kaydında `"image"` ile birlikte `"imageAlt"` zorunludur; gönderi fotoğraflı görünür, `text` altyazıdır. Dosyalar `apps/web/public/media/` altına konur; ad yalnız küçük harf, rakam ve tire içerir, uzantı `webp`, `png` veya `jpg` olur. Yalnız kullanım hakkı olan görselleri ekle. `media.test.ts` eksik dosyayı ve açıklamasız gönderiyi yakalar.

Videolu gönderi: `tweets.json` kaydında `"video": "kedi-dusuyor.mp4"` ile birlikte `"imageAlt"` zorunludur; `"image"` isteğe bağlı kapaktır. Klip 3–5 saniye, tek cümle, H.264 `mp4` ve en fazla 2 MB olmalıdır. Sessiz ve tekrarlı oynar; oyuncu sesi açabilir ve durdurabilir. Animasyonlar kapalıysa kendiliğinden başlamaz.

Yalnız caps modu: bir dilin destesinde en az 30 görselli yorum olunca lobide ve tek oyunculuda kendiliğinden görünür. Türkçe destede `comment_473`–`comment_558` capslerdir ve normal desteye de karışır; İngilizce destede henüz caps yoktur. Kaynakları `meme-review/manifest.json` içindedir.

İngilizce deste: `packages/content/en/` içinde 100 tweet (`en_tweet_001`…) ve 288 yorum (`en_comment_001`…) vardır. Çeviri değildir; genel internet mizahına göre, küfürsüz ve gerçek kişilere değinmeden yazılmıştır. Kimlikleri Türkçe desteyle çakışmaz. Özel kartlar ve adetleri ortaktır. İngilizce özel kart adları: Pile-on (Linç), Gone viral (Viral oldu), Damage control (Linç Savar), Block (Engelle), Edit, DM inbox (DM kutusu), New topic (Gündem değişti), Keyboard warrior (Klavye delikanlısı), Pin to top (Başa sabitle), Shadowban (Gölge ban), Retweet, Unfollow (Takipten çık), Hacked (Hesap çalındı), Community note (Topluluk notu), Blue check (Mavi tik), U-turn (U dönüşü), Double post (Flood). “Son Yorum!” çağrısı “Last Comment!” olur; oyunun adı değişmez.

| ID | Kart | Adet | Etki |
|---|---|---:|---|
| attack_two | Linç | 6 | Hamle ve reaksiyon. Hedefe +2, zincirlenebilir |
| attack_four | Viral oldu | 2 | Hamle ve reaksiyon. Hedefe +4, zincirlenebilir |
| shield | Linç Savar | 5 | Reaksiyon. Açık saldırı zincirini iptal eder |
| block | Engelle | 4 | Hamle. Hedefin sonraki normal sırasını bir kez atlatır |
| edit | Edit | 4 | Hamle. En fazla iki kartı değiştirir |
| dm | DM kutusu | 4 | Hamle. Hedefle rastgele birer kart değişir |
| trend | Gündem değişti | 3 | Hamle. Yeni tweete geçer, kilitli yorumlar döner |
| keyboard | Klavye delikanlısı | 4 | Yorum desteği. Kendi yorumunu yaz |
| pin | Başa sabitle | 3 | Yorum desteği. Kazanılırsa ek bir kart atılır |
| shadow | Gölge ban | 3 | Hamle. Bu tweette hedefin normal özel kartını keser |
| retweet | Retweet | 3 | Kopyalanan etkinin kategorisini alır |
| unfollow | Takipten çık | 4 | Hamle. Seçilen bir kart hedefe verilir |
| hacked | Hesap çalındı | 2 | Hamle. Kalan eller değişir |
| note | Topluluk notu | 3 | Hamle. Kilitli yorum sahibine geri verilir |
| verified | Mavi tik | 4 | Hamle ve reaksiyon. Bu tweette hedefli özel kart işlemez; saldırıya cevapta cezayı aynen sıradaki uygun oyuncuya geçirir |
| reverse | U dönüşü | 3 | Hamle. Yönü çevirir; iki rakipte sırayı da atlatır |
| flood | Flood | 3 | Yorum desteği. İki yorum ayrı ayrı yarışır |

Örnek yorum: “Sizin hiç mi normal bir derdiniz yok?”

İçerik şeması: `{id, type, text, tags, effectId?, copyCount?}`. Kart örneği kimliği (instanceId) içerik kimliğinden ayrıdır. 164 tweet ve 558 yorum `packages/content` içindedir. Tweet ve yorum metinleri kendi kataloğu içinde tektir; aynı metin hem tweet hem yorum olarak ayrı kimlikle bulunabilir. Katalogdan çıkarılan kimlik yeniden kullanılmaz (`tweet_074`, `tweet_137`, `tweet_142`). Maç, yorum kataloğundan 240 kart seçer. Özel kart adetleri katalogla aynı kalır.
