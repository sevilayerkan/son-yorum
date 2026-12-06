# Geliştirme planı
1. Karar kapısı: OPEN_DECISIONS maddelerini kullanıcıyla netleştir; karar kaydı güncelle. Repo varsa incele, yoksa monorepo kur. README, CI, lint, typecheck, Docker Compose.
2. Saf motor: kart instance modeli, dağıtım, tur, seçim, sonuç, sıralama, RNG; unit test. Önce 3 kişi temel oyun.
3. Özel kartlar: saldırı zinciri ve savunma; diğer 14 tür; phase validation, invariant ve etkileşim testleri. Son Yorum ve takas.
4. Sunucu: oda/lobi, Socket.IO, auth/reconnect, snapshot, idempotency, sahip devri, geç katılım; integration test.
5. UI: masaüstü oyun masası, responsive mobil, modal, sonuç, lobi; Playwright çoklu context.
6. Public site: landing, rules/cards/FAQ, about, contact, privacy/terms/changelog, 404; erişilebilirlik.
7. İçerik: 100 tweet +240 yorum özgün seed, 66 özel instance; adet/ID doğrulama; kullanıcı içerik incelemesi.
8. Playtest ve release: 2/3/16 kişi, bağlantı kesme, edge case, güvenlik, performans, deploy dokümantasyonu. Üretim gizlilik ve iletişim ayarları onaylanmalı.

Her aşamada küçük commit öner, değişiklikleri ve çalıştırılan testleri raporla. Test çalıştırılmadıysa açıkça belirt. Kapsam dışı özellik ekleme. Kullanıcı onayı olmadan üretime deploy etme.
