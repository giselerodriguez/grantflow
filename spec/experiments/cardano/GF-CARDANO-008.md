# GF-CARDANO-008 — Autorizaciones inválidas

**Resultado:** aprobado para evaluación diferencial local del escenario 1×1 con las limitaciones indicadas. No equivale a aprobación de producción ni a validación criptográfica de firmas por el nodo.

## 1. Evidencia

- Ejecución UTC: 2026-12-11T11:04:13.870Z a 11:04:14.931Z.
- JSON: `runs/authorization-evaluation-2026-12-11T11-04-13-861Z.json`.
- SHA-256 recalculado: `d10b571e590dcf9dce68fdb2da7479513afc9c59f4204ea7c3392ef27d12bb5c`.
- 007C R2: `ac20e50b482d7381f8b2f587bc157c4e0043eae4dfa438e17d7b8e2da00fc91b` (recalculado y coincidente con previousRunSha256).
- SHA-256 de 007A, 007B y blueprint adjuntos recalculados y coincidentes con las referencias declaradas.
- Devnet magic 42, Plutus V3, inline witness, script aplicado 11223 bytes (CBOR externo), política `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`. SHA-256 del script aplicado reconstruido desde el testigo y hash de política Blake2b-224 con prefijo Plutus V3 coincidentes.
- Parámetros sin diferencias reportadas; cabecera del bloque inicial reportada 11.0, como en 007C. No se resolvió independientemente la discrepancia histórica 11.0/12.0.

## 2. Hipótesis y resultados

Misma ORDER-005, 3 ADA, mismas referencias vigentes y estados sucesores; se modifica el firmante requerido explícitamente en el contexto Plutus.

| Caso | Resultado de TxBuilder.evaluate | Candidato inicial (bytes) | CPU | Memoria | Construcción (ms) |
|---|---|---:|---:|---:|---:|
| A: financiador | Dos retornos, cuatro propósitos en cada uno | 13408 | 988683149 | 2377490 | 593.551 |
| B: sin firmante requerido | Excepción SPEND:0 | 13373 | 605739480 | 1426137 | 126.359 |
| C: solo destinatario | Excepción SPEND:0 | 13408 | 606642533 | 1429267 | 85.611 |

Para A se informa la suma de exUnits retornadas para los cuatro redeemers (no se suman las dos evaluaciones); B/C son presupuestos consumidos reportados hasta el error en SPEND:0, no totales de una transacción válida. Tiempos internos de evaluación A: 382.325 y 42.138 ms; B: 65.438 ms; C: 27.047 ms. No son muestras independientes para estimar percentiles.

El CBOR final de A y su primera entrada al evaluador son respectivamente idénticos a los de 007C R2. Los nueve vectores identidad/recibo/contenido (tres por caso, repetidos) verifican Blake2b-256. Las definiciones difieren solo en requiredSigner; los CBOR de los errores coinciden con los candidatos capturados.

## 3. Comparación estructural independiente

Se decodificaron los CBOR de la primera llamada de cada caso. Mismos inputs, referencia raíz, salidas excepto change, mint, hash de datos de script, redeemers, testigo Plutus y demás elementos. Cambian únicamente las claves 1 (change), 2 (fee), 14 (required_signers), 16 (collateral_return) y 17 (total_collateral) del cuerpo; el resto del CBOR decodificado es idéntico.

| Caso | Fee provisional | Change | Colateral total | Retorno de colateral |
|---|---:|---:|---:|---:|
| A | 2423047 | 17590013 | 3634571 | 6365429 |
| B | 2421507 | 17591553 | 3632261 | 6367739 |
| C | 2427491 | 17585569 | 3641237 | 6358763 |

Importes en lovelace. Las diferencias de fee y colateral corresponden a la construcción provisional del SDK; no son comisiones cobradas ni cambian el principal. No se afirma identidad byte a byte entre candidatos de distintos casos. La comparación estructural no sustituye una comprobación de la traducción de todos los campos al contexto Plutus.

En el repositorio suministrado, `on-chain/lib/grantflow/settlement_participants.ak:66–77`, `debit` exige `list.has(tx.extra_signatories, before.funder)`, seguida de validaciones de débito y sucesor. En A se incluye el financiador; en B falta el campo 14; en C se incluye exclusivamente el destinatario, distinto del financiador. Ambos errores corresponden a `EVALUATION_FAILED` / `ScriptEvaluationError` / `PlutusScriptEvaluationError`, con SPEND:0 de la misma política y logs vacíos. La atribución a la condición de autorización tiene fuerte respaldo diferencial y estático, pero no una traza de la instrucción exacta ni una evaluación independiente del nodo.

## 4. Control positivo

| Propósito | CPU | Memoria |
|---|---:|---:|
| SPEND:0 (ancla) | 832882461 | 1953378 |
| SPEND:1 | 55265410 | 148479 |
| SPEND:2 | 57890887 | 152673 |
| MINT:0 | 42644391 | 122960 |
| Total | 988683149 | 2377490 |

Ancla: 84.24 % CPU. Uso de límites reportados: 81.84 % tamaño sin firma, 9.89 % CPU y 14.41 % memoria. Comisión final hipotética: 958463 lovelace, compatible con estimación de 106 bytes de firma y la fórmula de referencia; colateral declarado 1437695 lovelace. No se firmó ni envió. Hash del cuerpo final recalculado y coincidente con `0d469bef71d8060701fdb5d6d41e98e5dfa12762e0295facbf57ccb93e23f32e`.

Conservación candidata A, usando los inputs observados de 007B: 45013060 = 44054597 + 958463 lovelace. El pago económico hipotético es de 3 ADA, con un nuevo depósito de 5 ADA para el recibo.

## 5. Estado y alcance

Todos los snapshots registrados de proyecto y billetera son iguales entre sí y coinciden con los de 007C R2. No se registraron firmas, envíos ni top-up. El estado observado anterior permanece: aportado 20, desembolsado 15, reembolsado 0, saldo 5 ADA; segunda necesidad aprobada 6, pagada 3, pendiente 3; 10 estados con 50 ADA de depósitos, custodia 55 ADA. Comisiones acumuladas 4.986940 ADA, excluye transferencia basal; 008 añade cero.

Arquitectura/contratos: separa la autorización del contexto Plutus de las firmas criptográficas que verifica el ledger. La autoridad de apertura y el financiador son aún la misma clave; falta distinguir ambos roles, así como exigir todos los financiadores en una operación 2×1. Seguridad: resultado acotado al escenario probado, no certificación. Fan-out: cuatro propósitos de script en el control; dos llamadas al evaluador local del builder, no necesariamente dos llamadas de red. SQL no instrumentado. Latencia p95/p99, contención y escalabilidad no medidos. Complejidad no inferible de tres casos de igual topología.

Se auditaron archivos, hashes, estructuras CBOR y código fuente adjuntos; no se ejecutó el evaluador ni se consultó directamente el nodo en esta revisión. Mantener ambas evidencias y no repetir operaciones confirmadas.

## 6. Siguiente etapa

009: segundo financiador independiente en el mismo proyecto y liquidación atómica 2×1. Preparar firma múltiple real y verificar la procedencia de los inputs, el balance de cada financiador, el cambio de raíz PROJECT durante el registro y la autorización de ambos en la liquidación. Mantener fondos de prueba y separar las operaciones de preparación de la liquidación. Ver plan 009.
