# GF-PREPROD-P9-B-08-B — Cierre de reobservación

**Dictamen:** aprobada para continuidad experimental en preprod. H-08-B-01 resuelto en la evidencia; mejora del conciliador pendiente. No implica finalidad irreversible ni diagnóstico de la causa del cambio de metadatos.

## Trazabilidad

- Evidencia original preservada por la operadora en `.json.original`: SHA-256 `fc8276f8b8187c3d7717d374010bca58cf649cba254f476f1855a70a073020d6`.
- Evidencia reobservada: `preprod-saturation-need-08-submit-2026-12-11T20-17-59-511Z.json` (copia recibida con sufijo `(1)`), SHA-256 `ab5b3d1a65581f528d87718a8c6a19507e41f88eb5cd1a92129f35959660e85b`.
- Tx `d26a243e32f4bdd190bd11bdeaf5f936c1bf494a4c8763b3146e043816722a88`.
- SHA-256 CBOR firmado `616de0183f73d517abf03d90a5e8fb55a08a6b5bb5b4dd110269b62221553f31`.
- Candidato y antecedente preservados (SHA-256 5caa5338b83f9eadf448b8da4c28e12dd2308bc6711da52cf95b403208a16809 y b2a1e492f3d6a7978366847dd59298f62332ddcb7584dbd1ff1d8a18efb3695f).

## Resultado independiente

Python: auditoría completa del candidato y transacción firmada, Ed25519, cuerpo byte a byte, redeemers, fee, UTxOs indexados y nueve conjuntos, conservación. JavaScript: auditCandidate, verifySigned, verifyIndexed, reconcile, defineNeed (sustituto local Blake2b basado en Python). Todos satisfactorios. Comparación de ambos JSON: solo cambian reads, observationAttempts, finishedAt, indexedTransaction.block. Los snapshots before/after y signedCbor e indexedUtxos son idénticos. El bloque de los cuatro nuevos UTxOs coincide ahora con indexedTransaction.block: `abeaffdd582a8d04bcc37e435a2dd40ffce5e027c9bc163a5a45f73e22fed16d`. El hash anterior informado por indexedTransaction era `d0a8fcb05a4fa7aedcfa5bf0a9d2d5b0873b76d2fdd3d37f90483196e57661ad`. Altura 5517802, slot 141337118 e índice 6 no cambian. No se puede concluir rollback ni error de indexador como causa. No se observa nueva firma/envío en la evidencia; se conserva el POST original.

## Medición

| Indicador | Observación inicial | Reobservación | Acumulado |
|---|---:|---:|---:|
| Lecturas instrumentadas | 39 | 12 | 51 |
| Direcciones | 27 | 9 | 36 |
| Transacciones | 10 | 2 | 12 |
| Genesis | 1 | 1 | 2 |
| Epoch | 1 | 0 | 1 |
| Ciclos | 8 | 1 | 9 |
| Duración intento (s) | 42.532631 | 3.019689 | 45.552320 |

Reobservación 20:23:07.343–20:23:10.363 UTC; aceptación original 20:18:05.696 UTC. Tiempo hasta cierre registrado 304.669 s desde aceptación, incluye pausa manual, no atribuible a la red. Memoria 1032890, CPU 426407967, fee 482562 lovelaces, firmado 1556 bytes e indexado 1555. No sumar comisión por reobservación.

## Finanzas

34 estados activos; 54 UTxOs en nueve conjuntos; 7 financiadores y 11 necesidades (9 pendientes); 110 ADA aprobados, 24 pagados, 86 pendientes. Custodia 386 ADA = 216 principal + 170 depósitos. Capital histórico 240 = 24 + 0 + 216. Fondeo 166.142778 ADA. A externo 9170.980066, B–G 407.443958, destinatario 24, comisiones acumuladas 11.575976. Total 10000 ADA de prueba exactos. Colateral original vivo, retorno condicional no vivo.

## Continuidad

09-A EQUIPMENT-012, 10 ADA, intervalo interior entre EQUIPMENT-006 y EQUIPMENT-009, predecesor 06-B#0, fondeo 08-B#3. Identidad `e966afe90f96ec63f6e687c8fa33a288c3ddf82359f8a936783bb80a53ef87da`. Utilizar nuevo SHA y nombre original en WSL, solo evaluación.

## Pendientes y límites

H-08-B-01: añadir control explícito de coherencia de inclusión separado de igualdad de contenido; preservar historial de observaciones, reobservación acotada, sin reenvío automático, política de profundidad y regresión con ambos JSON. No se cambia código en este paso para preservar comparabilidad, decisión experimental. No se repitieron 46 tests ni Plutus ni script-data hash; no consulta independiente a ledger, no profundidad de confirmación medida. Latencia p95/p99, volumen recuperado, concurrencia y fan-out SDK pendientes; SQL no aplica. No confundir latencia del incidente con latencia ordinaria.
