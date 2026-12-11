# GF-PREPROD-P9-A1-B — Fondeo efectivo

Fecha: 2026-12-11. Red: preprod, magic 1. Estado: observado y auditado offline.

- Evidencia: `runs/preprod-saturation-funding-submit-2026-12-11T17-52-26-859Z.json`
- SHA-256: `849d2a6281d14f88f210e0c4cf3c52363dfd30f11625c10300863a8acaad5290`
- Candidato P9-A1-A SHA-256: `1f2a5258cb32d7d256e3e0a886dfee62d693e980a855d08d4c48e541656a040e`
- Transacción: `e55f2c83e8e67b9dbdb4b189c9bd5820c19c3959fbb5474e5b09cdb63e23de66`
- Bloque 5517430, slot 141328372, índice 7, hash `c36040ed3f12a55590e468de9605e8dc544be9d7cb8c57d591e9337576ad5689`.
- CBOR sin firmar: 838 bytes, SHA-256 `54606faa265188995de9ff85f4e27bc34c0be1ab4b206f59d9db2a16113091b9`.
- CBOR firmado: 944 bytes, SHA-256 `34d0e223730f29116e6e397ed1003f0ab5a26f91b5c8a0fba0329a5e3d8eb6d3`. Indexador: 943 bytes, causa no determinada.

## Auditoría independiente

Decodificación Python, hash del cuerpo y firma Ed25519 verificados. Cuerpo byte por byte idéntico al candidato. Una entrada de reserva de 9.699.654786 ADA consumida. Doce salidas activas: pares de 100 y 10 ADA para C, D, E, F, G; 250 ADA operativos A; 8899.457869 ADA reserva. Comisión 196917 lovelaces (155381 + 44 × 944). Sin mint ni redeemers. Los 14 controles reportados y las 21 pruebas unitarias ejecutadas por la usuaria son satisfactorios. Los conjuntos de proyecto (13), B y beneficiario son exactamente iguales antes y después. Referencia y colateral A preservados. No se han probado aún las firmas de C–G.

## Conciliación (lovelaces)

| Concepto | Cantidad |
|---|---:|
| A externo (incluye reference script) | 9254837288 |
| B externo | 84573993 |
| C–G externos | 550000000 |
| Custodia contractual | 81000000 |
| Pagos históricos | 24000000 |
| Comisiones acumuladas | 5588719 |
| Total | 10000000000 |

## Rendimiento y revisión

Firma 11.391 ms; envío 257.377 ms; aceptación a primera indexación 29.547 s; aceptación a conciliación 40.497 s; duración total 47.599 s. 48 lecturas REST instrumentadas (36 direcciones, 10 transacciones, 2 configuración), 7 ciclos. Sin SQL ni evaluación Plutus. Fan-out dependiente del número de direcciones y polling; no incluye llamadas internas del SDK. Concurrencia: una entrada consumible, sin modificación contractual. Sin caracterización p95/p99 ni finalidad irreversible. Auditoría offline de evidencia aportada, no consulta independiente del ledger.
