# ADR-0020: Kararın taşınması ve kısmi koşu

**Durum:** Kabul edildi (2026-12-31). ADR-0006 ve ADR-0014'ü tamamlar.

## Bağlam

Adaylar koşu içi konumla (`s0`, `s1`) tanınıyordu. Yönetici listesi değişince bir kişi için verilen eleme
kararı başka kişinin adayına yapışabiliyordu. Dosya yalnız son 10 koşuya baktığı için onaylı bir yaptırım
eşleşmesi on gece sonra rapordan düşüyordu. Motorun tek bir sorgu için döndürdüğü hata ise boş sonuç
sayılıyor, taranmamış kişi "temiz" görünüyordu.

## Karar

- **Aday kimliği konumdan bağımsızdır:** öznenin kütük kaydı (biliniyorsa) + kanonik adı + dış liste kaydı.
  Tüzel ekler atılmaz: "ABC Ltd" için verilen karar "ABC A.Ş."ye geçmez.
- **İnsan kararı yeni koşuya taşınır.** Yeni aday satırı `carried_from_id` ile kaynağını gösterir (göç 0018).
  Onay hep taşınır. Eleme, kayıt o günden beri yeni bir konu etiketi kazanmadıysa taşınır; kazandıysa
  yeniden karar istenir.
- **Taşıma otomatik onay değildir.** Yalnız bir insanın aynı özne ve aynı kayıt için verdiği kararı tekrarlar;
  aynı adlı iki kayıt varsa ve hangisi olduğu bilinmiyorsa taşımaz.
- **Dosya bütün geçmişteki insan kararlarını okur;** koşu sayısı sınırı yoktur.
- **Kısmi koşu başarısızdır.** Öznelerden biri için sonuç alınamadıysa koşunun durumu `failed` olur; bulunan adaylar
  saklanır. Her öznenin sonucu `screening.subjects` içinde durur: `ok`, `failed`, `truncated` (aday sınırı aşıldı).
- **Dosya kapsamı kişi bazında sorar:** bugünkü öznelerden hangisi için güvenilir sonuç var? Sonradan eklenen
  yönetici "taranmadı" olarak görünür. Taranmamış ve kesilmiş özne işlem bekleyen bulgudur; eski liste bilgidir.
- **Denetim olayı ad taşımaz:** taranamayan özneler sayıyla yazılır.

## Sonuç

- Eski koşular kütük kaydı taşımaz; onlarda yalnız ad karşılaştırılır.
- Taşınan karar kalite ölçümünde yeni etiket sayılmaz (ADR-0017): yoksa her gece aynı karar oranı şişirirdi.
