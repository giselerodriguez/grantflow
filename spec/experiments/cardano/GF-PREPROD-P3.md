# GF-PREPROD-P3 — Publicación del reference script

Fecha: 2026-12-11. Estado: observado y conciliado según evidencia Blockfrost.

- Evidencia: `preprod-reference-publication-2026-12-11T14-45-25-768Z.json`.
- SHA-256: `0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040`.
- Transacción: `5f9c5830b84a17bfe8ceae04f2df0265917ad05197c2620e6d31714735e85a50`, bloque 5516904, slot 141317135.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Referencia: salida #0, 49.383.980 lovelaces; cambio #1, 29.953.627 lovelaces.

## Auditoría independiente offline

Verificados hashes históricos P2-A/P2-B, hashes de ambos CBOR, igualdad del cuerpo, firma Ed25519 y hash de autoridad, una sola entrada de infraestructura (#1 de P1), dos salidas, ausencia de redeemers y otros testigos, identidad Blake2b-224 del script y coincidencia exacta con el testigo de P2-B. El script ocupa 11.220 bytes sin envoltorio, 11.223 como CBOR aplicado y 11.225 como estructura de referencia. La comisión coincide con 155381 + 44 × 11523 = 662393 lovelaces. Conservación: 80.000.000 = 49.383.980 + 29.953.627 + 662.393. Los snapshots contractuales coinciden exactamente con P2-B y entre sí; la billetera conserva los otros tres UTxOs y añade las dos salidas previstas. Controles informados: 9/9. No se consultó la red de forma independiente.

## Métricas

| Métrica | Valor |
|---|---:|
| CBOR sin firma / firmado | 11417 / 11523 B |
| Tamaño indexado | 11522 B |
| Construcción | 280,967 ms |
| Firma | 14,381 ms |
| Envío | 289,571 ms |
| Envío aceptado a primera observación | 11,635 s |
| Envío aceptado a conciliación | 19,138 s |
| Tiempo total | 23,472 s |
| Lecturas de alto nivel | 17 (1 genesis, 1 epochs, 8 addresses, 1 fetchProtocolParameters, 6 txs) |

El tamaño firmado, comisión y depósito coinciden con GF-CARDANO-011A. Persiste una diferencia de un byte frente a Blockfrost; causa no comprobada. No hay muestra homogénea para p95/p99 ni medición SQL o concurrencia. El UTxO de referencia pertenece al opener, puede ser consumido por él; excluirlo explícitamente de inputs normales y colateral.

## Balance consolidado (lovelaces)

Original 10.000.000.000 = 9.924.045.923 externos no reservados + 10.000.000 colateral + 49.383.980 referencia + 15.000.000 depósitos contractuales + 1.570.097 fees. Capital aportado/desembolsado/reembolsado/disponible contractual: cero. No equivale a fondos de mainnet.
