# Pathfinder Loop Guard

Yerel JSONL kayıtlarında, aynı oturumda doğrulanmış ilerleme olmadan art arda tekrarlanan eylemleri algılar. Varsayılan eşik üçtür. Araç açıklanabilir bir uyarı üretir ve ajan akışını gözlemler.

## Kullanım

Node.js 22 veya üzeri gerekir.

```sh
node loop-guard.mjs examples/loop.jsonl
node --test loop-guard.test.mjs
```
