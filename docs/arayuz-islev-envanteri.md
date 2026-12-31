# Arayüz işlev envanteri

2026-12-31'de çalışan uygulamadan (dört rol, bütün sayfalar) ve koddan çıkarıldı. Arayüz yeniden
tasarlanırken **korunması gereken işlevi** anlatır; görünüm, düzen ve bileşen seçimi hakkında
hiçbir şey söylemez. Yeni tasarım bittiğinde her satır burada karşılığını bulmalı.

## 1. Ürünün bozulmaması gereken sözleri

1. **Sonuç yoksa "temiz" denmez.** Başarısız, yarım, sıradaki ve kesilmiş tarama hiçbir ekranda
   yeşil ya da "eşleşme yok" görünmez.
2. **Yüklenemeyen veri boş liste gibi görünmez.** Her bölümün "kayıt yok" ile "yüklenemedi" hali ayrıdır.
3. **Liste tazeliği söylenir.** Panel, Taramalar ve varlık dosyası eski, tarihi bilinmeyen ya da hiç
   yüklenmemiş listeyi adıyla yazar.
4. **Eşleşmeye insan karar verir.** Ekran öneri gösterir, onayı kendisi vermez. Tek otomatik karar
   eşik altındaki adayın elenmesidir ve "kendiliğinden" diye etiketlenir.
5. **ŞİB'in varlığı gizlidir** (5549 s.K. m.4/2): analist ve denetçi menüde, varlık sayfasında, vakada ya da
   adres yazarak göremez.
6. **TCKN hiçbir yerde açık yazılmaz**; yalnız son dört hane (`*******0776`). Şifresi çözülemeyen alan
   "okunamıyor" uyarısıyla gösterilir, boş bırakılmaz.
7. Risk rengi tek başına anlam taşımaz; yanında her zaman metin vardır.
8. Saatler Türkiye saatidir (`31.12.2026 17:10`). Tarih ve ülke adı tarayıcının diline bırakılmaz:
   sunucu ile tarayıcı farklı metin üretince sayfa bozuluyordu (`lib/tarih.ts`, `lib/ulkeler.ts`).

## 2. Roller

| İşlem | Sahip | Uyum Görevlisi | Analist | Denetçi |
|---|:-:|:-:|:-:|:-:|
| Panel, tarama, toplu iş, varlık, izleme, vaka, ayar görme | ✓ | ✓ | ✓ | ✓ |
| Tarama başlatma, toplu yükleme, varlık açma, belge yükleme, öneri kabul/ret | ✓ | ✓ | ✓ | – |
| UBO hesaplama, puanı kaydetme, dosyayı PDF/Word üretme | ✓ | ✓ | ✓ | – |
| Üretilmiş rapor ve belge indirme | ✓ | ✓ | ✓ | ✓ |
| İzlemeye alma/çıkarma, alarmı "görüldü" yapma | ✓ | ✓ | ✓ | – |
| Olumsuz haber tarama ve inceleme (beta açıksa) | ✓ | ✓ | ✓ | – |
| Vaka açma, atama, EDD maddesi, yorum, incelemeye alma, EDD'ye yükseltme | ✓ | ✓ | ✓ | – |
| **Eşleşme onayı/elemesi, tutarsızlık kararı** | ✓ | ✓ | – | – |
| **Vaka onaylama, kapatma, yeniden açma, son tarih** | ✓ | ✓ | – | – |
| ŞİB taslağı (görme dahil) | ✓ | ✓ | – | – |
| Eşik bandı, izleme bildirimi tercihi, kalite ölçümünü kaydetme | ✓ | ✓ | – | – |
| Webhook ekleme, durdurma, sır yenileme, test, yeniden gönderme | ✓ | ✓ | – | – |
| Denetim izi, eşleşme kalitesi, entegrasyonlar, dönem dökümleri | ✓ | ✓ | – | ✓ (okur) |
| API anahtarı açma/iptal, ekip yönetimi, olumsuz haber betası | ✓ | – | – | – |

Yetki sunucuda da ayrıca denetlenir ve her istekte veritabanından okunur: rolü değişen üye bir sonraki
işleminde yeni yetkisiyle çalışır, çıkarılan üyenin oturumu hemen kapanır. Arayüz, yapılamayacak işlemi
göstermez ya da neden yapılamadığını yazar ("Eşik bandını sahip ve uyum görevlisi değiştirir; rolünüz
(Analist) bu ayarı yalnız görür.").

## 3. Kabuk ve ortak davranış

- **Menü**, üç grup. *Çalışma:* Panel, Taramalar, Toplu Tarama, Varlıklar, İzleme, Vakalar. *Bildirim ve
  denetim:* ŞİB Taslakları, Denetim İzi, Eşleşme Kalitesi. *Hesap:* Entegrasyonlar, Plan ve Kullanım,
  Ayarlar. Rolün göremeyeceği madde hiç çizilmez; geçerli sayfa `aria-current` taşır. Dar ekranda çekmece.
- Oturum sahibinin e-postası ve rolü; **Çıkış** (sunucuya ulaşılamazsa "Çıkış yapılamadı", oturum açık kalır).
- **Oturum:** iki httpOnly çerez. Erişim jetonu bitince sessizce yenilenir; yenilenemezse
  `/login?oturum=bitti&next=…` ve girişten sonra kaldığı sayfaya dönüş. `next` yalnız site içi yol olabilir.
- **Hata sayfası:** "Sayfa yüklenemedi … Bu, kayıt olmadığı ya da sonucun temiz çıktığı anlamına gelmez",
  hata kodu, "Yeniden dene". **Bulunamadı sayfası:** "Panele dön". **Yükleme:** iskelet.
- **Kısmi hata:** yalnız okunamayan bölüm "yüklenemedi" der, sayfanın kalanı çalışır.
- **Sayfalama:** Taramalar, Varlıklar, İzleme, Vakalar, Toplu işler, toplu iş satırları, ŞİB, Denetim İzi;
  toplam sayı gösterilir, süzgeç ve sayfa adreste durur.
- **Formlar:** gönderim sürerken düğme kilitli ve metni değişir ("Kaydediliyor…"); hata `role="alert"`,
  başarı `role="status"`. Sunucu iletisi varsa o gösterilir, ağ hatasında "Sunucuya ulaşılamadı."
- **Bildirim yüzeyleri:** sayfa içi iletiler, Panel uyarıları, İzleme alarmları, e-posta, webhook.
  Uygulama içi bildirim merkezi ya da toast yoktur.

## 4. Oturum dışı sayfalar

| Rota | İşlev | Haller |
|---|---|---|
| `/` | Herkese açık tanıtım: ürün iddiası (kararı belgeler, vermez), Kimlik → Tarama → Karar → Dosya adımları, güvenceler, girişe bağlantı | Güvence cümleleri `CLAUDE.md` değişmezleriyle aynı kalmalı |
| `/login` | E-posta + parola; "parolamı unuttum" | Hatalı bilgi (hangisi olduğu söylenmez) · çok deneme (süreyle) · oturum sona erdi · kimlik servisine ulaşılamadı |
| `/reset-password` | Sıfırlama bağlantısı ister | Yanıt hesabın var olup olmadığını söylemez · çok deneme |
| `/reset-password?token=` | Yeni parola + tekrar (davet de buraya gelir) | En az 8 karakter · eşleşmiyor · süresi geçmiş ya da kullanılmış bağlantı → "Yeni bağlantı iste" · kaydedildi → "Giriş yap" |

Kayıt sayfası yoktur: kurum hesabı operatör betiğiyle, üyeler davetle açılır.

## 5. Uygulama sayfaları

### `/dashboard` — Panel
- **Uyarılar:** sonuç vermeyen tarama sayısı ("sonuç YOK, temiz değil") + Taramalar bağlantısı; liste tazeliği.
- **Sayaçlar:** inceleme bekleyen, onaylanmış eşleşme, açık vaka (süresi geçen), kayıtlı varlık, tarama.
- **İnceleme kuyruğu** (en çok 6), **son taramalar**, **son etkinlik** (denetim izinden; analiste gösterilmez),
  **ekip**, **kurum ayarları** özeti (eşik bandı, beta).
- Sayaç okunamazsa sayı yerine "Yüklenemedi"; özet cümlesi "Günün durumu tam okunamadı."
- Sayaçlar yalnız geçerli koşuları sayar; yerini yenisine bırakan başarısız koşu yeniden sayılmaz.

### `/screenings` — Taramalar (`?view=bekleyen`, `?offset=`)
- **Yeni tarama:** unvan/ad, tür (tüzel/gerçek), ülke, şirkette isteğe bağlı vergi no; "+ Kişi ekle" ile
  yönetici, ortak, gerçek faydalanıcı. Sonuç sayfasına gider. Motor kapalıysa da kayıt açılır ve oraya gidilir.
- 5'ten çok özne arka planda taranır ("Kuyrukta").
- Liste: ad, zaman, durum, risk başlığı; "karar bekleyenler" süzgeci. Kota doluysa sunucu iletisi.

### `/screenings/[id]` — Tarama sonucu
- **Risk başlığı**, öncelik sırasıyla: Tarama yapılamadı — sonuç YOK · Tarama yarım kaldı · Tarama sürüyor ·
  Onaylanmış eşleşme var (bekleyen sayısıyla) · Yüksek skorlu eşleşme, acil inceleme · N eşleşme inceleme
  bekliyor · Aday listesi kesildi · Tüm adaylar gerekçesiyle elendi · Eşik üstü eşleşme bulunamadı.
- Sayaçlar (aday, bekleyen, onaylı, elenen); hata nedeni.
- **Taranan özneler:** rol, normalize ad ve atılan ekler, özne bazlı sonuç (tarandı / taranamadı / kesildi).
- **Aday kartı:** ad, hangi özne için, tür, konu etiketleri, kaynak liste, skor ve bant, "neden eşleşti"
  kalemleri (katkısıyla, düşürenler dahil), kaynak kaydı bağlantısı, gerekçe, karar veren ve zaman.
- **Karar:** onayla (gerekçe isteğe bağlı) / gerekçesiyle ele (gerekçe zorunlu). Karar değiştirilebilir,
  "bekliyor"a dönmez. Önceki koşudan taşınan karar böyle etiketlenir.
- **Koşu bilgisi:** veri kümesi, algoritma, eşikler, liste sürümleri. Sırada/çalışıyorken sayfa kendini yeniler.

### `/batches` ve `/batches/[id]` — Toplu tarama
- **Yükleme:** CSV (en çok 1.000 satır) → sütun eşlemesi ve önizleme → taslak. TCKN sütunu görülürse alınmaz ve söylenir.
- **İş durumları:** Taslak · Sırada · İşleniyor · Tamamlandı · İptal edildi. İşlenirken kendini yeniler.
- **Eylemler:** taramayı başlat, bekleyenleri hemen işle (sahip, uyum), iptal et, başarısızları yeniden dene, sonuç özetini indir (CSV).
- **Özet:** ilerleme, tarandı, yaptırım adayı, PEP adayı, karar bekleyen, başarısız, geçersiz/tekrar.
- **Satırlar:** süzgeç (tümü, adayı olan, karar bekleyen, başarısız, geçersiz/tekrar), sıra (risk, dosya, ad).
  Durumlar: Geçersiz · Dosyada tekrar · Bekliyor · Tarandı · Karar bekliyor · Başarısız · İptal; hata ve uyarı metni.
- **Belirsiz eşleşme:** aday kayıtlardan "Bu kayıt" ya da yeni varlık.
- **Toplu eylem:** seçilenler için vaka aç, seçilenleri izlemeye al.

### `/entities` — Varlıklar (`?q=`, `?offset=`)
- Unvan ya da adla arama; toplam arama sonucuna göredir. Açık tutarsızlıklar listenin yanında özetlenir.
- **Yeni kayıt:** ad, tür, vergi no (kişide TCKN), ülke, adres. Benzer kayıt varsa adaylar
  bağlantıyla gösterilir, yine de açılabilir. Aynı kimlik numarası reddedilir, mevcut kayda bağlantı verilir.
  Biçimi şüpheli numara uyarıyla kaydedilir.

### `/entities/[id]` — Varlık dosyası
| Bölüm | İçerik ve işlem | Haller |
|---|---|---|
| Risk değerlendirmesi | Seviye (Belirsiz, Standart, Artırılmış, Yüksek), gerekçe, bulgular ve dayanakları, "karar bekliyor" işareti, karar desteği notu | Tarama yapılmadı · henüz sonuç vermedi · eksik özne · eski liste · eski tarama · özet yüklenemedi |
| Risk puanı | 0–100, faktörler ve dayanak kaydı, zaman çizelgesi; **Puanı kayda geçir** | Canlı döküm son kayıttan farklı |
| Gerçek faydalanıcı | **Hesapla / Yeniden hesapla**, sahiplik grafiği, etkin paylar ve yollar, çözülemeyen halkalar, döngüler, taranmamış kişileri tara | Hesap yok · Belirlendi · Belirlenemedi · Eşiği aşan yok · ortaklık değişti, sonuç güncel değil |
| Eylemler | **Dosyayı tara**, LEI varsa **GLEIF ile doğrula** | GLEIF kapalı, bulunamadı, ulaşılamadı |
| Sürekli izleme | Aç/kapat | İzleme kotası dolu |
| Dışa aktarma | PDF / Word; yanıt gelince rapor listesine düşer | Üretiliyor |
| Vakalar | Bağlı vakalar; **Vaka aç** (konu, derece, ilk not) | – |
| Olumsuz haber (beta) | **Haberleri tara**; İncelenecek / İlgili / İlgisiz sekmeleri; gerekçeli karar | Beta kapalı · kaynak yanıtsız: "Haber bulunmadığı söylenemez" · bu adla haber yok |
| ŞİB (sahip, uyum) | Bağlı taslaklar; **ŞİB taslağı hazırla** | – |
| Üretilmiş raporlar | Seviye, zaman, boyut, SHA-256, **İndir** | Bütünlük denetimi tutmazsa indirilmez |
| Kimlik | Numaralar, ülke, tarih, adres, not; maskeli TCKN | Şifreli alan okunamıyor |
| Bağlı kişiler ve şirketler | Rol, pay, kaynak, karşı kayda bağlantı | Salt okunur (bkz. 7) |
| Belgeler | Tür + PDF yükleme, indirme, çıkarım durumu ve uyarıları, **yeniden dene** | Sırada · İşleniyor · Tamamlandı · Başarısız · Çıkarım yapılmadı; aynı dosya ikinci kez |
| Onay bekleyen öneriler | Kanıt satırı, güven, sayfa; **Kabul et / Reddet** + not | Kütükte benzer kişi: "Buna bağla" ya da "yeni kayıt aç" |
| Tutarsızlıklar | Beyan ile belge/kütük değeri; gerekçeli karar (sahip, uyum) | – |
| Veri kaynakları | Alan, değer, kaynak, gözlem zamanı | – |

### `/monitoring` — İzleme (`?status=`, `?offset=`)
- Süzgeç: Açık (sayıyla) / Görülen / Tümü. Alarm: varlık, derece (Kritik, Yüksek, Bilgi), farklar (yeni
  eşleşme, onaylı eşleşmenin listeden çıkması, etiket değişimi), taramaya bağlantı; **görüldü** + ne yapıldığı.
- **Son koşu:** zaman, taranan, alarm, taranamayan (nedenleriyle), süre.
- **E-posta bildirimi:** derece başına hemen/günlük özet, alıcı roller (en az bir). Analist ve denetçi yalnız görür.

### `/cases` ve `/cases/[id]` — Vakalar (`?view=`, `?offset=`)
- Sayaçlar: açık, süresi geçen, bana atanan, atanmamış, EDD süren. Süzgeç: Açık, Bana atanan, Süresi geçen,
  Karara bağlanan, Tümü.
- **Durumlar:** Yeni → İncelemede → EDD → Onaylandı / Kapandı; yeniden açılabilir. Yükseltme, onay, kapatma ve
  yeniden açma en az 10 karakter gerekçe ister.
- **Kural:** EDD listesi bitmeden onay ve kapatma yapılmaz; sunucu nedenini söyler.
- Atama (denetçi "yalnız okur" etiketiyle), son tarih (yalnız gün seçilir), EDD maddesi tamamla/geri al (tamamlarken not zorunlu),
  yorum, kaynak alarm/tarama bağlantısı, denetim izinden okunan geçmiş.

### `/sib` ve `/sib/[id]` — ŞİB taslakları (sahip, uyum görevlisi)
- Liste: numara, varlık, son değişiklik, eksik sayısı; Taslak / Dışa aktarıldı / İptal; okunamayan kayıt uyarısı.
- Editör: resmî formun (A)–(G) bölümleri, kişi ve işlem ekle/kaldır, kod arama, rehber denetimi (eksik listesi).
- **Kaydet**, **Word olarak dışa aktar** (eksik varsa ya da kaydedilmemişse kilitli), **iptal** (gerekçeli).
  Kaydedilmemiş değişiklikle sayfadan çıkarken uyarı. Resmî bildirimin MASAK Online'dan yapıldığı yazılı kalır.
- Yetkisiz rol "Sayfa bulunamadı" görür; varlığı doğrulanmaz.

### `/audit` — Denetim İzi (`?action=`, `?offset=`)
- Zincir denetimi: doğrulandı (kaç olay) · bozuldu (hangi sırada, neden) · denetlenemedi.
- Eylem süzgeci; sıra, zaman, kim (rol ya da sistem süreci), ne, hedef, dayanak. Değiştirme eylemi yoktur.

### `/quality` — Eşleşme kalitesi
- Yanlış pozitif oranı, inceleme oranı, işaret isabeti ve duyarlılığı; eşik taraması (grafik + tablo; en az 30
  karar), eğilim, olumsuz haber isabeti. **Ölçümü kayda geçir.**

### `/integrations` — Entegrasyonlar
- **API anahtarı** (sahip): ad, yetki (Analist/Denetçi), süre; anahtar **yalnız bir kez** gösterilir, kopyala;
  iptal onay ister, başarısızsa "Anahtar hâlâ çalışıyor".
- **Webhook:** adres, olaylar (`screening.completed`, `alert.raised`, `case.updated`, `batch.completed`); sır bir kez
  gösterilir; durdur/başlat, sırrı yenile (onaylı, eskisi hemen geçersiz), test gönder, son teslimler, yeniden gönder.

### `/plan` — Plan ve kullanım
- Dönem, plan, tarama sorgusu (ekran/anahtar/toplu kırılımı), izlenen varlık, aşım uyarısı, kapanmış dönem
  dökümleri, olumsuz haber betası anahtarı (sahip). Menüde analiste görünmez, adresle açarsa kullanımı görür.

### `/settings` — Ayarlar
- **Eşik bandı:** üç sınır, bant görünümü, gerekçe (en az 10 karakter), değişiklik geçmişi; tutarsız sınır reddi.
- **Ekip:** üyeler, rol değiştir (**Rolü kaydet** ile), davet et, daveti yenile, çıkar (onaylı). E-posta
  gönderilemezse davet bağlantısı bir kez ekranda gösterilir. Son sahip çıkarılamaz ya da düşürülemez.
- Kendi ekranı olan ayarlara bağlantılar.

## 6. Uygulama dışına giden bildirimler

| Bildirim | Alıcı | Ne zaman |
|---|---|---|
| "AEGIS ekibine davet edildiniz" (72 saat geçerli) | Davet edilen | Davet, davet yenileme |
| "AEGIS parola sıfırlama" | Hesap sahibi | İstek üzerine |
| "AEGIS: N kritik izleme alarmı" / "N izleme alarmı" / "N varlık taranamadı" | Tercihte seçilen roller | Gece koşusu (İstanbul 05:45) ya da 08:30 özeti; kişisel veri taşımaz |
| Webhook (HMAC imzalı) | Kurumun sistemi | Olay anında; 30 sn, 2 dk, 10 dk, 1 sa, 6 sa sonra yeniden |

## 7. Sunucuda olup arayüzde olmayanlar

Yeni tasarımda eklenip eklenmeyeceği Scryne'ın kararı; bu denetimde ekran yapılmadı.

- Bağ (yönetici, ortak, kontrol) ekleme ve silme; bugün yalnız belge önerisi ya da API ile oluşur. UBO hesabı bu bağlara dayanır.
- Varlık alanlarını düzenleme (MERSİS, sicil no, LEI ve tarihler formda yok; belge önerisi ya da API ile girer) ve
  iki kaydı birleştirme.
- İzleme koşusunu elle başlatma, UBO hesap geçmişi, kurum genelinde tutarsızlık listesi.
- Çıkış yalnız bu tarayıcının çerezlerini siler; bütün oturumları kapatmanın yolu parola sıfırlamadır.
