# GF-PREPROD-P9-B-06-B — Registro de EQUIPMENT-009

Fecha: 2026-12-11. Preprod (magic 1), epoch 330. Resultado: auditoría offline satisfactoria.

## Evidencia y trazabilidad

- Archivo: `preprod-saturation-need-06-submit-2026-12-11T19-58-59-216Z.json`.
- SHA-256: `eeeabc7f18830e82a9f2af7a973052e14bb7a2d91c8fdf42012cc508cd3ac98c`.
- Candidato SHA-256: `cfd6c5cc02da894ef80c5e8a4d316f5c5b059711b7f9bd55eb3dbb886e639ee7`.
- Antecedente 05-B SHA-256: `96ae278dcbea0c1b63d8dc77824c94a8e34871c85be5c0ecc0ebc16187c962ef`.
- Tx: `79c054317fa0655afcdd6862fde64aadff2f807faadf43a0b3513943f71c5568`.
- CBOR firmado SHA-256: `394a5eaa4a6ecfa80eb21054924197e3f4b8d6319ed77b3655f778d0f80c88f8`.
- CBOR sin firma SHA-256: `1eb28f545f5b6baf02f0b16d7fc0bbe30ecbf6b3a221dadd8440450f95095874`.
- Bloque 5517749, hash `e6bfd5f0764a4547b81f704b19ee4e3481c53c2679c309a7006e1390159ee9cf`, slot 141335966, índice 0.

## Verificación independiente

Ejecutado `/tmp/audit_p9need06b.py`, que incluye auditoría de 06-A: nueve serializaciones, cinco hashes antecedentes, tres identidades, dos evaluaciones concordantes, datums, redeemers, presupuesto y comisión. Verificados cuerpo firmado idéntico byte a byte al candidato, firma Ed25519 y hash de clave A, entradas ordinarias, referencias, colateral, salidas indexadas, conciliación de nueve conjuntos y 30 NFT distintos. Controles declarados 8/8. Ejecutados también auditCandidate, verifySigned, verifyIndexed, reconcile y defineNeed (paso 07) en JavaScript, con sustituto local de Noble Blake2b basado en Python. Recorrido independiente de la lista enlazada completa y agregación de datums de compromisos y necesidades correctos.

Consume 03-B#1 (nodo 006) y 05-B#3 (197588775 lovelaces). Salidas #0 nodo 006 actualizado, #1 nodo 009, #2 NEED 009 (5000000 cada una), #3 cambio 187107798. Conservación: 202588775 = 15000000 + 187107798 + 480977. Colateral condicional 721466; retorno 9278534 no vigente; colateral original 10000000 preservado. PROJECT G y script P3 preservados.

Registro efectivo: REG → 003 → 002 → 005 → 004 → 001 → 007 → 008 → 006 → 009. Nueva necesidad aprobada 10 ADA, pagada 0. No se modificaron compromisos ni necesidades anteriores.

## Conciliación financiera (lovelaces)

| Concepto | Saldo |
|---|---:|
| A externo (incluye reference script) | 9191945086 |
| B–G externos | 407443958 |
| Principal disponible | 216000000 |
| Depósitos técnicos contractuales | 150000000 |
| Pagos históricos | 24000000 |
| Comisiones acumuladas | 10610956 |
| Total | 10000000000 |

Capital comprometido 240 ADA = 24 pagado + 0 reembolsado + 216 disponible. Nueve necesidades, siete pendientes, demanda pendiente 66 ADA. Custodia 366 ADA, 30 estados activos. Fondeo de infraestructura 187.107798 ADA.

## Rendimiento

| Paso | Intervalo | Mem | CPU | Bytes firmados | Fee lovelaces | Firma ms | Envío ms | Aceptación a indexación s | Aceptación a fin s | Total s | Lecturas REST | Polls |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | interior | 1031566 | 426015463 | 1556 | 482458 | 21.598 | 982.008 | 107.535 | 110.037 | 117.535 | 51 | 20 |
| 2 | interior | 1032890 | 426407967 | 1556 | 482562 | 22.541 | 407.335 | 23.479 | 34.841 | 41.449 | 47 | 6 |
| 3 | tail | 1033328 | 426875898 | 1521 | 481081 | 22.778 | 956.062 | 22.904 | 34.486 | 41.610 | 47 | 6 |
| 4 | interior | 1032890 | 426407967 | 1556 | 482562 | 85.145 | 426.618 | 40.244 | 42.975 | 49.867 | 39 | 8 |
| 5 | interior | 1032890 | 426407967 | 1556 | 482562 | 26.405 | 443.218 | 28.843 | 39.560 | 46.336 | 48 | 7 |
| 6 | tail | 1032004 | 426483394 | 1521 | 480977 | 21.675 | 468.957 | 29.401 | 40.946 | 47.863 | 48 | 7 |

06-B: 36 lecturas de direcciones, 10 de transacciones, 1 genesis y 1 epoch. La segunda inserción final consume 1324 unidades de memoria y 392504 pasos menos que 03-B. No se atribuye causalmente la diferencia al tamaño global. Comisión de la serie P9-B hasta 06-B: 2892202 lovelaces. El fondeo compartido serializa esta campaña. Fan-out interno, volumen de datos, contención real, p95/p99 y complejidad off-chain pendientes; SQL no aplica.

## Paso siguiente

07-A, EQUIPMENT-010, inserción interior. Clave `ca3449b59137009f7679e55a8ac870e35533c0e59e0d4a0fde7abb3dcd5fa0ad`. Predecesor 007: 05-B#0. Sucesor 008: 05-B#1, no consumido. Fondeo 06-B#3. Registro previsto: REG → 003 → 002 → 005 → 004 → 001 → 007 → 010 → 008 → 006 → 009. Evaluar sin firma ni envío.

## Límites

No se repitieron las 46 pruebas históricas, no se consultó nuevamente el ledger ni se recalculó el script-data hash. Evidencia de indexación procede del JSON suministrado; no equivale a prueba de finalización irreversible. Tamaño firmado 1521 B, indexado 1520 B: discrepancia recurrente de un byte no explicada. No se modificó código ni se ejecutó transacción desde la auditoría. La serie no demuestra complejidad global O(1).
