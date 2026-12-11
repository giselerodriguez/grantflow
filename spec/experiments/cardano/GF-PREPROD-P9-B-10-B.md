# GF-PREPROD-P9-B-10-B — Cierre de registros adicionales

**Resultado:** PASS de auditoría independiente de evidencia archivada, no prueba de finalidad de cadena. Red preprod, magic 1. Experimento 10-B: EQUIPMENT-028, 10 ADA aprobados y 0 pagados.

## Evidencias
- JSON: `preprod-saturation-need-10-submit-2026-12-11T20-42-59-289Z.json`
- SHA-256: `ec9007b6b8988612f7ee1b647a17897dbe1c5cade09ce4ba7e2ace596c61ed75`
- Candidato: `0b955a3ae8e720712e1b1a68839f6a37bedcbb27f5fc6928b64360f83feb4fb2`
- Transacción: `a83499336a3aaef1aeb99a6ded96dcb80bfb4cab2585d704ae3bb2e780115f42`
- CBOR firmado SHA-256: `a25cc2e0cb069aaf85289c0775f8130eccea971e88bea0f81b69e2a383fdb05b`
- Bloque `39a7d17de851c6f2410871e261f34bc289d2edc5098744072f2aceafe7d3a361`, altura 5517872, slot 141338595, índice 14.

## Controles
Python: decodificación CBOR, comparación exacta del cuerpo y redeemers, Blake2b-256 y Ed25519, firmante requerido, entradas y salidas indexadas, colateral y referencias, nueve conjuntos antes/después, cuatro bloques coincidentes, 58 referencias únicas, 38 NFTs únicos, hashes de datums, recorrido de 14 nodos de registro (13 obligaciones + centinela) en orden estricto, correspondencia NFT/obligación, siete invariantes de compromisos y 13 necesidades. JavaScript: `auditCandidate`, `verifyIndexed`, `reconcile` satisfactorios. Se recalcularon 10 hashes de candidatos y los 10 enlaces con antecedentes, utilizando 08-B reobservada; los snapshots encadenan exactamente. 46 pruebas previas + 7 del planificador nuevo ejecutadas: 53/53 en total.

## Estado final en ADA de prueba
| Concepto | ADA |
|---|---:|
| Capital comprometido | 240 |
| Desembolsado | 24 |
| Reembolsado | 0 |
| Disponible | 216 |
| Demanda pendiente (11 necesidades) | 106 |
| Depósitos técnicos | 190 |
| Custodia contractual | 406 |
| Fondos externos A | 9150,020787 |
| Fondos externos B–G | 407,443958 |
| Comisiones acumuladas | 12,535255 |
| Fondeo operativo A (incluido en fondos externos) | 145,183499 |

Conservación global: 9150,020787 + 407,443958 + 406 + 24 + 12,535255 = 10000 ADA. P9-B: 100 ADA nuevos depósitos y 4,816501 ADA en comisiones. Registro completo: 7 compromisos + 13 necesidades + 14 nodos/centinela + 2 recibos + PROJECT + ORDERS.

## Rendimiento de 10-B
Memoria 1013125; CPU 397771728; 1496 bytes firmados, 1495 indexados; fee 476717 lovelaces; firma 27,384 ms; envío 914,524 ms; aceptación a indexación 17,399 s; aceptación a conciliación 28,205 s; extremo a extremo 34,827 s; 46 lecturas instrumentadas (36 direcciones, 8 tx, 1 genesis, 1 epoch); 5 polls; 1 intento de observación.

## Límites y hallazgos
No se consultó independientemente el ledger, no se reevaluó Plutus ni se recalculó script-data hash. Las pruebas JS usaron el sustituto local Blake2b basado en Python; su duración no es comparable a ejecución nativa. Diferencia recurrente de un byte entre tamaño firmado/indexado sin atribución concluyente. H-08-B-01 sigue pendiente de corrección y política de confirmaciones. No se midieron concurrencia, p95/p99 fiables, bytes REST ni fan-out interno SDK. SQL no aplica al adaptador. Evidencia de estabilidad del costo local on-chain no demuestra O(1) de extremo a extremo. No se alteraron contratos ni ejecutables históricos.
