# GF-PREPROD-P6-B — Primera liquidación efectiva

Fecha: 2026-12-11. Red preprod, magic 1. Estado: observado y conciliado según evidencia aportada.

## Evidencia y auditoría independiente

- Evidencia: `preprod-settlement-submit-2026-12-11T15-56-19-042Z.json`.
- SHA-256: `758393e5535df50e4c07421f21b9dfcd17c788741a33d9d3c5e2fe167d9f3cf8`.
- CBOR firmado SHA-256: `2c3a92b77ca0366c613c12ae1caf80d294abd41f89ed7044c07133677e77ff0b`.
- Cuerpo: `ccf604717b2f9f4d2cf390a2908e409623a8980424059b4ca8110a551ca8a0dd`.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Bloque 5517118, slot 141321386.
- Orden `916a7fe1f4384cc85b2914c633ed0f9849f35025d95541e5520b885bfa7657ed`.
- Recibo `9135f1ed393568fa7f00b1ac0ffb8e22a0c50889bb539c25f95e2c2d1802c5db`.

Auditoría Python ejecutada: revalidación de los nueve CBOR de P6-A, igualdad del cuerpo y redeemers firmado/sin firmar, hash del cuerpo, SHA-256 del CBOR firmado y Ed25519 con hash de clave igual al opener. Continuidad de P6-A/P5-B y evidencias anteriores. Comparación de entradas consumidas, estados preservados y seis salidas nuevas con snapshots, datos inline, hashes de datum y NFT. Recibo y pago con identidad económica verificada. Los ocho controles informados son verdaderos. No se reejecutó el evaluador Plutus ni se consultó independientemente el ledger.

## Contabilidad

20 ADA aportados = 12 desembolsados + 0 reembolsados + 8 disponibles. Necesidad EQUIPMENT-001 aprobada por 12 ADA, desembolsada por 12 ADA. Custodia contractual: 43 ADA (8 capital, 35 depósitos). Siete estados. Pago de 12 ADA observado en UTxO de beneficiario #4. Cambio operativo #5: 42.745049 ADA. Colateral original de 10 ADA preservado, retorno condicional no materializado. Referencia de 49.383980 ADA preservada. Wallet externo opener 9941.908619 ADA incluyendo referencia y colateral. Comisiones acumuladas 3.091381 ADA. Total: 43 + 12 + 9941.908619 + 3.091381 = 10000 ADA.

## Rendimiento

Firma 26.010 ms; envío 302.579 ms; primera observación 11.592 s desde aceptación; conciliación 19.564 s desde aceptación; duración 23.927 s; 4 ciclos; 20 GET instrumentados (12 addresses, 6 txs, genesis y epochs). CBOR local 2191 B, tamaño Blockfrost 2190 B: discrepancia pendiente de atribución. Comisión 626050 lovelaces, memoria 2362577, CPU 964891222. Coinciden con P6-A. No se midió carga, p95/p99, contención efectiva ni SQL. El éxito observado no prueba finalidad irreversible ni corrección universal. Faltan cofinanciación, seguridad negativa, saturación, refund/close y concurrencia en preprod.
