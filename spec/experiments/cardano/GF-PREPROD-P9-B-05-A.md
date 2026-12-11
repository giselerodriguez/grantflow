# GF-PREPROD-P9-B-05-A — Evaluación de EQUIPMENT-008

Fecha: 2026-12-11. Preprod magic 1, epoch 330. Auditoría offline satisfactoria; sin firma ni envío.

## Evidencia
- Archivo: `preprod-saturation-need-05-evaluation-2026-12-11T19-43-30-622Z.json`
- SHA-256: `5ecc799a2fd937ff41b034a6a0610271efe49f663519250a47f2145cf2704d6f`
- Tx: `2266fe4acca5a9bf668d1c7f43713567e19c90195c437d39c0dfd623ebdc1dee`
- CBOR sin firma SHA-256: `38d273ca49fb4df4c883276c164d7360806d14e767cc56f30505707f860aa375`
- Antecedente 04-B SHA-256: `e1fc944eb5f2bd656d394bc12640a582d5a6f7108d6c449856ca212656cd785b`
- Modelo de costos SHA-256: `2e919e35162c0d1f135101815dfe6f04a72bce0f102485005de3dd1e09324ccb`

## Controles
Python: 9/9 serializaciones decodificadas con longitud y SHA-256 correctos, 3/3 identidades reconstruidas, 5/5 hashes de antecedentes, cuerpo Blake2b-256, ausencia de witness de firma, continuidad exacta con 04-B, snapshots iguales (9 conjuntos, 26 estados, sin UTxOs duplicados), entradas, referencias, firmante A, mint, datums, redeemers, presupuestos y conservación del valor. Dos evaluaciones registradas concordantes con CBOR final. Auditor JavaScript auditCandidate ejecutado satisfactoriamente en Node 22.16.0 con sustituto local de Noble Blake2b basado en Python. Parámetros completos iguales a 02-A y 04-A; hash cost_models recalculado mediante JSON indentado y salto final. No se modificó código de GrantFlow.

Obligación `dd109b2d5be2f8773a55722a9038b779d0ad5e76744218d70501474960f916b3`; nodo `52cf027415a51544ff60f652f160ed05a410a9f65596e91ee076811e9060dde9`; NEED `bacf0f1b26fc2c775d418f40ff1895b191e3bb1e7cabb228bb2bce0788eb9b6b`. Aprobado 10 ADA, pagado cero, evidencia sintética. Inserción interior: REG → 003 → 002 → 005 → 004 → 001 → 007 → 008 → 006. Consume 04-B#1 (007, 5 ADA) y 04-B#3 (208.071337 ADA); referencia PROJECT G y script P3; colateral A P1#2. Salidas #0 predecesor 007, #1 nodo 008, #2 NEED 008 (5 ADA cada una), #3 cambio 197.588775 ADA. Conservación en lovelaces: 213071337 = 15000000 + 197588775 + 482562. Colateral condicional 723843, retorno 9276157.

## Serie de evaluación
| Indicador | 01-A | 02-A | 03-A | 04-A | 05-A |
|---|---:|---:|---:|---:|---:|---:|
| Estados previos | 18 | 20 | 22 | 24 | 26 |
| Memoria | 1031566 | 1032890 | 1033328 | 1032890 | 1032890 |
| CPU | 426015463 | 426407967 | 426875898 | 426407967 | 426407967 |
| Bytes sin firma | 1450 | 1450 | 1415 | 1450 | 1450 |
| Bytes firmados previstos | 1556 | 1556 | 1521 | 1556 | 1556 |
| Comisión lovelaces | 482458 | 482562 | 481081 | 482562 | 482562 |
| Lecturas instrumentadas | 20 | 20 | 20 | 20 | 20 |
| Construcción ms | 1981.042 | 1953.560 | 2198.639 | 2488.463 | 2335.828 |
| Evaluación inicial ms | 416.612 | 474.355 | 370.305 | 545.748 | 493.453 |
| Evaluación final ms | 61.666 | 27.429 | 52.691 | 38.626 | 23.628 |
| Total s | 8.227 | 8.158 | 8.424 | 8.600 | 8.296 |

SPEND:0 172952/76701768; MINT:0 859938/349706199. Fee base 223845, ejecución 90342, referencia 168375. Tres casos 02/04/05 idénticos en presupuestos y tamaño pese al crecimiento de 20 a 26 estados previos. Evidencia favorable a validación local, no prueba de complejidad global O(1). Las lecturas instrumentadas no capturan volumen recuperado ni tráfico interno SDK. Fondeo encadenado y dependencia del nodo recién creado serializan estos casos. Pendientes concurrencia, p95/p99 y escalabilidad off-chain; SQL no aplica.

## Siguiente etapa
Registrar únicamente candidato auditado 05-A. Previsto: 28 estados, 8 necesidades (6 pendientes, demanda 56 ADA), 7 financiadores, 240 ADA comprometidos, 216 disponibles, 24 pagados, 140 depósitos técnicos, 356 custodia, fondeo operativo 197.588775 ADA. No se volvió a consultar ledger ni ejecutar Plutus, no se recalculó script-data hash ni se repitieron 46 pruebas históricas. No se firmó ni envió nada desde esta auditoría.
