# Kart kataloğu
100 özgün tweet, 240 özgün yorum ve 60 özel kart. Oynanabilir deste 300 karttır: yüzde 80 yorum, yüzde 20 özel kart. Viral oldu en fazla 2 kopyadır. İçerik Türkçe; ilişki, aile, ekonomi, iş, absürt gündem ve argo karışık. Gerçek kişilere yönelik saldırı veya kişisel veri kullanma. Aşağıdaki örnekler tam içerik destesi değildir.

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
| verified | Mavi tik | 4 | Hamle. Bu tweette hedefli özel kart işlemez |
| reverse | U dönüşü | 3 | Hamle. Yönü çevirir; iki rakipte sırayı da atlatır |
| flood | Flood | 3 | Yorum desteği. İki yorum ayrı ayrı yarışır |

Örnek tweet: “Evden çalışıyorum diye ailem bütün kargoları bana yönlendirmiş.”
Örnek yorumlar: “Bunun için ayrı bir departman kurulmalı.” / “Sizin hiç mi normal bir derdiniz yok?” / “Kaynak: aile WhatsApp grubu.”

İçerik şeması: `{id, type, text, tags, effectId?, copyCount?}`. Kart örneği kimliği (instanceId) içerik kimliğinden ayrıdır. 100 tweet ve 240 yorum `packages/content` içindedir. Metinler kullanıcı incelemesi bekler; beğenilmeyen satır değiştirilir, adetler katalogla aynı kalır.
