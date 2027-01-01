---
version: alpha
name: AEGIS
description: MASAK kapsamındaki yükümlüler için KYB çalışma alanı. Açık zemin, beyaz yuvarlak kartlar, koyu sayfa başlığı ve "sıra sizde" diyen tek turuncu; bilinmeyen her şey taralı.
colors:
  bg: "#efeeec"
  surface: "#ffffff"
  subtle: "#f7f5f3"
  border: "#e4e1dc"
  border-strong: "#c6c0b7"
  fg: "#16130f"
  muted: "#635d55"
  primary: "#b93305"
  accent: "#e8480c"
  action: "#cf3c05"
  action-hover: "#b23303"
  on-action: "#ffffff"
  danger: "#b0201a"
  danger-soft: "#fbe6e3"
  warning: "#855300"
  warning-soft: "#fdeecf"
  success: "#1f6b48"
  success-soft: "#e2f1e9"
  night: "#14110e"
  night-raised: "#1d1915"
  night-muted: "#cfc9c1"
  ember: "#ff9a6b"
typography:
  display-lg:
    fontFamily: Bricolage Grotesque
    fontSize: 2.75rem
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: -0.03em
  display:
    fontFamily: Bricolage Grotesque
    fontSize: 2.125rem
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: -0.03em
  section:
    fontFamily: Bricolage Grotesque
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.025em
  body:
    fontFamily: Hanken Grotesk
    fontSize: 0.9375rem
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: Hanken Grotesk
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.45
rounded:
  md: 0.75rem
  card: 1rem
  panel: 1.5rem
  full: 999px
spacing:
  gap: 0.75rem
  panel: 1.25rem
  panel-wide: 1.5rem
components:
  sayfa-basligi:
    backgroundColor: "{colors.night}"
    textColor: "{colors.surface}"
    typography: "{typography.display}"
    rounded: "{rounded.panel}"
  sayfa-basligi-yardimci:
    backgroundColor: "{colors.night-raised}"
    textColor: "{colors.night-muted}"
  koyu-zeminde-vurgu:
    backgroundColor: "{colors.night}"
    textColor: "{colors.ember}"
  kart:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel}"
  ic-kutu:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.muted}"
    rounded: "{rounded.card}"
  sayfa:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.fg}"
    typography: "{typography.body}"
  dugme-ana:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    rounded: "{rounded.full}"
  dugme-ana-hover:
    backgroundColor: "{colors.action-hover}"
    textColor: "{colors.on-action}"
  dugme-sakin:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    rounded: "{rounded.full}"
  baglanti:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
  etiket-tehlike:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
  etiket-uyari:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
  etiket-olumlu:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
  ayirac:
    backgroundColor: "{colors.border}"
  alan-cizgisi:
    backgroundColor: "{colors.border-strong}"
  odak-halkasi:
    backgroundColor: "{colors.accent}"
---

## Overview

AEGIS, MASAK yükümlülerinin müşteri şirketlerini tanımasını, yaptırım ve PEP listelerine karşı
taramasını ve denetime dayanan bir dosya hazırlamasını sağlar. Kararı **belgeler ve destekler, kendisi
vermez**. Kullanıcı uyum görevlisi ve analisttir: gün içinde aynı ekranlara defalarca döner, her
seferinde "benden ne bekleniyor, neye dayanıyor" diye sorar.

Yön 2027-01-02'de Scryne'la gerçek prototiplerden seçildi: bir vitrin kadar büyük ve sakin sayfa
başlıkları, solda sabit sayfa menüsü. Kategorideki araçların mavi-gri tablo yığınından iki şeyle ayrılır:

- **Koyu başlık, açık iş.** Her sayfa siyah bir başlıkla açılır; durumu tek cümlede söyler ve gerekiyorsa
  tek eylemi verir. Altındaki beyaz kartlar işin kendisidir.
- **Taralı doku = bilinmiyor.** Sonuç vermeyen tarama, listede bulunmayan bilgi, ölçülemeyen gün boş
  ya da yeşil görünmez; taranmış alanla çizilir ve yanında yazıyla söylenir. Ürünün imzası budur.

## Colors

- Değerler yalnız `apps/web/src/app/globals.css` içindeki `@theme` bloğunda durur; sayfa kodu token
  adını kullanır. Tek istisna grafik ara tonlarıdır.
- Turuncu **sıra sizde** demektir. `action` ana düğme, `primary` bağlantı ve küçük metin, `accent` işaret
  ve odak halkası, `ember` koyu zemindeki karşılığıdır. Bir kartta birden çok turuncu düğme olmaz.
- Risk tonları (`danger`, `warning`, `success`) yalnız veriye aittir ve her zaman bir sözcükle gelir.
  `danger`, `accent` ile yan yana iki ayrı anlam taşıyacaksa araya metin ya da biçim farkı konur.
- `success` yalnız tamamlanmış ve eşleşmesiz bir sonucu anlatır; eksik koşu hiçbir zaman yeşil olmaz.

## Typography

- Başlık ve büyük sayı Bricolage Grotesque, geri kalan her şey Hanken Grotesk (latin-ext).
- Rakamlar her yerde eş genişliktedir (`tabular-nums`); kimlik, özet ve sürüm ayrı bir yazı tipi istemez.
- Başlık cümle biçimindedir ve sayfanın durumunu söyler: "Üç eşleşme kararınızı bekliyor".
- En küçük metin 13 px'tir. Etiketler büyük harfe çevrilmez, harf arası açılmaz.

## Layout

- Menü ile içerik ve içerik ile ekran kenarı arası eşittir (1,25rem); menü sığmazsa yalnız bağlantılar kayar.
- Geniş ekranda 15,25rem'lik sabit menü solda, içerik sağda en çok 97rem. Menü üç gruptur: Çalışma,
  Bildirim ve denetim, Hesap; bekleyen iş sayısı ilgili satırda durur.
- 1024 px altında menü çekmeceye girer; bütün kartlar tek sütuna iner, sayfa yatay kaymaz. Geniş çizelge
  kendi kartının içinde kayar ve klavyeyle odaklanır.
- İçerik on iki sütunlu ızgaradır (`.deck`). Sol 7–8 sütun işi, sağ 4–5 sütun durumu ve geçmişi taşır.
- Sıra sabittir: **sonuç**, **gerekçe ve kaynak**, **eylem**.

## Shapes

- Kart `panel`, kartın içindeki kutu `card`, form alanı `md`, düğme ve etiket tam yuvarlaktır.
- Kartlarda gölge ve çerçeve yoktur; ayrımı zemin farkı yapar. Kart içine kart konmaz, satırlar ince
  çizgiyle ayrılır (`.rows`).

## Components

- **Sayfa başlığı** (`Baslik`): geri bağlantısı, başlık, açıklama, düğmeler, altta en çok beş sayı.
  Sayı bir listeye karşılık geliyorsa bağlantıdır.
- **Karşılaştırma** (tarama sayfası): müşteri kaydı ile listedeki kayıt alan alan yan yana. Her satır
  Aynı, Benzer, Farklı ya da Bilinmiyor der ve motor puanına etkisini yazar. "+" bulguyu gerekçeye taşır.
- **Karar paneli**: "Farklı, ele" ve "Aynı, onayla" aynı boyda ve aynı ağırlıktadır; ürün taraf tutmaz.
  Eleme gerekçe ister.
- **Puan halkası ve eşik bandı**: puan, kurumun kendi eşikleriyle aynı eksende görünür.
- **Uyarı şeridi**: başlığın hemen altında; yarım sonuç, bayat liste, gecikmiş iş.
- **Yüklenemedi**: veri gelmediyse kart bunu söyler; boş liste yalnız gerçekten boşsa görünür.
- **Hareket**: uygulamada yalnız renk ve basma geri bildirimi, en çok 140 ms. `prefers-reduced-motion` hepsini kapatır.

## Tanıtım sayfası

- Koyu kapak, gerçek ürün ekranı ve "Bu iki kayıt aynı şirket mi?" denemesi. Ziyaretçi kararı kendisi verir; sayfa doğru ya da
  yanlış demez, kaydın nasıl görüneceğini gösterir. Kategorideki demo formlarından bu parçayla ayrılır.
- Müşteri logosu, kullanıcı sayısı, sertifika ya da fiyat yazılmaz; yoktur. Her iddianın kodda karşılığı olur.
- İçerik 82rem, bölüm arası 6–9rem. Ürün ekranı bir kez yükselerek gelir (700 ms); hareket azaltma bunu da kapatır.
- Ekran görüntüleri `apps/web/src/gorseller` altında; panel değişince yeniden çekilir.

## Do's and Don'ts

- Do: her bulguyu kaynağına ve liste sürümüne bağla.
- Do: saatleri Türkiye saatiyle, ülkeleri adıyla yaz.
- Do: rolün yapamayacağı eylemi çizme; ŞİB kaydının varlığını yetkisiz role sezdirme.
- Don't: başarısız, yarım ya da hiç yapılmamış taramayı "temiz" diliyle ya da yeşille göster.
- Don't: metni taralı dokunun üstüne yaz.
- Don't: onay ile elemeyi farklı ağırlıkta çiz.
- Don't: sayfayı kaldırıp işlevini başka sayfaya göm; harita `docs/arayuz-islev-envanteri.md`.
