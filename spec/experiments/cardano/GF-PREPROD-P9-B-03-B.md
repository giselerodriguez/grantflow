# GF-PREPROD-P9-B-03-B — Registro efectivo de EQUIPMENT-006

Fecha: 2026-12-11 UTC. Resultado: auditoría independiente offline satisfactoria. Cardano preprod (magic 1), reference_only.

## Evidencias

- Registro `preprod-saturation-need-03-submit-2026-12-11T19-27-53-419Z.json`, SHA-256 `d96a90be515bff73e0377bf8104d87d88696e84669038434ad4a487d45b857a7`.
- Candidato `preprod-saturation-need-03-evaluation-2026-12-11T19-23-34-776Z.json`, SHA-256 `9e6c516b04b0f703ae856c76831f7e694299f196792a2cbe5dafdead7f85ceb9`.
- Predecesor `preprod-saturation-need-02-submit-2026-12-11T19-17-46-505Z.json`, SHA-256 `f1ac39abfb924791430c33834da26484ff7d9caa0097ecb487e82cd76ede3cb4`.
- Policy `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`. Tx `6b1644e6dabb02d95c99c1d51cea6d829eaaec0f2b1d60c2b2a683b5d6e75595`.
- Bloque 5517670, hash `ca71c7021ace9dcce95d4b7ae0c4a74d6d2d6153979477f6090bdb6eb26e61a8`, slot 141334092, índice 1.
- CBOR unsigned SHA-256 `cc5fa2aefc487a4c50f359a53d02423c234ec40cfa88c51ff16dc11c0af61ed3`; signed SHA-256 `113ab9da0af464c690bd52d8a5cf0532d76caaf67caaf83cc74b992fb450b986`.

## Controles

8/8 controles del registro verdaderos. Auditoría Python ejecutada: nueve serializaciones, tres identidades Blake2b-256, cinco hashes de antecedentes del candidato, hash del candidato, continuidad exacta del snapshot, cuerpo firmado idéntico byte a byte, redeemers idénticos, firma Ed25519 de A y derivación del key hash, cinco entradas indexadas con banderas y contenido, salidas normales y datums, retorno colateral condicional, conciliación exacta de nueve conjuntos sin duplicados y conservación de valor. También se ejecutaron auditCandidate, verifySigned, verifyIndexed, reconcile y defineNeed para el paso 04 mediante los módulos JS existentes.

## Transición

Centinela→003→002→005→004→001 pasa a centinela→003→002→005→004→001→006. Consume P5-B#1 (predecesor 001, 5 ADA) y 02-B#3 (229034980 lovelaces). Referencias PROJECT G-B#0 y script P3#0; colateral A P1#2 de 10 ADA preservado.

| Salida | Rol | Lovelaces |
|---|---|---:|
| 0 | REGISTRY_PREDECESSOR | 5000000 |
| 1 | REGISTRY_NODE | 5000000 |
| 2 | NEED | 5000000 |
| 3 | change | 218553899 |
| 4 | Retorno colateral condicional, no efectivo | 9278378 |

Obligación `deb53cc72f30528a4f190d840173441f156e894abcfee48cc0207df146ba206c`; nodo `4101ba6f9c5c673f8a624572b113d07c612a3608b1f03d3a8844f39ac69dbe83`; necesidad `c8ce3fba52c9788acd42dde34a3b42a22ceef52d5c8aa560ec775f4fa0a693ab`. Aprobado 10 ADA, pagado cero. Conservación: 234034980 = 233553899 + 481081 lovelaces.

## Recursos

- Unsigned 1415 B; signed 1521 B; indexado 1520 B (discrepancia de un byte no explicada).
- Fee 481081 = 222305 base + 90401 ejecución + 168375 referencia. Colateral total 721622 lovelaces.
- SPEND:1 memoria 176752, CPU 79004440; MINT:0 memoria 856576, CPU 347871458. Total 1033328 memoria, 426875898 CPU.
- Firma 22,778 ms; envío 956,062 ms; HTTP 200. Aceptación 19:28:00.555Z, primera observación 19:28:23.459Z, conciliación 19:28:35.041Z. Aceptación→observación 22,904 s; aceptación→conciliación 34,486 s; total 41,610 s. 6 polls; 47 lecturas REST (36 direcciones, 9 txs, 2 configuración).

## Conciliación

7 financiadores; 6 necesidades (2 pagadas), demanda pendiente 36 ADA. Capital 240 = 24 pagado + 0 reintegrado + 216 disponible. Custodia 336 = 216 + 120 depósitos. 24 estados activos. Fondos externos A 9223,391187 ADA; B 84,573993; C–G 64,573993 cada uno; pagos 24; comisiones acumuladas 9,164855 (saldo residual, coincide con acumulado previo + fee actual). Total 10000 ADA. Diferencia contable cero.

## Siguiente paso

P9-B-04-A: EQUIPMENT-007, 10 ADA, inserción interior, predecesor 001 (03-B#0), sucesor 006. Clave `b25e5faaa07807231633bc74d5528aac4d4072a86809d6f903c223bc2a575dfa`. Fondeo 03-B#3 de 218553899 lovelaces. Definición comprobada sobre snapshot real. No se firma ni envía en esta etapa.

## Alcance y pendientes

Auditoría sobre archivos locales, sin nueva consulta al ledger ni repetición de Plutus o cálculo independiente del script-data hash. JS con sustituto local de Blake2b basado en Python. No se repitieron las 46 pruebas ni se modificó código del proyecto. SQL no aplica todavía. Pendientes concurrencia, latencia p95/p99 y fan-out interno del SDK. Los conteos REST no representan necesariamente el volumen de datos transferidos. P9-B-04..10 y P9-C pendientes. El archivo P7-C-B adjuntado por error no se utilizó en sustitución del registro 03-B.
