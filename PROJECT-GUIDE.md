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
| Yerel ve çevrimiçi çalışma | `standalone/local.mjs`, `standalone/cloudflare.mjs`, `standalone/storage.mjs` |

`npm start`: arşivdeki hazır uygulamayı Node.js 24 ile açar. Kaynak değişirse `npm run setup` ve `npm run build` çalıştır. Derleme, ayrı kaynak dosyalarını Worker girişine birleştirir; büyük gömülü HTML/CSS/JS dizelerini elle düzenlemek yerine ilgili kaynak dosyasını düzenle.

Yeni örnekler açıkça uydurma olmalı: DEMO kodları, `.invalid` e-posta alanı, yapay personel ve işletme isimleri. Gerçek kaynak URL'si, hesap bilgisi veya sır commit'leme. Yerel SQLite dosyası dağıtım paketine dahil değildir.
