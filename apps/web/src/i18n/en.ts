/** English texts, keyed by the Turkish source text. See `t` for holes, plurals and `##` notes. */
export const EN: Readonly<Record<string, string>> = {
  'Kullanım ölçümü': 'Usage measurement',
  Reddet: 'Decline',
  'Kabul et': 'Accept',
  'Sayfa ve görünüm tercihlerini ölçmek için onayın gerekir.':
    'We need your consent to measure page and display preferences.',
  Gizlilik: 'Privacy',
  'Ana sayfa': 'Home',
  'Odaya bağlanılıyor…': 'Connecting to the room…',
  'Ses laboratuvarı açılıyor…': 'Opening the sound lab…',
  'Oyun hissi laboratuvarı açılıyor…': 'Opening the game feel lab…',
  'Rapor hazırlanıyor…': 'Preparing the report…',
  'Klavye açıkken bu kart seçilmez.': 'You can’t pick this card while you’re typing.',
  'Yorumun bu tweet için kilitli.': 'Your comment is locked in for this tweet.',
  'Sıra sende değil.': 'It’s not your turn.',
  'Yorum kartı bu aşamada oynanmaz.': 'Comment cards can’t be played in this phase.',
  'Gölge ban bu tweette bu kartı engelliyor.': 'Shadowban blocks this card for this tweet.',
  'Kopyalanacak bir etki yok. Son kartınsa yine de bitirebilirsin.':
    'There’s no effect to copy. If it’s your last card, you can still finish with it.',
  'Flood için elde en az iki yorum gerekir.':
    'Double post needs at least two comments in your hand.',
  'Başa sabitle için elde en az bir yorum gerekir.':
    'Pin to top needs at least one comment in your hand.',
  'Mavi tik bu tweette zaten sende.': 'You already have a Blue check for this tweet.',
  'Bu kart şu anda oynanamaz.': 'You can’t play this card right now.',
  'Yorum. {0}': 'Comment. {0}',
  'Bu kartı yollarsın.': 'You send this card.',
  'Şu an kopyalanacak bir etki yok.': 'There’s no effect to copy right now.',
  'Şu an kopyalanan etki: {0}. Kategori: {1}.': 'Effect it copies right now: {0}. Category: {1}.',
  'Son açık kart: {0}. {1}. {2}': 'Top card: {0}. {1}. {2}',
  Hamle: 'Action',
  Reaksiyon: 'Reaction',
  'Yorum destek': 'Comment support',
  Dinamik: 'Dynamic',
  'Kartların dili': 'Card language',
  'Sunucuya bağlanılamadı. Sunucu çalışıyor mu?': 'Can’t reach the server. Is it running?',
  'Bu hesap başka bir sekmede açıldı.': 'This seat was opened in another tab.',
  'Katılım isteğin reddedildi.': 'Your request to join was declined.',
  'Odadan ayrıldın.': 'You left the room.',
  Linç: 'Pile-on',
  'Viral oldu': 'Gone viral',
  'Linç Savar': 'Damage control',
  Engelle: 'Block',
  Edit: 'Edit',
  'DM kutusu': 'DM inbox',
  'Gündem değişti': 'New topic',
  'Klavye delikanlısı': 'Keyboard warrior',
  'Başa sabitle': 'Pin to top',
  'Gölge ban': 'Shadowban',
  Retweet: 'Retweet',
  'Takipten çık': 'Unfollow',
  'Hesap çalındı': 'Hacked',
  'Topluluk notu': 'Community note',
  'Mavi tik': 'Blue check',
  'U dönüşü': 'U-turn',
  Flood: 'Double post',
  Sıra: 'Turns',
  Değerlendirme: 'Judging',
  'Oyun bitti': 'Game over',
  'Bu istek geçersiz.': 'That request isn’t valid.',
  'Çok hızlı gidiyorsun, bir saniye bekle.': 'You’re going too fast. Wait a second.',
  'Oda bulunamadı.': 'Room not found.',
  'Oturum geçersiz. Yeniden katıl.': 'Your session isn’t valid. Join again.',
  'Önce odaya katıl.': 'Join a room first.',
  'Bu takma ad odada kullanılıyor.': 'That nickname is already taken in this room.',
  'Oda dolu.': 'The room is full.',
  'Bunu yalnız oda sahibi yapabilir.': 'Only the host can do that.',
  'Onay bekleyen oyuncular hamle yapamaz.': 'Players waiting for approval can’t make moves.',
  'Oyun başladıktan sonra ayar değişmez.': 'Settings can’t change after the game starts.',
  'Başlamak için en az 2 oyuncu gerekir.': 'You need at least 2 players to start.',
  'Bu oda tek oyunculu. Başkası katılamaz.': 'This is a solo room. Nobody else can join.',
  'Oyun durduruldu. Oda sahibi devam ettirince oynayabilirsin.':
    'The game is paused. You can play once the host resumes it.',
  'Masa güncellendi, hamleni tekrar dene.': 'The table has changed. Try your move again.',
  'Bu oda bu sürümle açılamıyor.': 'This room can’t be opened with this version.',
  'Geç katılım kapandı.': 'Late joining has closed.',
  'Önce saldırı yanıtlanmalı.': 'The attack has to be answered first.',
  'Bu tur çekme hakkın bitti.': 'You’ve already drawn this turn.',
  'Çekilecek kart kalmadı.': 'There are no cards left to draw.',
  'Bu kart elinde değil.': 'That card isn’t in your hand.',
  'Bu tur aktif kart hakkın bitti.': 'You’ve already played a card this turn.',
  'Kopyalanacak bir etki yok.': 'There’s no effect to copy.',
  'Yorum 1 ile 280 karakter arasında olmalı.': 'A comment must be 1 to 280 characters long.',
  'Bu ihbar geçersiz. Ceza uygulanmadı.': 'That report isn’t valid. No penalty was given.',
  'Önce açık seçimi bitir.': 'Finish the open choice first.',
  'Açık bir seçim yok.': 'There’s no open choice.',
  'Önce çektiğin karta karar ver.': 'Decide what to do with the card you drew first.',
  'Bu oyuncu mavi tik ile korunuyor.': 'That player is protected by a Blue check.',
  'Gölge ban yüzünden bu kartı oynayamazsın.': 'You can’t play this card while shadowbanned.',
  'Bu hedef seçilemez.': 'You can’t pick that target.',
  'Seçim bu karta uymuyor.': 'That choice doesn’t fit this card.',
  'Seçimini kilitledin.': 'You’ve already locked in your choice.',
  'Bu kart için elde yeterli kart yok.': 'You don’t have enough cards for this.',
  'Şu an Son Yorum diyemezsin.': 'You can’t call Last Comment right now.',
  'Kazanan, yorumu açıklanmış biri olmalı.':
    'The winner must be someone whose comment was revealed.',
  'Bu oyuncu artık oyunda değil.': 'That player is no longer in the game.',
  'Bu hamle şu anda yapılamaz.': 'You can’t make that move right now.',
  'Yanıtlanacak saldırı yok.': 'There’s no attack to answer.',
  'Saldırıyı yalnız hedef yanıtlar.': 'Only the target can answer an attack.',
  'Ayrılmadan önce sahipliği devret.': 'Hand over the room before you leave.',
  'Bu oyunda oylama yok.': 'This game has no voting.',
  'Oylama sürerken kazanan seçilemez.': 'You can’t pick a winner while voting is open.',
  'Oylama kapandı.': 'Voting has closed.',
  'Oyun duraklatıldı. Oylama bağlantı dönünce sürer.':
    'The game is paused. Voting continues when the connection is back.',
  'Bu oylamada oy hakkın yok.': 'You don’t have a vote in this round.',
  'Oyunu zaten verdin. Oy değiştirilemez.': 'You’ve already voted. Votes can’t be changed.',
  'Yalnız eşit oy alan yorumlardan biri seçilebilir.':
    'You can only pick one of the tied comments.',
  'Oylama için en az 3 bağlı oyuncu gerekir.': 'Voting needs at least 3 connected players.',
  'Oyun başladı.': 'The game started.',
  'Tur {0} başladı.': 'Round {0} started.',
  'Aşama: {0}.': 'Phase: {0}.',
  'Sıra {0} oyuncusunda.': 'It’s {0}’s turn.',
  '{0} pas geçti.': '{0} passed.',
  '{0} topluluk notu oynamadı.': '{0} didn’t play Community note.',
  '{0} {1} kart çekti.': '{0} drew cards (+{1}).',
  '{0} için kart kalmadı ({1}/{2}).': 'Not enough cards left for {0} ({1}/{2}).',
  'Atık destesi karıştırıldı.': 'The discard pile was shuffled.',
  'Tweet destesi yeniden karıştırıldı.': 'The tweet deck was reshuffled.',
  '{0} bir özel kart takas etti.': '{0} traded in a special card.',
  '{0} {1} oynadı{2}.': '{0} played {1}{2}.',
  'Saldırı {0} üzerinde, toplam +{1}.': '{0} is under attack, total +{1}.',
  '{0} saldırıyı kabul etti (+{1}).': '{0} took the hit (+{1}).',
  '{0} Linç Savar oynadı, zincir iptal.': '{0} played Damage control. The chain is cancelled.',
  engellendi: 'is blocked',
  'gölge banlandı': 'is shadowbanned',
  'mavi tik aldı': 'got a Blue check',
  'Deste yeni kartlarla tamamlandı.': 'New cards were added to the deck.',
  '{0} için Son Yorum süresi başladı.': 'The Last Comment clock started for {0}.',
  '{0} ile {1} ellerini değiştirdi.': '{0} and {1} swapped hands.',
  '{0} ile {1} birer kart takas etti.': '{0} and {1} swapped one card each.',
  '{0} bir kartı {1} oyuncusuna verdi.': '{0} gave a card to {1}.',
  '{0} {1} kartını değiştirdi.': '{0} replaced cards ({1}).',
  'Gündem değişti: {0}': 'New topic: {0}',
  'Sıra yönü düzeltildi.': 'Turn order is forward again.',
  'Sıra yönü tersine döndü.': 'Turn order is reversed.',
  '{0} yorumunu kilitledi.': '{0} locked in a comment.',
  '{0} yorum oynamadı.': '{0} didn’t play a comment.',
  'Yorumlar açıldı.': 'The comments are revealed.',
  '{0} yorumunu değiştirdi.': '{0} changed their comment.',
  '{0} yorumunu değiştiremedi, eskisi kaldı.':
    '{0} couldn’t change their comment, so the old one stays.',
  'Tek yorum kendiliğinden kazandı: {0}.': 'The only comment wins automatically: {0}.',
  'Oylamayı {0} kazandı.': '{0} won the vote.',
  'Kazanan: {0}.': 'Winner: {0}.',
  'Oylama açıldı.': 'Voting is open.',
  'Oy veren: {0}.': 'Votes in: {0}.',
  'Oylama süresi doldu. Verilen oylar sayıldı.': 'Time’s up. The votes cast so far were counted.',
  'Herkes oy verdi. Oylama kapandı.': 'Everyone voted. Voting is closed.',
  'Oylar eşit. Oda sahibi seçecek.': 'It’s a tie. The host will pick.',
  'Bu turda kazanan yok.': 'No winner this round.',
  '{0} başa sabitle ile bir kart daha attı.': '{0} discarded one more card with Pin to top.',
  '{0} Son Yorum dedi.': '{0} called Last Comment.',
  '{0}, {1} oyuncusunu yakaladı.': '{0} caught {1}.',
  '{0} yanlış ihbar yaptı.': '{0} made a wrong report.',
  '{0} {1}. oldu.': '{0} finished #{1}.',
  '{0} kalan {1} kartla {2}. sırada.': '{0} is #{2} with cards left ({1}).',
  'Oyun bitti.': 'The game is over.',
  '{0} sonraki turda katılacak.': '{0} joins next round.',
  '{0} oyuna katıldı.': '{0} joined the game.',
  '{0} oyundan ayrıldı.': '{0} left the game.',
  'Oda sahibi artık {0}.': 'The host is now {0}.',
  '{0} adına otomatik işlem yapıldı.': 'The game made an automatic move for {0}.',
  'Bir şey oldu.': 'Something happened.',
  'Başlangıç kartları': 'Starting cards',
  'yorum + 1 özel kart': 'comments + 1 special card',
  'Henüz olay yok.': 'Nothing has happened yet.',
  'Oyun geçmişi': 'Game history',
  Gizle: 'Hide',
  Geçmiş: 'History',
  Yorum: 'Comment',
  Saldırı: 'Attack',
  Savunma: 'Defense',
  Araç: 'Utility',
  '+2 çektirir': 'Target draws 2',
  '+4 çektirir': 'Target draws 4',
  'Zinciri iptal eder': 'Cancels the chain',
  'Sonraki turu atlatır': 'Skips their next turn',
  'İki kartı değiştirir': 'Replaces two cards',
  'Rastgele kart takası': 'Random card swap',
  'Tweeti değiştirir': 'Changes the tweet',
  'Kendi yorumunu yaz': 'Write your own comment',
  'Kazanınca ek at': 'Win and drop an extra',
  'Özel kartı keser': 'Stops special cards',
  'Son etkiyi kopyalar': 'Copies the last effect',
  'Bir kart verir': 'Gives a card away',
  'Elleri değiştirir': 'Swaps hands',
  'Yorumu değiştirir': 'Forces a new comment',
  'Seni korur': 'Protects you',
  'Yönü çevirir': 'Reverses the order',
  'İki yorumla gir': 'Enter two comments',
  'Kartlar dağıtıldı.': 'The cards are dealt.',
  'Gündem değişti.': 'New topic.',
  'Yön değişti.': 'The order changed.',
  'Saldırı.': 'Attack.',
  'Tur kazananı belli.': 'The round has a winner.',
  'Kart çekildi.': 'A card was drawn.',
  'Kart oynandı.': 'A card was played.',
  Tur: 'Round',
  yön: 'order',
  'düz →': 'forward →',
  '← ters': '← reversed',
  'Süre yok': 'No timer',
  '{0} sn': '{0} s',
  'oyun durduruldu': 'game paused',
  'oda duraklatıldı': 'room on hold',
  'bağlantı yok': 'no connection',
  Açık: 'On',
  Kapalı: 'Off',
  'Mavi tik açıldı.': 'Blue check is on.',
  'Engelle uygulandı.': 'Block is on.',
  'Gölge ban uygulandı.': 'Shadowban is on.',
  'Gündem değişti. Kilitli yorumlar geri döndü.':
    'New topic. Locked comments went back to their owners.',
  'Yön düz.': 'Forward order.',
  'Yön ters.': 'Reversed order.',
  '{0} +{1}. Zincir +{2}.': '{0} +{1}. Chain +{2}.',
  'Linç Savar zinciri iptal etti.': 'Damage control cancelled the chain.',
  'Retweet: {0}.': 'Retweet: {0}.',
  'Retweet.': 'Retweet.',
  'Flood iki yorum kilitledi.': 'Double post locked in two comments.',
  'Klavye delikanlısı gönderildi.': 'Keyboard warrior comment sent.',
  'DM kutusu kart değiştirdi.': 'DM inbox swapped cards.',
  'Eller değişti.': 'Hands were swapped.',
  'Takipten çık bir kart verdi.': 'Unfollow gave a card away.',
  'Edit kartları değiştirdi.': 'Edit replaced cards.',
  'Topluluk notu yorumu geri verdi.': 'Community note sent the comment back.',
  'Son Yorum!': 'Last Comment!',
  '{0}. sıra.': '#{0}.',
  'Başa sabitle bir kart attı.': 'Pin to top discarded a card.',
  'Saldırı cezası: {0} kart.': 'Attack penalty: {0} card.|Attack penalty: {0} cards.',
  '{0} kart çekildi.': '{0} card drawn.|{0} cards drawn.',
  'İhbar tuttu. Hedef 2 kart çeker.': 'The report was right. The target draws 2 cards.',
  'Sıra sende ise bir kart oyna veya bir kart çek. Çektiğin kartı oynayabilir ya da elde tutup sırayı bitirebilirsin. Yorumun, herkes yollayana kadar gizli kalır.':
    'On your turn, play a card or draw one. You can play the card you drew, or keep it and end your turn. Your comment stays hidden until everyone has sent theirs.',
  Oylama: 'Voting',
  'Yorumlar açıldı. Her oyuncu bir yoruma oy verir; oy değiştirilemez. Eşitlikte oda sahibi seçer.':
    'The comments are revealed. Every player votes for one comment, and votes can’t be changed. The host breaks a tie.',
  'Yorumlar açıldı. Kazanan yorumu seç. Süre dolunca seçim kendiliğinden yapılmaz.':
    'The comments are revealed. Pick the winning comment. Nothing is picked automatically when time runs out.',
  'Kazanan elinden bir kart daha atar. Bu kartın etkisi yoktur.':
    'The winner discards one more card from their hand. That card has no effect.',
  boş: 'empty',
  'Son açık kart: {0}. Açıklamayı göster.': 'Top card: {0}. Show what it does.',
  Çekme: 'Draw',
  Yorumlar: 'Comments',
  Atık: 'Discard',
  'Son açık kart': 'Top card',
  Sen: 'You',
  'Oda sahibi': 'Host',
  Bot: 'Bot',
  'Sıra sende': 'Your turn',
  Oynuyor: 'Playing',
  Hedef: 'Target',
  Gönderdi: 'Sent',
  Pas: 'Passed',
  'Son Yorum': 'Last Comment',
  'Son Yorum yok': 'No Last Comment call',
  'Bağlantı koptu': 'Disconnected',
  Ayrıldı: 'Left',
  Bitirdi: 'Finished',
  'Bitirdi · {0}. · kalan kart': 'Finished · #{0} · cards left',
  'Bitirdi · {0}.': 'Finished · #{0}',
  Bekliyor: 'Waiting',
  Oyuncular: 'Players',
  '{0} kart': '{0} card|{0} cards',
  Seçildi: 'Selected',
  'Flood · 2 yorum': 'Double post · 2 comments',
  'Bu yazıya oy ver': 'Vote for this post',
  'Bu yazıyı seç': 'Pick this post',
  'Yorum {0}': 'Comment {0}',
  'Bu yoruma oy ver': 'Vote for this comment',
  'Bu yorumu seç': 'Pick this comment',
  Sabitlendi: 'Pinned',
  'Şu anda geçerli hedef yok.': 'There’s no valid target right now.',
  Ayarlar: 'Settings',
  Kurallar: 'Rules',
  Ayrıl: 'Leave',
  'Oyunu durdur': 'Pause the game',
  'Oyunu sürdür': 'Resume the game',
  Animasyonlar: 'Animations',
  'Ses efektleri': 'Sound effects',
  'Ses seviyesi': 'Volume',
  'Ortak gönderi': 'Shared post',
  'Bu oyuncu artık hedef olamaz.': 'This player can’t be targeted anymore.',
  'Bağlantısı yok.': 'Not connected.',
  'Mavi tik bu tweette hedefli kartları durdurur.':
    'Blue check stops targeted cards for this tweet.',
  'Elinde kart yok.': 'Has no cards.',
  'Kilitli yorumu yok.': 'Has no locked comment.',
  'Zaten engelli.': 'Already blocked.',
  'Zaten gölge ban.': 'Already shadowbanned.',
  'Bu kart için seçilemez.': 'Can’t be picked for this card.',
  Sınırsız: 'No limit',
  '30 sn': '30 s',
  '60 sn': '60 s',
  '2 dk': '2 min',
  'Ayarsız (en fazla 2 dk)': 'Not set (2 min at most)',
  'Normal sıra': 'Normal turn',
  'Saldırı yanıtı': 'Attack response',
  'Oda sahibi seçer': 'The host picks',
  'Tek yorum var. Kendiliğinden kazanır.': 'There’s only one comment. It wins automatically.',
  'Yorumlar açıldı. Kazanan yorumu seç.': 'The comments are revealed. Pick the winning comment.',
  'Oda sahibinin kazanan yorumu seçmesi bekleniyor.':
    'Waiting for the host to pick the winning comment.',
  'Oy veren: {0}': 'Votes in: {0}',
  'Oylama açık. Bir yoruma oy ver. {0}.': 'Voting is open. Vote for a comment. {0}.',
  'Oyun alındı. Oylama sürüyor. {0}.': 'Your vote is in. Voting continues. {0}.',
  'Oylama sürüyor. {0}.': 'Voting continues. {0}.',
  'Oylar eşit. Eşit oy alan yorumlardan birini seç.': 'It’s a tie. Pick one of the tied comments.',
  'Oylar eşit. Oda sahibi eşit yorumlardan birini seçecek.':
    'It’s a tie. The host will pick one of the tied comments.',
  'Kimse oy vermedi. Kazanan yorumu sen seç.': 'Nobody voted. You pick the winning comment.',
  'Kimse oy vermedi. Oda sahibi kazananı seçecek.': 'Nobody voted. The host will pick the winner.',
  '{0} · Yorum {1}': '{0} · Comment {1}',
  Hakkında: 'About',
  'Son Yorum!, Türk internet kültüründen ilham alan, arkadaşlarınla oynayabileceğin eğlenceli bir kart oyunudur.':
    'Son Yorum! (“Last Comment!”) is a fun card game to play with friends, inspired by Turkish internet culture.',
  'Ortaya çıkan gönderiye en iyi yorumu yapmaya çalışırken özel kartlarla rakiplerinin planlarını bozabilir, beklenmedik hamlelerle oyunun gidişatını değiştirebilirsin.':
    'Try to write the best reply to the post on the table, while your special cards wreck your rivals’ plans and turn the game around.',
  'Amacın basit: Elindeki kartları rakiplerinden önce bitirmek.':
    'Your goal is simple: get rid of your cards before everyone else.',
  'Arkadaşlarınla özel bir oda oluşturabilir veya tek oyunculu modda botlara karşı oynayabilirsin. Oynamak için hesap oluşturman gerekmez.':
    'Open a private room for your friends, or play against bots in solo mode. You don’t need an account.',
  'Bu oyunun hikâyesi': 'The story behind this game',
  'Geliştirici sitesi': 'Developer site',
  'Tüm kart türleri': 'All card types',
  'Kartları tanı': 'Meet the cards',
  'Özel kartların ne işe yaradığını ve hangi durumlarda kullanılabileceğini keşfet. Bazı özel kartlar destede birden fazla bulunur.':
    'See what each special card does and when you can use it. Some special cards appear more than once in the deck.',
  'Kart ara': 'Search cards',
  'Kart adı ara': 'Search by card name',
  Tür: 'Type',
  'Bu aramaya uyan kart yok.': 'No card matches this search.',
  '{0} kopya': '{0} copy|{0} copies',
  'Sürüm notları': 'Release notes',
  'Geliştirme sürümü. Henüz yayın numarası yok.':
    'Development version. It has no release number yet.',
  'Şu ana kadar': 'So far',
  '17 özel kart, saldırı zinciri, takas ve Son Yorum.':
    '17 special cards, attack chains, swaps and Last Comment.',
  'Oda, onaylı katılım, yeniden bağlanma, süreler ve geç katılım.':
    'Rooms, approved joining, reconnecting, timers and late joining.',
  'Lobi, oyun masası ve sıralama ekranı.': 'Lobby, game table and ranking screen.',
  'Kurallar, kartlar ve iletişim formu. Mesajlar e-postaya gitmez;':
    'Rules, cards and a contact form. Messages are not emailed and are deleted after',
  'gün sonra silinir.': 'days.',
  'Arayüz Türkçe ya da İngilizce kullanılabilir; destenin dili lobide seçilir.':
    'The interface is available in Turkish and English; the deck language is chosen in the lobby.',
  'Başlangıç elindeki yorum kartı sayısı lobide 3 ile 8 arasında seçilebilir.':
    'The number of comment cards in the starting hand can be set from 3 to 8 in the lobby.',
  'Türkçe deste 164 tweet ve 86’sı caps 558 yorum, İngilizce deste 100 tweet ve 288 yorumdur. Her maç 240 yorum ile 60 özel kart kullanır.':
    'The Turkish deck has 164 tweets and 558 comments, 86 of them pictures; the English deck has 100 tweets and 288 comments. Each match uses 240 comments and 60 special cards.',
  'Mesajınız başarıyla alındı. Geri bildiriminiz için teşekkür ederiz!':
    'Your message was received. Thank you for your feedback!',
  Hata: 'Bug',
  Kart: 'Card',
  Özellik: 'Feature',
  İçerik: 'Content',
  Diğer: 'Other',
  'Çok sık denedin. Bir dakika sonra tekrar yaz.': 'Too many tries. Write again in a minute.',
  'Mesaj kaydedilemedi. Metni ve e-postayı kontrol et.':
    'The message couldn’t be saved. Check the text and the email address.',
  'Sunucuya ulaşılamadı.': 'Couldn’t reach the server.',
  İletişim: 'Contact',
  'Bir hata mı buldun? Yeni bir kart veya özellik önerin mi var? Görüşlerini bizimle paylaşabilirsin.':
    'Found a bug? Have an idea for a card or a feature? Tell us what you think.',
  Konu: 'Subject',
  'E-posta (isteğe bağlı)': 'Email (optional)',
  Mesaj: 'Message',
  'Gönderiliyor…': 'Sending…',
  'Geri bildirim gönder': 'Send feedback',
  'Kendi masanı kur': 'Set up your own table',
  'Takma ad': 'Nickname',
  'Oluşturuluyor…': 'Creating…',
  'Oda oluştur': 'Create a room',
  'Son Yorum kaç kişiyle oynanabilir?': 'How many people can play?',
  'Bir odaya en az 2, en fazla 16 oyuncu katılabilir. Oda kodunu paylaşarak arkadaşlarını çağırabilirsin.':
    'A room takes 2 to 16 players. Share the room code to invite your friends.',
  'Hesap oluşturmam gerekiyor mu?': 'Do I need an account?',
  'Hayır. Takma adınla oda oluşturabilir veya mevcut bir odaya katılabilirsin. Oda kodu yeter.':
    'No. You can create or join a room with just a nickname. The room code is enough.',
  'Tek başıma oynayabilir miyim?': 'Can I play alone?',
  'Evet. Tek oyunculu masada bot sayısı, zorluk ve bot hızını seçerek oynarsın. Kazanan yorumu yine sen seçersin.':
    'Yes. At a solo table you choose the number of bots, their difficulty and their speed. You still pick the winning comment.',
  'Kazanan yorum nasıl belirlenir?': 'How is the winning comment decided?',
  'Yorumlar birlikte açıldığında oda sahibi tam bir kazanan seçer. Oda sahibi lobide Oylama seçtiyse oyuncular oy verir; eşitlikte oda sahibi seçer. Tek yorum kaldıysa kendiliğinden kazanır.':
    'When the comments are revealed together, the host picks exactly one winner. If the host chose Voting in the lobby, players vote and the host breaks a tie. If there’s only one comment, it wins automatically.',
  'Bağlantım koparsa ne olur?': 'What if I lose my connection?',
  'Aynı sekmeden yeniden bağlanarak odana dönebilirsin. Bağlantısı kopan oyuncu masada görünür. Tek oyunculu masada bir insan kopunca botlar bekler.':
    'Reconnect from the same tab to return to your room. Disconnected players stay visible at the table. At a solo table, the bots wait when the human disconnects.',
  'Tema seçimim diğer oyuncuları etkiler mi?': 'Does my theme affect other players?',
  'Hayır. Tema, ses ve yılbaşı süsleri yalnız senin ekranındadır. Başka bir oyuncunun görünümünü değiştirmez.':
    'No. Themes, sound and holiday decorations only change your own screen. Nobody else’s view changes.',
  'Süre var mı?': 'Is there a time limit?',
  'Varsayılan süreler sınırsızdır; yalnızca normal sıra ayarlanmasa da en fazla 2 dakika sürer, sonra otomatik kart çekilir. Oda sahibi lobide normal sıra, saldırı yanıtı, değerlendirme ve oylama süresi koyabilir.':
    'There are no time limits by default, except that a normal turn always ends after 2 minutes with an automatic draw. In the lobby, the host can set timers for normal turns, attack responses, judging and voting.',
  'Kaç kartla başlıyoruz?': 'How many cards do we start with?',
  'Varsayılan başlangıç eli 5 yorum ve 1 özel karttır. Oda sahibi lobide, tek oyunculuda ise sen, yorum kartı sayısını 3 ile 8 arasında seçebilirsin. Oyuna sonradan katılan da aynı sayıda kart alır.':
    'The default starting hand is 5 comments and 1 special card. The host (or you, in solo mode) can set the number of comment cards from 3 to 8. Late joiners get the same number of cards.',
  'İngilizce oynayabilir miyim?': 'Can I play in English?',
  'Evet. Arayüz dilini sayfanın üstündeki düğmeden ya da Ayarlar’dan seçersin; bu yalnız senin ekranını değiştirir. Tweet ve yorumların dilini oda sahibi lobide seçer ve o dil odadaki herkes için geçerlidir.':
    'Yes. Choose the interface language with the button at the top of the page or in Settings; it only changes your own screen. The host chooses the language of the tweets and comments in the lobby, and it applies to everyone in the room.',
  'Kaynak kodu açık mı?': 'Is the source code open?',
  'Evet, kod GitHub’da herkese açık ve AGPL-3.0 lisanslı. Kart metinleri ve görseller bu lisansa dahil değil. Şimdilik pull request kabul edemiyorum; hata ve önerilerini GitHub Issues bölümüne ya da iletişim formuna yazabilirsin, hepsini inceleyeceğim.':
    'Yes, the code is public on GitHub under the AGPL-3.0 license. Card texts and pictures are not covered by it. I can’t accept pull requests for now, but you can share bugs and ideas in GitHub Issues or through the contact form. I’ll read them all.',
  'Başkası elimi görür mü?': 'Can anyone see my hand?',
  'Hayır. Diğer oyuncular ve oda sahibi yalnız kart sayını görür. Kilitlenmemiş yorumun gizli kalır.':
    'No. Other players and the host only see how many cards you have. A comment you haven’t locked in stays hidden.',
  'Oyun başladıktan sonra katılabilir miyim?': 'Can I join after the game has started?',
  'Oda sahibi onaylarsa sonraki turda katılırsın. İlk derece verilince geç katılım kapanır.':
    'If the host approves you, you join in the next round. Late joining closes once the first place is taken.',
  'Önerdiğim tweet desteye girer mi?': 'Will a tweet I suggest be added to the deck?',
  'Hayır. İletişim formundaki içerik önerisi kendiliğinden desteye eklenmez.':
    'No. Suggestions sent through the contact form aren’t added automatically.',
  'Tweet ve yorumlar kesin mi?': 'Are the tweets and comments final?',
  'Türkçe destede 164 tweet ve 86’sı caps 558 yorum, İngilizce destede 100 tweet ve 288 yorum vardır. Her maç bunlardan 240 yorum ile 60 özel kart kullanır. Beğenmediğin metni iletişim formundan yazabilirsin; kendiliğinden değişmez.':
    'The Turkish deck has 164 tweets and 558 comments, 86 of them pictures; the English deck has 100 tweets and 288 comments. Each match uses 240 of the comments and 60 special cards. If you don’t like a text, tell us through the contact form; it isn’t changed automatically.',
  'Merak edilenler': 'Questions and answers',
  'Oyun, odalar ve kartlarla ilgili sıkça sorulan sorular.':
    'Common questions about the game, rooms and cards.',
  '2–16 KİŞİLİK PARTİ OYUNU': 'A PARTY GAME FOR 2–16',
  'Yorum kartı': 'Comment card',
  'Herkesin bir fikri var.': 'Everyone has an opinion.',
  'Senin bir de kartların var.': 'You also have cards.',
  'En iyi yorumunu gönder, özel kartlarla masayı karıştır ve rakiplerinden önce elindeki kartları bitir.':
    'Send your best comment, stir up the table with special cards, and empty your hand before your rivals do.',
  'Odaya katıl': 'Join a room',
  'Tek oyunculu': 'Solo',
  'Üyelik yok · Oda koduyla oyna': 'No sign-up · Play with a room code',
  'Bütün kuralları oku': 'Read all the rules',
  'Masaya katıl': 'Join a table',
  'Oda kodu': 'Room code',
  'Katılıyor…': 'Joining…',
  Katıl: 'Join',
  'Bekleme odası': 'Waiting room',
  'ODA KODU': 'ROOM CODE',
  'Davet linkini kopyala': 'Copy invite link',
  'Davet linki kopyalandı.': 'Invite link copied.',
  'Onay bekliyor': 'Waiting for approval',
  Bağlı: 'Connected',
  Kopuk: 'Disconnected',
  Onayla: 'Approve',
  'Oyun ayarları': 'Game settings',
  'Kazanan seçimi': 'Choosing the winner',
  'Oylama için oyun başlarken en az 3 bağlı oyuncu gerekir. Eşitlikte oda sahibi seçer.':
    'Voting needs at least 3 connected players when the game starts. The host breaks a tie.',
  Süreler: 'Timers',
  'Destede 17 çeşit özel kart vardır. Başlangıç eli':
    'The deck has 17 kinds of special card. The starting hand is',
  'yorum ve 1 özel karttır.': 'comments and 1 special card.',
  'Oyunu başlat': 'Start the game',
  'Oda sahibi başlatınca oyun açılır.': 'The game opens when the host starts it.',
  'Sayfa yok': 'No page here',
  'Aradığın gönderi sahibi tarafından silinmiş olabilir.':
    'The post you’re looking for may have been deleted by its owner.',
  'Onay bekliyorsun. Oda sahibi onaylarsa sonraki turda elin dağıtılır.':
    'You’re waiting for approval. If the host lets you in, you get your cards next round.',
  'Sonraki turda katılırsın. Bu turda elin yok.':
    'You join next round. You have no cards this round.',
  'Masa hazırlanıyor…': 'Setting the table…',
  Oyuncu: 'Player',
  'Oyun durduruldu.': 'The game is paused.',
  'Süreler donduruldu; devam edince kaldığı yerden sürer.':
    'Timers are frozen and continue from the same point when you resume.',
  'Oda sahibi devam ettirince kaldığı yerden sürer.':
    'It continues from the same point when the host resumes.',
  'Devam et': 'Resume',
  'sonraki tur için onay bekliyor.': 'is waiting for approval to join next round.',
  'Tweet yok': 'No tweet',
  'Süre dolunca verilen oylar sayılır.': 'When time runs out, the votes cast so far are counted.',
  'Süre dolunca seçim kendiliğinden yapılmaz.':
    'Nothing is picked automatically when time runs out.',
  zincir: 'chain',
  'yeni bir yorum seçecek.': 'will pick a new comment.',
  'Son tur': 'Last round',
  '{0} kazandı': '{0} won',
  'kazanan yok': 'no winner',
  'Son oylama': 'Last vote',
  'Oy vereceğin yorumu seç.': 'Pick the comment you want to vote for.',
  'Bir kazanan yorum seç.': 'Pick a winning comment.',
  'Oy değiştirilemez.': 'Votes can’t be changed.',
  'Oyumu ver': 'Cast my vote',
  'Kazananı onayla': 'Confirm the winner',
  'Yorumu gönder': 'Send comment',
  'Değiştireceğin kartlara bas. Hiç seçmeden de onaylayabilirsin.':
    'Tap the cards you want to replace. You can also confirm without picking any.',
  'İki yorum seç.': 'Pick two comments.',
  'Bir yorum seç.': 'Pick a comment.',
  'Vereceğin karta ve hedefe bas.': 'Tap the card you’re giving away and a target.',
  'Bir hedef seç.': 'Pick a target.',
  'Onayla##seçim': 'Confirm',
  Vazgeç: 'Cancel',
  'Flood: iki yorum seç.': 'Double post: pick two comments.',
  'Başa sabitle seçili.': 'Pin to top is selected.',
  'Sıra {0}': '{0}’s turn',
  'Sıra bekleniyor': 'Waiting for the next turn',
  Çek: 'Draw',
  'Elde tut': 'Keep it',
  'Çekilen kartı oyna': 'Play the drawn card',
  'Yorumu oyna': 'Play comment',
  'Son Yorum ihbarı': 'Report no Last Comment',
  'Saldırıyı kabul et': 'Take the hit',
  'Geçerli ihbar hedefe 2 kart çektirir. Geçersiz ihbarın cezası yoktur.':
    'A correct report makes the target draw 2 cards. A wrong report has no penalty.',
  Elin: 'Your hand',
  'Eli gizle': 'Hide hand',
  'Eli göster': 'Show hand',
  'Kartları yana kaydır.': 'Swipe to see all your cards.',
  'Saldırıyı yönlendirecek geçerli hedef yok.': 'There’s no valid target to pass the attack to.',
  'Yorumun kilitli.': 'Your comment is locked in.',
  'Klavye açıkken yorum kartı seçilmez.': 'You can’t pick a comment card while you’re typing.',
  'Saldırıyı yönlendir': 'Pass the attack on',
  'Başa sabitle kazandın: atacağın karta bas.':
    'You won with Pin to top: tap the card you want to discard.',
  Kapat: 'Close',
  'Maçtan ayrıl': 'Leave the match',
  'Bu tek oyunculu maç kapanır. Ayrıldıktan sonra botlar oynamaz.':
    'This solo match will close. The bots stop playing once you leave.',
  'Bu sayfa yazılımın bugün ne sakladığını anlatır. Onaylanmış bir gizlilik metni değildir.':
    'This page describes what the software stores today. It is not an approved privacy policy.',
  'Hesap açılmaz. Odadaki takma adın o odadaki herkese görünür.':
    'No account is created. Everyone in the room can see your nickname.',
  'Tarayıcı, oda kodu ve yeniden bağlanma anahtarını yalnızca bu sekmenin oturum deposunda tutar. Sunucu anahtarın kendisini değil, SHA-256 özetini saklar.':
    'Your browser keeps the room code and the reconnect key only in this tab’s session storage. The server stores a SHA-256 hash of the key, not the key itself.',
  'Oyun durumu veritabanındaki oda kaydındadır. Odadaki herkes koptuğunda kayıt 2 saat sonra silinir. Bilinçli ayrılınca elin o oyundan düşer.':
    'The game state is in the room record in the database. The record is deleted 2 hours after everyone in the room has disconnected. If you leave on purpose, your hand is removed from that game.',
  'İletişim formunda yazdığın mesaj ve isteğe bağlı e-posta, oyunun veritabanındaki feedback tablosuna yazılır. Bir e-posta kutusuna gönderilmez. Bu kayıtlar':
    'The message and optional email address you enter in the contact form are written to the feedback table in the game’s database. They are not sent to a mailbox. These records are deleted after',
  'gün sonra silinir. Doğrudan yazmak için': 'days. To write directly, use',
  ve: 'or',
  'geliştirici sitesi': 'the developer site',
  'kullanılır.': 'instead.',
  'Kullanım ölçümü isteğe bağlıdır. Onay vermeden Google betiği yüklenmez, çerez yazılmaz ve istek atılmaz. Onay verirsen Google Analytics 4 (Google etiketi, gtag.js) yüklenir; sabit sayfa adları, oda ve oyun olaylarının türü ve görünüm tercihlerin (tema, kar, ışık, süs, ses, ses düzeyi aralığı, animasyon ve sistemdeki azaltılmış hareket) paylaşılır. Gerçek sayfa adresi yerine “/a/oyun” gibi sabit bir etiket gönderilir; oda kodu, sorgu metni ve oda sayfasından gelen yönlendiren adres gönderilmez. Google, bu tarayıcıyı ve oturumu tanımak için yalnız bu sitenin adına bağlı _ga çerezlerini yazar. Reklam kişiselleştirmesi ve Google sinyalleri kapalıdır. Yönetici ve geliştirici sayfalarında ölçüm durur. Reddetmek ve sonradan Ayarlar’dan vazgeçmek aynı düğmelerle yapılır. Vazgeçince Google’a depolama izni geri çekilir, ölçüm durdurulur, _ga çerezleri silinir ve betiği kaldırmak için sayfa bir kez yenilenir. Oyun sırasındaysan yenileme, odadan çıktığın ilk sayfa geçişine kadar bekler; bu arada istek gönderilmez. Yolda olan bir istek geri alınamaz.':
    'Usage measurement is optional. Without your consent, no Google script is loaded, no cookie is written and no request is sent. If you agree, Google Analytics 4 (the Google tag, gtag.js) is loaded, and these are shared: fixed page names, the types of room and game events, and your display preferences (theme, snow, lights, decorations, sound, volume range, animation and the system’s reduced motion setting). A fixed label such as “/a/oyun” is sent instead of the real page address; the room code, query text and referring addresses from room pages are not sent. Google writes _ga cookies, tied only to this site’s name, to recognise this browser and session. Ad personalisation and Google signals are off. Measurement stops on admin and developer pages. You decline, or change your mind later in Settings, with the same buttons. When you withdraw consent, Google’s storage permission is revoked, measurement stops, the _ga cookies are deleted and the page reloads once to remove the script. If you’re in a game, the reload waits until you first move to a page outside the room; no requests are sent in the meantime. A request already on its way can’t be taken back.',
  'Bu ölçümler oyunun kendi veritabanındaki oda ve el istatistiklerinin yerine geçmez. Oda kodu, takma ad, yeniden bağlanma anahtarı, el, yorum taslağı, iletişim metni ve e-posta ölçüme konmaz. Onay anahtarı bir izleme kimliği değildir ve tarayıcıda kalır. Ölçüm kimliği olmayan derlemede istek yoktur. Bu kontroller tek başına hukuki uygunluk iddiası değildir.':
    'These measurements don’t replace the room and hand statistics in the game’s own database. The room code, nickname, reconnect key, hand, comment draft, contact message and email address are never included. The consent key is not a tracking ID and stays in your browser. Builds without a measurement ID send no requests. These controls alone are not a claim of legal compliance.',
  'Reklam çerezi, ödeme bilgisi ve konum toplanmaz.':
    'No advertising cookies, payment details or location are collected.',
  'OYUN TAMAMLANDI': 'GAME COMPLETE',
  Sıralama: 'Ranking',
  'Final sıralaması': 'Final ranking',
  sen: 'you',
  bot: 'bot',
  ayrıldı: 'left',
  '{0} kart kaldı': '{0} card left|{0} cards left',
  'Tekrar oyna': 'Play again',
  'Rövanşı oda sahibi başlatır.': 'The host starts the rematch.',
  Ayşe: 'Amy',
  Bora: 'Ben',
  Cem: 'Sam',
  'Seçtiğin oyuncuya 2 kart çektirir. Hedef cezayı kabul edebilir ya da üstüne Linç veya Viral oldu ekleyip büyüyen cezayı başka birine aktarabilir. Linç Savar ya da Mavi tik ile kendini de koruyabilir. Cezayı kabul eden, birikmiş kartların hepsini çeker.':
    'Makes a player of your choice draw 2 cards. The target can accept the penalty, or add a Pile-on or Gone viral and pass the bigger penalty to someone else. Damage control or Blue check also protects them. Whoever accepts draws all the cards that have built up.',
  'Sana gelen saldırıyı, o ana kadar eklenen bütün cezalarla birlikte iptal eder; kimse kart çekmez. Retweet’in kopyalayacağı kartı değiştirmez. Elindeki son kartsa saldırı olmadan da oynayıp oyunu bitirebilirsin.':
    'Cancels an attack on you, with every penalty added so far; nobody draws. It doesn’t change the card Retweet will copy. If it’s your last card, you can play it without an attack and finish the game.',
  'Ortadaki tweeti yenisiyle değiştirir. O ana kadar gönderilen yorum kartları sahiplerinin eline geri döner; destek kartları ve Klavye delikanlısı ile yazılan yorumlar boşa gider. Yeni tweette ilk sıra senden sonraki oyuncunundur.':
    'Replaces the tweet on the table with a new one. Comment cards sent so far go back to their owners; support cards and comments written with Keyboard warrior are lost. The player after you goes first on the new tweet.',
  'Kartlarını al': 'Get your cards',
  'Her oyuncuya 5 yorum kartı ve 1 özel kart dağıtılır; oda sahibi yorum kartı sayısını değiştirebilir. Ortaya bir tweet açılır. Oyuna kimin başlayacağı rastgele belirlenir.':
    'Every player gets 5 comment cards and 1 special card; the host can change the number of comment cards. A tweet is revealed. A random player goes first.',
  'Sıran gelince oyna': 'Play on your turn',
  'Sıra sana gelince bir kart oynarsın ya da desteden bir kart çekersin. Çektiğin kartı hemen oynayabilir ya da elinde tutabilirsin. Yorumunu gönderdikten sonra bu tweet bitene kadar sıra sana gelmez, ama saldırılara cevap verebilirsin.':
    'On your turn, play a card or draw one from the deck. You can play the card you drew right away or keep it. Once you’ve sent your comment, you get no more turns on this tweet, but you can still answer attacks.',
  'çek ya da oyna': 'draw or play',
  'Kazanan yorumu belirle': 'Choose the winning comment',
  'Herkes yorumunu gönderince bütün yorumlar aynı anda açılır. Kazananı oda sahibi seçer ya da oyuncular oylar. Yalnızca tek yorum varsa o yorum kendiliğinden kazanır.':
    'When everyone has sent a comment, all of them are revealed at once. The host picks the winner, or the players vote. If there’s only one comment, it wins automatically.',
  Kazanan: 'Winner',
  'Kartlarını ilk sen bitir': 'Be the first to run out of cards',
  'Kazananın yorum kartı elinden çıkar; diğerleri gönderdikleri yorum kadar kart çeker. Elindeki son kartı oynayan oyunu bitirir: ilk bitiren birinci, sonraki ikinci olur. Oyunda tek kişi kalınca oyun sona erer.':
    'The winner’s comment card leaves their hand; everyone else draws as many cards as the comments they sent. Playing your last card finishes the game for you: the first to finish is first, the next is second. The game ends when one player is left.',
  'Son kart': 'Last card',
  'Oda sahibi açılan yorumlardan birini kazanan olarak seçer; kendi yorumunu da seçebilir.':
    'The host picks one of the revealed comments as the winner, and may pick their own.',
  'Lobide değerlendirme süresi konduysa bu süre yalnızca hatırlatma yapar; süre dolunca kazanan kendiliğinden seçilmez.':
    'If a judging timer was set in the lobby, it’s only a reminder; no winner is picked automatically when it runs out.',
  'Oda sahibi kartlarını bitirse bile kazananı seçmeye devam eder.':
    'The host keeps picking the winner even after running out of cards.',
  'Oda sahibi oylamayı lobide açar. Oyun başlarken odada en az 3 bağlı oyuncu olmalıdır.':
    'The host turns on voting in the lobby. At least 3 connected players must be in the room when the game starts.',
  'Oda sahibi ve kartlarını bitirmiş oyuncular dahil herkesin bir oy hakkı vardır. Kendi yorumuna da oy verebilirsin. Verilen oy değiştirilemez.':
    'Everyone has one vote, including the host and players who have run out of cards. You can vote for your own comment. Votes can’t be changed.',
  'Oylama sürerken yalnızca kaç kişinin oy verdiği görünür. Oylama bitince her yorumun aldığı oy sayısı açıklanır; kimin hangi yoruma oy verdiği hiç gösterilmez.':
    'During voting, you only see how many people have voted. Afterwards, the number of votes for each comment is shown, but never who voted for what.',
  'En çok oyu alan yorum kazanır. Oylar eşitse oda sahibi, eşit oy alan yorumlardan birini seçer. Kimse oy vermezse kazananı oda sahibi seçer.':
    'The comment with the most votes wins. If there’s a tie, the host picks one of the tied comments. If nobody votes, the host picks the winner.',
  'Oylama süresi konduysa süre dolunca o ana kadar verilen oylar sayılır. Botlar oy kullanmaz.':
    'If a voting timer was set, the votes cast so far are counted when it runs out. Bots don’t vote.',
  'Elinde tek kart kaldığında “Son Yorum!” demek için 10 saniyen var. Bunun için sıranı beklemen gerekmez.':
    'When you have one card left, you have 10 seconds to call “Last Comment!”. You don’t have to wait for your turn.',
  'Süre dolduğunda hâlâ söylemediysen başka bir oyuncu seni ihbar edebilir; o zaman 2 kart çekersin. Biri ihbar edene kadar söylemeye devam edebilirsin. Yanlış ihbar edene ceza verilmez.':
    'If you still haven’t called it when time runs out, another player can report you, and you draw 2 cards. You can still call it until someone reports you. A wrong report has no penalty.',
  'Başka bir oyuncunun kartı yüzünden tek kartın kalsa da söylemen gerekir. Son kartını oynadığında ihbar hakkı kapanır.':
    'You have to call it even if another player’s card left you with one card. Once you play your last card, you can’t be reported.',
  'Dört adımda oyunu öğren': 'Learn the game in four steps',
  ADIM: 'STEP',
  'Örnek bir tur': 'An example round',
  'Ayşe, Bora ve Cem aynı tweete birer yorum gönderdi. Herkes gönderdikten sonra yorumlar, kimin yazdığıyla birlikte aynı anda açılır.':
    'Amy, Ben and Sam each sent a comment on the same tweet. Once everyone has sent one, the comments are revealed together, along with who wrote them.',
  'Açılan yorumlar': 'Revealed comments',
  'Oda sahibi Ayşe, kazanan olarak Bora’nın yorumunu seçti. Oylama açık olsaydı en çok oyu alan yorum kazanırdı.':
    'Amy, the host, picked Ben’s comment as the winner. With voting on, the comment with the most votes would win.',
  'Bora’nın yorum kartı atılır ve yerine yenisi gelmez; Bora’nın eli bir kart azalır.':
    'Ben’s comment card is discarded and not replaced, so Ben has one card fewer.',
  'Ayşe ile Cem kazanamadıkları için birer kart çeker.':
    'Amy and Sam didn’t win, so they draw one card each.',
  'Ardından yeni bir tweet açılır ve ilk sıra Bora’nındır.':
    'Then a new tweet is revealed, and Ben goes first.',
  'NASIL OYNANIR': 'HOW TO PLAY',
  'Nasıl oynanır?': 'How do you play?',
  'Ortadaki tweete en iyi yorumu yap, elindeki kartları ilk sen bitir.':
    'Write the best reply to the tweet on the table, and be the first to run out of cards.',
  'Her turda ortaya bir tweet gelir ve herkes elindeki yorum kartlarından birini gönderir. Kazanan yorumun kartı elden çıkar, diğerleri kart çeker. Elindeki kartları ilk bitiren birinci olur.':
    'Each round, a tweet is revealed and everyone sends one of their comment cards. The winning comment leaves its owner’s hand and everyone else draws. The first player to run out of cards takes first place.',
  Kısaca: 'In short',
  '2–16 oyuncu': '2–16 players',
  'Hesap yok': 'No account',
  'Oda koduyla oyna': 'Play with a room code',
  'Tek oyunculu mod': 'Solo mode',
  'Kartları incele': 'Browse the cards',
  'Kazananı kim seçer?': 'Who picks the winner?',
  VARSAYILAN: 'DEFAULT',
  'LOBİDE SEÇİLİR': 'CHOSEN IN THE LOBBY',
  'Yalnızca tek yorum varsa': 'If there is only one comment,',
  'iki yöntemde de o yorum kendiliğinden kazanır; seçim ya da oylama yapılmaz.':
    'it wins automatically with either method. Nothing is picked or voted on.',
  'Üç kartla tanış': 'Meet three cards',
  '17 kartın tamamını Kartlar sayfasında incele': 'See all 17 cards on the Cards page',
  'Örnek saldırı': 'Example attack',
  'Ayşe, Bora’ya Linç oynar: Bora’yı 2 kart cezası bekler.':
    'Amy plays Pile-on against Ben: Ben faces a 2-card penalty.',
  'Bora üstüne bir Linç daha ekleyip cezayı Cem’e aktarır: ceza artık 4 kart.':
    'Ben adds another Pile-on and passes the penalty to Sam: it’s now 4 cards.',
  'Cem Linç Savar oynar: cezanın tamamı iptal olur, kimse kart çekmez.':
    'Sam plays Damage control: the whole penalty is cancelled and nobody draws.',
  UNUTMA: 'DON’T FORGET',
  'Tek kartın mı kaldı? “Son Yorum!” de': 'One card left? Call “Last Comment!”',
  'Ayrıntılı kurallar': 'Detailed rules',
  'Kuralların tamamı burada. Bir başlığı açmak için üzerine tıkla ya da klavyeyle seçip Enter’a bas.':
    'All the rules are here. Click a heading to open it, or select it with the keyboard and press Enter.',
  Kolay: 'Easy',
  Normal: 'Normal',
  Zor: 'Hard',
  Hızlı: 'Fast',
  Yavaş: 'Slow',
  'Botlara karşı oyna.': 'Play against bots.',
  'Bot sayısı': 'Number of bots',
  Zorluk: 'Difficulty',
  'Bot hızı': 'Bot speed',
  'Başlatılıyor…': 'Starting…',
  'Kullanım koşulları': 'Terms of use',
  'Bu sayfa oyunun bugünkü halini tarif eder. Onaylanmış bir sözleşme değildir.':
    'This page describes the game as it is today. It is not an approved contract.',
  'Oyun arkadaş grubu içindir. Oda sahibi kimi alacağına, sürelere ve kazananın kim olduğuna karar verir.':
    'The game is made for groups of friends. The host decides who gets in, the timers and who wins.',
  'Takma adın odada görünür. Başkasının elini uygulama göstermez.':
    'Your nickname is visible in the room. The app never shows anyone else’s hand.',
  'Tweet ve yorumlar oynanabilir taslak destedir. Özel kart adları katalogdaki kartlardır.':
    'The tweets and comments are a playable draft deck. Special card names come from the card catalog.',
  'İletişim formuna yazdığın öneri kendiliğinden desteye eklenmez.':
    'Suggestions sent through the contact form aren’t added to the deck automatically.',
  'Hamle ve reaksiyon': 'Action and reaction',
  'Yorum desteği': 'Comment support',
  'Kopyalanan kartın kategorisi': 'Same category as the copied card',
  'Hedefe +2 çektirir. Hedef kabul eder, üstüne ekler veya Linç Savar oynar.':
    'The target draws 2. They can accept, add to it or play Damage control.',
  'Hedefe +4 çektirir. Linç ile aynı zincire girer ve Retweet ile kopyalanabilir.':
    'The target draws 4. It joins the same chain as Pile-on and can be copied with Retweet.',
  'Açık saldırı zincirinin tamamını iptal eder. Kalıcı Retweet hafızasını değiştirmez.':
    'Cancels the whole open attack chain. It doesn’t change what Retweet remembers.',
  'Hedefin sonraki normal sırasını bir kez atlatır. Tepkileri engellemez. Tweet değişince de durur.':
    'Skips the target’s next normal turn once. It doesn’t stop reactions, and it stays when the tweet changes.',
  'Elindeki en fazla iki kartı atar, aynı sayıda kart çekersin. Son kartınsa çekmezsin.':
    'Discard up to two cards from your hand and draw the same number. If it’s your last card, you don’t draw.',
  'Hedefle rastgele birer kart değişir. Kilitli yorumlar karışmaz. Son kartınsa takas olmaz.':
    'You and the target swap one random card each. Locked comments aren’t included. If it’s your last card, no swap happens.',
  'Yeni tweete geçilir. Kilitli yorumlar aktif oyunculara döner. Mavi tik ve gölge ban silinir.':
    'Moves on to a new tweet. Locked comments go back to active players. Blue checks and Shadowbans are cleared.',
  'Kendi yorumunu yazarsın, en fazla 280 karakter. Kaybedersen 1 kart çekersin.':
    'Write your own comment, up to 280 characters. If you lose, you draw 1 card.',
  'Bir yorumla birlikte oynanır. O yorum kazanırsa elinden etkisiz bir kart daha atarsın.':
    'Played together with a comment. If that comment wins, you discard one more card, with no effect.',
  'Bu tweette hedefin normal özel kart ve yorum desteği oynayamaz. Tepkiler serbesttir.':
    'The target can’t play normal special cards or comment support on this tweet. Reactions are allowed.',
  'Son çözülen özel etkiyi kopyalar. Kendini kopyalamaz. Saldırı zincirinde o anki saldırıyı kopyalar.':
    'Copies the last special effect that was resolved. It can’t copy itself. In an attack chain, it copies the current attack.',
  'Elindeki bir kartı hedefe verirsin. Son kartınsa verme yapılmaz.':
    'Give one card from your hand to the target. If it’s your last card, nothing is given.',
  'Kalan eller değişir. Kilitli yorumlar yerinde kalır. Son kartınsa takas olmaz.':
    'The remaining hands are swapped. Locked comments stay where they are. If it’s your last card, no swap happens.',
  'Hedefin kilitli yorumunu geri verir ve onu yeniden sıraya sokar.':
    'Sends the target’s locked comment back and puts them in the turn order again.',
  'Bu tweette hedefli özel kartlar sana işlemez. Saldırıya cevap olarak oynarsan cezanın tamamı sıradaki uygun oyuncuya geçer; uygun kimse yoksa zincir iptal olur. Son Yorum ihbarını durdurmaz.':
    'Targeted special cards don’t affect you on this tweet. Played in response to an attack, it passes the whole penalty to the next eligible player; if there isn’t one, the chain is cancelled. It doesn’t stop a Last Comment report.',
  'Sıra yönünü çevirir. Tam iki rakip varsa bir kişiyi de atlatır.':
    'Reverses the turn order. With exactly two rivals, it also skips one player.',
  'İki yorum ayrı ayrı yarışır. Biri kazanırsa ikisi de gider. İkisi de kaybederse iki kart çekersin.':
    'Two comments compete separately. If one wins, both leave your hand. If both lose, you draw two cards.',
  Tweet: 'Tweets',
  'Özel kart kopyası': 'Special card copies',
  'Özel kart türü': 'Special card types',
  'Kart havuzu': 'Card pool',
  'Kart havuzundaki kart sayıları': 'Number of cards in the pool',
  'Toplam havuz': 'Total pool',
  'Her maçta': 'Each match draws',
  'yorum rastgele seçilir ve': 'random comments and adds',
  'özel kartla birleşir; böylece': 'special cards, making a playable deck of',
  'kartlık oynanabilir deste oluşur. Tweetler ayrı bir destede yer alır.':
    'cards. Tweets sit in a separate deck.',
  'İçerik önerileriniz için': 'You can reach us through',
  'iletişim sayfamızdan': 'our contact page',
  'bize ulaşabilirsiniz.': 'with content ideas.',
  'Kaynak kodu herkese açık': 'The source code is public',
  'Son Yorum!’un kodunu GitHub’da inceleyebilirsin. Hata ve önerilerini GitHub’daki Issues bölümüne':
    'You can read the source code of Son Yorum! on GitHub. Share bugs and ideas in GitHub Issues',
  'ya da iletişim formuna': 'or through the contact form',
  ', aşağıdaki forma ya da e-postaya': ', through the form below or by email',
  'yazabilirsin. Şimdilik pull request kabul edemiyorum, ama yazdıklarınızı inceleyeceğim.':
    'whenever you like. I can’t accept pull requests for now, but I’ll read everything you write.',
  'İletişime geç': 'Get in touch',
  'GitHub’da öneri yaz': 'Write on GitHub',
  '(yeni sekmede açılır)': '(opens in a new tab)',
  'Kaynak kodu': 'Source code',
  '← Ana sayfa': '← Home',
  'Oda kodu gizli (yayıncı modu)': 'Room code hidden (streamer mode)',
  'Kodu gizle': 'Hide code',
  'Kodu göster': 'Show code',
  'Hızlı başlangıç': 'Quick start',
  'Oyun 2 ile 16 kişi arasında oynanır. Hesap açman gerekmez; bir takma ad ve oda kodu yeter. Odaya katılmak isteyen herkesi oda sahibi onaylar.':
    'The game is for 2 to 16 people. You don’t need an account; a nickname and a room code are enough. The host approves everyone who wants to join.',
  'Her oyuncuya 5 yorum kartı ve 1 özel kart dağıtılır. Oda sahibi yorum kartı sayısını oyun başlamadan 3 ile 8 arasında seçebilir; özel kart sayısı değişmez. Ortaya bir tweet açılır. Oyuna kimin başlayacağı rastgele belirlenir.':
    'Every player gets 5 comment cards and 1 special card. Before the game starts, the host can set the number of comment cards from 3 to 8; the number of special cards doesn’t change. A tweet is revealed. A random player goes first.',
  'Oyuncular sırayla oynar. Oda sahibi dahil kimse başkasının elini ve henüz açılmamış yorumunu göremez.':
    'Players take turns. Nobody, including the host, can see another player’s hand or a comment that hasn’t been revealed.',
  'Kart türleri': 'Card types',
  'Hamle kartlarını sıran geldiğinde oynarsın: Engelle, Edit, DM kutusu, Gündem değişti, Gölge ban, Takipten çık, Hesap çalındı, Topluluk notu, Mavi tik ve U dönüşü.':
    'You play action cards on your turn: Block, Edit, DM inbox, New topic, Shadowban, Unfollow, Hacked, Community note, Blue check and U-turn.',
  'Linç Savar, sana gelen bir saldırıya cevap olarak oynanır ve saldırıyı bütün cezalarıyla birlikte iptal eder. Elindeki son kartsa saldırı olmadan da oynayıp oyunu bitirebilirsin; bu durumda bir etkisi olmaz.':
    'Damage control is played in response to an attack on you and cancels it with all its penalties. If it’s your last card, you can play it without an attack and finish the game; it then has no effect.',
  'Mavi tik hem hamle hem de reaksiyon kartıdır. Saldırıya cevap olarak oynarsan seni korur ve cezanın tamamını sıradaki uygun oyuncuya aktarır.':
    'Blue check is both an action and a reaction. Played in response to an attack, it protects you and passes the whole penalty to the next eligible player.',
  'Yorum destek kartları yorum gönderirken kullanılır: Flood iki, Başa sabitle bir yorum kartıyla birlikte oynanır. Klavye delikanlısı ile yorumunu kendin yazarsın.':
    'Comment support cards are used when you send a comment: Double post goes with two comment cards, Pin to top with one. With Keyboard warrior, you write the comment yourself.',
  'Linç ve Viral oldu hem hamle hem de reaksiyon kartıdır. Saldırının hedefi cezayı kabul edebilir ya da üstüne ekleyip başka bir oyuncuya aktarabilir.':
    'Pile-on and Gone viral are both actions and reactions. The target of an attack can accept the penalty, or add to it and pass it to another player.',
  'Retweet, kopyaladığı kartın türüne bürünür. Bir saldırı kartını kopyaladıysa saldırıya cevap olarak da oynanabilir.':
    'Retweet takes on the type of the card it copies. If it copies an attack card, it can also be played in response to an attack.',
  'Sıran geldiğinde bir kart oynarsın ya da desteden bir kart çekersin. Çektiğin kartı hemen oynayabilir ya da elinde tutup sıranı bitirebilirsin.':
    'On your turn, play a card or draw one from the deck. You can play the card you drew right away, or keep it and end your turn.',
  'Yorumunu gönderen oyuncunun sırası, o tweet bitene kadar atlanır. Yine de saldırılara cevap verebilir ve saldırı hedefi olabilir.':
    'Once a player has sent a comment, their turns are skipped until that tweet ends. They can still answer attacks and be attacked.',
  'Elindeki son kartı oynayınca oyunu bitirirsin; ilk bitiren birinci, sonraki ikinci olur. Oyunda tek kişi kalınca oyun sona erer.':
    'Playing your last card finishes the game for you; the first to finish is first, the next is second. The game ends when one player is left.',
  'Değerlendirme ve oylama': 'Judging and voting',
  'Herkes yorumunu gönderince bütün yorumlar, kimin yazdığıyla birlikte aynı anda açılır. Açılmadan önce oda sahibi dahil kimse yorumları göremez.':
    'When everyone has sent a comment, all of them are revealed at once, along with who wrote them. Nobody, including the host, can see the comments before that.',
  'Yalnızca tek yorum varsa o yorum kendiliğinden kazanır. Bu kural iki yöntemde de geçerlidir.':
    'If there’s only one comment, it wins automatically. This applies to both methods.',
  'Oda sahibi seçer (varsayılan): Oda sahibi açılan yorumlardan birini kazanan olarak seçer; kendi yorumunu da seçebilir. Süre dolunca kazanan kendiliğinden seçilmez.':
    'The host picks (default): The host picks one of the revealed comments as the winner, and may pick their own. No winner is picked automatically when time runs out.',
  'Oylama: Oda sahibi oylamayı lobide açar. Oyun başlarken odada en az 3 bağlı oyuncu olmalıdır. Oyun sırasında oyuncu sayısı azalsa da oylama devam eder.':
    'Voting: The host turns on voting in the lobby. At least 3 connected players must be in the room when the game starts. Voting continues even if the number of players drops during the game.',
  'Oda sahibi ve kartlarını bitirmiş oyuncular dahil herkesin bir oy hakkı vardır; kendi yorumuna da oy verebilirsin. Verilen oy değiştirilemez. Botlar ve odaya katılmak için onay bekleyenler oy kullanmaz.':
    'Everyone has one vote, including the host and players who have run out of cards; you can vote for your own comment. Votes can’t be changed. Bots and people waiting for approval to join don’t vote.',
  'Bağlantısı kopan ve henüz oy vermemiş oyuncu beklenmez; oylama sürerken geri dönerse oyunu kullanabilir. Oyun duraklatıldığında oy verilemez.':
    'A player who disconnects before voting isn’t waited for; if they return while voting is open, they can vote. Nobody can vote while the game is paused.',
  'Flood ile gönderilen iki yorum ayrı ayrı yarışır.':
    'The two comments sent with Double post compete separately.',
  'Kazananın yorum kartı atılır ve yerine yenisi gelmez. Kazanamayanlar gönderdikleri yorum kadar kart çeker. Ardından yeni bir tweet açılır; ilk sıra, hâlâ oyundaysa kazananındır.':
    'The winner’s comment card is discarded and not replaced. Everyone who didn’t win draws as many cards as the comments they sent. Then a new tweet is revealed; the winner goes first if they’re still in the game.',
  Saldırılar: 'Attacks',
  'Linç 2, Viral oldu 4 kart çektirir. Hedef cezayı kabul edebilir, başka birine aktarabilir ya da Linç Savar veya Mavi tik oynayabilir.':
    'Pile-on makes the target draw 2 cards, Gone viral 4. The target can accept the penalty, pass it to someone else, or play Damage control or Blue check.',
  'Mavi tik cezayı artırmadan ya da iptal etmeden, sıra yönünde korunmayan ve hâlâ oyunda olan ilk oyuncuya aktarır. Böyle biri yoksa saldırı iptal olur.':
    'Blue check passes the penalty, without raising or cancelling it, to the first unprotected player in turn order who is still in the game. If there isn’t one, the attack is cancelled.',
  'Linç Savar saldırının tamamını iptal eder ve Retweet’in kopyalayacağı kartı değiştirmez. Saldırı kabul edilirse, son oynanan saldırı kartı Retweet’in kopyalayacağı kart olur.':
    'Damage control cancels the whole attack and doesn’t change the card Retweet will copy. If the attack is accepted, the last attack card played becomes the card Retweet will copy.',
  'Retweet, son geçerli özel kartın etkisini kopyalar. Kendini kopyalayamaz; Viral oldu ise kopyalanabilir.':
    'Retweet copies the effect of the last valid special card. It can’t copy itself, but it can copy Gone viral.',
  'Elinde tek kart kaldığında 10 saniyelik Son Yorum süresi başlar. Bu süre oyun sırasından bağımsız işler.':
    'When you have one card left, a 10-second Last Comment clock starts. It runs independently of whose turn it is.',
  'Süre dolmadan “Son Yorum!” dersen ihbar edilemezsin. Süre dolunca başka bir oyuncu seni bir kez ihbar edip 2 kart çektirebilir. Yanlış ihbar edene ceza verilmez.':
    'If you call “Last Comment!” before time runs out, you can’t be reported. After that, another player can report you once and make you draw 2 cards. A wrong report has no penalty.',
  'Son kartını oynadığında ihbar hakkı kapanır. Başka bir oyuncunun kartı yüzünden tek kartın kalsa da “Son Yorum!” demen gerekir.':
    'Once you play your last card, you can’t be reported. You have to call “Last Comment!” even if another player’s card left you with one card.',
  'Süreler ve bağlantı': 'Timers and connection',
  'Normal sıra, saldırıya cevap, değerlendirme ve oylama süreleri lobide ayarlanır. Varsayılan olarak bunlarda süre sınırı yoktur; yalnızca normal sıra ayarlanmasa da en fazla 2 dakika sürer. Süre dolunca otomatik kart çekilir ve sıra geçer. Oyun başladıktan sonra süreler değiştirilemez. Oylama süresi dolunca o ana kadar verilen oylar sayılır.':
    'Timers for normal turns, attack responses, judging and voting are set in the lobby. They have no limit by default, except that a normal turn always ends after 2 minutes. When time runs out, a card is drawn automatically and the turn passes. Timers can’t change after the game starts. When the voting timer runs out, the votes cast so far are counted.',
  'Hedef seçmek, Edit ve Başa sabitle için 15 saniyen olur. Klavye delikanlısı ile yorum yazmak için 90 saniyen vardır; yorum en fazla 280 karakter olabilir.':
    'You have 15 seconds to pick a target or to use Edit and Pin to top. You have 90 seconds to write a comment with Keyboard warrior, which can be up to 280 characters long.',
  'Bağlantısı kopan oyuncu 30 saniye beklenir. Bağlı rakip sayısı ikinin altına düşerse oyun duraklar. Oda sahibinin bağlantısı 30 saniye içinde dönmezse sahiplik başka bir oyuncuya geçer.':
    'The game waits 30 seconds for a disconnected player. It goes on hold if fewer than two rivals are connected. If the host doesn’t reconnect within 30 seconds, another player becomes the host.',
  'Oda sahibi oyunu durdurabilir. Oyun dururken kimse hamle yapamaz ve bütün süreler donar; oda sahibi devam ettirince süreler kaldığı yerden sürer. Oyundan ayrılmak her zaman mümkündür.':
    'The host can pause the game. While it’s paused, nobody can make a move and all timers are frozen; they continue from the same point when the host resumes. You can always leave the game.',
  'Yorumlar açıldıktan sonra oyundan ayrılan oyuncunun yorumu ve verdiği oy yarışmada kalır.':
    'If a player leaves after the comments are revealed, their comment and their vote still count.',
  Kartlar: 'Cards',
  SSS: 'FAQ',
  'İçeriğe geç': 'Skip to content',
  Menü: 'Menu',
  Alt: 'Footer',
  'Oyunu beğendin mi?': 'Did you enjoy the game?',
  "Devamının gelmesi için Son Yorum!'u desteklemek ister misin?":
    'Would you like to support Son Yorum! to keep it going?',
  'Bir kahve ısmarla': 'Buy me a coffee',
  'Kar yağışı': 'Snowfall',
  'Renkli yılbaşı ışıkları': 'Colourful holiday lights',
  'Yılbaşı süslemeleri': 'Holiday decorations',
  Yılbaşı: 'Holidays',
  'Görünüm ve ses': 'Display and sound',
  'Yayıncı modu': 'Streamer mode',
  'Oda kodu ekranda gizlenir. Davet linkini kopyalamak çalışır.':
    'The room code is hidden on screen. Copying the invite link still works.',
  Görünüm: 'Appearance',
  Twit: 'Twit',
  Gece: 'Midnight',
  Zümrüt: 'Emerald',
  'Sosyal kaos': 'Social chaos',
  'Retro internet': 'Retro internet',
  'Geç saat': 'After hours',
  'Arayüz dili': 'Interface language',
  'Yalnız caps ile oyna': 'Play with pictures only',
  'Bütün yorum kartları görsel olur. Aynı caps birden fazla gelebilir.':
    'Every comment card is a picture. The same picture can come up more than once.',
  'Yalnız caps': 'Pictures only',
  'Bu destede yeterli kart yok. Kart ayarlarını değiştir.':
    'This deck doesn’t have enough cards. Change the card settings.',
  'Videoyu durdur': 'Pause video',
  'Videoyu oynat': 'Play video',
  'Sesi aç': 'Turn sound on',
  'Sesi kapat': 'Turn sound off',
  'Son Yorum! – Arkadaşlarınla online parti ve kart oyunu':
    'Son Yorum! – Online party and card game with friends',
  'Son Yorum!, arkadaşlarınla tarayıcıda oynadığın ücretsiz, 2–16 kişilik parti oyunu. Gönderiye en iyi yorumu yap, özel kartlarla masayı karıştır. Üyelik yok.':
    'Son Yorum! is a free party game for 2–16 players that runs in your browser. Write the best comment on the post and stir up the table with special cards. No sign-up.',
  'Nasıl oynanır? – Son Yorum!': 'How to play – Son Yorum!',
  'Son Yorum! kart oyununun kuralları: sıra nasıl işler, yorum ve özel kartlar nasıl oynanır, kazanan yorum nasıl seçilir ve oyun nasıl biter.':
    'The rules of the Son Yorum! card game: how turns work, how comment and special cards are played, how the winning comment is picked and how the game ends.',
  'Kartlar ve özel kart etkileri – Son Yorum!': 'Cards and special effects – Son Yorum!',
  'Son Yorum! destesindeki 17 özel kart türünü tanı: saldırı, savunma ve yardımcı kartlar ne işe yarar, ne zaman oynanır?':
    'Meet the 17 special card types in the Son Yorum! deck: what attack, defense and utility cards do and when to play them.',
  'Botlara karşı tek başına oyna – Son Yorum!': 'Play solo against bots – Son Yorum!',
  'Son Yorum! oyununu tek başına, botlara karşı oyna. Bot sayısını, zorluğu ve hızı seç, üye olmadan hemen başla.':
    'Play Son Yorum! on your own against bots. Pick the number of bots, the difficulty and the speed, and start right away without signing up.',
  'Sık sorulan sorular – Son Yorum!': 'Frequently asked questions – Son Yorum!',
  'Son Yorum! kaç kişiyle oynanır, hesap gerekir mi, bağlantı koparsa ne olur? Oyun, odalar ve kartlar hakkında sık sorulan sorular.':
    'How many people can play Son Yorum!, do you need an account, what if you lose connection? Common questions about the game, rooms and cards.',
  'Hakkında – Son Yorum!': 'About – Son Yorum!',
  'Son Yorum!, Türk internet kültüründen ilham alan bir kart oyunu. Oyunun amacını ve ortaya çıkış hikâyesini öğren.':
    'Son Yorum! is a card game inspired by Turkish internet culture. Learn the goal of the game and the story behind it.',
  'İletişim – Son Yorum!': 'Contact – Son Yorum!',
  'Son Yorum! için hata bildir, öneri gönder ya da yeni tweet ve yorum fikri paylaş.':
    'Report a bug in Son Yorum!, send a suggestion or share an idea for a new tweet or comment.',
  'Yenilikler – Son Yorum!': 'What’s new – Son Yorum!',
  'Son Yorum! oyununa eklenen özellikler, yeni kartlar ve düzeltmeler.':
    'Features, new cards and fixes added to Son Yorum!',
  'Gizlilik – Son Yorum!': 'Privacy – Son Yorum!',
  'Son Yorum! hangi verileri tutar, neden tutar ve tercihlerini nasıl değiştirirsin?':
    'What data Son Yorum! keeps, why it keeps it and how to change your choices.',
  'Kullanım koşulları – Son Yorum!': 'Terms of use – Son Yorum!',
  'Son Yorum! oyununu kullanırken geçerli olan koşullar.':
    'The terms that apply when you use Son Yorum!',
};
