# GF-PREPROD-P2-A — Evaluación y auditoría de apertura

**Estado:** candidato auditado; sin firma ni envío. Red preprod, magic 1.

## Evidencia

- Archivo: `preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json`.
- SHA-256: `57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca`.
- P1 conciliado SHA-256: `4191dd336abafbb30b3dde3a05c7cfde905ff3172561b5c365154491e3aac50a`.
- Blueprint SHA-256: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`.
- CBOR sin firmar SHA-256: `21fb0e7ef624b80df5c3de92a93f92fd40d7664962bf4c89e2a3179c0144a2d7`.
- Hash del cuerpo: `9324ecc69b330f034442fe2c942b949f5dcf834dae93dcbea4a603532143ad79`.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Dirección: `addr_test1wzvw5edlh94j9jkhdxt4we7tufpxmy76ys6hwv3v80krf0q2l3ez5`.
- Acuerdo: `ad1a89b26cba884639f45072c978b86a38cef36c94fe880b3974b9f6e2466142`.
- Script parametrizado: 11223 bytes (envoltura CBOR), 11220 bytes de script interno; SHA-256 de la envoltura `273817f568258d9cb74e040e7bd499ef2f375f25cce36ef36779b5be2593eacd`.

## Auditoría independiente

Decodificación Python del CBOR: cuerpo Blake2b-256, script hash Blake2b-224 con prefijo Plutus V3, tres NFT unitarios bajo una única policy, semilla P1 #0, colateral P1 #2, un firmante requerido, un redeemer mint de apertura, tres datums iniciales, cambio y conservación. Los nueve registros de serialización reproducen sus SHA-256 y tamaños; las dos respuestas del evaluador coinciden con el presupuesto final. Los snapshots de billetera antes/después son idénticos al P1 conciliado; ambos snapshots del contrato están vacíos. No se ha probado aún la firma ni la aceptación del ledger.

| Magnitud | Resultado |
|---|---:|
| Entrada | 100000000 lovelace |
| Depósitos PROJECT, REGISTRY, ORDERS | 5000000 cada uno |
| Cambio | 84266333 |
| Comisión calculada | 733667 |
| Colateral total declarado | 1100501 |
| Retorno de colateral en caso de fallo de fase 2 | 8899499 |
| CBOR sin firma | 12023 B |
| Tamaño firmado previsto | 12129 B |
| Memoria | 547506 |
| CPU | 180556989 |

Comisión base 689057; ejecución 44610 (redondeo hacia arriba de 44609,2551069). Iguales recursos y comisión que GF-CARDANO-003 en Yaci; esto no demuestra igualdad de costos para todas las topologías. Preprod admite 17500000 unidades de memoria frente a 16500000 en Yaci.

## Instrumentación y límites

Parametrización 117,899 ms; construcción 1814,055 ms; evaluaciones 319,964 y 14,339 ms. Siete lecturas REST instrumentadas (1 genesis, 1 epochs, 1 blocks, 4 addresses), más dos llamadas de evaluación del constructor; no se atribuye a estas cifras el fan-out interno del SDK. Sin observaciones suficientes de p95/p99, costo SQL o concurrencia. No se ejecutó un nodo independiente. El depósito de 5 ADA es una decisión experimental y no un mínimo demostrado. La firma efectiva y la observación consistente quedan para P2-B.
