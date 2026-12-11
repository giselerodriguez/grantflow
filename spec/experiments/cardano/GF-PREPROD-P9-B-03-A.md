# GF-PREPROD-P9-B-03-A — Evaluación de la sexta necesidad

Fecha: 2026-12-11. Preprod, magic 1, epoch 330. Candidato auditado offline, sin firma ni envío.

## Evidencia

- Archivo: `preprod-saturation-need-03-evaluation-2026-12-11T19-23-34-776Z.json`.
- SHA-256: `9e6c516b04b0f703ae856c76831f7e694299f196792a2cbe5dafdead7f85ceb9`.
- Tx: `6b1644e6dabb02d95c99c1d51cea6d829eaaec0f2b1d60c2b2a683b5d6e75595`.
- CBOR sin firma SHA-256: `cc5fa2aefc487a4c50f359a53d02423c234ec40cfa88c51ff16dc11c0af61ed3`.
- Antecedente 02-B: `f1ac39abfb924791430c33834da26484ff7d9caa0097ecb487e82cd76ede3cb4`.

## Auditoría independiente

Python: 9 serializaciones, 3 identidades reconstruidas, 5 hashes de antecedentes, continuidad exacta con 02-B y snapshots idénticos (9 conjuntos, 22 estados contractuales), hash del cuerpo, entradas, referencias, colateral, firmante requerido A, mint, 3 datums, 2 redeemers, presupuestos y conservación de valor. Las dos evaluaciones registradas coinciden con el presupuesto del CBOR final. También pasó `auditCandidate` del registrador existente en Node 22.16.0 con sustituto local de Noble Blake2b basado en Python. Hash del modelo de costos recalculado con JSON indentado y salto de línea final; parámetros completos iguales a 02-A. No se modificó código del repositorio.

EQUIPMENT-006: aprobado 10000000 lovelaces, pagado cero, evidencia sintética. Obligación `deb53cc72f30528a4f190d840173441f156e894abcfee48cc0207df146ba206c`; nodo `4101ba6f9c5c673f8a624572b113d07c612a3608b1f03d3a8844f39ac69dbe83`; NEED `c8ce3fba52c9788acd42dde34a3b42a22ceef52d5c8aa560ec775f4fa0a693ab`.

Registro previsto: centinela → 003 → 002 → 005 → 004 → 001 → 006. Consume P5-B#1 (predecesor 001, 5000000) y 02-B#3 (229034980). Referencias PROJECT G y script P3; colateral A P1#2. Salidas #0 001, #1 nodo 006, #2 NEED 006 (5000000 cada una), #3 cambio 218553899. Comisión 481081. Conservación: 234034980 = 15000000 + 218553899 + 481081. Colateral condicional 721622; retorno 9278378.

## Rendimiento

| Indicador | 01-A | 02-A | 03-A |
|---|---:|---:|---:|
| Memoria | 1031566 | 1032890 | 1033328 |
| CPU | 426015463 | 426407967 | 426875898 |
| Bytes sin firma | 1450 | 1450 | 1415 |
| Bytes firmados previstos | 1556 | 1556 | 1521 |
| Comisión (lovelaces) | 482458 | 482562 | 481081 |
| Lecturas REST instrumentadas | 20 | 20 | 20 |
| Construcción (ms) | 1981.042 | 1953.560 | 2198.639 |
| Evaluación inicial (ms) | 416.612 | 474.355 | 370.305 |
| Evaluación final (ms) | 61.666 | 27.429 | 52.691 |
| Tiempo total (s) | 8.227 | 8.158 | 8.424 |

SPEND:1 176752/79004440; MINT:0 856576/347871458. El índice de gasto cambia de 0 a 1 por el orden canónico de entradas. Comisión base 222305, ejecución 90401, referencia 168375. Respecto de 02-A: memoria +0.0424%, CPU +0.1097%, bytes -35, comisión -1481 lovelaces (base -1540, ejecución +59). El nuevo nodo final contiene ausencia de sucesor en lugar de la clave del sucesor. Los escenarios difieren también en identidad, entradas y posición del redeemer; no se atribuye causalidad aislada a la posición ni al tamaño del registro. Fan-out interno, p95/p99 y concurrencia pendientes; aunque se cambia el predecesor, persiste la dependencia de la cadena de fondeo operativo. SQL no aplica al adaptador actual.

## Siguiente etapa

Registrar exactamente el candidato auditado. Previsión: 24 estados activos, 6 necesidades (4 pendientes, demanda 36 ADA), 216 ADA de capital disponible, 120 ADA de depósitos técnicos, custodia 336 ADA, pagos históricos 24 ADA. Fondeo restante 218.553899 ADA. No se consultó de nuevo el ledger, no se repitió la ejecución Plutus ni se recalculó script-data hash; no se repitieron las 46 pruebas históricas. No se firmó ni envió nada desde la auditoría.
