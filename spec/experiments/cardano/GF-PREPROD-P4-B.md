# GF-PREPROD-P4-B — Primer compromiso en preprod

**Estado:** observado y conciliado, auditoría independiente satisfactoria. Red de pruebas, magic 1. Fecha: 2026-12-11.

## Evidencia

- Archivo: `preprod-commitment-submit-2026-12-11T15-00-01-799Z.json`.
- SHA-256: `35015dbd3cc7fa2664db0335a0ab8d75c09ba6537b0a41848eb205450bf0d7c8`.
- P4-A SHA-256: `ca38b8426a0327fad533ea32acfd6c1a21e5ee60e6ac8a26f8613c46c3d35d8a`.
- CBOR firmado SHA-256: `be9f38735e54fdb00bcc3d934383e7cfc9f47d7c39a59a2d7c07fbca1d0d5517`.
- Transacción: `072d1b4b37b372367b499499162ce04fdd4ddc7faeaeb759475b65ab32a4d0f6`.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Compromiso: `25f223aa53cefb9aa9270ed3fc3d36cb8165a1ea306f45910355fba63b07bac7`.
- Bloque 5516959, slot 141318009. HTTP 200, valid_contract=true.

## Auditoría

Se decodificaron los nueve CBOR históricos de P4-A y el CBOR firmado P4-B. Se verificaron los SHA-256, Blake2b-256 del cuerpo e identidad del compromiso, firma Ed25519 y hash de la clave pública, igualdad de los cuerpos y redeemers, mint de un NFT, datums y hashes de las salidas contractuales, conservación de fondos y conjuntos de UTxOs antes y después. Los 7 controles del ejecutable son verdaderos. No se hizo una consulta independiente a la red; las observaciones del proveedor provienen de la evidencia aportada.

| Estado | Referencia | Lovelaces |
|---|---|---:|
| PROJECT | P4-B #0 | 5000000 |
| COMMITMENT A | P4-B #1 | 25000000 |
| REGISTRY | P2-B #1 | 5000000 |
| ORDERS | P2-B #2 | 5000000 |
| Cambio | P4-B #2 | 58846335 |

Entradas efectivas: P2-B #0 y #3; referencia P3 #0 y colateral P1 #2 permanecen vivos. El retorno de colateral contingente P4-B #3 no integra el conjunto vivo. Capital 20 ADA, desembolsado 0, reembolsado 0, disponible 20; depósitos contractuales 20, custodia 40. Saldo externo 9958.009905 ADA (incluye referencia y colateral), comisión acumulada 1.990095 ADA. Conservación: 10000 ADA.

## Recursos

- Firmado 1089 B; Blockfrost 1085 B. Discrepancia de 4 bytes sin atribución confirmada.
- Comisión 419998 lovelaces = 203297 base + 48326 ejecución + 168375 referencia.
- SPEND:0 145849 memoria / 60039749 CPU; MINT:0 422037 / 155744575. Total 567886 / 215784324.
- Firma 16.698 ms; envío 349.735 ms; primera observación 17.577 s desde aceptación; conciliación 24.436 s desde aceptación; duración 27.490 s.
- 17 lecturas instrumentadas (1 genesis, 1 epochs, 8 addresses, 7 txs). No equivale a número de operaciones SQL del proveedor.
- Pendientes: p95/p99, costo SQL, pruebas concurrentes, caracterización de la contención de PROJECT y seguridad negativa. La inclusión observada no equivale a finalidad irreversible.

## Continuidad

P5-A registra una necesidad de 12 ADA propuesta, con receptor de prueba independiente; consume REGISTRY y cambio P4-B #2, lee PROJECT y script P3 #0, usa colateral P1 #2. No firma ni envía. La billetera receptora se crea localmente y no requiere fondeo previo para recibir pagos.
