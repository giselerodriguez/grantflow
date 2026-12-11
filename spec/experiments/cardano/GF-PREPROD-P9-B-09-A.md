# GF-PREPROD-P9-B-09-A — Evaluación de EQUIPMENT-012

Fecha 2026-12-11. Preprod, magic 1, epoch 330. Reference only. Sin firma ni envío.

## Evidencia

- Archivo: `preprod-saturation-need-09-evaluation-2026-12-11T20-28-59-422Z.json`
- SHA-256: `0fcc2ac8a4cfdafff52f8345e823ea59326feb4c33cca08a44cc603de993c957`
- Tx: `da034199e53d07d986a96922eff465060ad03908f22c971eb7c5218c9d9ec272`
- CBOR sin firma SHA-256: `1c617b6dcbe570e9638bdcffdf0de8c2cca97bfc93f9cdabacd9b1a177b8c680`
- Antecedente 08-B reobservado: `ab5b3d1a65581f528d87718a8c6a19507e41f88eb5cd1a92129f35959660e85b`
- Modelo de costos SHA-256: `2e919e35162c0d1f135101815dfe6f04a72bce0f102485005de3dd1e09324ccb`
- Blueprint SHA-256: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4` (recalculado sobre plutus.json).

## Auditoría

PASS Python independiente (`audit_p9need09.py`) y `auditCandidate` JavaScript del registrador existente (Node 22.16.0, sustituto local Noble Blake2b basado en Python). 9/9 serializaciones, 3/3 identidades reconstruidas, 5/5 hashes de antecedentes, igualdad exacta before=08-B reobservado.after=after, 9 conjuntos, 34 estados contractuales, 54 UTxOs únicos. Los cuatro UTxOs de 08-B conservan el bloque corregido `abeaffdd582a8d04bcc37e435a2dd40ffce5e027c9bc163a5a45f73e22fed16d`. Hash de cuerpo, firmante requerido A, entradas, referencias, colateral, mint, datums, redeemers, presupuestos, tarifa y conservación verificados. Dos evaluaciones registradas coinciden con CBOR final. Modelo de costos recalculado y parámetros completos iguales en los nueve casos. No se modificó código del repositorio.

- Obligación `e966afe90f96ec63f6e687c8fa33a288c3ddf82359f8a936783bb80a53ef87da`
- Nodo `afd23bcc6d71a99f88779eb1eb55cc08b4faaa1d441fa262aa40b0e1dc346b75`
- NEED `e3c4285939d047409c1b8129254022837e1a3593c240acfacd6f1dcc849ecef3`
- Aprobado 10000000 lovelaces; pagado cero. Evidencia sintética.

Registro previsto: REG → 003 → 011 → 002 → 005 → 004 → 001 → 007 → 010 → 008 → 006 → 012 → 009. Consume 06-B#0 (5000000 lovelaces) y 08-B#3 (166142778). Referencias PROJECT G y P3#0. Colateral P1#2. Salidas #0 predecesor 006, #1 nodo 012, #2 NEED 012 (5000000 cada una), #3 cambio 155660216. Conservación: 171142778 = 15000000 + 155660216 + 482562. Colateral condicional 723843; retorno 9276157.

46/46 pruebas unitarias ejecutadas localmente, sin fallos ni omisiones (9877.763364 ms, sustituto Blake2b local; no comparable con latencia nativa).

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
| 09-A | 34 | 1032890 | 426407967 | 2470.891 | 633.837 | 29.533 | 9.203 | 20 |

09-A: SPEND:0 172952/76701768; MINT:0 859938/349706199. 1450 bytes sin firma, 1556 estimados firmados. Tarifa base 223845, ejecución 90342, referencia 168375 lovelaces. Exactamente iguales a 02-A, 04-A, 05-A y 08-A. Crecimiento de estados previos 20→34 (+70%), necesidades previas 4→11 (+175%). Evidencia favorable a validación local, no prueba de O(1) global. Fan-out instrumentado constante, no implica volumen constante. Latencia total 9.203 s, máxima de esta serie, sin evidencia suficiente para atribuirla al crecimiento del estado. Concurrencia limitada por predecesor y fondeo compartido. SQL no aplica.

## Siguiente etapa

Registrar exactamente el candidato auditado. Previsión 36 estados activos, 12 necesidades (10 pendientes, demanda 96 ADA), capital comprometido 240 ADA, disponible 216 ADA, desembolsos históricos 24 ADA, depósitos técnicos 180 ADA, custodia 396 ADA, fondeo restante 155.660216 ADA. Comisión acumulada prevista 12.058538 ADA. Verificar consistencia del bloque de los cuatro UTxOs nuevos contra indexedTransaction y preservar evidencia original en caso de nueva inconsistencia.

## Limitaciones

Auditoría offline de evidencias, no nueva consulta al ledger, no reevaluación Plutus independiente ni recálculo de script-data hash. Pendientes concurrencia, p95/p99, volumen de datos recuperados y fan-out interno SDK. Se utilizó el sustituto local Noble Blake2b basado en Python para JavaScript; no se cambió código del proyecto. No se firmó ni envió nada desde esta auditoría. H-08-B-01 sigue pendiente de corrección en el conciliador.
