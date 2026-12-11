# GF-PREPROD-P9-B-02-A — Evaluación de la quinta necesidad

Fecha: 2026-12-11. Preprod, magic 1, epoch 330. Candidato auditado offline, sin firma ni envío.

## Evidencia

- Archivo: `preprod-saturation-need-02-evaluation-2026-12-11T19-13-42-737Z.json`.
- SHA-256: `4a6a146654d1eeecc824d894ac75057ccf6a089a08c6b87c6023df9038bffec2`.
- Tx: `581aa58bb3e5e03865f3f567a7047fd92f73dc28cb84dcecc536e5acb8d9222f`.
- CBOR sin firma SHA-256: `a561688317c4907d1af495b1e29acf1a953486103554a6b45297468178c6bcd3`.
- Antecedente 01-B: `648f0d8d7440bf7894c43f8d34ec3f3d6cc7870d9fb00d76501d3a98bff47c9c`.

## Auditoría independiente

Python: 9 serializaciones, 3 identidades reconstruidas, 5 hashes de antecedentes, continuidad exacta con 01-B y snapshots iguales (9 conjuntos, 20 estados contractuales), hash del cuerpo, entradas, referencias, colateral, firmante A, mint, 3 datums, 2 redeemers, presupuestos y conservación de valor. Las dos evaluaciones registradas coinciden con el CBOR final. También pasó `auditCandidate` del registrador existente en Node 22.16.0 con sustituto local de Noble Blake2b basado en Python. No se modificó código del repositorio.

EQUIPMENT-005: aprobado 10000000 lovelaces, pagado cero, evidencia sintética. Obligación `6c9d2afce24618a0c42b671d535588e8ae53d1d85a57decafd7a5ff3f82c0ded`; nodo `4a38fb0d6ff7d712b9205528723bee7d9802f61cf9a421869c3cc801653b4bf2`; NEED `f2e64dba862fdbfb632681f97d2ebc33bedd9e6781086c82ff2ebe61505404fc`.

Registro previsto: centinela → 003 → 002 → 005 → 004 → 001. Consume 01-B#0 (predecesor 002, 5000000) y 01-B#3 (239517542). Referencias PROJECT G y script P3; colateral A P1#2. Salidas #0 002, #1 nodo 005, #2 NEED 005 (5000000 cada una), #3 cambio 229034980. Comisión 482562. Conservación: 244517542 = 15000000 + 229034980 + 482562. Colateral condicional 723843; retorno 9276157.

## Rendimiento

| Indicador | 01-A | 02-A |
|---|---:|---:|
| Memoria | 1031566 | 1032890 |
| CPU | 426015463 | 426407967 |
| Bytes sin firma | 1450 | 1450 |
| Bytes firmados previstos | 1556 | 1556 |
| Comisión (lovelaces) | 482458 | 482562 |
| Lecturas REST instrumentadas | 20 | 20 |
| Construcción (ms) | 1981.042 | 1953.560 |
| Evaluación inicial (ms) | 416.612 | 474.355 |
| Evaluación final (ms) | 61.666 | 27.429 |
| Tiempo total (s) | 8.227 | 8.158 |

SPEND:0 172952/76701768; MINT:0 859938/349706199. Comisión base 223845, ejecución 90342, referencia 168375. Variación memoria +0.12835%, CPU +0.09213%, fee +104 lovelaces. No atribuir causalidad al tamaño del registro: cambia el contenido/contexto. Fan-out interno, p95/p99 y concurrencia pendientes; mismo predecesor y fondeo compartido pueden generar contención. SQL no aplica al adaptador actual.

## Siguiente etapa

Registrar exactamente el candidato auditado. Previsión: 22 estados activos, 5 necesidades (3 pendientes, demanda 26 ADA), 216 ADA de capital disponible, 110 ADA de depósitos técnicos, custodia 326 ADA, pagos históricos 24 ADA. Fondeo restante 229.034980 ADA. No se consultó de nuevo el ledger ni se repitió la evaluación Plutus, ni se recalculó script-data hash; no se repitieron las 46 pruebas históricas. No se firmó ni envió nada desde la auditoría.
