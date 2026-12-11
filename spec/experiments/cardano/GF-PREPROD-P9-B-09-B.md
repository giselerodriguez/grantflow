# GF-PREPROD-P9-B-09-B — Registro de EQUIPMENT-012

Fecha 2026-12-11. Preprod, magic 1, epoch 330. Reference only. Resultado: aprobado en auditoría offline.

## Evidencia

- Archivo: `preprod-saturation-need-09-submit-2026-12-11T20-34-07-362Z.json`
- SHA-256: `c7aa5ba096173bdc4ab3faa502d4d41260145777f343ede4d93e9535691f8004`
- Candidato 09-A: `0fcc2ac8a4cfdafff52f8345e823ea59326feb4c33cca08a44cc603de993c957`
- Antecedente 08-B reobservado: `ab5b3d1a65581f528d87718a8c6a19507e41f88eb5cd1a92129f35959660e85b`
- Tx: `da034199e53d07d986a96922eff465060ad03908f22c971eb7c5218c9d9ec272`
- CBOR firmado SHA-256: `4c7f851a45f476504ad2c81448bad88a1565a97cfda5f2734001fa54bd24a3f6`
- Bloque: `8472c45d2e201292d87ce4c630144dbd4f68b4d1f0cc0d9933c062dd1c9d93b2`, altura 5517853, slot 141338078, índice 3.

## Auditoría

PASS Python (`audit_p9need09b.py`, reutiliza `audit_p9need09.py`) y JavaScript (`auditCandidate`, `verifyIndexed`, `reconcile`, `defineNeed`). 8/8 controles reportados, firma Ed25519 verificada independientemente contra hash de cuerpo y credencial A; igualdad exacta del cuerpo firmado y candidato, redeemers intactos. 9 serializaciones y cinco hashes de antecedentes verificados en la auditoría del candidato. 9 conjuntos conciliados, 54→56 UTxOs únicos, 34→36 estados contractuales. Hashes de datums verificados en ambos snapshots. Entradas indexadas: dos normales, dos referencias y un colateral; valores y contenido contrastados con el snapshot previo. Cuatro salidas normales vivas, retorno condicional #4 de 9276157 lovelaces no vivo; colateral original 10000000 intacto. Los cuatro UTxOs nuevos tienen el mismo hash de bloque que indexedTransaction (4/4). Sin recurrencia observada de H-08-B-01, cuya corrección sigue pendiente. No se modificó código del repositorio ni se reenvió la transacción.

## Conciliación

171142778 = 15000000 + 155660216 + 482562 lovelaces. Consume 06-B#0 y 08-B#3; preserva los demás UTxOs. Nuevo intervalo 006→012→009. Aprobado 10 ADA, pagado 0.

| Indicador | Antes | Después |
|---|---:|---:|
| Financiadores | 7 | 7 |
| Necesidades | 11 | 12 |
| Pendientes | 9 | 10 |
| Demanda pendiente ADA | 86 | 96 |
| Capital comprometido ADA | 240 | 240 |
| Capital disponible ADA | 216 | 216 |
| Desembolsos ADA | 24 | 24 |
| Depósitos técnicos ADA | 170 | 180 |
| Custodia ADA | 386 | 396 |
| Estados | 34 | 36 |
| Fondeo operativo ADA | 166.142778 | 155.660216 |
| Comisiones acumuladas ADA | 11.575976 | 12.058538 |

Conciliación global en lovelaces: 9160497504 (A, incluye referencia) + 407443958 (B–G) + 216000000 (principal disponible) + 180000000 (depósitos) + 24000000 (pagos) + 12058538 (comisiones acumuladas por diferencia respecto al fondeo inicial) = 10000000000. C=D+R+S=240=24+0+216 ADA.

## Rendimiento

Memoria 1032890, CPU 426407967. SPEND:0 172952/76701768; MINT:0 859938/349706199. Fee 482562 (223845 base + 90342 ejecución + 168375 referencia). 1556 bytes firmados, 1555 indexados (diferencia histórica de un byte sin causa confirmada). Firma 29.658 ms, envío 385.433 ms, aceptación→primera indexación 34.727 s, aceptación→fin 37.731 s, total 44.313 s. Un intento de observación, siete polls, 38 lecturas instrumentadas (27 direcciones, 9 tx, 1 genesis, 1 epoch). Fan-out no equivale a volumen de datos constante. No hay medición p95/p99 ni concurrencia; contención por predecesor y fondeo compartido. SQL no aplica. Arquitectura modular sin cambios.

## Siguiente fase

10-A usa EQUIPMENT-028, no 013, según plan fijado para cubrir centinela. Clave recalculada `182ccfe9525a1266b2c658db8f6818164925e28341053c7db3b5ecdb08868f6a`, menor que la primera existente 003. Predecesor REGISTRY P8-B#0, sucesor EQUIPMENT-003. Fondeo 09-B#3 (155660216). Evaluación sin firma ni envío. Tras 10-B se esperan 38 estados, 13 necesidades (11 pendientes), 106 ADA de demanda pendiente, 406 ADA de custodia = 216 principal + 190 depósitos.

## Limitaciones

Auditoría de evidencias locales, no nueva consulta al ledger, reevaluación independiente de Plutus ni recálculo del script-data hash. Se usó sustituto local Noble Blake2b basado en Python en JS. No se repitieron las 46 pruebas unitarias de 09-A. La consistencia de inclusión no prueba finalidad irreversible. Pendientes H-08-B-01, profundidad de confirmación, concurrencia, volumen de respuestas, fan-out interno SDK y p95/p99.
