# GF-PREPROD-P9-A2-G-A — Auditoría independiente

**Resultado:** satisfactorio para el candidato sin firma ni envío. Red preprod, época 330. 11 de diciembre de 2026 (UTC).

## Evidencia

- Archivo: `preprod-saturation-commitment-g-evaluation-2026-12-11T18-46-05-241Z.json`.
- SHA-256: `b280976fa24800ee16ad662d39c516baea303d4e8c5f7d845566b0d7b1f9bc50`.
- Predecesor F-B SHA-256: `2e1b89e4772fa51a217cb37aff4e3ef7184d89e0a4d31c279ebab0676bc7d364`.
- Hash transaccional recalculado: `48a712ded87499d0b844ea2f5de48870b0bac4d59736d20ad683817f857d085e`.
- SHA-256 CBOR sin firma: `45695b9382170af901b63fab40cae994319ccb61da1ef5c38444e6a67aeab980`.
- Identidad compromiso: `e3a3f8c5f49f2f45a3feeda07d6b4bc3cdcea582b97296d1046a3a860d710c62`.

## Controles ejecutados en Python

- Nueve serializaciones: longitud, SHA-256 y decodificación CBOR.
- Cinco hashes de antecedentes: fondeo, seguridad, F-B, apertura y publicación de referencia.
- Igualdad de snapshots antes/después y con el estado posterior F-B: nueve conjuntos y diecisiete estados contractuales.
- Reconstrucción independiente del vector de identidad Blake2b-256 y del hash SHA-256 del acuerdo G.
- Entradas consumibles: raíz F-B#0 y fondeo P9-A1-B#8; referencia P3#0, colateral P9-A1-B#9. Fondeo y colateral contrastados con evidencia de fondeo.
- Autoridades requeridas A y G; mint único del NFT del compromiso; witness set sin firmas ni script inline.
- Datum raíz 6→7; compromiso 40 ADA, desembolsado 0, reembolsado 0, disponible 40, depósito 5. Redeemers de spend y mint cotejados.
- Salidas: PROJECT 5 ADA, COMMITMENT 45 ADA, cambio G 54,573993 ADA; retorno condicional de colateral 9,360989 ADA. Colateral total 0,639011 ADA.
- Conservación: 105.000.000 = 5.000.000 + 45.000.000 + 54.573.993 + 426.007 lovelaces.
- Dos evaluaciones registradas con idénticos presupuestos, segunda sobre el CBOR final; coincidencia con redeemers y totales del constructor.

## Rendimiento

| Métrica | Resultado |
|---|---:|
| Memoria | 571.016 |
| CPU | 216.687.377 |
| SPEND:0 memoria / CPU | 145.849 / 60.039.749 |
| MINT:0 memoria / CPU | 425.167 / 156.647.628 |
| Construcción | 2.220,782 ms |
| Evaluaciones | 381,478 / 17,601 ms |
| Duración por timestamps | 8,106 s |
| Lecturas REST instrumentadas | 20 |
| CBOR sin firma / firmado previsto | 1.013 / 1.220 B |
| Comisión prevista | 426.007 lovelaces |

Comisión: 209.061 base + 48.571 ejecución + 168.375 referencia (11.225 bytes a 15 lovelaces/byte, según dimensión histórica de referencia).

## Próximo estado previsto

Siete compromisos, capital comprometido 240 ADA, disponible 216 ADA, desembolsos 24 ADA, depósitos técnicos 90 ADA, custodia 306 ADA, 18 estados activos. No constituye un registro efectivo hasta firma, envío e inclusión conciliada.

## Alcance

Auditoría offline, sin nueva consulta al ledger, sin repetir evaluaciones ni recalcular el script-data hash. No se modificó código ni se repitió la suite de 43 pruebas de regresión. No se demuestra O(1) por igualdad de seis observaciones. Contención de PROJECT, p95/p99, tráfico interno SDK y refactorización integral siguen pendientes. SQL no aplica a esta implementación.
