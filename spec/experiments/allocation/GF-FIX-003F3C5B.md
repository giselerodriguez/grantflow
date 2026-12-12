# GF-FIX-003F3C5B — Débitos agrupados por ámbito

**Estado:** experimento concluido; candidato no seleccionado. No desplegar.

## Alcance y controles

Continuación de GF-FIX-003F3C5A. Se conserva `nominal`, `dual-lean` (C3D) y `dual-budget-once` (C5A); se añade `dual-budget-grouped` explícito, con sondas propias. No se modifican tipos, datums, redeemers, ABI, identidad permanente, algoritmo AE, reglas GM, tasas, autorizaciones, vigencias, pagos ni forwarding del Core. No cambia el perfil por defecto. El candidato modifica sólo la aplicación de cargos del acuerdo en Withdraw, reutilizando la validación presupuestaria única de C5A y sus cotas tempranas. La referencia JS económica y la preparación de los fixtures no cambian. El modelo JS adicional vive sólo en tests. No se añade persistencia, dependencia ni consulta a red.

La especificación económica GF-ECON-001 (ECON-I04) exige conservar límites acumulados y reconocimiento histórico. El argumento de equivalencia siguiente no sustituye autenticación de estados, totalidad de cargos, autorización acumulada por necesidad ni conservación de los importes. Esos chequeos permanecen en la composición original, en la variante independiente.

## Transformación

`debit_budget_grouped` conserva `valid_budget` y rechaza listas vacías. Valida cada cargo estrictamente positivo y el residual total, con cota de 16 cargos; el acumulador no puede exceder el máximo válido del acuerdo. Recorre categorías y necesidades canónicas, sumando los cargos que correspondan a cada ámbito; comprueba el residual sólo si el incremento es positivo. Las necesidades exigen coincidencia de la pareja (obligation_key, category). Cada lista se reconstruye una sola vez hasta el último ámbito afectado, reutilizando la cola restante. No se exige orden adicional a los cargos.

La función retorna `None` si queda un importe sin asignar al llegar al final de cualquiera de las listas. No se usa `expect` para rechazar un cargo inválido en este predicado puro. No se actualizan estados parciales en el caso de rechazo.

## Equivalencia respecto de C5A

Para un presupuesto inicial estructuralmente válido, cada categoría y clave de necesidad es única, cada necesidad pertenece a una categoría y los contadores históricos satisfacen las sumas exigidas. Para cada cargo positivo, el débito de referencia añade su importe exactamente una vez al total, a su categoría y a su necesidad (con coincidencia de categoría). Cada suma parcial por ámbito es no decreciente. Por ello todos los débitos sucesivos respetan un residual dado si y sólo si su agregado lo respeta. Un ámbito no tocado conserva sus campos incluso si su consumo supera un máximo revisado; no se exige residual positivo a esos ámbitos.

En el candidato, el total T es la suma de todos los cargos positivos validados. Las categorías únicas no cuentan un cargo más de una vez. Las necesidades únicas y la coincidencia de categoría tampoco. La igualdad de las sumas asignadas con T, comprobada por el residual restante, excluye cargos sin correspondencia (la positividad impide cancelaciones). La salida conserva orden, claves, límites y términos, y suma los mismos incrementos a los mismos contadores. Así, dentro del dominio tipado y acotado, se espera igualdad completa de `Option<AgreementBudget>` y `Option<DualAgreement>`, no sólo igualdad de aceptación. La revisión diferencial Aiken es una obligación pendiente.

## Complejidad y riesgo

Sean L cargos, K categorías y M necesidades. C5A busca y reconstruye prefijos por cargo: peor caso O(L(K+M)), además de `valid_budget`. C5B reconstruye O(K+M) entradas como máximo y realiza agregaciones por ámbito con recorridos de cargos: peor caso O(L(K+M)) comparaciones, más O(L) para el total, sin contar la validación estructural común. No se afirma una mejora asintótica del tiempo total ni O(K+M+L). Se evita reconstruir repetidamente el presupuesto, no todos los recorridos. Con cargos dispersos o pocos cargos y muchos ámbitos, los folds pueden costar más que la referencia. El conteo de reconstrucciones no predice los ExUnits de UPLC. No se introduce ordenación ni mapas autenticados; una fusión de listas ordenadas podrá investigarse si la evidencia justifica su costo adicional.

## Pruebas preparadas y de autoría

244 pruebas JS aprobadas localmente en el entorno de preparación, ejecutadas por archivo: selector 22, vectores 47, modelo agrupado 3, fixture vertical 15, saturación 85, auditoría de liquidación 42, auditoría de publicación 30. El modelo agrupado incluye 23.328 comparaciones exhaustivas en un dominio pequeño (incluye orden inverso), además de repetición, cargos ajenos, cancelación, magnitudes máximas y preservación del estado inicial. No ejecuta el código Aiken. Se integra al objetivo estándar `test-allocation`.

122 pruebas Aiken nuevas preparadas: 33 `grouped_budget`, 46 `grouped_vector`, 43 `grouped_split`. Incluyen igualdad de sucesor respecto de C5A, topes exactos, historia, límites 16/17 y 32/33, cantidades máximas, permutaciones, cargos repetidos no contiguos, mezclas de cargos válidos e inválidos, autorizaciones y la matriz adversarial anterior. Las 46 pruebas generadas usan los mismos valores esperados de JS. Las pruebas unitarias no equivalen a ExUnits de transacción. No se ejecutó Aiken ni Mesh en autoría.

## Línea base y criterios de selección

| Métrica | C3D | C5A |
|---|---:|---:|
| Specialist transporte | 15957 | 15927 |
| Registro estimado firmado | 16361 | 16331 |
| Margen de registro | 23 | 53 |
| Distributed-6 memoria | 17363553 | 17100522 |
| Distributed-6 CPU | 7457800092 | 7371525152 |
| Distributed-6 Withdraw memoria | 10989563 | 10726532 |
| Distributed-6 comisión lovelace | 2595668 | 2573821 |
| Distributed-7 memoria | 19802693 | 19508469 |
| Distributed-7 CPU | 8569320387 | 8472917331 |

Datos de ejecuciones WSL informadas, no nuevas mediciones. Parámetros registrados epoch 331, memoria 17500000, CPU 10000000000, tamaño 16384. No se verificó independientemente identidad de cost model. Los rechazos no aportaron CBOR final ni presupuesto por propósito. Comparar aceptados con aceptados y rechazos con rechazos; distinguir si cambia el tipo de medición.

Orden de gates: (1) selector y modelo JS, (2) equivalencia presupuestaria Aiken, vectores y adversariales por módulo, (3) compilar una vez y verificar hashes/tamaños nominal, C3D y C5A, (4) tamaño candidato, (5) publicación y registro sintéticos si el tamaño lo permite, (6) Distributed-6 y luego Distributed-7 si justificado. Conservar logs originales y SHA-256. No repetir 13 escenarios hasta seleccionar una variante; incluir también un caso con pocas líneas y muchos ámbitos antes de decidir. El registro de C5A sólo dispone de 53 bytes de margen: un aumento superior no se acepta sin nueva evidencia de publicabilidad. Si empeora tamaño, ExUnits o claridad sin compensación justificada, mantener C5A. No se exige que Distributed-7 entre. No usar firmas, UTxO reales ni envío. No habilita fase 1, p95/p99, recuperación, cierre, ni concurrencia.


## Resultados locales y dictamen

- 194 pruebas locales aprobadas: 72 JS y 122 Aiken.
- 23328 comparaciones del modelo agrupado.
- Compilación sin errores ni advertencias.
- Identidad de C5A preservada.

| Indicador | C5A | C5B |
|---|---:|---:|
| Specialist (bytes de transporte) | 15927 | 16105 |
| Publicación firmada estimada (bytes) | 16191 | 16369 |
| Memoria Distributed-6 | 17100522 | 17074464 |
| CPU Distributed-6 | 7371525152 | 7349641448 |
| Comisión Distributed-6 (lovelace) | 2573821 | 2573409 |

El registro inline de C5B falla durante la construcción Mesh:
16487 bytes informados frente a un máximo de 16384.
No se obtuvo CBOR final del registro.

El ahorro adicional de memoria de C5B es aproximadamente 0,152 %,
a cambio de 178 bytes adicionales de especialista.
La publicación sintética conserva solamente 15 bytes de margen.

Se preserva C5B como experimento no seleccionado.
La base de las siguientes optimizaciones será C5A, dual-budget-once.

No se midió Distributed-7 bajo C5B.
No se acredita imposibilidad de registro mediante otros mecanismos.
Se recomienda investigar por separado el registro mediante scripts
de referencia, previa verificación de las reglas del ledger y Mesh.

Evidencia: runs/GF-FIX-003F3C5B-local-summary.json.
Se preservan los dos logs originales.

Sin firma, envío, despliegue ni validación de fase 1.
La matriz diferencial completa y p95/p99 siguen pendientes.
