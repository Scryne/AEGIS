# DURUM — AEGIS — MASAK/KYB due diligence

> **Ne bu dosya:** sertifika değil **envanter**. Ölçülen gerçek durum; "çalışmıyor" yazan satır
> kusur değil, kayıt. Kapanış standardı: `ScryneOS/🎯 100-Command-Center/Kapanis-Standardi.md`

**Ölçüm tarihi:** 2027-01-02 (arayüz baştan; önceki: 2026-12-31 kod denetimi)

## 2027-01-02: arayüz baştan

- Bütün sayfalar yeni görünüme geçti (`DESIGN.md`); adresler, sayfalar ve işlevler yerinde, eşleştirme
  `docs/arayuz-islev-envanteri.md` içinde.
- **Ekrana gelenler:** kayıt düzenleme, bağ ekleme ve kaldırma, mükerrer kaydı birleştirme, başarısız taramayı yineleme,
  eşleşmede alan alan karşılaştırma. Olumsuz haber açılırken adların Google News'e gittiği yazıyor.
- **Davranış değişikliği:** `POST /auth/register` varsayılan kapalı; çıkış oturumu sunucuda da kapatıyor.
- **Kapanış denemesi:** her sayfanın her veri kaynağı tek tek bozuldu, 21 kaydetme işlemi sunucu hatası ve ağ kopmasıyla
  denendi. Düzeltilen: kütük kaydı okunamayınca karşılaştırma "Kayıtta yok" diyordu; paneldeki önizleme ilgili kişinin
  kaydını hiç okumuyordu; varlık sayfası bekleyen eşleşmeyi yalnız ilk 100 iş içinde arıyordu; menü sayaçları arızada
  sessizce kayboluyordu; `/sib` yetkisize varlığını söylüyordu; API ve işçi konteynerleri root çalışıyordu.
- **Üretim imajı:** işçi imajında OpenCV'nin sistem kütüphaneleri yoktu, sunucuda PDF çıkarımı hiç çalışmazdı. Düzeltildi;
  `İmajlar` işi artık API ve işçi imajını derler, root olmadığını ve yazılı ile taranmış PDF'in metne çevrildiğini dener.
  Modeller ilk belgede indirilir (internet ister) ve konteyner yenilenince yeniden iner.
- **Ölçüm:** 455 hızlı + 184 entegrasyon + 27 web testi; ruff, mypy, eslint, tsc, `next build`, `pnpm audit --prod` temiz.
  Dört rol, 17 sayfa, 390 ve 1440 px: axe-core bulgusu 0, yatay taşma yok. 12 uçtan uca akış ve en uzun ad denemesi geçti.
- **Doğrulanmadı:** 2026-12-31 listesi aynen geçerli; `security` işi pillow yüzünden kırmızı.

## 2026-12-31: kod denetimi (arayüz tasarımı kapsam dışı)

Bulgular, düzeltmeler ve sorular: `docs/denetim-2026-12-30.md`. Arayüzün işlev dökümü: `docs/arayuz-islev-envanteri.md`.

- **Kapanan en ağır hatalar:** motorun sorgu bazlı hatası "temiz" görünüyordu; eleme kararı yönetici listesi değişince
  başka kişiye geçebiliyordu; onaylı eşleşme on gece sonra dosyadan düşüyordu; kayıt birleştirme taramaları geride
  bırakıyordu; toplu yüklemede ve belgede TCKN açık saklanabiliyordu; üretimde rapor indirilemiyordu.
- **Ölçüm:** 454 hızlı + 180 entegrasyon + 17 web testi; ruff, mypy (158 dosya), eslint, tsc, `next build` temiz;
  `pip-audit` 1 (pillow CVE-2026-137940, düzeltilmiş sürümü yok; `security` işi bu yüzden kırmızı), `pnpm audit --prod` 0.
- **Çalışan ürün:** dört rol, 21 adres; ana akışlar, API kapalı ve kısmi arıza halleri; 74 karede taşma ve konsol hatası yok.
- **Doğrulanmadı:** gerçek SMTP, gerçek GLEIF ve haber kaynağı, Docling'in kendisi, üretim sunucusu. `-m screening`
  yerelde koşulmadı (Docker ister), CI'daki `screening-recall` işi koşar.
- **Göç 0018** uygulanmalı (karar taşıma, denetim sertleştirme).

**Yayına hazır karnesi (2026-11-25):** Kod ✅ · Ürün ✅ (asıl akış 11-13'te arayüzden uçtan uca, bu turda kod değişmedi) ·
Ön yüz ✅ (vitrin: cila) · Belge ✅ · Kapı ✅ (bulgular kasıtlı: sentetik `100000000xx` TCKN'leri, geliştirme varsayılan
parolaları, uydurma test alan adları) · Dış: VPS + üretim Compose, fiyat, ödeme kanalı, sözleşme, pilotlar, LLM hattı kararı.
Bundan sonra bulunan "v2 fikirleri"ne girer.

## 2026-11-25: cila turu

- **Kod:** 385 hızlı + 135 entegrasyon testi (yerel PG/Redis), ruff, ruff format, mypy (152 dosya), eslint, tsc, `next build`.
  `pnpm audit --prod`: next 16.4.3'te 7 orta (16.4.5'te kapanan) → 16.4.6, 0.
- **Cila (11-16 kareleri üzerinden, `_portfolyo/ekranlar/AEGIS/2026-11/`):**
  - Risk puanı dökümünde çubuklar en büyük kaleme göre ölçekleniyordu: tek kalemli +10/100 "Düşük" bir varlıkta çubuk tam
    doluydu. Artık puanın kendi ölçeği (100; kalemler aşarsa toplam).
  - Panel: dar ekranda beş kutucuktan beşincisi yarım satırda tek kalıyordu → satırı dolduruyor (derlenmiş CSS'te doğrulandı).
  - Vaka: özetteki "Son tarih" ile düzenleme alanı aynı etiketi taşıyordu → alan "Son tarihi değiştir".
- **Görülmedi:** düzeltilen ekranlar canlı yığında yeniden çekilmedi (yerel çalıştırma RLS rolleri + Docker'daki yente
  ister); değişiklikler küçük, derleme ve tip temiz.

## v2 fikirleri

- Panel "Son taramalar"da aynı varlığın art arda taramaları tek satırda gruplanabilir (Kaya Kardeşler üç kez).
- Varlık sayfasında "Risk değerlendirmesi: Standart" ile "Risk puanı: Düşük" iki ayrı ölçek; tek sözlükte birleştirmek.

---

**Önceki ölçüm: 2026-11-13**
**Tek cümle:** Asıl akış (varlık → tarama → eşleşme kararı → vaka → denetim izi) gerçek arayüzden uçtan
uca çalışıyor; sahip artık ekibini ekrandan kuruyor; 380 hızlı + 132 entegrasyon testi yeşil, açık 0.

## 2026-11-12/13: bitirme denetimi (ön yüz turu, ekip yönetimi, dayanıklılık)

- **Ekip yönetimi (yeni):** roller ürünün her yerinde kapılıydı ama sahip analist/denetçi ekleyemiyordu
  (yalnız `GET /members` ve kiracı CLI'ı vardı). `POST /members` (parolasız hesap + üyelik + 72 saatlik
  parola belirleme bağlantısı; SMTP varsa e-postayla, yoksa yanıtta bir kez), `POST /members/{id}/invite`
  (yalnız etkinleşmemiş üye), `PATCH /members/{id}` (son sahip düşürülemez; yeni rol jeton yenilemede).
  Yalnız sahip. Olaylar `member.invite` / `member.role_change`, yükte e-posta yok. Ekran: Ayarlar > Ekip
  (davet formu, rol seçimi, "Davet bekliyor", "Daveti yenile"). 5 entegrasyon testi (yetki, kiracı
  yalıtımı, çakışma, davet → parola → davet edilen rolle giriş, e-posta kanalı); sahip kapısı gevşetilince
  düşüyor. Tarayıcıda uçtan uca sınandı.
- **Üyeyi çıkarma (11-16):** `DELETE /members/{id}` (yalnız sahip; son sahip çıkarılamaz; hesap silinmez, karar
  ve denetim izi kişiye bağlı kalır). Çıkarma anında Redis'e oturum iptal damgası yazılır
  (`services/session_revocation.py`): damgadan önce verilmiş erişim/yenileme jetonları süreleri dolmadan 401 alır.
  Çıkarılan adres yeniden davet edilebilir (aynı hesap, eski parola geçmez). Olay `member.remove`. Ekran: Ayarlar >
  Ekip'te "Çıkar" + yerel `<dialog>` onayı. 5 birim + 3 entegrasyon testi; entegrasyon katmanı yerel PG/Redis'le
  135/135 (11-16).
- **Parolamı unuttum:** giriş ekranından bağlantı; jetonsuz `/reset-password` e-posta ister, cevap hesabın
  varlığını ele vermez.
- **Ayarlar ekranı:** eşik bandı gerekçe zorunlu, sunucuda doğrulanır; değişiklik geçmişi denetim izinden.
- **Dayanıklılık:** çözülemeyen şifreli kayıt listeyi düşürmüyor (satır "okunamadı", denetim izine bir kez);
  oturum commit'i yanıttan önce; aynı sunucuda ikinci test oturumu ilkinin veritabanını düşüremez
  (danışma kilidi); sonraki göçlerin tabloları uygulama rolüne açılıyor (değişmez testi).
- **Ön yüz turu:** 23 rota × 390/768/1280/1440 (açık tema; koyu tema yok) = 92 kare, taşma 0, konsol/5xx 0
  (8 kare bilinçli 404). Düzeltilenler: denetim izi Türkçe + dar ekranda kart, entegrasyon formu taşması,
  detay sekme başlıkları, eşleşme incelemesi kanıtı (skor ekseni, Türkçe özellikler), dokunma hedefleri,
  UBO düğümünde dayanak (kontrol / üst düzey yönetici), ülke adı, tarama listesinde mobil rozet.
- **Ölçüm (13 Kasım):** `uv sync --frozen`, ruff, ruff format, mypy (151 dosya) temiz; pytest hızlı 380,
  entegrasyon 132 geçti; OpenAPI drift yok; web tsc/eslint/build temiz; `pnpm audit` açık yok. Son CI yeşil.
- **UBO grafı (14 Kasım):** iki katmanlı yapıda katman atlayan oklar (holdinge de ortak kişinin doğrudan
  payı, üst katmandaki yönetici) ara düğümlerin altından geçiyor, etiketleri görünmüyordu; ara katmanda
  yol noktası yuvasıyla çözüldü, düğüm adları artık tam.
- **Bağımlılık:** dnspython 2.9.0 → 2.9.2 (CVE-2026-128089). `pip-audit` CI'da `security` işinde bloke edicidir.
- **Doğrulanmadı:** gerçek SMTP ile davet teslimi; koyu tema (ürün tasarımında yok); `-m screening`
  kapısı (yente + Elasticsearch Docker ister, yerelde koşulmadı).

## 2026-11-03 (2): E1.6'nın sunucu gerektirmeyen kısmı + yol haritası dürüstlüğü

- **Üretim dosyaları** (`docs/deploy.md`): 11 servisli üretim Compose (her serviste bellek/CPU sınırı,
  yeniden başlatma, sağlık kontrolü, döngüsel günlük; dışarı yalnız Caddy; beat ayrı servis), Caddy ile
  otomatik TLS, sırlar yalnız `/etc/aegis/aegis.env`'den ve her biri zorunlu (`${AD:?}`), parolası
  ortamdan gelen `aegis_app` rolü. Tek komutluk `infra/ops/deploy.sh` (+ `--geri-al`), yalnız elle
  tetiklenen `deploy.yml` (derle → GHCR → SSH; sır adları belgede). Bilerek tetiklenmedi.
- **Yedek:** gece `pg_dump` + okunabilirlik denetimi + SHA-256, döküm ve belgeler rclone ile istemci
  tarafında şifreli ikinci konuma; `geri_yukle.sh tatbikat` dökümü ayrı veritabanına yükleyip her
  kiracının denetim izi zincirini doğrular (`scripts/denetim_zinciri_dogrula.py`). `saglik.sh`: TLS,
  `/readyz`, servisler, yedek yaşı, disk → `ALERT_WEBHOOK_URL`.
- **Kiracı açma CLI'ı** (`scripts/kiraci_ac.py`): kurum + parolasız sahip + üyelik + kiracının ilk denetim
  olayı tek transaction'da, uygulama rolüyle (RLS); davet = süreli parola belirleme bağlantısı, ayrı
  olay, e-posta olaya girmez. SMTP yoksa hiçbir şey açmadan durur. 3 entegrasyon testi; 2/2 sabotaj
  yakalandı (açılış olayı silinince, sahibe parola verilince).
- **Bulunan açık:** parola sıfırlama e-postasındaki `/reset-password` sayfası web'de yoktu (bağlantı 404
  veriyordu) → sayfa eklendi; davet de onu kullanır.
- **Yol haritası:** Faz 0 ve E1.1–E1.4 kutuları koddan denetlendi; `[x]` yalnız kod + test varsa (dosya
  atıflı), kısmi olan `[~]` ve neyin eksik olduğu yazılı. E1.6'da yalnız kiracı aracı `[x]`.
- `apps/web/AGENTS.md` izlemeden çıktı (`next dev` her açılışta yeniden yazıyor), `.gitignore`'da.
- Testler: 379 birim (+9 üretim dosyası değişmezi) + 124 entegrasyon, ruff/mypy temiz, web
  lint/tsc/build temiz, shellcheck + actionlint temiz. CI'a `deploy-files` işi eklendi.
- **Yerel tatbikat** (Docker, yalnız Postgres): `initdb-prod` rolü süper kullanıcısız kurdu; 2 kiracı CLI
  ile açıldı; `yedek.sh --yalniz-yerel` → `geri_yukle.sh tatbikat` 1 sn, zincir 2/2 sağlam; kurcalanan
  olay `row_hash_mismatch` ile yakalandı. Eksik sırla compose başlamıyor.
- **Doğrulanmadı:** gerçek sunucu, alan adı, TLS sertifikası, Caddy'nin kendisi (bu ortamdan Docker
  Hub 429), imajların derlenip GHCR'a itilmesi (GHCR blob'ları bu ortamdan engelli), rclone uzak kopyası,
  MinIO imaj etiketi (Docker Hub'daki `minio/minio` 404), telefon bildirimi, bellek sınırlarının yük altında
  yeterliliği, gerçek SMTP ile davet teslimi.
- **Sahibinde (Scryne):** Türkiye veri merkezli sunucu, alan adı, uzak yedek hedefi (KVKK yurt dışı
  aktarım), dış uptime izleyicisi, pilotlar. Olumsuz haber LLM hattı ve embedding'e girilmedi (Invariant 3).

## 2026-11-03: ön yüz, izleme güvenilirliği, dosyada puan, ortaklık belgesi

- **Ön yüz:** "denetim dosyası" kimliği (DESIGN.md): gruplu gezinme, dar ekranda çekmece, panel günün tek cümlesiyle açılır.
  Hiçbir ekran kalkmadı. 22 ekran 1440/390 gözle görüldü, taşma 0.
- **Okunamayan şifreli kayıt:** tek kayıt Varlıklar ve ŞİB listelerini 500 yapıyordu; artık satırında işaretlenir, detay 503 ile sebebini söyler.
- **İzleme (ADR-0019):** koşu kaydı, bir yeniden deneme, görev yeniden tesliminde tekrar taramama, derece başına hemen/özet e-posta tercihi.
  Taranamayan varlık ekranda: sonuç YOK, temiz değil. Parola sıfırlama e-postası da bağlandı.
- **Dosyada puan dökümü (E2.3):** PDF ve Word; etken, puan, gerekçe, dayanak, ağırlık sürümü.
- **Ortaklık belgesi (E2.1):** yeni belge türü, oran belgede yazıldığı gibi; toplam 100 değilse güven düşer. Regresyon: kimlik sütunu oran sanılıyordu.
- Testler: 370 birim + 121 entegrasyon, mypy ve ruff temiz.
- **Doğrulanmadı:** gerçek SMTP teslimi; ortaklık çıkarımı gerçek pilot belgesiyle.
- **Bilerek yapılmadı:** olumsuz haber LLM hattı. Invariant 3 müşteri kişisel verisinin dışarı çıkmasını yasaklıyor; kişi adını dış modele göndermek
  proje kararı ister. Etiketli pilot seti de yok, eşik seçilemez. Karar Scryne'da: yerel model ya da kuralın açıkça değişmesi.
- Yol haritasında E0/E1 kutuları tarihsel olarak işaretsiz; E1.1–E1.5 yapılmış durumda, E0 görüşmeleri ve E1.6 kurulum değil.

## 2026-11-01: E3.7 sertleştirme (yerel kısım)

- Yetki taraması (otomatik, OpenAPI'den): her /api/v1 ucu kimliksiz 401; denetçi hiçbir yazma ucunda
  2xx alamıyor. İlk yazımda tarama 0 uç görüyordu (bu FastAPI sürümü router'ları sarmalıyor) ve boşuna
  geçiyordu; alt sınır kontrolü yakaladı, şemadan okumaya geçildi.
- pip-audit: pypdf 6.21.2'de 7 açık → 6.21.4. gitleaks: 31 commit, sızıntı yok.
- 1.000 satırlık toplu iş: 20,8 sn, tüm satırlar sonuçlandı, kota = taranan satır (`scripts/load_batch_1k.py`).
- Saklama: günlük görev kuru çalışma rapor moduna geçti (kiracı ve tablo başına aday, denetim olayı,
  silme yok). İşletim el kitabı `docs/runbook.md`.
- Sunucu gerektiren (açık): 50 eşzamanlı kiracı yük testi, ES yeniden indeksleme tatbikatı.

## 2026-11-01: E3.5 kullanım ölçümü iskeleti (ADR-0018)

- Kullanım kaynağa göre (ekran / API / toplu), %80 uyarısı, ay sonu dökümü (`usage_statement`, göç
  0016, RLS, worker her gün önceki dönemi kapatır, idempotent). Plan sayfasında döküm ve dönemler.
- Bulunan hata düzeltildi: motora ulaşılamayan tarama kotadan düşüyordu (toplu işin yeniden
  denemesinde aynı satır iki kez sayılıyordu). Kota sayacı ve döküm artık `failed`ı saymıyor;
  sabotajla sınandı.
- Açık (Scryne): fiyat, ödeme sağlayıcısı, tahsilat takibi, gelir panosu.

## 2026-11-01: E3.6 eşleşme kalitesi programı (ADR-0017)

- İnsan kararlarından yanlış pozitif ve inceleme oranı, işaret isabeti/duyarlılığı; otomatik
  elenenler ayrı sayılır (doğrusu bilinmez). Eşik taraması + güvenli öneri (≥ 30 karar, 0,05 pay;
  eşiği insan değiştirir). Olumsuz haber isabeti ve puana alınma ön koşulu. Haftalık worker + elle
  kayıt → eğilim (`match_eval_run`, göç 0015, RLS, izolasyon kapısında).
- Testler: birim 7 + entegrasyon 2; tüm paket yeşil. Canlı (aegis_dev): 6 demo kararıyla /quality
  sayfası, grafik, eğilim; 1440/390 taşma ve konsol hatası yok.
- Açık: gerçek kararlar birikince en az iki ayar turu (çıkış ölçütü 5); embedding kapısı veri bekliyor.

## 2026-11-01: E3.4 genel API — API anahtarı + webhook (ADR-0016)

- API anahtarı: rol kapsamlı (analist/denetçi; karar rolleri anahtara verilmez), yalnız özet
  saklanır, bir kez gösterilir, iptal anında etkili, anahtar başına dakikada 120 istek, taramalar
  kotaya sayılır. `X-API-Key` ya da `Bearer aeg_…`.
- Webhook: giden kutusu (işle aynı transaction), worker 30 sn'de bir teslim, HMAC imza,
  30 sn → 6 sa yeniden deneme, `dead` + elle yeniden gönderim, sır yenileme, test (ping), teslim
  kaydı. Yük kişisel veri taşımaz. SSRF: https + herkese açık adres, kayıtta ve her teslimde.
- Belge: `docs/api/README.md` (Türkçe hızlı başlangıç, Python/Node imza doğrulama), Postman
  koleksiyonu şemadan üretilir. Göç 0014 (`api_key` kimlik denetim düzlemi; webhook tabloları RLS).
- Testler: birim 12 + entegrasyon 4; tüm paket yeşil; 8/8 sabotaj (ilk turda kaçan 2 için test
  eklendi). Canlı (aegis_dev): Entegrasyonlar sayfasında anahtar açıldı, terminalden anahtarla
  /cases /batches /screenings 200, yönetim ucu 403, iptal → 401; iç ağ adresli webhook arayüzde
  doğru mesajla reddedildi. Dışarı istek atabilecek gerçek webhook bilinçli olarak eklenmedi.
- Not (demo verisi): aegis_dev'deki kurgusal kişi kaydının TCKN'si bilinen iki anahtarla da
  açılmıyor (eski bir oturumun geçici anahtarı); /entities bu DB'de 500 veriyor. Ürün bilinçli
  olarak kapalı başarısız oluyor; demo kaydı silinmedi.

## 2026-11-01: E3.3 toplu tarama (ADR-0015)

- CSV (UTF-8/Windows-1254, `;`/`,`), durumsuz önizleme + önerilen sütun eşlemesi, TCKN sütunu
  reddedilir; satırlar ER'den geçer (mevcut / yeni / belirsiz → insana), sonra elle taramayla aynı
  yol. Worker 25'lik parçalar, satır başına alt işlem, `SKIP LOCKED`, yeniden deneme; kota başlatırken.
- Sonuç: riske göre sıralı, süzgeçler, toplu vaka/izleme, Excel'e uygun CSV özet (formül korumalı).
  Göç 0013 (`screening_batch`, `screening_batch_row`, RLS, izolasyon kapısında).
- Testler: birim 10 + entegrasyon 4 yeni, tüm paket yeşil; 7/7 sabotaj yakalandı.
- Canlı (aegis_dev): 8 satırlık kurgusal CSV arayüzden yüklendi, eşleme önerisi doğru, başlatıldı.
  Bu makinede yente yok: "şimdi işle" satırları "yeniden denenebilir" diye düşürdü (doğru davranış),
  yeniden deneme + taklit motorla 6/6 tarandı, yaptırım satırı en üstte, toplu vaka açıldı, CSV indi.
  Görülen iki kusur düzeltildi: yeniden denemede eski hata metni kalıyordu; tümü başarısızken başlık
  yalnız "Tamamlandı" diyordu. 1440/390 taşma yok.

## 2026-11-01: Phase 3 — E3.1 tam izleme çekirdeği + E3.2 vaka yönetimi (ADR-0014)

- Alarm derecesi (yaptırım → kritik, PEP / onaylı eşleşmenin düşmesi → yüksek), alarm anında risk
  puanı kaydı (önce/sonra alarmda), kritik/yüksek alarm vaka açar (kritik → EDD listesiyle; alarm
  başına tek vaka, tekillik kısıtı). Göç 0012: `compliance_case` + `case_comment` (RLS, izolasyon
  kapısında), alarm `severity`/`reassessment`.
- Vaka: durum makinesi (analist yükseltir, karar uyum uzmanının), gerekçe zorunlu, EDD tamamlanmadan
  karar yok, karar anında puan yeniden kayda geçer; atama, son tarih, yorum; geçmiş denetim izinden.
- Phase 3 çıkış ölçütü 1 testte uçtan uca: veri değişikliği → kritik alarm → EDD vakası → kapanış →
  puan yükseldi (`case_decision`). Birim 13 + entegrasyon 4 yeni, tüm paket yeşil; 8/8 sabotaj
  yakalandı; göç ileri-geri-ileri temiz.
- Canlı (aegis_dev, taklit yente ile kurgusal iki şirket): /monitoring derece + puan + vaka bağı,
  /cases kuyruğu, vaka ayrıntısında atama → inceleme → EDD kapısı (409 mesajı) → madde → kapanış;
  1440 ve 390'da taşma yok. Not: API Windows'ta Selector döngüsüyle başlatılmalı (psycopg async).
- Açık: sicil/gazete ve olumsuz haber yeniden kontrolü (kaynak yok), yönlendirme/özet (e-posta yok).

## 2026-11-01: E2.5 olumsuz haber betası (ADR-0013)

- Kapsam yol haritasının zaman kutusu kuralıyla: toplama + elle ayıklama; LLM hattı Phase 3'e.
  Kaynak Google News RSS (tr-TR): kamuya mal olmuş bir isimde iki sorgu 30+30 sonuç, hedefli sorgu
  olumsuz başlıkları getirdi (canlı ölçüm). GDELT bu ağdan oran sınırında.
- `adverse_media_item` (göç 0011, RLS, izolasyon kapısında); beta bayrağı sahipte; 5 dk oran
  sınırı; "ilgili/ilgisiz" kararı gerekçeli ve denetimli; risk puanına girmez.
- Testler: birim 4, entegrasyon 2 yeni; tüm paket yeşil. Beta kapısı mutasyonla kaldırılınca test
  düşüyor. Testte bulunan gerçek hata: Türkçe karakterli User-Agent uygulama açılışını düşürüyordu.
- Canlı (aegis_dev): Plan sayfasından beta açıldı, varlık sayfasında tarama çalıştı (kurgusal demo
  şirketine haber yok → "Bu adla haber bulunamadı"); 1440/390 taşma 0, konsol 0. Demo'ya gerçek
  kişi kaydı bilinçli olarak eklenmedi.

## 2026-11-01: E2.6 plan ve kota (ADR-0012)

- Kiracı planı `organization.plan_code` (göç 0010), katalog kodda (pilot / standart / kurumsal),
  atama `scripts/plan_ata.py`. Kullanım = Türkiye takvim ayında kullanıcının başlattığı
  taramalardaki özne sayısı; gece izlemesi sayılmaz.
- Senkron, varlık ve derin tarama uçlarında kota kapısı: aşım izni olmayan planda 402
  `quota_exceeded`, kısmi tarama yok, kiracı satırı kilitli. İzlemeye almada plan sınırı 409.
- Testler: entegrasyon 2 + birim 3 yeni; tüm paket yeşil. Kota kapısı mutasyonla kaldırılınca test
  düşüyor. Canlı (aegis_dev): `/billing/usage` ve "Plan ve kullanım" sayfası 1440/390 taşmasız;
  web'deki eksik favicon (404) eklendi.
- Kod dışı (Scryne): fiyat, ödeme kanalı (iyzico/PayTR), abonelik sözleşmesi, pilot dönüşümü.

## 2026-11-01: E2.2 ŞİB taslağı (ADR-0011)

- Form alanları MASAK'ın SM/SMMM/YMM rehberinden (MSK-RHB-ŞİB-018-1.0, 16.06.2025, §4.2 A–G) ve
  SK tablosundan (41 kod) birincil kaynakla teyit edildi; 10-31'de teyit olmadığı için yazılmamıştı.
- Dosyadan ön doldurma (kimlik, gerçek faydalanıcılar, risk bulguları); kategori/SK/işlemler boş
  (yükümlünün kararı); iskelet açıklama değiştirilmeden dışa aktarılamaz. Word çıktısı A–G sırasında,
  gizlilik ibareli. Yalnız sahip/uyum görevlisi; form şifreli (göç 0009, RLS), denetim izi içeriksiz.
- Testler: birim +17, entegrasyon +5 (izolasyon kapısına `sib_draft`); 5/5 mutasyon. Gerçek API + web
  turu: aç → düzenle → kaydet → Word indir, 1440/390 taşmasız.
- Açık: pilot uyum görevlileriyle gerçek bildirime karşı doğrulama; 10 iş günü süresi yalnız ikincil
  kaynakta teyitli (sayaç eklenmedi).

## 2026-10-31: Phase 2 başladı — E2.1 gerçek faydalanıcı (UBO)

- **Hesap:** saf çekirdek (`aegis_core.ubo.compute`) + özyinelemeli CTE ile zincir toplama +
  `ubo_computation` anlık görüntüsü (migration 0006, RLS, saklama, girdi özeti) + `ubo.compute`
  denetim olayı. Katman çarpımı, çapraz pay, döngü (açıkça raporlanır), yabancı/ortaksız tüzel
  kişi, eksik pay, kontrol → üst düzey yönetici dayanağı. Eşik varsayılanı "%25'ten fazla",
  kapsayıcı yorum seçilebilir (ADR-0009).
- **API:** `POST/GET /entities/{id}/ubo`, `/ubo/history`; taranmamış UBO'lar yanıtta.
- **Arayüz:** şirket sayfasında "Gerçek faydalanıcı" paneli — katmanlı sahiplik grafı (UBO yolları
  ana renkte, döngü kesikli kırmızı, çözülemeyen düğüm kesikli sarı), yollar, belirsizliğin nedeni,
  tek tıkla tarama. Gerçek API + web ile 1440/390'da doğrulandı, taşma 0, hata 0.
- **Testler:** birim 273 (+14 UBO), entegrasyon 83 (+4 UBO; izolasyon kapısına `ubo_computation`
  eklendi). Docker'sız çalıştırma: `AEGIS_TEST_PG_SERVER` + `AEGIS_TEST_REDIS_URL`.
- **E2.3 açıklanabilir risk puanı:** sabit ağırlıklı faktör modeli (v1, ADR-0010), her faktör gerekçe
  + dayanak bağlantısıyla; canlı puan yazmaz, "kayda geçir" ve UBO hesabı `risk_score_snapshot`'a
  (göç 0007, RLS) yazar, zaman çizelgesi yalnız değişimleri taşır. Şirket sayfasında puan paneli
  (1440/390 doğrulandı). Yüksek riskli ülke listesi yapılandırmadan (`HIGH_RISK_COUNTRIES`, boş).
- **E2.4 izleme-lite:** varlıkta `monitored` bayrağı (göç 0008), gece 02:45 UTC görevi (senkrondan
  sonra) izlenen varlıkları elle taramayla aynı çekirdekle (`screening.entity_run`) yeniden tarar;
  önceki koşuyla yapısal fark (yeni eşleşme / onaylı eşleşme çıktı / konu değişti; insanın daha önce
  elediği kayıt "yeni" sayılmaz) → `monitoring_alert` (RLS) + denetim olayı. "İzleme" sayfası ve
  varlık sayfasında anahtar; onay gerekçe ister. Sahte yente ile canlı API+web'de doğrulandı.
  E-posta kanalı yok (projede SMTP altyapısı yok).
- **Testler:** birim 290 (+9 puan, +8 fark), entegrasyon 87 (+2 puan, +2 izleme; izolasyon kapısına
  `risk_score_snapshot`, `monitoring_alert`).
- **Açık:** ortaklık tablosunun belgeden çıkarımı, pilot dosyalarda doğrulama, dosya raporunda puan
  sayfası. E2.2 (ŞİB taslağı), E2.5 (olumsuz haber), E2.6 (ödeme) başlamadı.

## Ne çalışıyor (ölçüldü)

- **Testler:** birim + normalizasyon recall tabanı 259 · kiracı izolasyon kapısı + API
  entegrasyonu (testcontainers) 79 · gerçek yente/Elasticsearch üzerinden recall 36/36.
  ruff, mypy (strict), web lint/tsc/build temiz.
- **Güvenlik:** `pip-audit` 0, `pnpm audit` (tümü) 0, gitleaks temiz.
- **Uçtan uca demo** (`scripts/demo_verisi.py`, kurgusal): 3 KYB vakası — temiz şirket (yönetici +
  gerçek faydalanıcı + imza sirküleri PDF → Docling → 3 doğru öneri), doğrulanan eşleşme,
  gerekçeyle elenen eşadlı; 2 PDF dosya raporu, 21 denetim olayı, hash zinciri doğrulandı.
- **Arayüz:** 13 ekran × masaüstü/mobil, 26/26 yatay taşmasız ve konsol hatasız.

## 2026-09-26 denetiminde kapatılanlar

1. **CI 08-08'den beri kırmızıydı:** gitleaks bir test fikstürü anahtarını sır sanıyordu
   (yalnız `conftest.py`'de, geçmiş dahil doğrulandı) → gerekçeli `.gitleaksignore`.
2. **Bağımlılıklar:** Next 16.0'da 2 kritik (Image Optimizer'da kimlik doğrulamasız RCE dahil) +
   11 yüksek üretim açığı; cryptography + pypdf'te 5 açık. CI'daki `pip-audit` `|| true` ile hiç
   kırılmıyordu, npm denetimi yoktu → ikisi de bloke edici.
3. **Belge çıkarımı yanlış kişiye yanlış TCKN bağlıyordu:** Docling satırları paragrafta birleştiriyor;
   ikinci yetkiliye birincinin TCKN'si ve yetki ifadesi gidiyordu, unvan satırı kişi önerisi
   üretiyordu → satır yapısı geri kurulur, TCKN önce kişinin kendi satırında aranır (4 test).
4. **Öneri gövdesinde TCKN düz metin duruyordu** (ADR-0007 §5'e aykırı) → şifreli token + maske;
   eski satırlar okunur; veritabanı düzeyinde test.
5. **Başarısız/atlanmış çıkarım hiç yeniden denenemiyordu** (görev idempotent) → `POST
   /documents/{id}/extract` + denetim olayı + arayüz butonu (4 test).
6. **Elenen yüksek skorlu aday** taramayı sonsuza dek "acil inceleme"de tutuyordu → `flagged_pending`.
7. **Windows'ta worker hiç görev işleyemiyordu** (Proactor döngüsü) → Selector politikası; README'ye
   Windows notları (beat, `TORCHDYNAMO_DISABLE`).
8. Dev ortamında biçimi yanlış şifreleme anahtarı ham 500'e dönüşüyordu → açılışta doğrulama;
   `.env`'e bağlı düşen şifreleme testi hermetik.
9. **Arayüz:** mobilde her sayfa taşıyordu (kabuk) + ham eşik JSON'u; menüde aktif sayfa yoktu;
   Panel yalnız üye listesiydi → iş kuyruğu panosu; tanıtım sayfası tek başlıktı; kararlı adayda
   aynı kararın butonu. DESIGN.md oluşturuldu (lint 0 hata).

## Ne yarım / bilinçli açık

- E1.6: sunucusuz kod 11-03'te yazıldı (yukarıda); sunucu, TLS, şifreli hacimler, uzak yedek, üretimde geri yükleme tatbikatı ve pilotlar açık.
- Docling PDF yolu üretilmiş belgeyle doğrulandı; **gerçek pilot belgeleri** hâlâ gerekli. VKN
  kontrol basamağı resmî spesifikasyona karşı doğrulanmadı.
- MASAK kaynak dosya düzeni ve `aegis_all` birleşik kapsamı canlı kurulumda teyit edilecek.
