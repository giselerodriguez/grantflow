# GF-CARDANO-011A — Publicación del reference script

**Dictamen:** publicación observada, auditada criptográficamente de manera independiente sobre la evidencia disponible. Uso como testigo de spending/minting pendiente (011B). Devnet magic 42, sin fondos reales.

## Evidencia y continuidad

- `reference-script-publication-2026-12-11T12-32-42-449Z.json`, SHA-256 `060307d0e7adfa002c03be3890200737f4350800c5977aced6069360b35fa170`.
- P0 SHA-256 `f874cacae2a2d524f07b75add0e792b3e2c4d2496804db0ee8068072a67c28e1`; 010C-R2 SHA-256 `79a291802c5dcc880795e4e46c22189aa75b5f503e03ff1880d9878cc2dfdb8b`. Ambos coinciden con los archivos disponibles.
- Tx `8420024e760f67390bab1b7ba3177d22a4f684280e4ac6b7f3b4bb92fbc3e1c9`, bloque 20212, slot 40659 según indexador; referencia #0; cambio #1.
- Los 10 controles del ejecutable son verdaderos. Los hashes antes/después de PROJECT y A/B/C son iguales a la línea base. 21 UTxOs, custodia 137 ADA, disponible 32 ADA. No se modifica el estado financiero.

## Auditoría independiente del CBOR

Se decodificaron ambos CBOR con un lector independiente. Los cuerpos coinciden; el Blake2b-256 de los bytes originales del cuerpo coincide con el tx hash. El SHA-256 del firmado es `ccf0d0464e8155190ab8587b9c945dc8ad3a24cbac86495203358d2f598b9bcd`. Se verificó Ed25519 con la clave pública del único testigo sobre el hash del cuerpo; Blake2b-224 de la clave coincide con `991b9d41bfe861be4078d2030cb77cddd66278fe2bfe0c971acd412a`, credencial de pago de D. Cuerpo con campos 0,1,2; conjunto de testigos con campo 0. Un input, dos outputs, sin mint, redeemers, scripts testigo, referencias de entrada ni colateral.

El script de salida (tag 24, par [3, bytes]) es idéntico al observado en el indexador y en el UTxO vivo de la evidencia. Sus 11220 bytes coinciden exactamente con el testigo de 010C-R2. El hash Blake2b-224 de prefijo 03 + bytes es `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`. La envoltura CBOR de bytes (11223 B) tiene SHA-256 `ebd96932a65238a639bbd8b2f59dc02cfe4b9343e252809c38176dc4a4f5d166`. El par script_ref mide 11225 B. No se recompila ni modifica el contrato.

## Economía y tamaño

| Concepto | Lovelace |
|---|---:|
| Entrada D | 100000000 |
| Depósito referencia | 49383980 |
| Cambio D | 49953627 |
| Comisión | 662393 |

Conservación exacta. 11417 B sin firmar y 11523 B firmado; 155381 + 44 * 11523 = 662393. CPU y memoria declaradas cero, coherente con ausencia de redeemers. Salida #0 serializada: 11298 B; más 160 B de sobrecarga contabilizada = 11458 B; por 4310 lovelace/B = 49383980. Coincide con P0 y con la publicación observada. Capital técnico auxiliar separado, no comisión; recuperabilidad operativa no ensayada. Comisiones experimentales acumuladas del protocolo 10.808413 ADA, más publicación auxiliar 0.662393 = 11.470806 ADA (sin faucet ni transferencia basal). Capital técnico financiero 105 ADA, auxiliar 49.383980 ADA.

## Rendimiento, fan-out y límites

26 lecturas de alto nivel registradas (19 fetchAddressUTxOs, 2 tx, 1 tx/utxos, 1 génesis, 1 parámetros REST, 1 bloque, 1 fetchProtocolParameters); no equivalen a tráfico HTTP ni SQL total. Construcción 34.009 ms, firma 12.063 ms, envío 21.955 ms, envío a observación 1034.563 ms; duración total 2558 ms. Una muestra, no p95/p99 ni finalidad. El depósito bajo clave D introduce una dependencia de disponibilidad: excluir #0 de selección de fondos; no consumirlo mientras esté en uso. Lecturas concurrentes no consumen #0, pero retiro concurrente puede invalidar candidatos. Falta probar retirada/recuperación y medidas SQL, concurrencia, costo recurrente y uso de referencia. Persiste diferencia de versiones declaradas de parámetros 11.0 y bloque 12.0. No se realizó verificación directa del nodo desde este entorno; la observación procede de la evidencia del devnet local.
