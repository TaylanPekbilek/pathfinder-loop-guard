# Pathfinder Loop Guard

Yerel JSONL kayıtlarını okur ve oturum içinde doğrulanmış ilerleme olmadan art arda tekrarlanan işlemleri raporlar. Ajan akışı üzerinde yalnızca gözlem yapar.

## Çalıştırma

Node.js 22 veya üzeri yeterlidir. Proje klasöründen çalıştırın.

```powershell
node loop-guard.mjs examples/success.jsonl
node loop-guard.mjs examples/loop.jsonl
node loop-guard.mjs examples/loop.jsonl --threshold=4
node --test loop-guard.test.mjs
```

İlk komut çıktı üretmez ve 0 ile çıkar. İkinci komut aşağıdaki uyarıyı üretir ve 1 ile çıkar. Dördüncü olay aynı dizide ikinci bir uyarı üretmez. Üçüncü komut eşiği dörde çıkarır ve uyarıyı dördüncü olayda üretir.

```json
{"session":"sample-loop","action":"build","target":"masked:a1b2c3d4e5f60718","result":"error","count":3,"first_seq":1,"last_seq":3,"reason":"consecutive_repetition_without_verified_progress"}
```

| Kod | Anlamı |
|---|---|
| 0 | Uyarı ve girdi hatası yok |
| 1 | En az bir döngü uyarısı var |
| 2 | Komut veya dosya hatası ya da en az bir hatalı olay var |

Uyarılar standart çıktıya JSONL olarak, tanılar standart hata akışına yazılır. Girdi hatası varsa çıkış kodu 2 önceliklidir. Geçerli olaylardan üretilmiş uyarılar yine yazılır.

## Olay sözleşmesi

UTF-8 dosyada her dolu satır bir JSON nesnesidir.

| Alan | Biçim ve anlam |
|---|---|
| `session` | Kayıt içinde benzersiz, hassas bilgi içermeyen oturum etiketi |
| `seq` | Oturum içindeki pozitif güvenli JavaScript tamsayısı |
| `action` | Eylem türü etiketi, örneğin `build` |
| `target` | Üretici tarafından maskelenmiş sabit hedef kimliği. `masked:` önekini 16–64 küçük onaltılık karakter izler. |
| `result` | Sonuç sınıfı etiketi. Tamamlanma için `success`, oturum kapanışı için `closed` kullanılır. |
| `verified_progress` | İsteğe bağlı boolean. Üretici bir ilerleme sinyalini doğruladığında `true` yazar. |
| `expected` | İsteğe bağlı. Açık bekleme için `wait`, periyodik sorgu için `poll`. |

Etiketler küçük ASCII harfiyle başlar ve en çok 64 karakterden oluşur. Devamında küçük ASCII harfleri, rakam, alt çizgi ve kısa çizgi kullanılabilir. Üretici etiketleri sabit sınıflardan seçmeli ve hedefi dosyaya yazmadan önce maskelemelidir. Ek alanlar yok sayılır. Uyarılar yalnızca sözleşmedeki rapor alanlarından oluşturulur.

## İşleme kuralları

- Olay kimliği `session` ve `seq` çiftidir. Geçerli bir kimlik yeniden görülürse ilk kabul edilen olay geçerlidir.
- Olaylar dosya sırasında okunur. Oturum içinde sıra numarası artar ve arada numara atlanabilir. Daha önce kabul edilmemiş eski bir sıra numarası satır numarasıyla raporlanır ve atlanır.
- Boş satırlar atlanır. Bozuk JSON, geçersiz olay ve kapanıştan sonra yeni olay satır numarasıyla raporlanır. Bu satırlar sayacı değiştirmez ve sonraki satırlar işlenir.
- Bitişiklik her oturumda ayrı değerlendirilir. Aynı oturum, eylem, hedef ve sonuç sınıfı diziyi sürdürür. Anahtar değişince yeni dizi birden başlar. Sonuç değişikliği kendi başına doğrulanmış ilerleme sayılmaz.
- Başarı, doğrulanmış ilerleme, bekleme ve periyodik sorgu mevcut diziyi temizler. Kapanış diziyi temizler ve oturumu kapatır.
- Varsayılan eşik üçtür. `--threshold=N` ile en az iki olacak şekilde değiştirilebilir. Her dizi eşik aşıldığında değil, eşiğe ilk ulaştığında bir uyarı üretir.


---

## English

Pathfinder Loop Guard is a local command-line tool for JSONL agent logs. It reports consecutive events with the same action, masked target, and outcome in one session when there is no verified progress. The default threshold is three and can be configured. A warning includes the repeat count, event range, and trigger reason.

### Usage

Requires Node.js 22 or later. From the repository folder, run:

```sh
node loop-guard.mjs examples/success.jsonl
node loop-guard.mjs examples/loop.jsonl
node loop-guard.mjs examples/loop.jsonl --threshold=4
node --test loop-guard.test.mjs
```

Exit code `0` means no warnings or input errors. Code `1` means at least one warning. Code `2` means an input or usage error. Warnings are written as JSONL to standard output.
