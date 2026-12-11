# GF-PREPROD-P9-A2-E-B — Registro efectivo del compromiso E

Fecha: 2026-12-11. Red preprod, magic 1. Resultado: observado y conciliado según evidencia aportada.

## Trazabilidad

- Evidencia: `preprod-saturation-commitment-e-submit-2026-12-11T18-32-44-667Z.json`.
- SHA-256: `8f4b544e38a32d957837bdd19f47300a8b08defdf2708169d91f9e14ce61954c`.
- Candidato E-A: `0a14bbadb1fdebde2c45ee2974f6e852894a9753e6911ed1f527437e42b823b4`.
- Predecesor D-B: `cb4442b9e6c43268f2148d98ba605538e0da2ec2af3a22cc91b843cc5f873d8e`.
- Tx: `3c7a624aee2c1f9b31f66cc61be98472d8915804d99f6f4f4e5fcebfd3ed115d`.
- Compromiso: `de7d901e660903a62e3cab23d02d9371102e83f136946512e937b075a984c67f`.
- Bloque 5517529, hash `b630098327714ec2545e810a30f13530d6d69ef8ad2a48aa4bfc378340a49ebc`, slot 141330799, índice 4.
- SHA-256 CBOR sin firma: `66a4a031b5370666a8566de4ea09a8f1b28fc31058d41f94463b5861fa70523b`.
- SHA-256 CBOR firmado: `4c1b6a9155184796dcd17cb615f99e3d9141631b6edaf90d1cad603f61d7f74f`.

## Auditoría

14/14 controles informados verdaderos; 43/43 pruebas de regresión históricas (no repetidas en E). Auditoría Python ejecutada: nueve serializaciones E-A, continuidad D-B, identidad y acuerdo del compromiso, cuerpo firmado idéntico byte a byte al candidato, redeemers preservados, dos firmas Ed25519 válidas sobre el hash del cuerpo y autoridades exactas A/E, nueve conjuntos conciliados, 16 estados activos. Se consumieron raíz D#0 y fondeo E#4 de P9-A1-B; referencia y colateral E#5 preservados. Salidas #0 PROJECT 5 ADA (contador 5), #1 COMMITMENT E 45 ADA (40 principal + 5 depósito), #2 cambio 54.573993 ADA. Retorno condicional #3 9.360989 ADA no activo. Comisión 0.426007 ADA. Conservación: 105 ADA consumibles = 104.573993 ADA de salidas normales + comisión.

## Conservación global (lovelace)

| Concepto | Lovelace |
|---|---:|
| A externo (incluye reference script) | 9254837288 |
| B externo | 84573993 |
| C externo | 64573993 |
| D externo | 64573993 |
| E externo | 64573993 |
| F–G externos | 220000000 |
| Disponible bajo custodia | 136000000 |
| Depósitos técnicos contractuales | 80000000 |
| Pagos históricos | 24000000 |
| Comisiones acumuladas | 6866740 |
| Total | 10000000000 |

Principal histórico 160 ADA, desembolsado 24, reembolsado 0, disponible 136. Custodia 216 ADA.

## Rendimiento

| Indicador | Valor |
|---|---:|
| Firma A / E | 32.275 / 13.534 ms |
| Unión de testigos | 15.682 ms |
| Envío | 942.223 ms |
| Aceptación a primera observación | 40.403 s |
| Aceptación a conciliación | 43.176 s |
| Duración total | 50.361 s |
| Lecturas REST instrumentadas | 39 |
| Polls | 8 |
| CBOR firmado | 1220 B |
| Tamaño indexador | 1219 B |
| Memoria / CPU | 571016 / 216687377 |

Presupuestos idénticos a B, C y D. No demuestra O(1) universal. Fan-out instrumentado: 1 genesis, 1 epochs, 27 addresses, 10 txs; no necesariamente cubre tráfico interno SDK. SQL no aplica. Raíz compartida serializa registros. p95/p99 y concurrencia pendientes. Auditoría offline, no nueva consulta al ledger, no recálculo de script-data hash ni reevaluación Plutus. Sin cambios de código. Diferencia de un byte entre CBOR firmado e indexador sin causa confirmada. La comisión acumulada se concilia contra el total inicial y el saldo anterior auditado; el reference script se cuenta en A externo.

## Próxima etapa

F: evaluador parametrizado, predecesor E-B fijado por SHA-256, contador 5→6, 40 ADA + 5 depósito. Identidad prevista: `1ec051decc16095227f7b3bb9f7486b6ee1694148f48450e0927a5d85d29b60e`. Evaluar sin firma ni envío, auditar antes de registrar.
