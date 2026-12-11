# GF-PREPROD-P9-B-07-A — Evaluación de EQUIPMENT-010

Fecha 2026-12-11. Preprod, magic 1, epoch 330. Reference only. Sin firma ni envío.

## Evidencia

- Archivo: `preprod-saturation-need-07-evaluation-2026-12-11T20-04-24-647Z.json`
- SHA-256: `55076f84cb66d3fbc33aa443f9ff10731b9c82ca92981fcb435485a51c0f2a96`
- Tx: `64dccdbd0d1ad398b515bdd7f480f6dc9453f98174263efa9dcb00914d498248`
- CBOR sin firma SHA-256: `692b2b3ba3808ecaee4986772400f98040dbd1f57ea6625cfcbb701caf63a81e`
- Antecedente 06-B: `eeeabc7f18830e82a9f2af7a973052e14bb7a2d91c8fdf42012cc508cd3ac98c`
- Modelo de costos SHA-256: `2e919e35162c0d1f135101815dfe6f04a72bce0f102485005de3dd1e09324ccb`

## Auditoría

PASS Python independiente (`audit_p9need07.py`) y `auditCandidate` JavaScript del registrador existente (Node 22.16.0, sustituto local Noble Blake2b basado en Python). 9/9 serializaciones, 3/3 identidades reconstruidas, 5/5 hashes de antecedentes, igualdad exacta before=06-B.after=after, 9 conjuntos, 30 estados contractuales, 50 UTxOs únicos. Hash de cuerpo, firmante requerido A, entradas, referencias, colateral, mint, datums, redeemers, presupuestos, tarifa y conservación verificados. Dos evaluaciones registradas coinciden con CBOR final. Hash de cost_models recalculado; parámetros completos idénticos a 01-A. No se modificó código del repositorio.

- Obligación `ca3449b59137009f7679e55a8ac870e35533c0e59e0d4a0fde7abb3dcd5fa0ad`
- Nodo `4dd33fa0dd248b1bc434a70ebb8ddc4a4a6eeaebf1956fc915c5030102dfbf1d`
- NEED `2bbe1d96223a19c128304010f9d9923d65875ef2e6f07ad5c855d9e2ac2232dc`
- Aprobado 10000000 lovelaces; pagado cero. Evidencia sintética.

Registro previsto: REG → 003 → 002 → 005 → 004 → 001 → 007 → 010 → 008 → 006 → 009. Consume 05-B#0 (5000000 lovelaces) y 06-B#3 (187107798). Referencias PROJECT G y P3#0. Colateral P1#2. Salidas #0 predecesor 007, #1 nodo 010, #2 NEED 010 (5000000 cada una), #3 cambio 176625340. Conservación: 192107798 = 15000000 + 176625340 + 482458. Colateral condicional 723687; retorno 9276313.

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

07-A: SPEND:0 172290/76505516; MINT:0 859276/349509947. 1450 bytes sin firma, 1556 estimados firmados. Tarifa base 223845, ejecución 90238, referencia 168375 lovelaces. Exactamente iguales a 01-A. Crecimiento de estados previos 18→30 (+66.67%), necesidades previas 3→9 (+200%). Evidencia favorable a validación local, no prueba de O(1) global. Fan-out instrumentado constante pero no implica volumen de datos constante. Concurrencia limitada por predecesor compartido y fondeo serial. SQL no aplica.

## Siguiente etapa

Registrar exactamente el candidato auditado. Previsión 32 estados activos, 10 necesidades (8 pendientes, demanda 76 ADA), capital comprometido 240 ADA, disponible 216 ADA, desembolsos históricos 24 ADA, depósitos técnicos 160 ADA, custodia 376 ADA, fondeo restante 176.625340 ADA.

## Limitaciones

Auditoría offline de evidencias, no nueva consulta al ledger, no reevaluación Plutus independiente, no recálculo de script-data hash, no repetición de las 46 pruebas históricas. Pendientes concurrencia, p95/p99, volumen de datos recuperados y fan-out interno SDK. No se firmó ni envió nada desde esta auditoría.
