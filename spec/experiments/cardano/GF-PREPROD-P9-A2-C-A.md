# GF-PREPROD-P9-A2-C-A — Evaluación del compromiso C

**Resultado:** auditoría offline satisfactoria; candidato no firmado ni enviado. Preprod, epoch 330, reference only.

- Evidencia: `runs/preprod-saturation-commitment-c-evaluation-2026-12-11T17-59-46-208Z.json`.
- SHA-256: `360302c85ca29a640a7d3fd5676f397619e658cd2c9c737966605bba53df1578`.
- Cuerpo Blake2b-256: `057be52617f93fa744ef6e54a9f1f68f92b0f47a317f771915eeadc22aa337da`.
- CBOR sin firma SHA-256: `f73ef1f6613612abe171d7385a44fe5fc3ba91b85f832e34d84f1412994bc7c8`.
- Compromiso: `9618a81f2ee1465ccc3f76d1b89aa25242b812fdbb7c07a13a87c54e83ffc8e0`.
- 10/10 tests reportados por la usuaria, 9/9 serializaciones verificadas en Python, 2/2 evaluaciones coincidentes. Se recalcularon identidad del compromiso y acuerdo C, y se verificaron los hashes de cuatro evidencias antecedentes.

## Transición prevista

Consume PROJECT anterior (`ddf3298c…#0`, 5 ADA) y C operativo (`e55f2c83…#0`, 100 ADA). Colateral C `e55f2c83…#1`, 10 ADA; referencia `5f9c5830…#0`. Firmantes requeridos A y C. Salidas: PROJECT #0 5 ADA contador 3; COMMITMENT #1 45 ADA (40 capital, 5 depósito); cambio C #2 54,573993 ADA. Comisión 0,426007 ADA. Retorno condicional de colateral 9,360989 ADA, no constituye salida normal. Los nueve conjuntos antes/después coinciden con el fondeo P9-A1-B; 13 estados activos hasta el envío efectivo.

## Métricas

| Redeemer | Memoria | CPU |
|---|---:|---:|
| SPEND:0 | 145849 | 60039749 |
| MINT:0 | 425167 | 156647628 |
| Total | 571016 | 216687377 |

CBOR 1013 B, firmado previsto 1220 B. Comisión base 209061, ejecución 48571, referencia 168375 lovelaces. Build 2075,471 ms, evaluaciones 330,595 / 15,996 ms, total 8,172 s. Lecturas REST instrumentadas: 20 (18 direcciones, 1 genesis, 1 parámetros); no incluyen necesariamente llamadas internas SDK. Costo idéntico al compromiso B para el rango ensayado; no demuestra complejidad constante universal.

## Alcance

Auditoría independiente del archivo, no consulta al ledger ni nueva evaluación. Sin firma, envío ni modificación Aiken. Contención de PROJECT serializa los registros; p95/p99 y concurrencia efectiva pendientes. SQL no aplica. Transporte REST aún duplicado.
