# Rota v123 — geliştirici devri

Bu paket güncel Rota uygulamasından türetilen **kurgusal ve bağımsız** demo sürümüdür. Gerçek iş kayıtları ve gerçek hesaplar taşınmadı. Eski Google Sheets bağlantıları ayrıldı. Bu paket üretim sunucusunun yedeği değildir.

## Nereden başlanır?

| Alan | Kaynak |
| --- | --- |
| Uygulama kabuğu ve menüleri | `worker/unified-ui.js`, `worker/unified-client.js`, `worker/route-client.js` |
| Ana ekran ve operasyon | `worker/reference-dashboard.*`, `worker/ui.html` |
| Gruplar ve gün gün program | `worker/groups*.js`, `worker/groups.html` |
| Bölge, Balon, Chios | `worker/region-design.*`, `worker/calendars-*.js` |
| Transferler ve araçlar | `worker/transfer-*.js`, `worker/fleet-*.js` |
| Kontratlar ve belgeler | `worker/contracts*`, `worker/docs*` |
| Ayarlar ve diller | `worker/settings-workspace.js`, `worker/device-preferences.js`, `worker/interface-messages.json` |
| Giriş, oturum ve hesaplar | `standalone/gate.mjs`, `standalone/auth.mjs`, `standalone/passwords.mjs`, `standalone/login-pages.mjs` |
| Veritabanı tabloları | `migrations/*.sql`, `standalone/database.mjs` |
| Grup maliyet ve satışı | `worker/services-model.js`, `worker/services-api.js`, `worker/services-ui.js` |
| Muhasebe | `worker/accounting-model.js` (kurallar), `worker/accounting-api.js`, `worker/accounting.html` |
| Grup finansı | `worker/finance-*.js`, `worker/finance.html` |
| Yerel ve çevrimiçi çalışma | `standalone/local.mjs`, `standalone/cloudflare.mjs`, `standalone/storage.mjs` |

`npm start`: arşivdeki hazır uygulamayı Node.js 24 ile açar. Kaynak değişirse `npm run setup` ve `npm run build` çalıştır. Derleme, ayrı kaynak dosyalarını Worker girişine birleştirir; büyük gömülü HTML/CSS/JS dizelerini elle düzenlemek yerine ilgili kaynak dosyasını düzenle.

Yeni örnekler açıkça uydurma olmalı: DEMO kodları, `.invalid` e-posta alanı, yapay personel ve işletme isimleri. Gerçek kaynak URL'si, hesap bilgisi veya sır commit'leme. Yerel SQLite dosyası dağıtım paketine dahil değildir.

Giriş ve deneme sınırı `standalone/auth.mjs`, güvenlik başlıkları `standalone/runtime.mjs`, `/api/state` ve `/api/projects` yazma kontrolleri `worker/server-tail.js` içindedir. `/api/state` mevcut bir grupta yalnız rehber, araç, not, program, kontrol kutuları ve rota alanlarını değiştirir; ekrana yeni alan eklersen `guardGroupFields` listesine de ekle.

## Veri nerede durur?

- `rota_objects`: gruplar, transferler, ekip ve diğer ekranların JSON kayıtları. Yapısı değişmedi.
- `rota_fin_*`: grup finansı. Her kalem ayrı satırdır. Eski JSON finans kaydı, grup ilk açıldığında bir kez kopyalanır; eskisi silinmez.
- `rota_accounts`, `rota_sessions`: kişisel giriş. `rota_audit`: finans, ekip ve hesap değişiklikleri.

- `rota_grp_services`: grup maliyet ve satış satırları.
- `rota_acc_*`: muhasebe. Açık bakiye ve cüzdan saklanmaz, her okumada belgelerden hesaplanır. `rota_acc_guard` bir kuralın bozulduğu işlemi bütünüyle geri aldırır.

Yeni tablo için `migrations/` altına sıradaki numarayla dosya ekle; yayınlanmış bir dosyayı değiştirme. Komutlar `IF NOT EXISTS` kullanmalı, çünkü yerel sunucu her açılışta hepsini çalıştırır. Yazma ile geçmiş satırı aynı `batch` içinde olmalı.
