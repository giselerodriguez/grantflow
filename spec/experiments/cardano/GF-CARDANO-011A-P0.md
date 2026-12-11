# GF-CARDANO-011A-P0 — Mínimo de almacenamiento

**Dictamen:** medición SDK reproducida en dos rondas; publicación y aceptación del ledger pendientes.

## Evidencia y continuidad

- Ejecución: `reference-script-preflight-2026-12-11T12-26-34-631Z.json`.
- SHA-256 recalculado: `f874cacae2a2d524f07b75add0e792b3e2c4d2496804db0ee8068072a67c28e1`.
- SHA-256 de 010C-R2 recalculado: `79a291802c5dcc880795e4e46c22189aa75b5f503e03ff1880d9878cc2dfdb8b`.
- Política: `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.
- CBOR del script aplicado: 11.223 bytes; SHA-256 informado `ebd96932a65238a639bbd8b2f59dc02cfe4b9343e252809c38176dc4a4f5d166`, coincide con 010C-R2.
- Los cuatro fingerprints iniciales y finales coinciden entre sí y con 010C-R2. Proyecto: 21 UTxOs, 137 ADA de custodia (32 disponibles y 105 en depósitos). Sin faucet, firma ni envío.
- Parámetros de P0 coinciden con 010C-R2; persiste discrepancia versión 11.0 en parámetros / 12.0 en bloque.

## Resultados

| Concepto | Lovelaces | ADA | Bytes contabilizados a 4310 lovelaces/byte |
|---|---:|---:|---:|
| Salida base | 969750 | 0,969750 | 225 |
| Salida con referencia | 49383980 | 49,383980 | 11458 |
| Diferencia | 48414230 | 48,414230 | 11233 |

Ambos cálculos convergen en dos rondas de `minCoin` con dirección base, sin datum y solo ADA. Los bytes equivalentes incluyen la sobrecarga del mínimo; no son una medición directa del CBOR de la salida. Se verifica la aritmética y coherencia de evidencia, no una implementación independiente de la regla del ledger.

Capital técnico proyectado: 105 + 49,383980 = 154,383980 ADA; relación frente al capital financiero disponible: 4,8245. El depósito no es una comisión y su recuperabilidad operativa todavía no fue probada.

## Rendimiento y límites

P0 registró 8 llamadas a fetchAddressUTxOs, 1 a fetchProtocolParameters y 3 GET explícitos (12 llamadas de alto nivel, no conteo de HTTP internos). minCoin base 3,180 ms; referencia 3,957 ms. Duración de pared según timestamps: 258 ms. Sin medición de SQL, p95, p99, concurrencia, finalidad o consumo de ejecución Plutus. No se modificó ningún estado ni se pagaron comisiones en este experimento.
