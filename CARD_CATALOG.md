# Kart kataloğu
100 özgün tweet, 240 özgün yorum, 66 özel kart = 406 kart. Özel kartların önceki 15 türü toplam 60 adettir; yeni iki türle 66. Adetler playtest ile değişebilir; Viral oldu en fazla 2 kopya. İçerik Türkçe; ilişki, aile, ekonomi, iş, absürt gündem ve argo karışık. Gerçek kişilere yönelik saldırı veya kişisel veri kullanma. Aşağıdaki örnekler tam içerik destesi değildir.

| ID | Kart | Adet | Etki |
|---|---|---:|---|
| attack_two | Linç | 8 | Hedefe +2, zincirlenebilir |
| attack_four | Viral oldu | 2 | Hedefe +4, zincirlenebilir |
| shield | Linç Savar | 8 | Mevcut saldırı zincirini iptal eder |
| block | Engelle | 4 | Hedef sonraki turu atlar |
| edit | Edit | 4 | Elden iki kartı değiştir |
| dm | DM kutusu | 3 | Hedefle rastgele birer kart takas et |
| trend | Gündem değişti | 3 | Ortak tweeti değiştir |
| keyboard | Klavye delikanlısı | 4 | Kendi yorumunu yaz |
| pin | Başa sabitle | 3 | Tur kazanılırsa ek bir kart at |
| shadow | Gölge ban | 4 | Hedef sonraki tur aktif özel kart kullanamaz |
| retweet | Retweet | 3 | Son geçerli özel kart etkisini kopyala |
| unfollow | Takipten çık | 4 | Seçtiğin bir kartı başka oyuncuya ver |
| hacked | Hesap çalındı | 2 | Hedefle tüm elleri değiştir |
| note | Topluluk notu | 4 | Hedef seçtiği yorumu değiştirir |
| verified | Mavi tik | 4 | Sonraki tur boyunca koruma |
| reverse | U dönüşü | 3 | Özel hamle yönünü tersine çevir |
| flood | Flood | 3 | İki yorum oynat; kazanırsa ikisi eksilir, kaybederse ikisi yenilenir |

Örnek tweet: “Evden çalışıyorum diye ailem bütün kargoları bana yönlendirmiş.”
Örnek yorumlar: “Bunun için ayrı bir departman kurulmalı.” / “Sizin hiç mi normal bir derdiniz yok?” / “Kaynak: aile WhatsApp grubu.”

İçerik şeması: `{id, type, text, tags, effectId?, copyCount?}`. Kart örneği kimliği (instanceId) içerik kimliğinden ayrıdır. 100 tweet ve 240 yorum `packages/content` içindedir. Metinler kullanıcı incelemesi bekler; beğenilmeyen satır değiştirilir, adetler katalogla aynı kalır.
