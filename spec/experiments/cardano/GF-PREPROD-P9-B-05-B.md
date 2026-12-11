# GF-PREPROD-P9-B-05-B — Registro de EQUIPMENT-008

Fecha: 2026-12-11. Preprod (magic 1), epoch 330. Resultado: auditoría offline satisfactoria.

## Evidencia y trazabilidad

- Archivo: `preprod-saturation-need-05-submit-2026-12-11T19-47-35-609Z.json`.
- SHA-256: `96ae278dcbea0c1b63d8dc77824c94a8e34871c85be5c0ecc0ebc16187c962ef`.
- Candidato SHA-256: `5ecc799a2fd937ff41b034a6a0610271efe49f663519250a47f2145cf2704d6f`.
- Antecedente 04-B SHA-256: `e1fc944eb5f2bd656d394bc12640a582d5a6f7108d6c449856ca212656cd785b`.
- Tx: `2266fe4acca5a9bf668d1c7f43713567e19c90195c437d39c0dfd623ebdc1dee`.
- CBOR firmado SHA-256: `c4683410a95d6d66201a921ce8f889f1cc13a3ae6753b80ab97f6fa9d591798b`.
- CBOR sin firma SHA-256: `38d273ca49fb4df4c883276c164d7360806d14e767cc56f30505707f860aa375`.
- Bloque: 5517716, hash `757f9cc9536d5e14aa8b915dc3bb9e47dd82d44f12e3081a5fc7c46cc263e73e`, slot 141335276, índice 3.

## Verificación independiente

Ejecutado `/tmp/audit_p9need05b.py` (incluye auditoría de 05-A). Verificados hashes de antecedentes, cuerpo firmado idéntico al candidato, hash Blake2b-256 del cuerpo, firma Ed25519 y hash de clave autorizada A, redeemers, presupuestos, entradas ordinarias, referencias, colateral, salidas, datums y sus hashes, conciliación de nueve conjuntos completos y 28 NFT de estado distintos. Los ocho controles declarados coinciden con la comprobación independiente. Ejecutados también auditCandidate, verifyIndexed, reconcile y defineNeed (paso 06) del módulo JavaScript existente, con sustituto local de Noble Blake2b basado en Python. No se modificó código de GrantFlow.

Consume 04-B#1 (nodo 007) y 04-B#3 (208071337 lovelaces). Salidas #0 nodo 007, #1 nodo 008, #2 NEED 008 (5000000 cada una), #3 cambio 197588775. Conservación: 213071337 = 15000000 + 197588775 + 482562. Colateral condicional 723843; retorno 9276157 no vigente; colateral original 10000000 preservado. PROJECT G y script P3 preservados.

Registro: REG → 003 → 002 → 005 → 004 → 001 → 007 → 008 → 006. Nueva necesidad aprobada 10 ADA, pagada 0, sin alterar necesidades históricas ni compromisos.

## Conciliación financiera (lovelaces)

| Concepto | Saldo |
|---|---:|
| A externo (incluye reference script) | 9202426063 |
| B–G externos | 407443958 |
| Principal disponible | 216000000 |
| Depósitos técnicos contractuales | 140000000 |
| Pagos históricos | 24000000 |
| Comisiones acumuladas | 10129979 |
| Total | 10000000000 |

Capital comprometido 240 ADA = 24 pagado + 0 reembolsado + 216 disponible. Ocho necesidades, seis pendientes, demanda pendiente 56 ADA. Custodia 356 ADA, 28 estados activos. Fondeo de infraestructura 197.588775 ADA.

## Rendimiento

| Paso | Intervalo | Mem | CPU | Bytes firmados | Fee lovelaces | Firma ms | Envío ms | Aceptación a indexación s | Aceptación a fin s | Total s | Lecturas REST | Polls |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | interior | 1031566 | 426015463 | 1556 | 482458 | 21.598 | 982.008 | 107.535 | 110.037 | 117.535 | 51 | 20 |
| 2 | interior | 1032890 | 426407967 | 1556 | 482562 | 22.541 | 407.335 | 23.479 | 34.841 | 41.449 | 47 | 6 |
| 3 | tail | 1033328 | 426875898 | 1521 | 481081 | 22.778 | 956.062 | 22.904 | 34.486 | 41.61 | 47 | 6 |
| 4 | interior | 1032890 | 426407967 | 1556 | 482562 | 85.145 | 426.618 | 40.244 | 42.975 | 49.867 | 39 | 8 |
| 5 | interior | 1032890 | 426407967 | 1556 | 482562 | 26.405 | 443.218 | 28.843 | 39.56 | 46.336 | 48 | 7 |

05-B: 36 lecturas de direcciones, 10 de transacciones, 1 genesis y 1 epoch. Se mantiene igualdad de presupuestos, tamaño y comisión de 02-B, 04-B y 05-B. El fan-out instrumentado no mide volumen transferido ni llamadas internas del SDK. El uso de un UTxO de fondeo compartido serializa esta campaña; no se ha medido contención real ni p95/p99. SQL no aplica. La muestra no demuestra complejidad global O(1).

## Paso siguiente

06-A, EQUIPMENT-009, inserción al final. Clave `faf393afa8979e0bef21eb8babb011f474ec78c987aa94afaab0db73288166ef`. Predecesor 006: 03-B#1. Fondeo 05-B#3. Registro previsto: REG → 003 → 002 → 005 → 004 → 001 → 007 → 008 → 006 → 009. Evaluar sin firma ni envío.

## Límites

No se repitieron las 46 pruebas históricas, no se consultó nuevamente el ledger ni se recalculó el script-data hash. La evidencia de indexación procede del JSON suministrado. Tamaño firmado 1556 B, indexado 1555 B: diferencia de un byte aún no explicada. No se ejecutó ninguna transacción desde la auditoría.
