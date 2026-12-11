# GF-CARDANO-007C — Evaluación diferencial de replay semántico (R1 y R2)

**Dictamen consolidado (R2):** aprobado para el escenario experimental de evaluación local diferencial, con atribución estática fuerte al predicado de unicidad. No es rechazo observado por el nodo ni certificación de SP-I06. El estado automático `differential_observed_pending_attribution` se conserva; la atribución se documenta en la sección 8. Las secciones 1–7 preservan el análisis histórico de R1 y la propuesta de instrumentación, no el dictamen vigente.

## 1. Evidencia y metodología

- Ejecución UTC: 2026-12-11T10:40:18.292Z–10:40:19.286Z.
- JSON original: `runs/replay-evaluation-2026-12-11T10-40-18-282Z.json`.
- SHA-256 recalculado: `90570d03a056e32b1184f6f7f766f54cedb9f6a0b880c086fb67be05c6b21ecd`.
- SHA-256 de 007B recalculado: `fc3bf204d0f30536b2c149ae297be5affab81a4d442c509f2fe7d5af2731c69a`; 007A: `03c2388597e2dba6a456270485f13f5ad1d9eba77329808f432b5d4b1ff1416d`. Ambos coinciden con el JSON R1.
- Devnet privado magic 42, Plutus V3, inline witness. Política `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.
- Sin diferencias en los parámetros comparados por el script. En R1 el bloque inicial reporta 11.0 (slot 16200, altura 12948), igual que el endpoint; en 007A/B los bloques reportaban 12.0. No se ha determinado la causa histórica ni se ha contrastado directamente con el nodo.
- Se inspeccionó el código de la línea 04-F y se decodificaron ambos CBOR con un lector independiente en Python (sin ejecutar MeshJS, Scalus ni Aiken). Se recalcularon hashes Blake2b-256 de los cuerpos y de los seis vectores de identidad, el hash Plutus V3 Blake2b-224 de los testigos, y el SHA-256 del script con su envoltura CBOR original. Coinciden con los datos de referencia. No hay testigos de clave pública en los dos CBOR.

## 2. Resultado diferencial

| Métrica | ORDER-005 (control) | ORDER-003 (replay) |
|---|---:|---:|
| Resultado de build | Completo | TxBuildError / EVALUATION_FAILED |
| Evidencia del evaluador | Presupuestos finales no nulos; retorno directo no capturado | OfflineEvaluatorScalus → PlutusScriptEvaluationError / SCRIPT_FAILURE |
| Spend afectado | — | Spend[0], compromiso ancla |
| Tamaño CBOR sin firma | 13408 B | 13408 B (provisional) |
| Fee del cuerpo | 958463 | 2423047 (provisional, no cobrada) |
| Memoria declarada | 2377490 | 16500000 (provisional) |
| CPU declarada | 988683149 | 10000000000 (provisional) |
| Presupuesto consumido reportado al fallar | — | 1098216 memoria / 464989732 CPU |
| Tiempo de construcción observado | 572.767 ms | 123.030 ms |

Hash del cuerpo positivo recalculado: `0d469bef71d8060701fdb5d6d41e98e5dfa12762e0295facbf57ccb93e23f32e`.
Hash del cuerpo provisional adversarial recalculado: `f7c2e675d1fd4657125286c8be6923f155e84a40dfe27706560b5484a0dad75e`. Ninguno se envió.

El error incluye `details.tx`, `details.failures[0]` con `tag=SPEND`, `index=0`, `part=spend`, `logs=[]`, y una cadena causal con `OfflineEvaluatorScalus.evaluateTx` y `scalus.js`. No fue un mero rechazo por el proveedor ni una validación de negocio JS. El instrumento solo interceptó `YaciProvider.evaluateTx`; la ejecución local no pasó por esa frontera. `failed_before_evaluator` no describe correctamente esta evidencia. Para el control se dispone del resultado final del builder, no de un registro directo del retorno del evaluador.

## 3. Comparación independiente de candidatos

Ambos consumen los mismos cuatro inputs de 007B, índices 0 (compromiso), 1 (necesidad), 2 (recibo predecesor) y 5 (cambio de billetera). Total: 45013060 lovelace. Coinciden raíz de referencia, colateral de entrada, firmante requerido, script y datums de los dos sucesores financieros. Ambos tienen tres spends y un mint, mismos destinatario y monto, y seis outputs. Los cinco datums de salida y los cuatro redeemers decodificados coinciden con las definiciones de cada candidato. El mint de cada candidato emite una unidad de su propio token de recibo. El token de ORDER-003 ya existe en el output 3 de 007B, que ninguno consume.

La clave, token y hash de contenido del replay coinciden exactamente con los tres vectores de 007B. Se verifican los seis hashes de los vectores con Blake2b-256, no SHA-256 ni truncamiento de Blake2b-512. Las referencias técnicas se actualizan a 007B sin cambiar la intención económica original del replay.

Diferencias del cuerpo CBOR: claves 1 (outputs: identidad, etiquetas y cambio), 2 (fee), 9 (mint), 11 (script data hash), 16 (retorno de colateral), 17 (colateral total). En testigos solo cambia el mapa de redeemers (clave 5): identidad del ancla y presupuestos. El control contiene presupuestos finales; el adversarial conserva 4125000 memoria y 2500000000 CPU por propósito, es decir, el máximo total repartido en cuatro. La diferencia de fee/cambio es consecuencia de la etapa de construcción observada, no se deben presentar los CBOR como idénticos salvo por la identidad ni comparar sus fees como costos reales. R2 intenta registrar los CBOR iniciales de la frontera `TxBuilder.evaluate` para comparar la misma fase.

Conservación positiva: 45013060 = 44054597 + 958463. Adversarial provisional: 45013060 = 42590013 + 2423047. No se consumió colateral ni se pagó fee. Los importes son simulados.

## 4. Atribución estática del rechazo

`project.ak:35–45` despacha BatchSettlement al ancla. El índice Spend[0] corresponde al input #0 de 007B; su redeemer es BatchSettlement. `settlement.ak:50–59` calcula el contenido canónico y exige `validate_receipt` antes de comprobar las transiciones financieras de los participantes. `order_registry.ak:67–83` autentica el predecesor, exige el mint y los outputs esperados, y valida `valid_insertion`. `obligation_registry.ak:26–60` exige intervalo binario abierto.

- Límite inferior: `383688a6a9717d93ec5d540b981d1c6263a30bade11a009a72a43e72f515c720`.
- Límite superior: `ec4866edfaecec85fcfb8266ac0a8e93aa3933eb3b381e26e98410bb817e94cc`.
- Control: `6c6a753ba076f239cb015135ddd032cee2b86ce774b69e7be363ac3962a08f1f`: inferior < control < superior.
- Replay: clave = superior; `less_than_bytearray(key, upper)` es falso. El recibo candidato tendría key = next_key; el predecesor conserva su enlace anterior.

El predicado de inserción es necesariamente falso para la definición adversarial verificada. Esto es una atribución estática fuerte y coherente con el error del ancla. Los logs vacíos no identifican directamente la instrucción que falló primero; no se afirma una traza dinámica del predicado. Tampoco se ha probado exhaustivamente SP-I06 ni el comportamiento de otros intervalos o mutaciones. No recompilar con trazas para cambiar el hash del contrato activo en esta comparación.

## 5. Presupuestos y estado

Control positivo: ancla 1953378 memoria / 832882461 CPU; necesidad 148479 / 55265410; predecesor 152673 / 57890887; mint 122960 / 42644391. Las sumas coinciden. Fee recalculada 155381 + 44×(13408+106) + ceil(2377490×0.0577 + 988683149×0.0000721) = 958463. Los 106 B son una estimación consistente con 007B, no una firma realizada en R1. Tamaño sin firma = 81.84% del límite; memoria 14.41%, CPU 9.89% declaradas.

Estado observado sin cambios: hashes de snapshots de proyecto y billetera coinciden antes, después del control y después del replay. Capital aportado 20 ADA, desembolsado 15 ADA, saldo 5 ADA, necesidad 6 ADA aprobada / 3 ADA pagada, depósitos técnicos 50 ADA; custodia 55 ADA (estado heredado comprobado por el instrumento, no consulta directa del auditor). Los 18 ADA desembolsados, 2 ADA de saldo, 6 ADA pagados y 55 ADA de depósitos de `hypotheticalFinancial` son únicamente sucesores hipotéticos. Ninguna transacción firmada ni enviada según código y JSON.

## 6. Ocho criterios y límites

Arquitectura: validación global en el ancla, registro ordenado y seguidores preservados. Contratos: transición propuesta y contenido canónico verificados. Seguridad: evidencia favorable local, no fase 1/2 completa del nodo ni firmas reales; causa dinámica exacta no registrada. Fan-out: tres spends, un mint, una referencia; las llamadas al SDK y consultas del indexador no fueron medidas exhaustivamente. SQL: no medido. Latencia: muestras únicas de construcción, no comparables como rendimiento de rutas exitosas/fallidas ni como p95/p99. Concurrencia: ambos candidatos competirían por los mismos inputs; no se ensayó ejecución concurrente. Complejidad: inserción local sin recorrido histórico on-chain, registro creciente y resolución off-chain actual por dirección completa; no hay mediciones bajo carga.

## 7. Corrección R2

Se propone corregir solo `off-chain/experiments/replay-evaluation.mjs`, envolviendo el método de instancia `TxBuilder.evaluate` además del proveedor, registrando retornos/errores y CBOR reconocible en argumentos. Se guarda `replay-evaluation-r2-*.json`, enlazando por hash el original. No se modifica el contrato, parámetros, dependencias ni el proyecto. El resultado positivo requiere retorno observado de esa frontera y presupuestos no nulos; el negativo exige llamada observada y cadena causal de Scalus con Spend[0]. Si el replay construye un CBOR, se marca revisión urgente independientemente de la instrumentación. Si la frontera no es accesible, se conserva inconcluso. No se firma, no se envía, se bloquea submit/top-up y se verifican snapshots. El nuevo resultado seguirá pendiente de atribución; no es una declaración automática de rechazo por unicidad.

Pruebas locales del parche: `node --check` y prueba unitaria aislada de envoltura/clasificación con la excepción real serializada y evaluador simulado; no se dispone del SDK ni del nodo para ejecutar R2. Preservar R1 sin editar. No avanzar con operaciones que consuman estos estados hasta registrar R2 si se quiere mantener el control exacto.


## 8. R2 — Resultados consolidados y atribución

- Ejecución UTC: 2026-12-11T10:55:46.292Z–10:55:47.238Z (946 ms).
- Evidencia: `runs/replay-evaluation-r2-2026-12-11T10-55-46-279Z.json`.
- SHA-256 recalculado: `ac20e50b482d7381f8b2f587bc157c4e0043eae4dfa438e17d7b8e2da00fc91b`.
- Coinciden los hashes recalculados de R1, 007A, 007B, parámetros, blueprint y los JSON de apertura, compromiso, necesidad y liquidación 006 incluidos en el ZIP base. Los seis vectores Blake2b-256 verifican; los tres del replay son idénticos a 007B, incluso sus CBOR.
- Los dos primeros candidatos y el positivo final llevan el mismo script; hash Plutus V3 Blake2b-224 coincide con la política activa, y SHA-256 de la envoltura CBOR de 11223 B coincide con `ebd96932a65238a639bbd8b2f59dc02cfe4b9343e252809c38176dc4a4f5d166`.

### 8.1. Resultados instrumentados

| Métrica | Control ORDER-005 | Replay ORDER-003 |
|---|---:|---:|
| Retornos de TxBuilder.evaluate | 2 | 0 |
| Excepciones de TxBuilder.evaluate | 0 | 1 |
| Primera evaluación (ms) | 356.411 | 68.340 |
| Segunda evaluación (ms) | 41.257 | — |
| Construcción completa o hasta error (ms) | 559.032 | 139.021 |
| Tamaño inicial sin firma (B) | 13408 | 13408 |
| Fee inicial provisional (lovelace) | 2423047 | 2423047 |
| Colateral inicial declarado (lovelace) | 3634571 | 3634571 |
| Resultado | built_after_evaluation | scalus_spend_failure_observed |

Ambos retornos positivos contienen exactamente los mismos cuatro presupuestos de la sección 5. El CBOR capturado en el segundo retorno positivo es idéntico al CBOR final. En el replay, el CBOR capturado es idéntico a `error.details.tx`; la causa encadenada es ScriptEvaluationError → PlutusScriptEvaluationError, con OfflineEvaluatorScalus.evaluateTx y SCRIPT_FAILURE. Spend[0] falla con 1098216 memoria y 464989732 CPU reportadas; `logs=[]`. No se observa directamente la instrucción que falla. La instrumentación registra la frontera del builder, no una llamada al nodo.

### 8.2. Comparación en la misma fase

Se decodificaron los tres CBOR con un lector Python independiente. Los primeros candidatos presentan los mismos inputs, referencias, firmante requerido, script, cantidades, retorno de colateral y presupuesto provisional por propósito (4125000 memoria / 2500000000 CPU). Los seis outputs tienen respectivamente 7000000, 5000000, 5000000, 5000000, 3000000 y 17590013 lovelace. Ambos conservan 45013060 = 42590013 + 2423047. La comparación byte a byte, sustituyendo únicamente las representaciones de identidad (OrderId, nombre de token, hash de contenido y referencia económica ORDER-005 por ORDER-003), deja exactamente los 32 bytes del hash de datos del script en el cuerpo (offsets 1593–1624, base cero). La comparación identifica diferencias, no recalcula el script data hash ni pretende que ambos cuerpos sean iguales.

Hashes Blake2b-256 de cuerpos CBOR originales:

- Control inicial: `e2007e7b8e751ec84f0e97578cb551eb33847018ad9ec5385b6f46b61db15dec`.
- Control final: `0d469bef71d8060701fdb5d6d41e98e5dfa12762e0295facbf57ccb93e23f32e`.
- Replay inicial: `f7c2e675d1fd4657125286c8be6923f155e84a40dfe27706560b5484a0dad75e`.

La comparación de la sección 4 queda reforzada: se verifica el intervalo abierto auténtico aportado por 007B. ORDER-005 pertenece al intervalo y ORDER-003 coincide con su extremo superior; `valid_insertion` es necesariamente falso en el segundo caso. `settlement.ak:53` exige `validate_receipt`; `order_registry.ak:79` aplica `valid_insertion`; `obligation_registry.ak:37,57` exige desigualdad estricta. El fallo se reporta en el ancla, no como fallo de balance, reutilización de un UTxO consumido, o sobrepago. La atribución es estática y diferencial, no una traza de ejecución que identifique la primera instrucción fallida. No se han ejecutado mutaciones exhaustivas ni una verificación formal del invariante global.

### 8.3. Presupuestos, costos y estado real

El positivo final declara 2377490 memoria y 988683149 CPU (14.41% y 9.89% del máximo reportado), 13408 B sin firma (81.84% del máximo), fee calculada 958463 lovelace, colateral declarado 1437695 lovelace y retorno 8562305. La comisión coincide con la fórmula de la sección 5 usando la estimación de 106 B adicionales de firma. El ancla representa 84.24% de la CPU declarada. Los dos pases del builder no duplican el presupuesto on-chain de una sola transacción. El costo de un caso fallido no equivale al costo de una liquidación exitosa. Las latencias son muestras individuales, potencialmente afectadas por calentamiento del evaluador; no permiten percentiles ni comparación de rendimiento bajo carga.

`submitted=false`, `signed=false`, `stateUnchanged=true`. Los tres pares de fingerprints de proyecto/billetera son iguales y coinciden además con R1. La inspección del script R2 confirma bloqueo del submit y top-up del proveedor y ausencia de firma/envío en el recorrido. No se inspeccionó el nodo ni se recalcularon fingerprints desde UTxOs vivos: la evidencia de no modificación queda acotada a los snapshots reportados. Estado heredado de 007B: aporte 20 ADA, desembolsado 15 ADA, reembolsado 0, disponible 5 ADA; necesidad EQUIPMENT-008 aprobada 6 ADA, pagada 3 ADA; diez estados, depósitos técnicos 50 ADA, custodia 55 ADA. Las comisiones acumuladas reales del recorrido permanecen en 4.986940 ADA, sin transferencia basal ni faucet; ninguna fee adicional de R2 fue cobrada.

### 8.4. Dictamen y pendientes

Se cumple el criterio experimental diferencial local: orden nueva evaluada correctamente, orden repetida con estados actualizados rechazada por el script, misma fase de construcción y conservación del estado observado. No se requiere repetir R2 ni enviar las transacciones. Se preservan R1 y R2 como evidencia. Se mantiene pendiente validar contra el nodo, verificar la discrepancia histórica de versiones, realizar ensayos de autorizaciones (008), cofinanciación independiente (009), concurrencia y escalabilidad, y desarrollar recuperación/cierre antes de usar fondos reales. No hay métricas SQL, fan-out de red completo ni pruebas de concurrencia; la complejidad local del predicado no elimina la contención del predecesor ni el costo off-chain de localizarlo. No se modificó el contrato ni se ejecutó Aiken, MeshJS o Scalus por el auditor; se inspeccionó el código entregado y la evidencia producida por la usuaria. La decisión de aprobar el escenario local no equivale a dar por cerrado GF-B01/SP-I06 globalmente.
