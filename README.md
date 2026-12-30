# Rota · v123 bağımsız geliştirici paketi

**Güncel Rota’nın ekranları ve sunucu tarafı, kurgusal verilerle ve bağımsız çalışma ortamıyla.**

[**v123 kaynak ve hazır çalışma paketi (ZIP)**](rota-v123-bagimsiz.zip) · [Geliştirici rehberi](PROJECT-GUIDE.md) · [Herkese açık portföy önizlemesi](https://limestrom.github.io/rota-portfolio-demo/)

![Bağımsız v123 operasyon kokpiti, yalnızca DEMO kayıtları](rota-v123-kokpit.jpg)

## Hangi dosyayı kullanmalıyım?

- **`rota/`**: Geliştirmenin sürdüğü kaynak klasör. Kişisel giriş, muhasebe rolü ve finans tabloları buradadır. ZIP dosyaları v123 olarak donduruldu.
- **`rota-v123-bagimsiz.zip`**: Dondurulmuş v123 paketi. Düzenlenebilir kaynak dosyaları, hazır uygulama çıktısı, yerel sunucu, SQLite şeması, Cloudflare Worker ve D1 örneği içindedir.
- **`rota-v123-demo-source.zip`**: Eski bağlantıları bozmamak için tutulan, aynı temiz paketin kopyası.
- Bu deponun kökündeki `index.html` ve küçük JavaScript dosyaları, eski bağımsız portföy önizlemesidir. **Güncel tam kaynak `rota/` klasöründedir.**

## Kendi bilgisayarında aç

Depoyu indir. Node.js 24 ile `rota` klasöründe `npm run setup`, `npm run build` ve `npm start` çalıştır, `http://127.0.0.1:4173` adresini aç. Yerel veritabanı ilk açılışta oluşur. Kaynağı düzenledikten sonra `npm run build` ile yeniden derle.

Claude Code, Codex veya başka bir editörle devam etmek için ona **`rota` klasörünü** ver ve önce `PROJECT-GUIDE.md` ile `README.md` dosyalarını okumasını söyle. Bir sohbet geçmişine, hesap erişimine ya da yapay zekâ API anahtarına ihtiyaç yok.

| Bölge Girişi · örnek kayıtlar | Ayarlar · veri yönetimi ve görünüm |
| --- | --- |
| [![Bağımsız v123 Bölge Girişi](rota-v123-bolge.jpg)](rota-v123-bolge.jpg) | [![Bağımsız v123 Ayarlar](rota-v123-ayarlar.jpg)](rota-v123-ayarlar.jpg) |

## İçerik ve güvenlik

Paket; anasayfa, gruplar, bölge ve opsiyonel turlar, transferler, araç operasyonu, kontratlar, belgeler ve ayar modüllerinin kaynaklarını içerir. Örnek senaryolar, gerçek müşteriye veya şirkete bağlı olmayan `DEMO` grupları ve uydurma işletmeler kullanır.

Canlı Sheets eşitlemesi ve kurumsal hesap bağlantıları dışarıda tutuldu. Paket kişisel hesap bilgisi, platform oturumu, veri tabanı dökümü veya üretim parolası içermez. İnternette yayınlamak için hesabına özel yapılandırmayı ZIP içindeki README üzerinden kur; sırları depoya yazma.
