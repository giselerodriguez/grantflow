# GF-PREPROD-P9-B-08-A — Evaluación de EQUIPMENT-011

Fecha 2026-12-11. Preprod, magic 1, epoch 330. Reference only. Sin firma ni envío.

## Evidencia

- Archivo: `preprod-saturation-need-08-evaluation-2026-12-11T20-13-15-802Z.json`
- SHA-256: `5caa5338b83f9eadf448b8da4c28e12dd2308bc6711da52cf95b403208a16809`
- Tx: `d26a243e32f4bdd190bd11bdeaf5f936c1bf494a4c8763b3146e043816722a88`
- CBOR sin firma SHA-256: `012bc11959dd03c489099378caf977716c77f83a91e13e7679510599b85f96ee`
- Antecedente 07-B: `b2a1e492f3d6a7978366847dd59298f62332ddcb7584dbd1ff1d8a18efb3695f`
- Modelo de costos SHA-256: `2e919e35162c0d1f135101815dfe6f04a72bce0f102485005de3dd1e09324ccb`

## Auditoría

PASS Python independiente (`audit_p9need08.py`) y `auditCandidate` JavaScript del registrador existente (Node 22.16.0, sustituto local Noble Blake2b basado en Python). 9/9 serializaciones, 3/3 identidades reconstruidas, 5/5 hashes de antecedentes, igualdad exacta before=07-B.after=after, 9 conjuntos, 32 estados contractuales, 52 UTxOs únicos. Hash de cuerpo, firmante requerido A, entradas, referencias, colateral, mint, datums, redeemers, presupuestos, tarifa y conservación verificados. Dos evaluaciones registradas coinciden con CBOR final. Hash de cost_models recalculado; parámetros completos idénticos a 02-A. No se modificó código del repositorio.

- Obligación `47b9a5dfd2c2c68a374c9997abb924a99ae9e70f9b91ed4a57540cc811f47dec`
- Nodo `164e62743b671b2476a822bfcffd5e70cb78749b56782c881724e5fabc39944f`
- NEED `669633e0ecc62988222139869a2f65fbdba7f012ac01b00b4ad2bd06ebcfe56e`
- Aprobado 10000000 lovelaces; pagado cero. Evidencia sintética.

Registro previsto: REG → 003 → 011 → 002 → 005 → 004 → 001 → 007 → 010 → 008 → 006 → 009. Consume P8-B#1 (5000000 lovelaces) y 07-B#3 (176625340). Referencias PROJECT G y P3#0. Colateral P1#2. Salidas #0 predecesor 003, #1 nodo 011, #2 NEED 011 (5000000 cada una), #3 cambio 166142778. Conservación: 181625340 = 15000000 + 166142778 + 482562. Colateral condicional 723843; retorno 9276157.

46/46 pruebas unitarias ejecutadas localmente, sin fallos ni omisiones (10059.208 ms, sustituto Blake2b local; no comparable con latencia nativa).

## Rendimiento

| Caso | Estados previos | Memoria | CPU | Build ms | Eval inicial ms | Eval final ms | Total s | Lecturas |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 01-A | 18 | 1031566 | 426015463 | 1981.042 | 416.612 | 61.666 | 8.227 | 20 |
| 02-A | 20 | 1032890 | 426407967 | 1953.56 | 474.355 | 27.429 | 8.158 | 20 |
| 03-A | 22 | 1033328 | 426875898 | 2198.639 | 370.305 | 52.691 | 8.424 | 20 |
| 04-A | 24 | 1032890 | 426407967 | 2488.463 | 545.748 | 38.626 | 8.6 | 20 |
| 05-A | 26 | 1032890 | 426407967 | 2335.828 | 493.453 | 23.628 | 8.296 | 20 |
| 06-A | 28 | 1032004 | 426483394 | 1799.202 | 425.048 | 23.538 | 7.921 | 20 |
| 07-A | 30 | 1031566 | 426015463 | 1972.728 | 482.226 | 39.264 | 8.455 | 20 |
| 08-A | 32 | 1032890 | 426407967 | 2335.964 | 357.363 | 33.101 | 8.153 | 20 |

08-A: SPEND:0 172952/76701768; MINT:0 859938/349706199. 1450 bytes sin firma, 1556 estimados firmados. Tarifa base 223845, ejecución 90342, referencia 168375 lovelaces. Exactamente iguales a 02-A, 04-A y 05-A según presupuestos registrados. Parámetros completos iguales a 02-A. Crecimiento de estados previos 20→32 (+60%), necesidades previas 4→10 (+150%). Evidencia favorable a validación local, no prueba de O(1) global. Fan-out instrumentado constante, no implica volumen constante. Concurrencia limitada por predecesor y fondeo compartido. SQL no aplica.

## Siguiente etapa

Registrar exactamente el candidato auditado. Previsión 34 estados activos, 11 necesidades (9 pendientes, demanda 86 ADA), capital comprometido 240 ADA, disponible 216 ADA, desembolsos históricos 24 ADA, depósitos técnicos 170 ADA, custodia 386 ADA, fondeo restante 166.142778 ADA.

## Limitaciones

Auditoría offline de evidencias, no nueva consulta al ledger, no reevaluación Plutus independiente ni recálculo de script-data hash. Pendientes concurrencia, p95/p99, volumen de datos recuperados y fan-out interno SDK. Se utilizó el sustituto local Noble Blake2b basado en Python para JavaScript; no se cambió código del proyecto. No se firmó ni envió nada desde esta auditoría.
