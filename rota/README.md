# Rota v123 • Bağımsız demo

Güncel Rota arayüzünden türetilmiş, yalnızca kurgusal veriler içeren bağımsız demo. Herhangi bir yapay zekâ hesabı, API anahtarı veya üyelik gerekmez. Bu paket canlı siteyi veya gerçek operasyon kayıtlarını taşımaz.

## Bilgisayarda çalıştırma

Node.js 24 ve Bash gerekir (Windows'ta Git Bash veya WSL). İlk derlemede bağımlılıklar npm'den indirilir.

```sh
npm run setup
npm run build
npm start
```

`http://127.0.0.1:4173` adresini aç. Sunucu yalnızca kendi bilgisayarından istek kabul eder. Yerel veriler `.rota-data/rota.sqlite` dosyasına yazılır. Dosya paylaşmadan veya yedeklemeden önce uygulamayı kapat.

Yerelde giriş sorulmaz, bilgisayarın sahibi site sahibi sayılır. Giriş ekranını ve rolleri denemek için:

```sh
ROTA_LOGIN=1 ROTA_DEMO_PASSWORD="en-az-24-karakterlik-bir-sifre" npm start
```

Kullanıcı adı `demo`. Testler: `npm run build` sonrası `npm test`.

## Kendi Cloudflare hesabında yayınlama

Workers ve D1 kullanılır. Yapılandırma örneği gerçek bir yayına bağlanmaz.

1. `npm run setup` çalıştır. `npx wrangler login` ile Cloudflare hesabını bağla.
2. `npx wrangler d1 create rota-v123-demo` ile veritabanı aç. `wrangler.example.jsonc` dosyasını `wrangler.jsonc` olarak kopyala ve verilen D1 kimliğini yerleştir.
3. `npx wrangler d1 migrations apply DB --remote` ile şemayı kur. **Her güncellemede yayından önce tekrar çalıştır**; yeni tablolar eklenir, eski kayıtlar değişmez.
4. `npx wrangler secret put ROTA_DEMO_PASSWORD` ile en az 24 karakterli bir site sahibi şifresi kaydet. Şifreyi GitHub'a yazma.
5. `npx wrangler deploy` ile yayınla. Site sahibi `demo` kullanıcı adı ve bu şifreyle girer.

## Kişisel hesaplar ve roller

1. Site sahibi **Ekip** ekranında e-postayı ve rolü kaydeder: Operasyon, Muhasebe veya Rehber.
2. Listede **Giriş hesabı aç** 16 karakterlik geçici şifre üretir. Yalnız bir kez gösterilir; Rota e-posta göndermez.
3. Kişi ilk girişte kendi şifresini seçer. **Şifre sıfırla** ve **Girişi kapat** açık oturumları da kapatır.

| Rol | Görebildiği |
| --- | --- |
| Site sahibi | Her şey, ekip ve hesaplar |
| Operasyon | Ekip ve hesaplar dışında her şey; Muhasebe’de yalnız okuma ve taslak fatura |
| Muhasebe | Yalnız Muhasebe ve Grup Finansı |
| Rehber | Yalnız kendi grupları |

Eski `ROTA_DEMO_USERS` listesi çalışmaya devam eder; o hesapların şifresi yalnız sunucu ayarından değişir.

## Grup maliyet ve satışı

Grup sayfasının altındaki **Maliyet ve satış** bölümü:

- **Plandan getir:** Otel (oda × gece), restoran, müze, tur, transfer, iç hat uçuşu, mağaza, opsiyonel tur ve rehber için satır açar. İkinci kullanımda yalnız yenileri ekler. Kontratta tek bir fiyat eşleşirse o gelir; otel kontrat fiyatı oda ve gece başı kabul edilir.
- **Hesap:** Kişi başı, grup başı veya adet. Kişi sayısı değişince toplam da değişir.
- **Rehber öder:** İşaretli satırlar rehber avansında toplanır, Excel’de ayrı sayfadır.
- **Faturala:** Satırlardan cari bazında taslak fatura açılır. Fatura onaylanınca tahmini tutarın yerine geçer; bağlı satır kilitlenir.

## Muhasebe

- **Faturalar:** Satış ve tedarikçi faturası; taslak, onay, iptal. Vergi dahil/hariç, satır indirimi, hesap kodu.
- **Ödemeler:** Tahsilat, ödeme, iade. Bir ödeme birden çok faturaya bağlanır, artanı cüzdanda kalır.
- **Dekont ve kayıttan düşme:** Fatura başına toplamı sınırı (varsayılan 50 USD) aşan kayıttan düşme site sahibinin onayını bekler.
- **Raporlar:** Kâr/zarar, yaşlandırma, borç raporu, fatura satırları, cari ekstre, çift taraflı fişler. Hepsi Excel’e çıkar.
- **Kurlar:** TCMB döviz alış veya elle. Belge gününde yoksa en fazla 10 gün önceki kur kullanılır; kuru olmayan satır toplama girmez ve uyarı çıkar.

Resmî fatura veya e-fatura düzenlemez. Hesap planı eşlemesi (`worker/accounting-model.js`) mali müşavir onayı ister.

## Giriş korumaları

Şifreler PBKDF2-SHA256 özetiyle, oturum anahtarları SHA-256 özetiyle saklanır. Oturum 12 saat sürer. Aynı ağ adresinden 10 hatalı denemeden sonra o adres 10 dakikalık pencere bitene kadar bekletilir. Aynı anda toplu gönderilen denemeler bu sınırı aşabilir. Şifre özeti işlemci süresi kullanır; Cloudflare ücretsiz planın süre sınırına takılırsa ücretli plan gerekir (gerçek yayında denenmedi).

[Workers kurulum kılavuzu](https://developers.cloudflare.com/workers/get-started/guide/) · [D1 kılavuzu](https://developers.cloudflare.com/d1/get-started/)

Bu paket kişisel demo içindir. Tek bir demo çalışma alanı kullanır. Gerçek Sheets, kurumsal hesaplar ve gerçek operasyon verileri bağlı değildir; çevrimiçi demoya gerçek müşteri verisi ekleme. D1 kayıt boyutu ve ücretsiz kota, çok büyük veri aktarımlarını sınırlayabilir.

## Başka bir geliştirici veya asistanla devam etme

Arşivi çalışma klasörüne çıkar. İlgili asistanı veya editörü bu klasörde aç; başlangıç noktası `README.md`, ardından `PROJECT-GUIDE.md`. Hazır çalışma çıktısı `dist/` içinde; kaynak değiştirildiğinde yeniden derle. Kaynak dosyalar birlikte verildiği için önceki sohbeti, bir platform oturumunu veya API anahtarını paylaşmak gerekmez.
