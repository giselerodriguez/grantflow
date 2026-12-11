# GF-CARDANO-011C — Evaluación de ORDER-006 con reference script

**Fecha:** 2026-12-11. **Dictamen:** evaluación local positiva, auditada; liquidación no enviada. Devnet magic 42, contrato 04-F sin cambios. Experimento anterior 010C-R2 rechazado por tamaño antes de Plutus.

## Evidencia y continuidad

- `runs/reference-script-multi-party-2026-12-11T12-45-42-635Z.json`
- SHA-256: `b08f3d0ab00e4224a62a2cf2e1e3e25d71ffdcd39553e658fd4e7032fa187629`.
- Hash del cuerpo CBOR candidato: `9b983b417acabad87f6ca07e490245d1c825be168dafc188004114b61a54c9a6`.
- SHA-256 CBOR sin firmar: `cd2f617383853256d8ee695178b787419a2447fa1d4da922aa7f03d51afe6010`.
- Se recalcularon los hashes de 010C-R2, 010B, 011A, 011B, los tres vectores Blake2b-256 de identidad y las nueve serializaciones. Los veinte campos de definición de 010C-R2 coinciden exactamente. Los cinco fingerprints de proyecto y billeteras A/B/C/D coinciden antes y después, y los cuatro originales coinciden con 010C-R2. El script testigo de 010C-R2 coincide byte a byte con el recuperado del UTxO de 011A; se recalcularon su hash de política y SHA del CBOR envuelto.
- Referencia `8420024e760f67390bab1b7ba3177d22a4f684280e4ac6b7f3b4bb92fbc3e1c9#0`, depósito 49.383980 ADA. Política `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.

## Orden económica (ADA)

| Financiador | 009 | 010 | 011 | 012 | Total |
|---|---:|---:|---:|---:|---:|
| A | 1 | 2 | 0 | 1 | 4 |
| B | 2 | 0 | 3 | 3 | 8 |
| C | 0 | 2 | 2 | 2 | 6 |
| Total | 3 | 4 | 5 | 6 | 18 |

Tres compromisos, cuatro necesidades, nueve líneas no nulas, ocho entradas de script, una entrada convencional de C, dos referencias, tres firmantes requeridos, nueve salidas de estados, cuatro pagos etiquetados y un cambio. Ancla C; predecesor ORDER-005. Orden `82f3f644b35be5e027e138031a3688070ffad5af87c8d0227b6fd90ab7dd854f`, recibo `cb8bf6e70ebc3edeab693fa32d7ecc932991f164591e41f6fd86fde56277c6bf`, contenido `f1f6521b89b209b8bbb86619f47e93c88f9ac8bcd76a710639fa3355493517af`.

## Diferencial de tamaño

El prototipo inicial de 010C-R2 (16917 bytes) y el de 011C (5725) tienen los mismos campos de cuerpo salvo el campo 18 (referencia adicional); los testigos provisionales y redeemers son idénticos; el campo 7 (script V3) desaparece. Reducción exacta 11192 bytes (66.1583%). La proyección de 011B fue exacta. Prototipo balanceado 5733 bytes (34.9915% del máximo); definitivo sin firma 5425 bytes: cuerpo 4072, conjunto de testigos 1350, envoltura 3. Tamaño firmado aún no medido. Margen provisional 10651 bytes. No se alteraron parámetros, definición, entradas financieras ni salidas económicas.

## Presupuestos de ejecución

| Redeemer | Memoria | CPU |
|---|---:|---:|
| Spend 0 | 350943 | 136357468 |
| Spend 1 | 355137 | 138982945 |
| Spend 2 | 359331 | 141608422 |
| Spend 3 | 363525 | 144233899 |
| Spend 4 | 367719 | 146859376 |
| Spend 5 | 371913 | 149484853 |
| Spend 7 (ancla C) | 8027806 | 3502812057 |
| Spend 8 | 384495 | 157361284 |
| Mint 0 | 329618 | 126361926 |
| Total | 10910487 | 4644062230 |

Ambas llamadas al evaluador devolvieron idénticos presupuestos, coincidentes con el CBOR final por propósito e índice. Memoria 66.1242% del máximo (margen 5589513); CPU 46.4406% (margen 5355937770). El ancla representa 73.5788% de memoria y 75.4256% de CPU. Frente al control reference 011B, memoria 3.0944 veces y CPU 3.1449 veces, cambiando a la vez participantes, líneas y salidas: no constituye una estimación aislada de complejidad asintótica. La memoria es el recurso más ocupado de esta muestra; no demuestra cuál será el primer límite en todos los escenarios.

## Contabilidad del candidato (lovelaces)

Comisión calculada: 1540380 = 407633 (155381 + 44 × 5733) + 964372 (ceil(0.0577 × 10910487 + 0.0000721 × 4644062230)) + 168375 (11225 × 15). No se pagó. Colateral declarado 2310570 (150%); devolución 7689430, suma 10000000. Entradas ordinarias 103013664 = 72000000 de estados + 31013664 de C; salidas 101473284 = 59000000 de estados sucesores + 18000000 de pagos + 24473284 de cambio. Se verificaron datums, activos, pagos, redeemers y firmantes requeridos del candidato contra la definición. No hay firmas reales. El UTxO de infraestructura no se consume.

Estado actual: 50 aportados, 18 desembolsados, 32 disponibles, 105 depósitos técnicos, 137 custodia, 21 estados. Si se acepta ORDER-006: 50 aportados, 36 desembolsados, 14 disponibles, 110 depósitos, 124 custodia, 22 estados. A y B quedan sin saldo financiero; C queda con 14 ADA. El pagador C cubre depósito de recibo 5 ADA y comisión 1.540380 ADA desde fondos externos, no desde compromisos. D permanece intacta.

## Rendimiento y límites

Parametrización 89.028 ms; lectura de proyecto 24.811 ms; construcción 928.525 ms; evaluaciones 410.192 y 111.097 ms. 19 lecturas instrumentadas de alto nivel (16 fetchAddressUTxOs, 3 REST); no equivalen necesariamente a HTTP interno. Nueve serializaciones. No hay p95/p99, costo SQL, carga concurrente ni finalidad medidos. Los recorridos del ancla siguen siendo candidatos a optimización; se requiere variar dimensiones independientemente. Persiste diferencia entre versión 11.0 informada por parámetros y 12.0 del bloque. No se atribuye aceptación del ledger a la evaluación local. No se firmó, no se envió ni se modificó el estado. Siguiente paso: 011D, reconstrucción exacta y liquidación de prueba con tres firmas, previa comprobación de estado y referencia.
