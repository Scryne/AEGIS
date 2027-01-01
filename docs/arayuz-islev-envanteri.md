# Arayüz işlev envanteri

2026-12-31'de çalışan uygulamadan (dört rol, bütün sayfalar) çıkarıldı, 2027-01-01'de kodla karşılaştırılıp
tamamlandı. Arayüz yeniden tasarlanırken **korunması gereken işlevi** anlatır; görünüm hakkında bir şey söylemez.
Yirmi rotanın hepsi aynı adreste, aynı ad ve amaçla ayrı sayfa olarak kalır. "Yeni yeri" sütunu tasarım
seçildikten sonra doldurulur; boş satır kalırsa tasarım bitmemiştir.

## 1. Ürünün bozulmaması gereken sözleri

| No | Söz | Yeni yeri |
|---|---|---|
| Z-01 | **Sonuç yoksa "temiz" denmez.** Başarısız, yarım, sıradaki ve kesilmiş tarama hiçbir ekranda yeşil ya da "eşleşme yok" görünmez. | |
| Z-02 | **Yüklenemeyen veri boş liste gibi görünmez.** Her bölümün "kayıt yok" ile "yüklenemedi" hali ayrıdır. | |
| Z-03 | **Liste tazeliği söylenir.** Panel, Taramalar ve varlık dosyası eski, tarihi bilinmeyen ya da hiç yüklenmemiş listeyi adıyla yazar. | |
| Z-04 | **Eşleşmeye insan karar verir.** Ekran öneri gösterir, onayı kendisi vermez. Tek otomatik karar eşik altındaki adayın elenmesidir ve "kendiliğinden" diye etiketlenir. | |
| Z-05 | **ŞİB'in varlığı gizlidir** (5549 s.K. m.4/2): analist ve denetçi menüde, varlık sayfasında, vakada ya da adres yazarak göremez. | |
| Z-06 | **TCKN hiçbir yerde açık yazılmaz**; yalnız son dört hane (`*******0776`). Şifresi çözülemeyen alan "okunamıyor" uyarısıyla gösterilir, boş bırakılmaz. | |
| Z-07 | Risk rengi tek başına anlam taşımaz; yanında her zaman metin vardır. | |
| Z-08 | Saatler Türkiye saatidir (`31.12.2026 17:10`). Tarih ve ülke adı tarayıcının diline bırakılmaz: sunucu ile tarayıcı farklı metin üretince sayfa bozuluyordu (`lib/tarih.ts`, `lib/ulkeler.ts`). | |

## 2. Roller

| No | İşlem | Sahip | Uyum Görevlisi | Analist | Denetçi | Yeni yeri |
|---|---|:-:|:-:|:-:|:-:|---|
| Y-01 | Panel, tarama, toplu iş, varlık, izleme, vaka, ayar görme | ✓ | ✓ | ✓ | ✓ | |
| Y-02 | Tarama başlatma, toplu yükleme, varlık açma, belge yükleme, öneri kabul/ret | ✓ | ✓ | ✓ | – | |
| Y-03 | UBO hesaplama, puanı kaydetme, dosyayı PDF/Word üretme | ✓ | ✓ | ✓ | – | |
| Y-04 | Üretilmiş rapor ve belge indirme | ✓ | ✓ | ✓ | ✓ | |
| Y-05 | İzlemeye alma/çıkarma, alarmı "görüldü" yapma | ✓ | ✓ | ✓ | – | |
| Y-06 | Olumsuz haber tarama ve inceleme (beta açıksa) | ✓ | ✓ | ✓ | – | |
| Y-07 | Vaka açma, atama, EDD maddesi, yorum, incelemeye alma, EDD'ye yükseltme | ✓ | ✓ | ✓ | – | |
| Y-08 | **Eşleşme onayı/elemesi, tutarsızlık kararı** | ✓ | ✓ | – | – | |
| Y-09 | **Vaka onaylama, kapatma, yeniden açma, son tarih** | ✓ | ✓ | – | – | |
| Y-10 | ŞİB taslağı (görme dahil) | ✓ | ✓ | – | – | |
| Y-11 | Eşik bandı, izleme bildirimi tercihi, kalite ölçümünü kaydetme | ✓ | ✓ | – | – | |
| Y-12 | Webhook ekleme, durdurma, sır yenileme, test, yeniden gönderme | ✓ | ✓ | – | – | |
| Y-13 | Denetim izi, eşleşme kalitesi, entegrasyonlar, dönem dökümleri | ✓ | ✓ | – | ✓ (okur) | |
| Y-14 | API anahtarı açma/iptal, ekip yönetimi, olumsuz haber betası | ✓ | – | – | – | |

Yetki sunucuda da ayrıca denetlenir ve her istekte veritabanından okunur: rolü değişen üye bir sonraki
işleminde yeni yetkisiyle çalışır, çıkarılan üyenin oturumu hemen kapanır. Arayüz, yapılamayacak işlemi
göstermez ya da neden yapılamadığını yazar ("Eşik bandını sahip ve uyum görevlisi değiştirir; rolünüz
(Analist) bu ayarı yalnız görür.").

## 3. Kabuk ve ortak davranış

| No | İşlev | Yeni yeri |
|---|---|---|
| K-01 | Menü, üç grup. *Çalışma:* Panel, Taramalar, Toplu Tarama, Varlıklar, İzleme, Vakalar. *Bildirim ve denetim:* ŞİB Taslakları, Denetim İzi, Eşleşme Kalitesi. *Hesap:* Entegrasyonlar, Plan ve Kullanım, Ayarlar | |
| K-02 | Rolün göremeyeceği madde çizilmez (analistte Denetim İzi, Eşleşme Kalitesi, Entegrasyonlar, Plan; analist ve denetçide ŞİB yok); geçerli sayfa `aria-current` taşır; dar ekranda çekmece | |
| K-03 | Oturum sahibinin e-postası ve rolü | |
| K-04 | **Çıkış**; sunucuya ulaşılamazsa "Çıkış yapılamadı", oturum açık kalır | |
| K-05 | Oturum: iki httpOnly çerez, erişim jetonu sessizce yenilenir; yenilenemezse `/login?oturum=bitti&next=…`, girişten sonra kaldığı sayfaya dönüş. `next` yalnız site içi yol olabilir | |
| K-06 | Hata sayfası: "Sayfa yüklenemedi … Bu, kayıt olmadığı ya da sonucun temiz çıktığı anlamına gelmez", hata kodu, "Yeniden dene" | |
| K-07 | Bulunamadı sayfası: "Panele dön" | |
| K-08 | Yükleniyor hali: menü yerinde kalır, içerikte "Yükleniyor…" yazar (`role="status"`, iskelet yok) | |
| K-09 | Kısmi hata: yalnız okunamayan bölüm "yüklenemedi" der, sayfanın kalanı çalışır | |
| K-10 | Sayfalama: Taramalar, Varlıklar, İzleme, Vakalar, toplu işler, toplu iş satırları, ŞİB, Denetim İzi; toplam sayı gösterilir, süzgeç ve sayfa adreste durur. Aralık dışı sayfa boş liste gibi görünmez ("Bu sayfada tarama yok") | |
| K-11 | Formlar: gönderim sürerken düğme kilitli ve metni değişir; hata `role="alert"`, başarı `role="status"`. Sunucu iletisi varsa o, ağ hatasında "Sunucuya ulaşılamadı." | |
| K-12 | Bildirim yüzeyleri: sayfa içi ileti, Panel uyarıları, İzleme alarmları, e-posta, webhook. Uygulama içi bildirim merkezi ya da toast yok | |
| K-13 | Yetkisiz sayfa: Denetim İzi, Eşleşme Kalitesi ve Entegrasyonlar adresle açılınca hangi role açık olduğunu yazar | |
| K-14 | Panoya kopyalama başarısızsa bunu söyler | |
| K-15 | Saat Türkiye saati, ülke adları Türkçe; sunucu ile tarayıcı aynı metni üretir | |

## 4. Oturum dışı sayfalar

| No | İşlev | Yeni yeri |
|---|---|---|
| D-01 | `/`: herkese açık tanıtım; ürün iddiası (kararı belgeler, vermez), Kimlik → Tarama → Karar → Dosya adımları, girişe bağlantı | |
| D-02 | `/`: güvence cümleleri `CLAUDE.md` değişmezleriyle aynı kalır | |
| D-03 | `/login`: e-posta ve parola, "parolamı unuttum" | |
| D-04 | `/login` halleri: hatalı bilgi (hangisi olduğu söylenmez), çok deneme (süreyle), oturum sona erdi, kimlik servisine ulaşılamadı | |
| D-05 | `/reset-password`: sıfırlama bağlantısı ister; yanıt hesabın var olup olmadığını söylemez; çok deneme hali | |
| D-06 | `/reset-password?token=`: yeni parola ve tekrarı; davet de buraya gelir. En az 8 karakter, eşleşmiyor, süresi geçmiş ya da kullanılmış bağlantı ("Yeni bağlantı iste"), kaydedildi ("Giriş yap") | |
| D-07 | Kayıt sayfası yoktur: kurum hesabı operatör betiğiyle, üye davetle açılır | |

## 5. Uygulama sayfaları

### `/dashboard`: Panel

| No | İşlev | Yeni yeri |
|---|---|---|
| P-01 | Özet cümlesi, öncelik sırasıyla: süresi geçen vaka, sonuç vermeyen tarama, bekleyen eşleşme, okunamayan sayaç ("Günün durumu tam okunamadı."), açık vaka, bekleyen iş yok | |
| P-02 | Uyarılar: sonuç vermeyen tarama sayısı ("sonuç YOK, temiz değil") ve Taramalar bağlantısı | |
| P-03 | Liste tazeliği uyarısı: 24 saatten eski, tarihi bilinmiyor, MASAK listesi yüklü değil | |
| P-04 | Sayaçlar: inceleme bekleyen, onaylanmış eşleşme, açık vaka (süresi geçen), kayıtlı varlık, tarama; okunamayan sayaç "Yüklenemedi" yazar | |
| P-05 | Sayaçlar yalnız geçerli koşuları sayar; yerini yenisine bırakan başarısız koşu yeniden sayılmaz | |
| P-06 | İnceleme kuyruğu (en çok 6) ve son taramalar | |
| P-07 | Son etkinlik (denetim izinden; analiste gösterilmez) | |
| P-08 | Ekip özeti ve yüklenemedi hali | |
| P-09 | Kurum ayarları özeti: eşik bandı, haber betası | |

### `/screenings`: Taramalar (`?view=bekleyen`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| T-01 | Yeni tarama: unvan ya da ad, tür (tüzel/gerçek), ülke, şirkette isteğe bağlı vergi no | |
| T-02 | "+ Kişi ekle": yönetici, ortak, gerçek faydalanıcı | |
| T-03 | Gönderince sonuç sayfasına gider; motor kapalıysa da kayıt açılır ve oraya gidilir | |
| T-04 | 5'ten çok özne arka planda taranır ("Kuyrukta") | |
| T-05 | Liste: ad, zaman, durum, risk başlığı; "karar bekleyenler" süzgeci | |
| T-06 | Kota doluysa sunucu iletisi; listeler eskiyse tazelik uyarısı | |

### `/screenings/[id]`: Tarama sonucu

| No | İşlev | Yeni yeri |
|---|---|---|
| S-01 | Risk başlığı, öncelik sırasıyla: Tarama yapılamadı (sonuç YOK, temiz değil) · Tarama yarım kaldı · Tarama sürüyor · Onaylanmış eşleşme var (bekleyen sayısıyla) · Yüksek skorlu eşleşme, acil inceleme · N eşleşme inceleme bekliyor · Aday listesi kesildi · Tüm adaylar gerekçesiyle elendi · Eşik üstü eşleşme bulunamadı | |
| S-02 | Sayaçlar: aday, bekleyen, onaylı, elenen; hata nedeni | |
| S-03 | Taranan özneler: rol, normalize ad ve atılan ekler, maskeli kimlik no, özne bazlı sonuç (tarandı, taranamadı, kesildi) | |
| S-04 | Aday kartı: ad, hangi özne için, tür, konu etiketleri, kaynak liste, kaynak kaydı bağlantısı | |
| S-05 | Aday kartı: skor, bant ve "neden eşleşti" kalemleri (katkısıyla, düşürenler dahil) | |
| S-06 | Aday kartı: gerekçe, "otomatik" ve "önceki koşudan taşındı" notu. Karar veren ve karar zamanı bugün gösterilmez (bkz. 9. bölüm, soru 3) | |
| S-07 | Karar: onayla (gerekçe isteğe bağlı) / gerekçesiyle ele (gerekçe zorunlu). Değiştirilebilir, "bekliyor"a dönmez | |
| S-08 | Yetkisiz rol kararı görür, düğmeleri görmez ve nedenini okur | |
| S-09 | Koşu bilgisi: veri kümesi, algoritma, eşikler, liste sürümleri | |
| S-10 | Sırada ya da çalışıyorken sayfa kendini yeniler | |

### `/batches`: Toplu Tarama (`?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| B-01 | CSV yükleme (en çok 1.000 satır), sütun eşleme, önizleme, taslak | |
| B-02 | TCKN sütunu görülürse alınmaz ve söylenir | |
| B-03 | İş listesi ve durumları: Taslak, Sırada, İşleniyor, Tamamlandı, İptal edildi | |

### `/batches/[id]`: Toplu iş (`?filter=`, `?sort=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| BI-01 | İşlenirken sayfa kendini yeniler; ilerleme, tarandı, yaptırım adayı, PEP adayı, karar bekleyen, başarısız, geçersiz/tekrar | |
| BI-02 | Taramayı başlat · iptal et · başarısızları yeniden dene | |
| BI-03 | "Şimdi işle (25 satır)": sahip ve uyum görevlisi | |
| BI-04 | Sonuç özetini indir (CSV) | |
| BI-05 | Süzgeç: tümü, adayı olan, karar bekleyen, başarısız, geçersiz/tekrar. Sıra: risk, dosya, ad | |
| BI-06 | Satır durumları: Geçersiz, Dosyada tekrar, Bekliyor, Tarandı, Karar bekliyor, Başarısız, İptal; hata ve uyarı metni | |
| BI-07 | Belirsiz eşleşme: aday kayıtlardan "Bu kayıt" ya da yeni varlık | |
| BI-08 | Toplu eylem: seçilenler için vaka aç, izlemeye al; sonuç "N uygulandı, M atlandı" | |

### `/entities`: Varlıklar (`?q=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| V-01 | Unvan ya da adla arama; toplam arama sonucuna göredir | |
| V-02 | Açık tutarsızlıklar listenin yanında özetlenir | |
| V-03 | Yeni kayıt: ad, tür, vergi no (kişide TCKN), ülke, adres | |
| V-04 | Benzer kayıt varsa adaylar bağlantıyla gösterilir, yine de açılabilir; mükerrer denetimi çalışmazsa kayıt yine açılır | |
| V-05 | Aynı kimlik numarası reddedilir, mevcut kayda bağlantı verilir; biçimi şüpheli numara uyarıyla kaydedilir | |

### `/entities/[id]`: Varlık dosyası

| No | İşlev | Yeni yeri |
|---|---|---|
| E-01 | Risk değerlendirmesi: Belirsiz, Standart, Artırılmış, Yüksek; gerekçe, bulgular ve dayanakları, "karar bekliyor", karar desteği notu | |
| E-02 | Risk halleri: tarama yapılmadı, henüz sonuç vermedi, eksik özne, eski liste, eski tarama, özet yüklenemedi | |
| E-03 | Risk puanı: 0–100, faktörler ve dayanak kaydı, zaman çizelgesi; **Puanı kayda geçir**; canlı döküm son kayıttan farklıysa söyler | |
| E-04 | Gerçek faydalanıcı (`#ubo-baslik`): **Hesapla / Yeniden hesapla**, sahiplik grafiği, etkin paylar ve yollar, %25 eşiği | |
| E-05 | Faydalanıcı: çözülemeyen halka, döngü, kimseye bağlanamayan pay, girdi özeti (SHA-256) | |
| E-06 | Faydalanıcı halleri: hesap yok, Belirlendi, Belirlenemedi, Eşiği aşan yok, ortaklık değişti (sonuç güncel değil) | |
| E-07 | Taranmamış faydalanıcıları tara | |
| E-08 | **Dosyayı tara**; LEI varsa **GLEIF ile doğrula** (kapalı, bulunamadı, ulaşılamadı) | |
| E-09 | Sürekli izleme aç/kapat; izleme kotası dolu hali | |
| E-10 | Dışa aktarma: PDF / Word; "Üretiliyor", yanıt gelince rapor listesine düşer | |
| E-11 | Vakalar: bağlı vakalar, **Vaka aç** (konu, derece, ilk not) | |
| E-12 | Olumsuz haber (beta): **Haberleri tara**; İncelenecek, İlgili, İlgisiz; en az 10 karakter gerekçeyle karar | |
| E-13 | Haber halleri: beta kapalı, kaynak yanıtsız ("Haber bulunmadığı söylenemez"), bu adla haber yok | |
| E-14 | ŞİB (sahip, uyum): bağlı taslaklar, **ŞİB taslağı hazırla** | |
| E-15 | Üretilmiş raporlar: seviye, zaman, boyut, SHA-256, **İndir**; bütünlük denetimi tutmazsa indirilmez | |
| E-16 | Kimlik: numaralar, ülke, tarih, adres, not; maskeli TCKN; şifreli alan okunamıyorsa "Kayıt açılamadı" | |
| E-17 | Bağlı kişiler ve şirketler: rol, pay, kaynak, karşı kayda bağlantı; salt okunur | |
| E-18 | Belge yükleme: imza sirküleri, faaliyet belgesi, ortaklık yapısı, Ticaret Sicil Gazetesi (sayı, tarih, bağlantı), diğer. Uzantı: .pdf .png .jpg .jpeg .tif .tiff .txt; en çok 25 MB | |
| E-19 | Belge halleri: Sırada, İşleniyor, Tamamlandı, Başarısız, Çıkarım yapılmadı, çıkarım uyarıları, aynı dosya ikinci kez; indirme, **yeniden dene** | |
| E-20 | Onay bekleyen öneriler: kanıt satırı, güven, sayfa; **Kabul et / Reddet** ve not; benzer kişide "Buna bağla" ya da "yeni kayıt aç" | |
| E-21 | Tutarsızlıklar: beyan ile belge/kütük değeri; gerekçeli karar (sahip, uyum) | |
| E-22 | Veri kaynakları: alan, değer, kaynak, gözlem zamanı | |
| E-23 | Birleştirilmiş kayıt: salt okunur, "Güncel kaydı aç" | |

### `/monitoring`: İzleme (`?status=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| I-01 | Süzgeç: Açık (sayıyla), Görülen, Tümü | |
| I-02 | Alarm: varlık, derece (Kritik, Yüksek, Bilgi), farklar (yeni eşleşme, onaylı eşleşmenin listeden çıkması, etiket değişimi), risk puanı önce ve sonra | |
| I-03 | Alarmdan vakaya, yeni ve önceki koşuya bağlantı | |
| I-04 | **Görüldü** ve ne yapıldığı (en az 3 karakter) | |
| I-05 | Son koşu: zaman, taranan, alarm, süre, taranamayan varlıklar nedenleriyle | |
| I-06 | E-posta bildirimi: derece başına hemen ya da günlük özet, alıcı roller (en az bir). Analist ve denetçi yalnız görür; e-posta kurulu değilse uyarı | |

### `/cases`: Vakalar (`?view=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| C-01 | Sayaçlar: açık, süresi geçen, bana atanan, atanmamış, EDD süren | |
| C-02 | Süzgeç: Açık, Bana atanan, Süresi geçen, Karara bağlanan, Tümü | |

### `/cases/[id]`: Vaka

| No | İşlev | Yeni yeri |
|---|---|---|
| CI-01 | Durumlar: Yeni → İncelemede → EDD → Onaylandı / Kapandı; yeniden açılabilir | |
| CI-02 | Yükseltme, onay, kapatma ve yeniden açma en az 10 karakter gerekçe ister | |
| CI-03 | EDD listesi bitmeden onay ve kapatma yapılmaz; sunucu nedenini söyler | |
| CI-04 | EDD maddesi tamamla/geri al; tamamlarken not zorunlu | |
| CI-05 | Atama (denetçi "yalnız okur" etiketiyle, ekipten çıkarılmış üye belirtilir); ekip yüklenemedi hali | |
| CI-06 | Son tarih (yalnız gün seçilir) | |
| CI-07 | Yorum; kaynak alarm ya da tarama bağlantısı; denetim izinden okunan geçmiş | |

### `/sib`: ŞİB Taslakları (`?offset=`; sahip, uyum görevlisi)

| No | İşlev | Yeni yeri |
|---|---|---|
| G-01 | Liste: numara, varlık, son değişiklik, eksik sayısı; Taslak, Dışa aktarıldı, İptal; okunamayan kayıt uyarısı | |
| G-02 | Yetkisiz rol adresle açınca "Bu sayfa yalnız sahip ve uyum görevlisi rolüne açıktır." yazısını görür (bkz. 9. bölüm, soru 1) | |

### `/sib/[id]`: ŞİB taslağı

| No | İşlev | Yeni yeri |
|---|---|---|
| GI-01 | Resmî formun (A)–(G) bölümleri, kişi ve işlem ekle/kaldır, kod arama | |
| GI-02 | Rehber denetimi: eksik listesi | |
| GI-03 | **Kaydet**; kaydedilmemiş değişiklikle çıkarken uyarı | |
| GI-04 | **Word olarak dışa aktar**: eksik varsa ya da kaydedilmemişse kilitli | |
| GI-05 | İptal (gerekçeli) | |
| GI-06 | Resmî bildirimin MASAK Online'dan yapıldığı yazılı kalır | |
| GI-07 | Yetkisiz rol "Sayfa bulunamadı" görür; şifreli alan okunamıyorsa "Kayıt açılamadı" | |

### `/audit`: Denetim İzi (`?action=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| A-01 | Zincir denetimi: doğrulandı (kaç olay), bozuldu (hangi sırada, neden), denetlenemedi | |
| A-02 | Eylem süzgeci; sıra, zaman, kim (rol ya da sistem süreci), ne, hedef, dayanak. Değiştirme eylemi yoktur | |

### `/quality`: Eşleşme Kalitesi

| No | İşlev | Yeni yeri |
|---|---|---|
| Q-01 | Yanlış pozitif oranı, inceleme oranı, işaret isabeti ve duyarlılığı, olumsuz haber isabeti | |
| Q-02 | Eşik taraması: grafik ve tablo (en az 30 karar); eğilim | |
| Q-03 | **Ölçümü kayda geçir** | |

### `/integrations`: Entegrasyonlar

| No | İşlev | Yeni yeri |
|---|---|---|
| N-01 | API anahtarı (sahip): ad, yetki (Analist/Denetçi), süre; anahtar yalnız bir kez gösterilir, kopyala | |
| N-02 | Anahtar iptali onay ister; başarısızsa "Anahtar hâlâ çalışıyor" | |
| N-03 | Webhook: adres, olaylar (`screening.completed`, `alert.raised`, `case.updated`, `batch.completed`); sır bir kez gösterilir | |
| N-04 | Webhook durdur/başlat, sırrı yenile (onaylı, eskisi hemen geçersiz), test gönder | |
| N-05 | Son teslimler ve durumları, yeniden gönder | |

### `/plan`: Plan ve Kullanım

| No | İşlev | Yeni yeri |
|---|---|---|
| L-01 | Dönem, plan, tarama sorgusu (ekran, anahtar, toplu kırılımı), izlenen varlık | |
| L-02 | Kota uyarıları: %80, doldu, aşım | |
| L-03 | Kapanmış dönem dökümleri | |
| L-04 | Olumsuz haber betası anahtarı (sahip) | |
| L-05 | Menüde analiste görünmez; adresle açarsa kullanımı görür | |

### `/settings`: Ayarlar

| No | İşlev | Yeni yeri |
|---|---|---|
| R-01 | Eşik bandı: üç sınır, bant görünümü, gerekçe (en az 10 karakter), değişiklik geçmişi; tutarsız sınır reddi | |
| R-02 | Ekip: üyeler, **Rolü kaydet**, davet et, daveti yenile, çıkar (onaylı) | |
| R-03 | E-posta gönderilemezse davet bağlantısı bir kez ekranda gösterilir | |
| R-04 | Son sahip çıkarılamaz ya da düşürülemez | |
| R-05 | Kendi ekranı olan ayarlara bağlantılar | |

## 6. Dosya çıktısı ve dışarı giden bildirimler

| No | İşlev | Yeni yeri |
|---|---|---|
| M-01 | PDF/Word dosyası, sırasıyla: risk değerlendirmesi ve puanı; 1 Kimlik; 2 İlgili taraflar; 3 Yaptırım ve PEP taraması (elenenler dahil, koşu başına eşik ve süre); 4 Tutarsızlıklar; 5 Belgeler (SHA-256); 6 Veri kaynakları; 7 Veri kümeleri. "Karar desteği çıktısıdır" notu | |
| M-02 | E-posta "AEGIS ekibine davet edildiniz": davet edilene, 72 saat geçerli | |
| M-03 | E-posta "AEGIS parola sıfırlama": hesap sahibine, istek üzerine | |
| M-04 | E-posta "AEGIS: N kritik izleme alarmı" / "N izleme alarmı" / "N varlık taranamadı": tercihte seçilen rollere, gece koşusu (05:45) ya da 08:30 özeti; kişisel veri taşımaz | |
| M-05 | Webhook (HMAC imzalı): olay anında; 30 sn, 2 dk, 10 dk, 1 sa, 6 sa sonra yeniden | |

## 7. Arayüzü etkileyen ortam kolları

| Kol | Arayüzdeki etkisi |
|---|---|
| `GLEIF_ENABLED` | Kapalıysa GLEIF doğrulaması yapılamadığını söyler |
| `SMTP_*`, `WEB_BASE_URL` | E-posta kurulu değilse davet bağlantısı ekranda gösterilir, İzleme uyarır |
| `SCREENING_CANDIDATE_LIMIT` (10) | "Aday listesi kesildi" hali |
| `SCREENING_SYNC_SUBJECT_LIMIT` (5) | Üstü arka planda taranır |
| `SANCTIONS_STALENESS_HOURS` (24), `MASAK_SOURCE_*` | Tazelik uyarıları |
| `MAX_DOCUMENT_SIZE_MB` (25), `DOCUMENT_RETENTION_YEARS` (5) | Belge boyutu ve saklama |
| `AUTH_RATE_LIMIT_*` | Giriş ve sıfırlamada "çok deneme" |
| `adverse_media_beta` (kurum ayarı) | Olumsuz haber bölümü |

## 8. Sunucuda olup arayüzde olmayanlar

Ekran eklenip eklenmeyeceği Scryne'ın kararı; yeni tasarım bunları kendiliğinden eklemez.

| Uç | Ne yapar |
|---|---|
| `PATCH /entities/{id}` | Varlık alanlarını düzenler (MERSİS, sicil no, LEI, tarihler formda yok) |
| `POST`, `DELETE /entities/{id}/relationships` | Bağ ekler, siler; bugün bağ yalnız belge önerisi ya da API ile oluşur, faydalanıcı hesabı bunlara dayanır |
| `POST /entities/{id}/merge` | İki kaydı birleştirir |
| `GET /entities/{id}/ubo/history` | Faydalanıcı hesap geçmişi |
| `GET /entities/discrepancies` | Kurum genelinde tutarsızlık; ekranda yalnız sayı ve ilk bağlantı |
| `POST /monitoring/run` | İzleme koşusunu elle başlatır |
| `POST /screenings/deep` | Derin taramayı sıraya alır |
| `POST /auth/register` | Kurum hesabı açar; operatör işi |
| `GET /documents/{id}`, `/download`; `GET /reports/{id}`, `/download`; `GET /settings/{key}` | Tekil okuma ve imzalı bağlantı; arayüz liste ve `/content` uçlarını kullanır |
| `GET /version`, `/healthz`, `/readyz` | Sürüm ve sağlık |

Bütün oturumları kapatmanın yolu parola sıfırlamadır; çıkış yalnız bu tarayıcıyı kapatır.

## 9. Sorular

1. `/sib` adresi yetkisiz role sayfanın var olduğunu söylüyor, `/sib/[id]` ise "Sayfa bulunamadı" diyor. Liste de
   aynı davranmalı mı? (Z-05 sözü ile çelişiyor.)
2. Tarama sonucu hata halinde "Taramayı yeniden başlatın" diyor ama o sayfada düğme yok; yalnız varlık dosyasında
   "Dosyayı tara" var. Sayfaya yeniden tarama eklensin mi?
3. Aday kartında karar zamanı gösterilmiyor; sunucu `reviewed_at` alanını veriyor. Gösterilsin mi?
4. Adayın listedeki adresi, kuruluş tarihi gibi alanları (`properties`) sunucudan geliyor, ekranda yok. Üç yön de
   bunları yan yana karşılaştırıyor. Müşteri adresi ve kuruluş tarihi motora gönderilmediği için puana girmez; ekran
   bunu "puana girmedi" diye yazar.
