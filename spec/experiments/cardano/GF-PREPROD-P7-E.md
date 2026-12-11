# GF-PREPROD-P7-E — Liquidación atómica multifinanciador

**Estado:** evidencia aportada observada y conciliada; auditoría independiente local satisfactoria. No se consultó independientemente el ledger ni se demuestra finalidad irreversible.

## Evidencia e identidad

- Archivo: `preprod-multi-settlement-submit-2026-12-11T16-58-00-665Z.json`.
- SHA-256: `b32593f80e9262398c5d44243c8f5611dc138e2dd958bbfda622f9b4ea5e0e77`.
- Candidato P7-D SHA-256: `3289d2b8a90e4cdbff9f79756e83bacd93f660c9e28b7910f7de7f0b31b44e6e`.
- Tx: `6770c31c8ac85eb603d7389d4c7b621606322c7af961f1bb20a3180680809eb9`.
- Bloque 5517295, slot 141325099, hash `d330b3f4e0d273965b59aee4fa67a2625b648b722593eec92e61df3ede4125cf`, índice 0. `valid_contract: true`.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Order: `3bab563e0ec25052231de67c27bd8f4c6826cbdc0bd5e7d188191829d9c4c9dc`.
- Receipt: `0230389eab75d8d4953b2f52b6d637478616282cccd5b8f0efb8e8c29144efc1`.
- Content: `fe02e1fe133e1a6749fb6bdeb5632877967020d30ed38bf7cf939f2d2e708402`.
- SHA-256 CBOR unsigned: `3f1126fe7c81ed2edb675f20c8d0ffa3e1460b38d362fa3dd0a97a10f22e6051`; firmado: `15802874c78cac3f43c4399166ae34d6fbd03abe3dbe33ed2857b06a6034eaeb`.

## Auditoría

Se ejecutó un decodificador Python independiente sobre P7-D/P7-E. Se verificaron nueve serializaciones, tres vectores de identidad reconstruidos desde los estados anteriores, hashes históricos, igualdad byte por byte del cuerpo, igualdad semántica de los cinco redeemers, dos firmas Ed25519 sobre el hash del cuerpo y correspondencia Blake2b-224 con las autoridades A/B. Se verificaron entradas normales, referencias y colateral, salida de pago, NFT, datums, conjuntos de UTxOs preservados y conservación de fondos. Los nueve controles del ejecutable constan verdaderos; el usuario ejecutó 18/18 pruebas unitarias. Estas no sustituyen los negativos Plutus de P8.

Cinco entradas consumibles: A, B, NEED 002, ORDERS y fondo operativo A. Dos referencias: PROJECT y reference script. Colateral A de 10 ADA preservado; colateral B no utilizado y preservado. La salida condicional #7 (8.875786 ADA) no está activa. Siete salidas normales: #0 A 9 ADA, #1 B 17 ADA, #2 NEED 5 ADA, #3 ORDERS 5 ADA, #4 RECEIPT 5 ADA, #5 pago 12 ADA, #6 cambio 26.518529 ADA. Se preservan los seis estados contractuales no consumidos y el pago anterior. Once estados activos.

## Contabilidad

| Concepto | Antes | Después (ADA) |
|---|---:|---:|
| Capital comprometido | 40 | 40 |
| Desembolsado A | 12 | 16 |
| Desembolsado B | 0 | 8 |
| Disponible A | 8 | 4 |
| Disponible B | 20 | 12 |
| Depósitos contractuales | 50 | 55 |
| Custodia contractual | 78 | 71 |
| Wallet A (incluye referencia y colateral) | 9821.260398 | 9815.510922 |
| Wallet B | 84.573993 | 84.573993 |
| Beneficiario | 12 | 24 |
| Fees acumulados | 4.165609 | 4.915085 |

Total 10000 ADA conservado al lovelace. Ambas necesidades satisfechas. La segunda orden es una asignación experimental manual, no una solución producida por AE.

## Rendimiento

CBOR unsigned 2608 B, signed 2815 B. Blockfrost reporta 2814 B (diferencia no atribuida). Fee 749476 lovelaces = 279241 base + 301860 ejecución + 168375 referencia. Mem 3456296; CPU 1420678289. Anchor SPEND:2 2745491 mem / 1145547588 CPU. Firma A 30.999 ms, B 12.858 ms, unión 2.863 ms, suma 46.720 ms. Submit 990.499 ms. Primera observación 22.351 s desde aceptación; conciliación 30.833 s desde aceptación. Total 35.716 s. Seis polls; 27 lecturas REST instrumentadas (1 genesis, 1 epochs, 16 addresses, 9 txs). No p95/p99 ni coordinación humana, SQL o contención medidos. Dependencias de escritura: ambos compromisos, necesidad, predecesor y fondo operativo.

## Alcance

Primer caso efectivo multifinanciador en preprod de esta campaña. No prueba todos los escenarios, autorización negativa, saturación, reembolsos, cierre o gobernanza integral. Se reutilizó el contrato Aiken sin modificaciones. P8 debe usar estados nuevos para un control positivo no confundido con entradas ya consumidas. P9 queda pendiente; el commit P0–P9 se reserva para el cierre de campaña.
