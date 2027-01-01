# Arayüz işlev envanteri

2026-12-31'de çalışan uygulamadan (dört rol, bütün sayfalar) çıkarıldı, 2027-01-01'de kodla karşılaştırılıp
tamamlandı. Arayüz yeniden tasarlanırken **korunması gereken işlevi** anlatır; görünüm hakkında bir şey söylemez.
Yirmi rotanın hepsi aynı adreste, aynı ad ve amaçla ayrı sayfa olarak kalır. "Yeni yeri" sütunu
2027-01-02'de yeni arayüzle karşılaştırılarak dolduruldu: hiçbir işlev çıkmadı.

## 1. Ürünün bozulmaması gereken sözleri

| No | Söz | Yeni yeri |
|---|---|---|
| Z-01 | **Sonuç yoksa "temiz" denmez.** Başarısız, yarım, sıradaki ve kesilmiş tarama hiçbir ekranda yeşil ya da "eşleşme yok" görünmez. | Panel başlığı, `riskHeadline`, taralı "yok" kutusu, tarama sayfasındaki hata şeridi |
| Z-02 | **Yüklenemeyen veri boş liste gibi görünmez.** Her bölümün "kayıt yok" ile "yüklenemedi" hali ayrıdır. | `LoadFailed` ve her listenin kendi "yüklenemedi" cümlesi; sayaçta "—" ya da "Yüklenemedi" |
| Z-03 | **Liste tazeliği söylenir.** Panel, Taramalar ve varlık dosyası eski, tarihi bilinmeyen ya da hiç yüklenmemiş listeyi adıyla yazar. | `FreshnessNotice` şeridi; Panel'de "Listeler ne kadar taze?" kartı |
| Z-04 | **Eşleşmeye insan karar verir.** Ekran öneri gösterir, onayı kendisi vermez. Tek otomatik karar eşik altındaki adayın elenmesidir ve "kendiliğinden" diye etiketlenir. | Tarama sayfasının sağındaki karar paneli; iki düğme aynı ağırlıkta |
| Z-05 | **ŞİB'in varlığı gizlidir** (5549 s.K. m.4/2): analist ve denetçi menüde, varlık sayfasında, vakada ya da adres yazarak göremez. | Menü, dosyanın sağ sütunu ve `/sib/[id]` rol denetimi |
| Z-06 | **TCKN hiçbir yerde açık yazılmaz**; yalnız son dört hane (`*******0776`). Şifresi çözülemeyen alan "okunamıyor" uyarısıyla gösterilir, boş bırakılmaz. | Dosyada Kimlik kartı; karşılaştırmada maskeli numara "Bilinmiyor" |
| Z-07 | Risk rengi tek başına anlam taşımaz; yanında her zaman metin vardır. | `chip-*` etiketleri ve metinli lejantlar |
| Z-08 | Saatler Türkiye saatidir (`31.12.2026 17:10`). Tarih ve ülke adı tarayıcının diline bırakılmaz: sunucu ile tarayıcı farklı metin üretince sayfa bozuluyordu (`lib/tarih.ts`, `lib/ulkeler.ts`). | `lib/tarih.ts`, `lib/ulkeler.ts` (değişmedi) |

## 2. Roller

| No | İşlem | Sahip | Uyum Görevlisi | Analist | Denetçi | Yeni yeri |
|---|---|:-:|:-:|:-:|:-:|---|
| Y-01 | Panel, tarama, toplu iş, varlık, izleme, vaka, ayar görme | ✓ | ✓ | ✓ | ✓ | Bütün sayfalar |
| Y-02 | Tarama başlatma, toplu yükleme, varlık açma, belge yükleme, öneri kabul/ret | ✓ | ✓ | ✓ | – | Sayfa formları; denetçide çizilmez |
| Y-03 | UBO hesaplama, puanı kaydetme, dosyayı PDF/Word üretme | ✓ | ✓ | ✓ | – | Dosya başlığındaki düğmeler ve "Şirketin arkasında kim var?" kartı |
| Y-04 | Üretilmiş rapor ve belge indirme | ✓ | ✓ | ✓ | ✓ | Dosyada Belgeler ve Raporlar |
| Y-05 | İzlemeye alma/çıkarma, alarmı "görüldü" yapma | ✓ | ✓ | ✓ | – | Dosyada "Sürekli izleme" anahtarı; İzleme'de alarm kartı |
| Y-06 | Olumsuz haber tarama ve inceleme (beta açıksa) | ✓ | ✓ | ✓ | – | Dosyada "Olumsuz haber" kartı |
| Y-07 | Vaka açma, atama, EDD maddesi, yorum, incelemeye alma, EDD'ye yükseltme | ✓ | ✓ | ✓ | – | Dosyada "Vakalar" kartı; vaka sayfası |
| Y-08 | **Eşleşme onayı/elemesi, tutarsızlık kararı** | ✓ | ✓ | – | – | Tarama sayfasında karar paneli; dosyada "Tutarsızlıklar" |
| Y-09 | **Vaka onaylama, kapatma, yeniden açma, son tarih** | ✓ | ✓ | – | – | Vaka sayfasında "Sıradaki adım" ve "Durum ve sorumluluk" |
| Y-10 | ŞİB taslağı (görme dahil) | ✓ | ✓ | – | – | ŞİB Taslakları; dosyada "Şüpheli işlem bildirimi" |
| Y-11 | Eşik bandı, izleme bildirimi tercihi, kalite ölçümünü kaydetme | ✓ | ✓ | – | – | Ayarlar, İzleme, Eşleşme Kalitesi |
| Y-12 | Webhook ekleme, durdurma, sır yenileme, test, yeniden gönderme | ✓ | ✓ | – | – | Entegrasyonlar, Webhook'lar |
| Y-13 | Denetim izi, eşleşme kalitesi, entegrasyonlar, dönem dökümleri | ✓ | ✓ | – | ✓ (okur) | Aynı sayfalar |
| Y-14 | API anahtarı açma/iptal, ekip yönetimi, olumsuz haber betası | ✓ | – | – | – | Entegrasyonlar, Ayarlar, Plan ve Kullanım |

Yetki sunucuda da ayrıca denetlenir ve her istekte veritabanından okunur: rolü değişen üye bir sonraki
işleminde yeni yetkisiyle çalışır, çıkarılan üyenin oturumu hemen kapanır. Arayüz, yapılamayacak işlemi
göstermez ya da neden yapılamadığını yazar ("Eşik bandını sahip ve uyum görevlisi değiştirir; rolünüz
(Analist) bu ayarı yalnız görür.").

## 3. Kabuk ve ortak davranış

| No | İşlev | Yeni yeri |
|---|---|---|
| K-01 | Menü, üç grup. *Çalışma:* Panel, Taramalar, Toplu Tarama, Varlıklar, İzleme, Vakalar. *Bildirim ve denetim:* ŞİB Taslakları, Denetim İzi, Eşleşme Kalitesi. *Hesap:* Entegrasyonlar, Plan ve Kullanım, Ayarlar | Soldaki sabit menü, aynı üç grup; bekleyen iş sayıları yanında |
| K-02 | Rolün göremeyeceği madde çizilmez (analistte Denetim İzi, Eşleşme Kalitesi, Entegrasyonlar, Plan; analist ve denetçide ŞİB yok); geçerli sayfa `aria-current` taşır; dar ekranda çekmece | Aynı; dar ekranda "Menü" düğmesiyle açılır |
| K-03 | Oturum sahibinin e-postası ve rolü | Menünün altında ad ve rol |
| K-04 | **Çıkış**; sunucuya ulaşılamazsa "Çıkış yapılamadı", oturum açık kalır | Menünün altındaki çıkış düğmesi; oturum artık sunucuda da kapanır, kapanamazsa giriş sayfası bunu yazar |
| K-05 | Oturum: iki httpOnly çerez, erişim jetonu sessizce yenilenir; yenilenemezse `/login?oturum=bitti&next=…`, girişten sonra kaldığı sayfaya dönüş. `next` yalnız site içi yol olabilir | `proxy.ts`, `/login` şeridi |
| K-06 | Hata sayfası: "Sayfa yüklenemedi … Bu, kayıt olmadığı ya da sonucun temiz çıktığı anlamına gelmez", hata kodu, "Yeniden dene" | `LoadError` |
| K-07 | Bulunamadı sayfası: "Panele dön" | `not-found.tsx` |
| K-08 | Yükleniyor hali: menü yerinde kalır, içerikte "Yükleniyor…" yazar (`role="status"`, iskelet yok) | `loading.tsx`: koyu başlıkta "Yükleniyor…", altında boş kart yerleri (süs, ekran okuyucuya kapalı) |
| K-09 | Kısmi hata: yalnız okunamayan bölüm "yüklenemedi" der, sayfanın kalanı çalışır | Kart içinde `LoadFailed` |
| K-10 | Sayfalama: Taramalar, Varlıklar, İzleme, Vakalar, toplu işler, toplu iş satırları, ŞİB, Denetim İzi; toplam sayı gösterilir, süzgeç ve sayfa adreste durur. Aralık dışı sayfa boş liste gibi görünmez ("Bu sayfada tarama yok") | `Pager`, listelerin altında |
| K-11 | Formlar: gönderim sürerken düğme kilitli ve metni değişir; hata `role="alert"`, başarı `role="status"`. Sunucu iletisi varsa o, ağ hatasında "Sunucuya ulaşılamadı." | Bütün formlar |
| K-12 | Bildirim yüzeyleri: sayfa içi ileti, Panel uyarıları, İzleme alarmları, e-posta, webhook. Uygulama içi bildirim merkezi ya da toast yok | Aynı |
| K-13 | Yetkisiz sayfa: Denetim İzi, Eşleşme Kalitesi ve Entegrasyonlar adresle açılınca hangi role açık olduğunu yazar | Sayfa başlığının altında |
| K-14 | Panoya kopyalama başarısızsa bunu söyler | Entegrasyonlar'da sır kutusu |
| K-15 | Saat Türkiye saati, ülke adları Türkçe; sunucu ile tarayıcı aynı metni üretir | Aynı |

## 4. Oturum dışı sayfalar

| No | İşlev | Yeni yeri |
|---|---|---|
| D-01 | `/`: herkese açık tanıtım; ürün iddiası (kararı belgeler, vermez), Kimlik → Tarama → Karar → Dosya adımları, girişe bağlantı | `/`: koyu kapakta ürün ekranı, denenebilir örnek eşleşme, "Kimlikten dosyaya dört adım" |
| D-02 | `/`: güvence cümleleri `CLAUDE.md` değişmezleriyle aynı kalır | "Pazarlık konusu olmayanlar" ve rol çizelgesi |
| D-03 | `/login`: e-posta ve parola, "parolamı unuttum" | `/login`, sağ kart |
| D-04 | `/login` halleri: hatalı bilgi (hangisi olduğu söylenmez), çok deneme (süreyle), oturum sona erdi, kimlik servisine ulaşılamadı | Aynı kartta; "çıkış yaptınız" ve "oturum sunucuda kapatılamadı" halleri eklendi |
| D-05 | `/reset-password`: sıfırlama bağlantısı ister; yanıt hesabın var olup olmadığını söylemez; çok deneme hali | `/reset-password`, sağ kart |
| D-06 | `/reset-password?token=`: yeni parola ve tekrarı; davet de buraya gelir. En az 8 karakter, eşleşmiyor, süresi geçmiş ya da kullanılmış bağlantı ("Yeni bağlantı iste"), kaydedildi ("Giriş yap") | Aynı kart |
| D-07 | Kayıt sayfası yoktur: kurum hesabı operatör betiğiyle, üye davetle açılır | Aynı; `POST /auth/register` de varsayılan kapalı (`SELF_REGISTRATION_ENABLED`) |

## 5. Uygulama sayfaları

### `/dashboard`: Panel

| No | İşlev | Yeni yeri |
|---|---|---|
| P-01 | Özet cümlesi, öncelik sırasıyla: süresi geçen vaka, sonuç vermeyen tarama, bekleyen eşleşme, okunamayan sayaç ("Günün durumu tam okunamadı."), açık vaka, bekleyen iş yok | Başlık cümlesi |
| P-02 | Uyarılar: sonuç vermeyen tarama sayısı ("sonuç YOK, temiz değil") ve Taramalar bağlantısı | Başlık ve "Sizi bekleyenler" |
| P-03 | Liste tazeliği uyarısı: 24 saatten eski, tarihi bilinmiyor, MASAK listesi yüklü değil | Başlığın altındaki şerit ve "Listeler ne kadar taze?" |
| P-04 | Sayaçlar: inceleme bekleyen, onaylanmış eşleşme, açık vaka (süresi geçen), kayıtlı varlık, tarama; okunamayan sayaç "Yüklenemedi" yazar | Başlığın altındaki sayı şeridi |
| P-05 | Sayaçlar yalnız geçerli koşuları sayar; yerini yenisine bırakan başarısız koşu yeniden sayılmaz | Aynı uç |
| P-06 | İnceleme kuyruğu (en çok 6) ve son taramalar | "Sizi bekleyenler" (önizlemeli) ve "Son taramalar" |
| P-07 | Son etkinlik (denetim izinden; analiste gösterilmez) | "Denetim izi" kartı |
| P-08 | Ekip özeti ve yüklenemedi hali | "Ekip" kartı |
| P-09 | Kurum ayarları özeti: eşik bandı, haber betası | "Kurum ayarları" kartı |

### `/screenings`: Taramalar (`?view=bekleyen`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| T-01 | Yeni tarama: unvan ya da ad, tür (tüzel/gerçek), ülke, şirkette isteğe bağlı vergi no | Sağda "Yeni tarama" |
| T-02 | "+ Kişi ekle": yönetici, ortak, gerçek faydalanıcı | Aynı form |
| T-03 | Gönderince sonuç sayfasına gider; motor kapalıysa da kayıt açılır ve oraya gidilir | Aynı |
| T-04 | 5'ten çok özne arka planda taranır ("Kuyrukta") | Aynı |
| T-05 | Liste: ad, zaman, durum, risk başlığı; "karar bekleyenler" süzgeci | Liste ve "İş bekleyen" sekmesi |
| T-06 | Kota doluysa sunucu iletisi; listeler eskiyse tazelik uyarısı | Formun iletisi; başlığın altında şerit |

### `/screenings/[id]`: Tarama sonucu

| No | İşlev | Yeni yeri |
|---|---|---|
| S-01 | Risk başlığı, öncelik sırasıyla: Tarama yapılamadı (sonuç YOK, temiz değil) · Tarama yarım kaldı · Tarama sürüyor · Onaylanmış eşleşme var (bekleyen sayısıyla) · Yüksek skorlu eşleşme, acil inceleme · N eşleşme inceleme bekliyor · Aday listesi kesildi · Tüm adaylar gerekçesiyle elendi · Eşik üstü eşleşme bulunamadı | Başlık ve hata şeridi; şeritte **Yeniden tara** |
| S-02 | Sayaçlar: aday, bekleyen, onaylı, elenen; hata nedeni | Sol sütun, aday özeti |
| S-03 | Taranan özneler: rol, normalize ad ve atılan ekler, maskeli kimlik no, özne bazlı sonuç (tarandı, taranamadı, kesildi) | "Taranan özneler" kartı |
| S-04 | Aday kartı: ad, hangi özne için, tür, konu etiketleri, kaynak liste, kaynak kaydı bağlantısı | Ortadaki koyu sütun; "Kaynak kaydını aç" |
| S-05 | Aday kartı: skor, bant ve "neden eşleşti" kalemleri (katkısıyla, düşürenler dahil) | Puan halkası, eşik bandı, "Neden eşleşti" |
| S-06 | Aday kartı: gerekçe, "otomatik" ve "önceki koşudan taşındı" notu. Karar veren ve karar zamanı bugün gösterilmez (bkz. 9. bölüm, soru 3) | Karar paneli |
| S-07 | Karar: onayla (gerekçe isteğe bağlı) / gerekçesiyle ele (gerekçe zorunlu). Değiştirilebilir, "bekliyor"a dönmez | Karar paneli; bulgular "+" ile gerekçeye eklenir |
| S-08 | Yetkisiz rol kararı görür, düğmeleri görmez ve nedenini okur | Karar paneli |
| S-09 | Koşu bilgisi: veri kümesi, algoritma, eşikler, liste sürümleri | "Koşu bilgisi" kartı |
| S-10 | Sırada ya da çalışıyorken sayfa kendini yeniler | `AutoRefresh` |

### `/batches`: Toplu Tarama (`?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| B-01 | CSV yükleme (en çok 1.000 satır), sütun eşleme, önizleme, taslak | "Yeni toplu iş" kartı |
| B-02 | TCKN sütunu görülürse alınmaz ve söylenir | Aynı |
| B-03 | İş listesi ve durumları: Taslak, Sırada, İşleniyor, Tamamlandı, İptal edildi | "Toplu işler" listesi |

### `/batches/[id]`: Toplu iş (`?filter=`, `?sort=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| BI-01 | İşlenirken sayfa kendini yeniler; ilerleme, tarandı, yaptırım adayı, PEP adayı, karar bekleyen, başarısız, geçersiz/tekrar | Başlıktaki sayılar ve ilerleme çubuğu |
| BI-02 | Taramayı başlat · iptal et · başarısızları yeniden dene | İlerleme kartı |
| BI-03 | "Şimdi işle (25 satır)": sahip ve uyum görevlisi | İlerleme kartı |
| BI-04 | Sonuç özetini indir (CSV) | İlerleme kartı |
| BI-05 | Süzgeç: tümü, adayı olan, karar bekleyen, başarısız, geçersiz/tekrar. Sıra: risk, dosya, ad | "Satırlar" kartının sekmeleri |
| BI-06 | Satır durumları: Geçersiz, Dosyada tekrar, Bekliyor, Tarandı, Karar bekliyor, Başarısız, İptal; hata ve uyarı metni | Satır çizelgesi |
| BI-07 | Belirsiz eşleşme: aday kayıtlardan "Bu kayıt" ya da yeni varlık | Satırın içinde |
| BI-08 | Toplu eylem: seçilenler için vaka aç, izlemeye al; sonuç "N uygulandı, M atlandı" | Çizelgenin üstünde |

### `/entities`: Varlıklar (`?q=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| V-01 | Unvan ya da adla arama; toplam arama sonucuna göredir | "Kayıtlı varlıklar" kartında arama; menüdeki arama (`/`) da buraya gelir |
| V-02 | Açık tutarsızlıklar listenin yanında özetlenir | Başlıktaki sayılar ve sağ sütun |
| V-03 | Yeni kayıt: ad, tür, vergi no (kişide TCKN), ülke, adres | Sağda "Yeni kayıt" |
| V-04 | Benzer kayıt varsa adaylar bağlantıyla gösterilir, yine de açılabilir; mükerrer denetimi çalışmazsa kayıt yine açılır | Aynı form |
| V-05 | Aynı kimlik numarası reddedilir, mevcut kayda bağlantı verilir; biçimi şüpheli numara uyarıyla kaydedilir | Aynı form |

### `/entities/[id]`: Varlık dosyası

| No | İşlev | Yeni yeri |
|---|---|---|
| E-01 | Risk değerlendirmesi: Belirsiz, Standart, Artırılmış, Yüksek; gerekçe, bulgular ve dayanakları, "karar bekliyor", karar desteği notu | Sağda "Risk değerlendirmesi" |
| E-02 | Risk halleri: tarama yapılmadı, henüz sonuç vermedi, eksik özne, eski liste, eski tarama, özet yüklenemedi | Aynı kart |
| E-03 | Risk puanı: 0–100, faktörler ve dayanak kaydı, zaman çizelgesi; **Puanı kayda geçir**; canlı döküm son kayıttan farklıysa söyler | Başlıkta büyük puan; sağda "N puan nereden geldi?" |
| E-04 | Gerçek faydalanıcı (`#ubo-baslik`): **Hesapla / Yeniden hesapla**, sahiplik grafiği, etkin paylar ve yollar, %25 eşiği | Solda "Şirketin arkasında kim var?" |
| E-05 | Faydalanıcı: çözülemeyen halka, döngü, kimseye bağlanamayan pay, girdi özeti (SHA-256) | Aynı kart |
| E-06 | Faydalanıcı halleri: hesap yok, Belirlendi, Belirlenemedi, Eşiği aşan yok, ortaklık değişti (sonuç güncel değil) | Aynı kart |
| E-07 | Taranmamış faydalanıcıları tara | Aynı kart |
| E-08 | **Dosyayı tara**; LEI varsa **GLEIF ile doğrula** (kapalı, bulunamadı, ulaşılamadı) | Başlık düğmeleri |
| E-09 | Sürekli izleme aç/kapat; izleme kotası dolu hali | Sağda "Sürekli izleme" |
| E-10 | Dışa aktarma: PDF / Word; "Üretiliyor", yanıt gelince rapor listesine düşer | Başlık düğmeleri |
| E-11 | Vakalar: bağlı vakalar, **Vaka aç** (konu, derece, ilk not) | Sağda "Vakalar" |
| E-12 | Olumsuz haber (beta): **Haberleri tara**; İncelenecek, İlgili, İlgisiz; en az 10 karakter gerekçeyle karar | Solda "Olumsuz haber" |
| E-13 | Haber halleri: beta kapalı, kaynak yanıtsız ("Haber bulunmadığı söylenemez"), bu adla haber yok | Aynı kart; açma ekranı adların Google News'e gittiğini yazar |
| E-14 | ŞİB (sahip, uyum): bağlı taslaklar, **ŞİB taslağı hazırla** | Sağda "Şüpheli işlem bildirimi" |
| E-15 | Üretilmiş raporlar: seviye, zaman, boyut, SHA-256, **İndir**; bütünlük denetimi tutmazsa indirilmez | Solda raporlar |
| E-16 | Kimlik: numaralar, ülke, tarih, adres, not; maskeli TCKN; şifreli alan okunamıyorsa "Kayıt açılamadı" | Solda "Kimlik"; **Düzenle** eklendi |
| E-17 | Bağlı kişiler ve şirketler: rol, pay, kaynak, karşı kayda bağlantı | Solda "Bağlı kişiler ve şirketler"; **Bağ ekle** ve kaldırma eklendi |
| E-18 | Belge yükleme: imza sirküleri, faaliyet belgesi, ortaklık yapısı, Ticaret Sicil Gazetesi (sayı, tarih, bağlantı), diğer. Uzantı: .pdf .png .jpg .jpeg .tif .tiff .txt; en çok 25 MB | Solda "Belgeler" |
| E-19 | Belge halleri: Sırada, İşleniyor, Tamamlandı, Başarısız, Çıkarım yapılmadı, çıkarım uyarıları, aynı dosya ikinci kez; indirme, **yeniden dene** | Aynı kart |
| E-20 | Onay bekleyen öneriler: kanıt satırı, güven, sayfa; **Kabul et / Reddet** ve not; benzer kişide "Buna bağla" ya da "yeni kayıt aç" | Belgelerin altında |
| E-21 | Tutarsızlıklar: beyan ile belge/kütük değeri; gerekçeli karar (sahip, uyum) | Solda "Tutarsızlıklar" |
| E-22 | Veri kaynakları: alan, değer, kaynak, gözlem zamanı | Solda "Veri kaynakları" |
| E-23 | Birleştirilmiş kayıt: salt okunur, "Güncel kaydı aç" | Başlığın altındaki şerit |

### `/monitoring`: İzleme (`?status=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| I-01 | Süzgeç: Açık (sayıyla), Görülen, Tümü | Sekmeler |
| I-02 | Alarm: varlık, derece (Kritik, Yüksek, Bilgi), farklar (yeni eşleşme, onaylı eşleşmenin listeden çıkması, etiket değişimi), risk puanı önce ve sonra | Alarm kartı |
| I-03 | Alarmdan vakaya, yeni ve önceki koşuya bağlantı | Alarm kartı |
| I-04 | **Görüldü** ve ne yapıldığı (en az 3 karakter) | Alarm kartı |
| I-05 | Son koşu: zaman, taranan, alarm, süre, taranamayan varlıklar nedenleriyle | Başlıktaki sayılar, sağda "Son koşu", solda hata şeridi |
| I-06 | E-posta bildirimi: derece başına hemen ya da günlük özet, alıcı roller (en az bir). Analist ve denetçi yalnız görür; e-posta kurulu değilse uyarı | Sağda "E-posta bildirimi" |

### `/cases`: Vakalar (`?view=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| C-01 | Sayaçlar: açık, süresi geçen, bana atanan, atanmamış, EDD süren | Başlıktaki sayılar |
| C-02 | Süzgeç: Açık, Bana atanan, Süresi geçen, Karara bağlanan, Tümü | Sekmeler |

### `/cases/[id]`: Vaka

| No | İşlev | Yeni yeri |
|---|---|---|
| CI-01 | Durumlar: Yeni → İncelemede → EDD → Onaylandı / Kapandı; yeniden açılabilir | Başlıktaki etiketler, "Sıradaki adım" |
| CI-02 | Yükseltme, onay, kapatma ve yeniden açma en az 10 karakter gerekçe ister | "Sıradaki adım" |
| CI-03 | EDD listesi bitmeden onay ve kapatma yapılmaz; sunucu nedenini söyler | "Sıradaki adım" |
| CI-04 | EDD maddesi tamamla/geri al; tamamlarken not zorunlu | "Sıkılaştırılmış inceleme listesi" |
| CI-05 | Atama (denetçi "yalnız okur" etiketiyle, ekipten çıkarılmış üye belirtilir); ekip yüklenemedi hali | "Durum ve sorumluluk" |
| CI-06 | Son tarih (yalnız gün seçilir) | "Durum ve sorumluluk" |
| CI-07 | Yorum; kaynak alarm ya da tarama bağlantısı; denetim izinden okunan geçmiş | "Yorumlar", başlık bağlantıları, "Geçmiş" |

### `/sib`: ŞİB Taslakları (`?offset=`; sahip, uyum görevlisi)

| No | İşlev | Yeni yeri |
|---|---|---|
| G-01 | Liste: numara, varlık, son değişiklik, eksik sayısı; Taslak, Dışa aktarıldı, İptal; okunamayan kayıt uyarısı | Liste kartı |
| G-02 | Yetkisiz rol adresle açınca "Bu sayfa yalnız sahip ve uyum görevlisi rolüne açıktır." yazısını görür (bkz. 9. bölüm, soru 1) | Aynı |

### `/sib/[id]`: ŞİB taslağı

| No | İşlev | Yeni yeri |
|---|---|---|
| GI-01 | Resmî formun (A)–(G) bölümleri, kişi ve işlem ekle/kaldır, kod arama | Her bölüm ayrı kart |
| GI-02 | Rehber denetimi: eksik listesi | "Rehber denetimi" kartı |
| GI-03 | **Kaydet**; kaydedilmemiş değişiklikle çıkarken uyarı | Ekranın altında duran çubuk |
| GI-04 | **Word olarak dışa aktar**: eksik varsa ya da kaydedilmemişse kilitli | Aynı çubuk |
| GI-05 | İptal (gerekçeli) | "Taslağı iptal et" |
| GI-06 | Resmî bildirimin MASAK Online'dan yapıldığı yazılı kalır | Başlığın altındaki şerit |
| GI-07 | Yetkisiz rol "Sayfa bulunamadı" görür; şifreli alan okunamıyorsa "Kayıt açılamadı" | Aynı |

### `/audit`: Denetim İzi (`?action=`, `?offset=`)

| No | İşlev | Yeni yeri |
|---|---|---|
| A-01 | Zincir denetimi: doğrulandı (kaç olay), bozuldu (hangi sırada, neden), denetlenemedi | Başlığın altındaki şerit |
| A-02 | Eylem süzgeci; sıra, zaman, kim (rol ya da sistem süreci), ne, hedef, dayanak. Değiştirme eylemi yoktur | "Olaylar" kartı |

### `/quality`: Eşleşme Kalitesi

| No | İşlev | Yeni yeri |
|---|---|---|
| Q-01 | Yanlış pozitif oranı, inceleme oranı, işaret isabeti ve duyarlılığı, olumsuz haber isabeti | Başlıktaki sayılar; "Olumsuz haber (beta) isabeti" |
| Q-02 | Eşik taraması: grafik ve tablo (en az 30 karar); eğilim | "Otomatik eleme eşiği" ve "Eğilim" |
| Q-03 | **Ölçümü kayda geçir** | Başlık düğmesi |

### `/integrations`: Entegrasyonlar

| No | İşlev | Yeni yeri |
|---|---|---|
| N-01 | API anahtarı (sahip): ad, yetki (Analist/Denetçi), süre; anahtar yalnız bir kez gösterilir, kopyala | "API anahtarları" kartı |
| N-02 | Anahtar iptali onay ister; başarısızsa "Anahtar hâlâ çalışıyor" | Aynı kart |
| N-03 | Webhook: adres, olaylar (`screening.completed`, `alert.raised`, `case.updated`, `batch.completed`); sır bir kez gösterilir | "Webhook'lar" kartı |
| N-04 | Webhook durdur/başlat, sırrı yenile (onaylı, eskisi hemen geçersiz), test gönder | Aynı kart |
| N-05 | Son teslimler ve durumları, yeniden gönder | Aynı kart |

### `/plan`: Plan ve Kullanım

| No | İşlev | Yeni yeri |
|---|---|---|
| L-01 | Dönem, plan, tarama sorgusu (ekran, anahtar, toplu kırılımı), izlenen varlık | Başlık ve plan kartı |
| L-02 | Kota uyarıları: %80, doldu, aşım | Başlığın altındaki şerit |
| L-03 | Kapanmış dönem dökümleri | "Kapanmış dönemler" |
| L-04 | Olumsuz haber betası anahtarı (sahip) | "Olumsuz haber taraması (beta)" |
| L-05 | Menüde analiste görünmez; adresle açarsa kullanımı görür | Aynı |

### `/settings`: Ayarlar

| No | İşlev | Yeni yeri |
|---|---|---|
| R-01 | Eşik bandı: üç sınır, bant görünümü, gerekçe (en az 10 karakter), değişiklik geçmişi; tutarsız sınır reddi | "Tarama eşik bandı" ve "Eşik değişiklikleri" |
| R-02 | Ekip: üyeler, **Rolü kaydet**, davet et, daveti yenile, çıkar (onaylı) | "Ekip" |
| R-03 | E-posta gönderilemezse davet bağlantısı bir kez ekranda gösterilir | "Ekip" |
| R-04 | Son sahip çıkarılamaz ya da düşürülemez | "Ekip" |
| R-05 | Kendi ekranı olan ayarlara bağlantılar | "Kendi ekranı olan ayarlar" |

## 6. Dosya çıktısı ve dışarı giden bildirimler

| No | İşlev | Yeni yeri |
|---|---|---|
| M-01 | PDF/Word dosyası, sırasıyla: risk değerlendirmesi ve puanı; 1 Kimlik; 2 İlgili taraflar; 3 Yaptırım ve PEP taraması (elenenler dahil, koşu başına eşik ve süre); 4 Tutarsızlıklar; 5 Belgeler (SHA-256); 6 Veri kaynakları; 7 Veri kümeleri. "Karar desteği çıktısıdır" notu | Değişmedi |
| M-02 | E-posta "AEGIS ekibine davet edildiniz": davet edilene, 72 saat geçerli | Değişmedi |
| M-03 | E-posta "AEGIS parola sıfırlama": hesap sahibine, istek üzerine | Değişmedi |
| M-04 | E-posta "AEGIS: N kritik izleme alarmı" / "N izleme alarmı" / "N varlık taranamadı": tercihte seçilen rollere, gece koşusu (05:45) ya da 08:30 özeti; kişisel veri taşımaz | Değişmedi |
| M-05 | Webhook (HMAC imzalı): olay anında; 30 sn, 2 dk, 10 dk, 1 sa, 6 sa sonra yeniden | Değişmedi |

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

Kayıt düzenleme, bağ ekleme/silme ve birleştirme 2027-01-02'de ekrana geldi (Kimlik, Bağlı kişiler ve
şirketler, Mükerrer kaydı birleştir kartları). Kalanlar yalnız API'dedir.

| Uç | Ne yapar |
|---|---|
| `GET /entities/{id}/ubo/history` | Faydalanıcı hesap geçmişi |
| `GET /entities/discrepancies` | Kurum genelinde tutarsızlık; ekranda yalnız sayı ve ilk bağlantı |
| `POST /monitoring/run` | İzleme koşusunu elle başlatır |
| `POST /screenings/deep` | Derin taramayı sıraya alır |
| `POST /auth/register` | Kurum hesabı açar; varsayılan kapalı (403), `SELF_REGISTRATION_ENABLED` ile açılır |
| `GET /documents/{id}`, `/download`; `GET /reports/{id}`, `/download`; `GET /settings/{key}` | Tekil okuma ve imzalı bağlantı; arayüz liste ve `/content` uçlarını kullanır |
| `GET /version`, `/healthz`, `/readyz` | Sürüm ve sağlık |

Çıkış bu oturumu sunucuda da kapatır; bütün oturumları kapatmanın yolu parola sıfırlamadır.

## 9. Sorular

1. `/sib` adresi yetkisiz role sayfanın var olduğunu söylüyor, `/sib/[id]` ise "Sayfa bulunamadı" diyor. Liste de
   aynı davranmalı mı? (Z-05 sözü ile çelişiyor.)

2–4. sorular kapandı: tarama sayfasına "Yeniden tara" geldi, karar zamanı ve listedeki kaydın alanları karşılaştırmada.
