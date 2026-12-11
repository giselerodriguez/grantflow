# GF-PREPROD-P9-A2-C-B — Registro de C

**Resultado:** observado y conciliado, auditoría independiente offline satisfactoria.

- Evidencia: `preprod-saturation-commitment-c-submit-2026-12-11T18-06-22-715Z.json`
- SHA-256: `220df85a4f11d8ffc03b4a950fe6c8d87995a811b72f70a6ee56ff48757e25b6`
- Candidato: SHA-256 `360302c85ca29a640a7d3fd5676f397619e658cd2c9c737966605bba53df1578`
- Transacción: `057be52617f93fa744ef6e54a9f1f68f92b0f47a317f771915eeadc22aa337da`
- Bloque 5517466, slot 141329201, índice 13.
- Hash de bloque `06f1138b10625a349cb8ec5048c81447556823fee87b81b3673867c71f8bea39`.
- CBOR firmado SHA-256 `1fb9924356079af92fd530945ad33f0c06bb1ce6cae76aed09fb2e8c1fbd6574`, 1220 bytes; indexador 1219 (causa no establecida).
- 21/21 pruebas informadas por la usuaria; 14/14 controles en evidencia; dos firmas Ed25519 verificadas independientemente.

## Transición

Se consumen PROJECT anterior y C operativo. PROJECT #0 conserva 5 ADA e incrementa contador 2 a 3; compromiso C #1 contiene 40 ADA de principal y 5 ADA de depósito; cambio #2 contiene 54,573993 ADA. Colateral C de 10 ADA y reference script preservados; salida condicional #3 de 9,360989 ADA no está activa. Los otros siete conjuntos de UTxOs permanecen idénticos. Catorce estados activos, 126 ADA bajo custodia (56 principal disponible y 70 depósitos). Compromisos históricos 80 ADA, desembolsos 24, reembolsos 0.

## Conservación (lovelaces)

| Concepto | Valor |
|---|---:|
| A externo | 9254837288 |
| B externo | 84573993 |
| C externo | 64573993 |
| D–G externos | 440000000 |
| Custodia | 126000000 |
| Beneficiario | 24000000 |
| Comisiones acumuladas | 6014726 |
| Total | 10000000000 |

## Métricas

Comisión 426007 (base 209061, ejecución 48571, referencia 168375). Memoria 571016, CPU 216687377. Dos redeemers SPEND:0 145849/60039749 y MINT:0 425167/156647628. Firmas A 17,231 ms, C 7,518 ms, unión 12,354 ms; envío 1000,635 ms. Aceptación a primera observación 18,047 s; a conciliación 28,774 s; total 36,321 s. Lecturas instrumentadas 46 (36 direcciones, 8 txs, 1 genesis, 1 epochs), 5 ciclos.

## Alcance y limitaciones

Auditoría Python de los nueve CBOR del candidato, cuerpo firmado idéntico, testigos, redeemers, entradas indexadas, salidas y snapshots. No consulta independiente al ledger ni prueba de finalidad irreversible. El estado PROJECT serializa los registros; no se midió contención ni p95/p99. SQL no aplica. Las lecturas instrumentadas no incluyen necesariamente las internas del SDK. La comparación indexada reduce búsquedas repetidas, bajo el supuesto de costo promedio constante de Map. No se cambia Aiken ni el historial.
