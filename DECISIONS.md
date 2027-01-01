# Onaylı karar kaydı

Bu dosyanın oyun akışı, 8 Aralık 2026’da onaylanan `GAME_DESIGN_V1.md` ile emekliye ayrıldı. Aşağıdaki faz penceresi, pas, takas ve “sonraki tur” maddeleri canlı oyunu anlatmaz. Oda, gizlilik ve V1’in değiştirmediği ürün kararları durur. Çelişen bir oyun kuralında V1 geçerlidir.

Kullanıcı tarafından 6 Aralık 2026'da onaylanmıştır. Bu dosya OPEN_DECISIONS önerilerinin yerini alır. Değişiklikler yalnızca kullanıcı onayıyla yapılır.

## Tur akışı ve limitler
| Konu | Karar |
|---|---|
| Özel hamle fazı sonu | Masa dönmez. Herkes elinden bir mor kart oynar ya da pas geçer; hepsi bitince pencere kapanır. |
| Aktif özel kart limiti | Oyuncu başına turda 1 aktif özel kart. Saldırı zincirine yanıt (Linç, Viral oldu ile yönlendirme) ve Linç Savar limit dışıdır. Başa sabitle her zaman limit dışıdır; başka bir aktif kartla (örn. Flood) birlikte oynanabilir. Seçim ve geç faz kartları aynı limiti kullanır. |
| Kart zamanlaması | Mor özel kart ve yeşil yorum ilk elden, aynı anda, elin içinden atılır. Sıra beklenmez. Yorum gizlidir. Klavye delikanlısı, Flood ve Başa sabitle yorumla birlikte gizlidir. Herkes mor kartını oynayınca veya pas geçince, yorumunu kilitlemiş herkes varsa doğrudan açıklanır; kilitlemeyenler kalan seçimde tamamlar. Topluluk notu açıklamadan sonra, o pencerede sıra vardır. Edit seçime ayrılmış kartı kullanamaz. Takipten çık, DM veya Hesap çalındı seçime ayrılmış kartı elden çıkarırsa etkilenen oyuncunun tüm gizli seçimi atomik olarak iptal edilir ve yeniden seçim yapmasına izin verilir; kart ya da yorum içeriği açığa çıkmaz. Aktif kart hakkı ve cezalar sıfırlanmaz. |
| Geç faz penceresi | Açıklamadan sonra Topluluk notu için ayrı oyna/geç penceresi; normal sıra yönüyle her aktif oyuncu bir kez sıra alır; aktif kart limiti geçerlidir. Pencere yalnızca açıklanmış en az bir yorum varsa ve engellenmemiş bir oyuncunun elinde Topluluk notu varsa açılır; aksi halde atlanır. Açıldığında herkes elle oynar veya pas geçer (otomatik pas yok). |
| Gönüllü çekim / takas | Özel kart penceresinde herkes kendi hakkını kullanır; sıra gerekmez. Yorum seçiminde de yapılabilir. Tur başına toplam 1 hak (çekim veya takas). |
| Takas doğrulaması | Oyuncu istediği özel kartı takas edebilir; motor kartın kullanılabilirliğini kontrol etmez. |
| Yorum fazında pas | Serbest. Pas geçen yarışmaz, kart çekmez. |
| Elinde yorum olmayan oyuncu | Gönüllü çekim hakkını kullanabilir; yorum gelirse oynayabilir, gelmezse pas geçer. Ek ceza yok. |
| "Sonraki tur" | Engelle, Gölge ban ve Mavi tik, kartın oynandığı turdan sonraki turun tamamında geçerlidir. |
| Özel hamle süresi | Oda ayarlarına eklenir (varsayılan sınırsız). Süre dolunca otomatik pas. |
| Tweet destesi tükenmesi | Kullanılmış tweet'ler karıştırılıp yeniden deste olur. |
| İlk tur başlatıcısı | İlk katılan oyuncu (genelde oda sahibi). |

## U dönüşü
| Konu | Karar |
|---|---|
| Yön | Yönü tersine çevirir. Yön kalıcıdır; sonraki turun başlatıcısı ve Topluluk notu sırası bu yöne göredir. |
| Yeniden sıra | Özel kartlar elden atıldığı için U dönüşü yeni bir tur açmaz ve kart hakkını yenilemez. |

## Özel kartlar
| Kart | Karar |
|---|---|
| Saldırı zinciri | Yalnızca o anki hedef yanıt verir: kabul, +2/+4 ile yönlendirme veya Linç Savar. Kendine, derece almış oyuncuya veya Mavi tik korumasındaki oyuncuya yönlendiremez. Zincir önceki hedefe dönebilir. Zincir bitince masa dönmez; elden atmaya devam edilir. |
| Mavi tik | Yalnızca oynayan oyuncuyu korur. Sonraki turda tüm hedefli olumsuz etkileri engeller: saldırı, Engelle, Gölge ban, DM kutusu, Hesap çalındı, Takipten çık, Topluluk notu. Korunan oyuncu hedef seçilemez; komut reddedilir, kart elde kalır. |
| Gölge ban | Hedef sonraki turda Linç Savar ve zincirde +2/+4 yönlendirme dışında hiçbir özel kart oynayamaz (Klavye delikanlısı, Flood, Başa sabitle ve Topluluk notu dahil). Takas ve gönüllü çekim serbesttir. Son kartı Linç Savar olan hedef, saldırı yokken de bu kartı oynayıp bitirebilir; kart savunma etkisi uygulamaz. |
| Engelle | Hedef sonraki turda özel hamle sırasını, yorum seçimini ve Topluluk notu penceresini atlar; yorum çekme cezası almaz. Saldırıya hedef olabilir ve savunma yapabilir. |
| Retweet | Aynı turdaki son geçerli özel kart etkisini kopyalar; hedefi Retweet'i oynayan seçer. Viral oldu, Retweet ve Linç Savar kopyalanamaz. Faz ve hedef doğrulaması kopyalanan etkiye göre yapılır. Retweet, kopyaladığı etki olarak kayda geçer; sonraki Retweet o etkiyi kopyalayabilir. Elden atılır, saldırı zincirine yanıt olamaz. |
| Topluluk notu | Hedef, kendisi dışında açıklanmış yorumu olan bir oyuncudur; Klavye delikanlısı yorumu da hedeflenebilir (hedef yerine elinden gerçek bir yorum seçer). Hedefin seçilmiş yorumu atığa gider; hedef yeni yorumu gizlice seçer, sonra yeniden açıklanır. Alternatif yorum yoksa gönüllü çekim hakkı (kullanılmamışsa) otomatik kullanılır; yine yoksa eski yorumuyla devam eder. Flood oynamış hedefte hangi yorumun değişeceğini Topluluk notunu oynayan seçer. |
| Klavye delikanlısı | Özel kart tüketilir, sanal yorum oluşturulur. Metin en fazla 200 karakter, düz metin. Kaybederse 1 kart çekilir; kazanırsa ek fiziksel yorum eksilmez. |
| Başa sabitle | Tur kazanılırsa sonuç aşamasında elden herhangi bir kart (yorum veya özel) ek olarak atılır. Kazanılamazsa (veya kazanan yoksa) kart yine tüketilir; yerine kart çekilmez. |
| Edit | Edit dışında tam 2 kart gerekir; seçilen 2 kart atılır, 2 kart çekilir. |
| DM kutusu | DM kartı tüketildikten sonra her iki elde en az 1 kart gerekir; seçime ayrılmış kartlar dahil birer rastgele kart takas edilir. Ayrılmış kart seçilirse ilgili gizli seçim atomik olarak iptal edilir. |
| Takipten çık | Seçime ayrılmış kart dahil eldeki herhangi bir kart verilebilir. Ayrılmış kart verilirse oyuncunun gizli seçimi atomik olarak iptal edilir. El sıfırlanırsa bekleyen etkiler çözüldükten sonra derece alınır. |
| Hesap çalındı | Kart tüketildikten sonra kalan eller atomik olarak değişir. Her iki oyuncunun mevcut gizli seçimi iptal edilir; aktif kart hakkı ve cezaları korunur. Son Yorum ve bitiş yeniden kontrol edilir. |

## Son Yorum ve bitiş
| Konu | Karar |
|---|---|
| Bildirim | El 1'e inince "Son Yorum!" bildirimi açılır. Oyuncu bildirene kadar her aktif oyuncu ihbar edebilir. İhbar penceresi bir sonraki faz geçişinde kapanır. Yakalanan oyuncu +2 çeker. |
| Yanlış ihbar | İhbar eden +2 çeker (oyuncu zaten bildirmişse, eli 1 değilse veya pencere kapalıysa). |
| Başkasının etkisi | Başkasının etkisiyle (örn. Hesap çalındı) eli 1'e inen oyuncu bildirmiş sayılır. |
| Son kart | Eli sıfıra inen oyuncu, o hamle biter bitmez derece alır ve seyirci olur; saldırı zinciri sürse bile artık hedef seçilemez. Masada sonucu beklenen yorumu olan oyuncu bitirmiş sayılmaz (kartı ancak turu kazanırsa elinden çıkar). |
| Kart sayımı | Son Yorum ve bitiş için oyuncunun kartları = elindekiler + masada çözülmeyi bekleyen kendi kartları. |
| Eşzamanlı bitiş | Hamle sırasında önce olan oyuncu (etkiyi başlatan / sırada önce gelen) sıralamada üsttedir. |
| Deste tükenmesi | Atık dahil kart kalmazsa olabildiği kadar çekilir; kalan borç silinir ve logda açıkça gösterilir. |

## Oda ve bağlantı
| Konu | Karar |
|---|---|
| Geç katılım | Sahip onayıyla sonraki turda 5 yorum + 1 özel. İlk derece verildikten sonra kapanır. Destede yeterli kart yoksa istek bekletilir/reddedilir. |
| Sahip devri | Sahip koptuktan 30 saniye sonra otomatik: en erken katılan bağlı aktif oyuncu, yoksa bağlı seyirci. Eski sahip normal oyuncu olarak döner. Sahip yetkiyi elle de devredebilir. |
| Olay listesi | Yalnız güncel oda sahibine gönderilir ve onda görünür. Sahip değişince yeni sahip sonraki olayları görür. |
| Kopuk oyuncu | Kopmadan 30 saniye sonra: özel hamle sırası, Topluluk notu sırası ve yorum seçimi otomatik pas; saldırı hedefiyse ceza otomatik kabul; Topluluk notu hedefiyse eski yorum kalır; Başa sabitle ile kazandıysa rastgele bir kart atılır. El korunur. |
| Katılım | Lobide dahil her katılım oda sahibinin onayını gerektirir (en fazla 16 oyuncu). Oyun başladıktan sonraki geç katılım da onaylıdır. |
| Geç katılım kartları | 5 yorum + 1 özel çekme destesinden verilir; yetmezse atık karıştırılıp dahil edilir. İkisinde birlikte yeterli kart yoksa istek bekletilir. Yeni oyuncu oturma sırasının sonuna eklenir. |
| Takma ad | 2–16 karakter, baş/son boşluk kırpılır, aynı odada büyük/küçük harf duyarsız benzersiz. |
| Oda kodu | 6 karakter, büyük harf ve rakam; karışan karakterler (0/O, 1/I/L) hariç. Güvenli rastgele üretilir. |
| Tüm oyuncular kopuk | Oda duraklar (PAUSED). Son oyuncunun koptuğu anda süreli bekleyişlerin kalan süresi korunur; tekrar bağlantı ve desteklenen sunucu yeniden başlatmalarında kesinti süresi deadline'a eklenir. Sınırsız süre değişmez. |
| Bilinçli ayrılma | DNF olarak işaretlenir, sıralamada en alta yazılır, eli atığa gider. |
| Oda ömrü (TTL) | Herkes koptuğunda oda 2 saat saklanır. |
| Zaman aşımı | Özel hamlede pas, seçimde pas, saldırıda kabul. Topluluk notu sırası özel hamle süresini kullanır ve otomatik pas geçer. Topluluk notu hedefinin yeniden seçimi ve Başa sabitle ek atımı seçim süresini kullanır; süre dolunca sırasıyla eski yorum kalır / rastgele kart atılır. Tartışma süresi dolunca yalnızca uyarı; kararı oda sahibi verir. |
| Seyirci | Yalnızca elini bitirip derece alan oyuncular; dışarıdan seyirci katılımı yok. Oyun komutu veremez; sahip yetkisi ayrıdır. |
| Rövanş | Oyun bittikten sonra yeni oyuncular yeniden katılım isteği gönderebilir; sahip 16 kişilik kapasite içinde onaylayabilir. Tamamlanmış oyunun sıralaması rövanş başlayana kadar değişmez. Rövanş aynı oda ve ayarlarla, sıfırlanmış oyun ve karıştırılmış desteyle başlar; sahip başlatır. |

## İletişim
| Konu | Karar |
|---|---|
| Kanal | notdepressedeveloper@gmail.com. Form bu adrese iletmez; kayıt veritabanındadır. Adres sitede doğrudan yazmak için durur. |
| Saklama | Form kayıtları 365 gün sonra silinir. Süre bir yasal zorunluluk değil, seçilen üründür. |
| Geliştirici adresi | https://notdepressedeveloper.github.io/tr/ |

## Geçici yorumlar (playtest sonrası gözden geçirilecek)
| Konu | Uygulama |
|---|---|
| Retweet'in "son etkisi" | Yalnızca sırayla açık oynanan kartlar (özel hamle kartları, zincir yanıtları, Topluluk notu) kayda geçer; seçimde gizli oynanan Klavye/Flood/Başa sabitle geçmez. Retweet yorum seçiminde oynanamaz. |
| Klavye yorumuna Topluluk notu | Giriş normal yoruma dönüşür: kazanırsa yorum kartı da atılır, kaybederse 1 kart çekilir. |
| İki oyunculu U dönüşü | Ayrı bir tekrar hakkı yok. U dönüşü yalnızca yönü çevirir; iki kişide de masa dönmez. |
| İhbar hakkı | Engellenmiş oyuncular da Son Yorum ihbarı yapabilir. |

## Geliştirme
| Konu | Karar |
|---|---|
| Veritabanı testleri | Yerelde Docker Compose ile gerçek PostgreSQL; CI'da PostgreSQL servisi. |
| Yer tutucu içerik | Katalog 164 tweet ve 558 yorumdur (86’sı caps). Her maç 240 yorum seçer. Özel kart adetleri katalogla aynıdır (60). |
