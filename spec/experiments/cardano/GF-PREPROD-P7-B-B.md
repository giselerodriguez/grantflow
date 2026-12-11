# GF-PREPROD-P7-B-B — Segundo compromiso efectivo

## Dictamen

Satisfactorio sobre la evidencia aportada. Red preprod, magic 1, ejecución 2026-12-11. Once pruebas unitarias satisfactorias en el entorno de la operadora (103,2676 ms), nueve controles de ejecución declarados verdaderos. Auditoría independiente local de P7-B-A y P7-B-B en Python: nueve serializaciones, dos evaluaciones concordantes, hash del cuerpo, identidad del compromiso, firma Ed25519 de cada autoridad, conservación y conciliación de snapshots.

- Evidencia: `preprod-cofunding-submit-2026-12-11T16-22-13-721Z.json`.
- SHA-256: `0ba0f39207d553e098ddc604ba6ac9e92aca68ee496c3a830c69763df0d13785`.
- SHA-256 candidato P7-B-A: `d81da7e6e038ec02cfc79587abeb85ca9bbf6794ed9e3b4bf8fe1b05e6867a90`.
- CBOR sin firmar SHA-256: `8981937973cd103497b8f2f7919b9bd75adc701a6e4600fbf9be950047c3f156`.
- CBOR firmado SHA-256: `7a2c58922849d13c42b14241a41c5f1f03d6553090a0079f5bd6ed7b405bce49`.
- Tx: `ddf3298c02c5157e2d124697ecc6a1bf1acb9f318a0b767c4e12b80a76cbc09c`.
- Bloque 5517195, hash `3de0ad6878b04729c0d842688c6e4e8ed354f1d20f25aa0dda783d3cec3cabee`, slot 141322965, índice 14.
- Policy: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Compromiso B: `db9bdce8616f9f9beae952c31498cdee49f86801595eb88957c45e094817564e`.

## Autoridades y transición

Opener A: `e5c6468a15ced3a10068e624f1c6f7c15fd1021e119dc8fde3207aa5`. Financiador B: `87d73b5064590f59633d642a86b7863b14207e8c6469337aac452b29`. Se verificaron ambas firmas sobre el hash del cuerpo; sus claves públicas producen los hashes requeridos. El cuerpo coincide byte a byte con el candidato; redeemers decodificados idénticos. Sin testigo Plutus inline. El contador PROJECT pasa de 1 a 2. Consumo normal: PROJECT anterior y 100 ADA operativos de B. Salidas normales #0 PROJECT 5 ADA, #1 compromiso B 25 ADA (20 principal + 5 depósito), #2 cambio B 74,573993 ADA. Colateral B 10 ADA preservado; el retorno de colateral condicional #3 de 9,360989 ADA no es un UTxO vivo en ejecución válida. Referencia y billetera A intactas, los otros seis estados contractuales intactos, pago anterior de 12 ADA intacto. Ocho estados activos.

## Balance y costos

| Concepto | Lovelaces |
|---|---:|
| Capital disponible A | 8000000 |
| Capital disponible B | 20000000 |
| Depósitos técnicos contractuales | 40000000 |
| Custodia | 68000000 |
| Pago anterior | 12000000 |
| Billetera A (incl. referencia y colateral) | 9831737442 |
| Billetera B (incl. colateral) | 84573993 |
| Comisiones acumuladas | 3688565 |
| Total original | 10000000000 |

Fee 426007 = 209061 base + 48571 ejecución + 168375 referencia. 1013 B sin firmar, 1220 B firmado, 1219 B reportados por Blockfrost (diferencia de 1 B, causa no atribuida). Memoria 571016; CPU 216687377. Colateral total previsto 639011. Presupuestos SPEND:0 145849/60039749, MINT:0 425167/156647628.

## Métricas

Firma A 15,102 ms, firma B 7,691 ms, unión 2,929 ms, envío 913,528 ms. Aceptación a primera observación 38,993 s; aceptación a conciliación 40,204 s; duración total 44,955 s. Ocho ciclos. 24 lecturas instrumentadas (1 genesis, 1 epochs, 12 addresses, 10 txs), no necesariamente todas las consultas internas del SDK. No se infieren percentiles ni rendimiento bajo carga. Costo SQL no aplica. PROJECT es punto de contención para registros concurrentes. Dos claves independientes no implican coordinación entre personas distintas: ambas billeteras experimentales se gestionan localmente y los fondos proceden del mismo faucet. La auditoría es de las evidencias, no una consulta independiente al ledger ni prueba de finalidad irreversible.

## Modularización

El auditor y el módulo de unión/verificación de firmas fueron reutilizados con éxito, con pruebas unitarias aisladas. Persisten duplicaciones de transporte y conciliación; se conserva la campaña histórica y se reserva la consolidación general para un commit separado posterior a P9.
