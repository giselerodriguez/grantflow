# GF-PREPROD-P9-B-04-A — Evaluación de la séptima necesidad

Fecha: 2026-12-11. Preprod, magic 1, epoch 330. Candidato auditado offline, sin firma ni envío.

## Evidencia

- Archivo: `preprod-saturation-need-04-evaluation-2026-12-11T19-33-06-644Z.json`.
- SHA-256: `df72ba77b9d5dd02c0e87803ffe931f18b870b5eadec4a71710bfa03dce59c7c`.
- Tx: `d8f00f8b0b61f214252e4fa0b5cadded4c5d5910a87d423ee0e51ce8305e4cc9`.
- CBOR sin firma SHA-256: `b35dfcaf2a6425b515fe4c038a83eca640f43f6860b18dcb9dc06fbaf5763c06`.
- Antecedente 03-B: `d96a90be515bff73e0377bf8104d87d88696e84669038434ad4a487d45b857a7`.
- Modelo de costos SHA-256: `2e919e35162c0d1f135101815dfe6f04a72bce0f102485005de3dd1e09324ccb`.

## Auditoría independiente

Python: 9 serializaciones, 3 identidades reconstruidas, 5 hashes de antecedentes, continuidad exacta con 03-B, snapshots idénticos (9 conjuntos, 24 estados contractuales), hash del cuerpo, entradas, referencias, colateral, firmante requerido A, mint, 3 datums, 2 redeemers, presupuestos y conservación de valor. Las dos evaluaciones registradas coinciden con los presupuestos del CBOR final. Pasó también auditCandidate del registrador existente en Node 22.16.0 con sustituto local de Noble Blake2b basado en Python. Hash de cost_models recalculado con JSON indentado y salto de línea final. Parámetros completos idénticos a 02-A y 03-A. No se modificó código del repositorio.

EQUIPMENT-007: aprobado 10000000 lovelaces, pagado cero, evidencia sintética. Obligación `b25e5faaa07807231633bc74d5528aac4d4072a86809d6f903c223bc2a575dfa`; nodo `69608f9354b8b912878b9a24e766bc8aab680166b12f2cb15fbf518a0462e25b`; NEED `9f6d1c10b672f28c7a6a08778a53ec9b8c68da5ea9f2b9e3d7762662fbf62002`.

Registro previsto: centinela → 003 → 002 → 005 → 004 → 001 → 007 → 006. Consume 03-B#0 (predecesor 001, 5000000) y 03-B#3 (218553899). Referencias PROJECT G y script P3; colateral A P1#2. Salidas #0 001, #1 nodo 007, #2 NEED 007 (5000000 cada una), #3 cambio 208071337. Comisión 482562. Conservación: 223553899 = 15000000 + 208071337 + 482562. Colateral condicional 723843; retorno 9276157.

## Rendimiento

| Indicador | 01-A | 02-A | 03-A | 04-A |
|---|---:|---:|---:|---:|
| Memoria | 1031566 | 1032890 | 1033328 | 1032890 |
| CPU | 426015463 | 426407967 | 426875898 | 426407967 |
| Bytes sin firma | 1450 | 1450 | 1415 | 1450 |
| Bytes firmados previstos | 1556 | 1556 | 1521 | 1556 |
| Comisión (lovelaces) | 482458 | 482562 | 481081 | 482562 |
| Lecturas REST instrumentadas | 20 | 20 | 20 | 20 |
| Construcción (ms) | 1981.042 | 1953.560 | 2198.639 | 2488.463 |
| Evaluación inicial (ms) | 416.612 | 474.355 | 370.305 | 545.748 |
| Evaluación final (ms) | 61.666 | 27.429 | 52.691 | 38.626 |
| Tiempo total (s) | 8.227 | 8.158 | 8.424 | 8.600 |

SPEND:0 172952/76701768; MINT:0 859938/349706199. Comisión base 223845, ejecución 90342, referencia 168375. Identidad exacta de presupuestos, bytes y comisión con 02-A, pese a crecimiento de 20 a 24 estados y de 4 a 6 necesidades previas. Evidencia favorable a validación local, no demostración de O(1) global. El volumen de datos recuperados y el trabajo off-chain pueden crecer aunque el contador de lecturas no cambie. La cadena de fondeo compartida y el mismo predecesor lógico de 03-A introducen contención. Fan-out interno, p95/p99, concurrencia y escalabilidad off-chain pendientes. SQL no aplica.

## Siguiente etapa

Registrar exactamente el candidato auditado. Previsión: 26 estados activos, 7 necesidades (5 pendientes, demanda 46 ADA), capital comprometido 240 ADA, disponible 216 ADA, depósitos técnicos 130 ADA, custodia 346 ADA, pagos históricos 24 ADA, fondeo restante 208.071337 ADA. No se consultó nuevamente el ledger, no se repitió la ejecución Plutus ni se recalculó script-data hash; no se repitieron las 46 pruebas históricas. No se firmó ni envió nada desde la auditoría.
