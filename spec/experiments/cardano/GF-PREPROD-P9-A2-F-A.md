# GF-PREPROD-P9-A2-F-A — Auditoría independiente

**Resultado:** satisfactorio para el candidato sin firma ni envío. Red preprod, época 330. 11 de diciembre de 2026 (UTC).

## Evidencia

- Archivo: `preprod-saturation-commitment-f-evaluation-2026-12-11T18-38-58-619Z.json`.
- SHA-256: `4bcac50a837ffe0b310c5a115ca26d9e60eb3c25be7caaa3ed0d94f3138c2b36`.
- Predecesor E-B SHA-256: `8f4b544e38a32d957837bdd19f47300a8b08defdf2708169d91f9e14ce61954c`.
- Hash transaccional recalculado: `5a04f3614dedeaccbc8426b8536929c6b9616bf41e419b17c5892e3878519aa4`.
- SHA-256 CBOR sin firma: `d3fde193cef41fd05a555c087468ce05ef292eb5aa986421c540f235b35f2b47`.
- Identidad compromiso: `1ec051decc16095227f7b3bb9f7486b6ee1694148f48450e0927a5d85d29b60e`.

## Controles ejecutados en Python

- Nueve serializaciones: longitud, SHA-256 y decodificación CBOR.
- Cinco hashes de antecedentes: fondeo, seguridad, E-B, apertura y publicación de referencia.
- Igualdad de snapshots antes/después y con el estado posterior E-B: nueve conjuntos y dieciséis estados contractuales.
- Reconstrucción independiente del vector de identidad Blake2b-256 y del hash SHA-256 del acuerdo F.
- Entradas consumibles: raíz E-B#0 y fondeo P9-A1-B#6; referencia P3#0, colateral P9-A1-B#7. Fondeo y colateral contrastados con evidencia de fondeo.
- Autoridades requeridas A y F; mint único del NFT del compromiso; witness set sin firmas ni script inline.
- Datum raíz 5→6; compromiso 40 ADA, desembolsado 0, reembolsado 0, disponible 40, depósito 5. Redeemers de spend y mint cotejados.
- Salidas: PROJECT 5 ADA, COMMITMENT 45 ADA, cambio F 54,573993 ADA; retorno condicional de colateral 9,360989 ADA. Colateral total 0,639011 ADA.
- Conservación: 105.000.000 = 5.000.000 + 45.000.000 + 54.573.993 + 426.007 lovelaces.
- Dos evaluaciones registradas con idénticos presupuestos, segunda sobre el CBOR final; coincidencia con redeemers y totales del constructor.

## Rendimiento

| Métrica | Resultado |
|---|---:|
| Memoria | 571.016 |
| CPU | 216.687.377 |
| SPEND:0 memoria / CPU | 145.849 / 60.039.749 |
| MINT:0 memoria / CPU | 425.167 / 156.647.628 |
| Construcción | 2.178,156 ms |
| Evaluaciones | 336,543 / 16,893 ms |
| Duración por timestamps | 8,236 s |
| Lecturas REST instrumentadas | 20 |
| CBOR sin firma / firmado previsto | 1.013 / 1.220 B |
| Comisión prevista | 426.007 lovelaces |

Comisión: 209.061 base + 48.571 ejecución + 168.375 referencia (11.225 bytes a 15 lovelaces/byte, según dimensión histórica de referencia).

## Próximo estado previsto

Seis compromisos, capital comprometido 200 ADA, disponible 176 ADA, desembolsos 24 ADA, depósitos técnicos 85 ADA, custodia 261 ADA, 17 estados activos. No constituye un registro efectivo hasta firma, envío e inclusión conciliada.

## Alcance

Auditoría offline, sin nueva consulta al ledger, sin repetir evaluaciones ni recalcular el script-data hash. No se modificó código ni se repitió la suite de 43 pruebas de regresión. No se demuestra O(1) por igualdad de cinco observaciones. Contención de PROJECT, p95/p99, tráfico interno SDK y refactorización integral siguen pendientes. SQL no aplica a esta implementación.
