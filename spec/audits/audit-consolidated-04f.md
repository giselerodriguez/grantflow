# GrantFlow — Informe consolidado de pruebas y evaluación tecnológica

**Versión:** 1.0 · **Fecha:** 10-12-2026 (Argentina) · **Baseline:** implementación 04-F  
**Estado:** validación unitaria experimental; no autorizado para producción.  
**Ruta propuesta:** `spec/audits/audit-consolidated-04f.md`

## 1. Resumen ejecutivo

La implementación experimental de liquidación de GrantFlow alcanza 301 pruebas aprobadas (294 propias y 7 del scaffold GiftCard), sin errores ni advertencias en la ejecución completa. Se comprobaron predicados de apertura, custodia, autenticación de obligaciones, conservación de capital, liquidación multifinanciador, protección contra repetición de órdenes y composición de handlers en contextos sintéticos.

La optimización 04-E reduce el costo de la topología densa de 16 líneas en 11,38 % de CPU y 11,32 % de memoria en la prueba de todos los handlers, pero incrementa ligeramente el costo de los pares independientes. Los costos de rechazo también pueden aumentar. La instrumentación 04-F estima que la preparación representa entre 10,1 % y 18,1 % de CPU en las cuatro topologías de 16 líneas; persiste un costo importante de validación.

**Decisión:** congelar 04-F como línea base y priorizar una evaluación del mecanismo de liquidación Cardano en devnet. No seguir optimizando a ciegas. Mantener el trabajo de cierre y devolución como bloqueo crítico para fondos reales. La selección de Cardano continúa siendo una hipótesis experimental, no una decisión irreversible de arquitectura.

## 2. Alcance, metodología y trazabilidad

Se analizaron los once logs de Aiken disponibles desde 02 hasta 04-F, los paquetes de implementación y las auditorías previas `audit-implementation-02.md` y `audit-implementation-04b.md`. El ambiente reporta stdlib 4.0.0 y contracts-library-aiken 0.1.0. Aiken 1.1.24 y Yaci 0.12 son versiones referidas en el desarrollo; deberán confirmarse y registrarse en el ambiente de evaluación. No se inspeccionó el árbol WSL ni se verificó el commit real; no se ejecutó Aiken ni se realizaron transacciones nuevas en esta revisión.

Las mediciones son las unidades CPU/memoria del **test completo** reportadas por `aiken check`, con redondeo K/M/B decimal. No son tiempo de CPU de la computadora, bytes de RAM ni exUnits efectivos por redeemer de una transacción. Las comparaciones se hacen por módulo y nombre de prueba; los cambios en fixtures, trazas, compilación y rutas de rechazo pueden modificar el costo. No se presentan como prueba formal de equivalencia o seguridad. El anexo registra todas las pruebas de la línea base y su costo.

## 3. Evolución funcional

| Etapa | Alcance | Pruebas totales | Nuevas respecto de la anterior | Errores | Warnings |
|---|---|---:|---:|---:|---:|
| 01 | Apertura autenticada (resultado referido, sin log completo en este conjunto) | 25 | — | — | — |
| 02 | Registro y custodia | 57 | +32 | 0 | 0 |
| 02 modular | Refactor modular | 57 | +0 | 0 | 0 |
| 03-A | Registro ordenado | 87 | +30 | 0 | 0 |
| 03-B | Centinela autenticado | 98 | +11 | 0 | 0 |
| 03-C | Necesidades autenticadas | 139 | +41 | 0 | 0 |
| 04-A | Aritmética de liquidación | 175 | +36 | 0 | 0 |
| 04-B | Liquidación multifinanciador | 208 | +33 | 0 | 0 |
| 04-C | Identidad y unicidad de órdenes | 250 | +42 | 0 | 0 |
| 04-D | Composición y escalabilidad | 285 | +35 | 0 | 0 |
| 04-E | Reutilización de estados autenticados | 288 | +3 | 0 | 0 |
| 04-F | Costo de escenarios sintéticos | 301 | +13 | 0 | 0 |

El scaffold original aporta siete pruebas on-chain; las pruebas de integración GiftCard ejecutadas previamente no constituyen evidencia de integración de GrantFlow. La refactorización 02 cambia el módulo de las pruebas propias; no se cuentan esas pruebas como nuevas.

### Distribución 04-F

| Módulo | PASS |
|---|---:|
| `giftcard` | 7 |
| `grantflow/tests/obligation_registry_test` | 30 |
| `grantflow/tests/order_identity_test` | 17 |
| `grantflow/tests/order_registry_test` | 4 |
| `grantflow/tests/settlement_fixture_cost_test` | 13 |
| `grantflow/tests/settlement_state_test` | 36 |
| `project_commitment_test` | 32 |
| `project_need_test` | 41 |
| `project_opening_test` | 34 |
| `project_settlement_composition_test` | 8 |
| `project_settlement_scale_test` | 27 |
| `project_settlement_test` | 52 |

### Regresión por prueba común

| Transición | Comunes | CPU baja / igual / sube | Memoria baja / igual / sube |
|---|---:|---:|---:|
| 02 → 02 modular | 7 | 0 / 7 / 0 | 0 / 7 / 0 |
| 02 modular → 03-A | 57 | 0 / 57 / 0 | 0 / 57 / 0 |
| 03-A → 03-B | 87 | 0 / 60 / 27 | 0 / 60 / 27 |
| 03-B → 03-C | 98 | 0 / 55 / 43 | 0 / 62 / 36 |
| 03-C → 04-A | 139 | 0 / 139 / 0 | 0 / 139 / 0 |
| 04-A → 04-B | 175 | 0 / 164 / 11 | 0 / 164 / 11 |
| 04-B → 04-C | 208 | 8 / 98 / 102 | 8 / 125 / 75 |
| 04-C → 04-D | 250 | 0 / 250 / 0 | 0 / 250 / 0 |
| 04-D → 04-E | 285 | 60 / 218 / 7 | 60 / 218 / 7 |
| 04-E → 04-F | 288 | 0 / 288 / 0 | 0 / 288 / 0 |

La transición 02 → 02 modular tiene solo siete coincidencias exactas por módulo/nombre; las otras cincuenta se trasladaron de módulo. Las 250 pruebas de 04-C conservan costos en 04-D; las 288 de 04-E conservan costos en 04-F. La comparación no demuestra ausencia de cambios fuera de los casos ensayados.

## 4. Costos de operaciones representativas

CPU de pruebas positivas, tal como se reporta (M = millones, B = miles de millones).

| Operación | 02 modular | 03-B | 03-C | 04-A | 04-B | 04-C | 04-E | 04-F |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Apertura | 57.17 M | 123.69 M | 124.52 M | 124.52 M | 124.52 M | 205.08 M | 205.08 M | 205.08 M |
| Registro compromiso mint | 197.02 M | 197.03 M | 198.25 M | 198.25 M | 198.25 M | 198.25 M | 198.25 M | 198.25 M |
| Registro compromiso spend | 101.96 M | 101.96 M | 110.96 M | 110.96 M | 113.45 M | 113.64 M | 113.64 M | 113.64 M |
| Registro necesidad mint | — | — | 423.26 M | 423.26 M | 423.26 M | 423.63 M | 423.63 M | 423.63 M |
| Registro necesidad spend | — | — | 189.51 M | 189.51 M | 192.08 M | 192.46 M | 192.46 M | 192.46 M |
| Ancla 2×2 | — | — | — | — | 1.57 B | 2.26 B | 2.04 B | 2.04 B |
| Tres seguidores | — | — | — | — | 401.61 M | 641.57 M | 641.57 M | 641.57 M |

04-C incorpora registro de órdenes persistente: apertura +64,7 % CPU respecto de 04-B y ancla 2×2 +43,9 % CPU / +34,0 % memoria. La prueba de tres seguidores aumenta +59,7 % CPU; no incluye por sí sola todos los propósitos nuevos. El costo de mantener la idempotencia es real dentro de estos escenarios, no aún una tarifa de red.

## 5. Escalabilidad: 04-D frente a 04-E y 04-F

Topologías: pares independientes (L compromisos y L necesidades), fan-out (1 compromiso y L necesidades), fan-in (L compromisos y 1 necesidad), densa (2×2, 2×4, 4×4). Con L=1 existe un escenario común. En 16 pares independientes intervienen 32 estados financieros, un predecesor del registro y una política de emisión: 34 ejecuciones de scripts. En matriz densa 4×4 son 10. No se incluyen ejecuciones de otros scripts externos. No consumir la raíz durante liquidación evita una dependencia global de escritura, pero aún hay conflictos por referencias obsoletas y por el predecesor.

### 5.1 CPU (miles de millones de unidades)

| Topología | Líneas | Ancla D | Ancla E | Todos D | Todos E | Fixture F | Diferencia E−F | Δ todos E/D |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| disjoint | 1 | 1,08 | 1,06 | 1,31 | 1,29 | 0,25 | 1,04 | -1,53 % |
| disjoint | 4 | 4,06 | 4,02 | 5,17 | 5,13 | 0,75 | 4,38 | -0,77 % |
| fan_out | 4 | 2,91 | 2,73 | 3,61 | 3,43 | 0,60 | 2,83 | -4,99 % |
| fan_in | 4 | 2,68 | 2,51 | 3,37 | 3,21 | 0,55 | 2,66 | -4,75 % |
| dense | 4 | 2,41 | 2,19 | 2,98 | 2,76 | 0,51 | 2,25 | -7,38 % |
| disjoint | 8 | 10,21 | 10,20 | 13,38 | 13,38 | 1,62 | 11,76 | 0,00 % |
| fan_out | 8 | 6,25 | 5,87 | 7,93 | 7,55 | 1,19 | 6,36 | -4,79 % |
| fan_in | 8 | 5,41 | 5,09 | 7,09 | 6,77 | 1,02 | 5,75 | -4,51 % |
| dense | 8 | 4,35 | 3,85 | 5,48 | 4,97 | 0,91 | 4,06 | -9,31 % |
| disjoint | 16 | 29,99 | 30,28 | 40,27 | 40,55 | 4,10 | 36,45 | 0,70 % |
| fan_out | 16 | 15,97 | 15,29 | 20,87 | 20,19 | 2,84 | 17,35 | -3,26 % |
| fan_in | 16 | 12,93 | 12,44 | 17,84 | 17,34 | 2,24 | 15,10 | -2,80 % |
| dense | 16 | 7,60 | 6,48 | 9,84 | 8,72 | 1,58 | 7,14 | -11,38 % |

### 5.2 Memoria (millones de unidades)

| Topología | Líneas | Ancla D | Ancla E | Todos D | Todos E | Fixture F | Diferencia E−F | Δ todos E/D |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| disjoint | 1 | 2,68 | 2,62 | 3,26 | 3,21 | 0,65 | 2,56 | -1,53 % |
| disjoint | 4 | 10,26 | 10,11 | 13,21 | 13,05 | 2,03 | 11,02 | -1,21 % |
| fan_out | 4 | 7,11 | 6,61 | 9,00 | 8,50 | 1,55 | 6,95 | -5,56 % |
| fan_in | 4 | 6,69 | 6,27 | 8,58 | 8,16 | 1,48 | 6,68 | -4,90 % |
| dense | 4 | 5,89 | 5,33 | 7,45 | 6,89 | 1,33 | 5,56 | -7,52 % |
| disjoint | 8 | 26,16 | 26,01 | 34,65 | 34,50 | 4,57 | 29,93 | -0,43 % |
| fan_out | 8 | 15,22 | 14,19 | 19,94 | 18,91 | 3,18 | 15,73 | -5,17 % |
| fan_in | 8 | 13,54 | 12,72 | 18,26 | 17,44 | 2,82 | 14,62 | -4,49 % |
| dense | 8 | 10,49 | 9,20 | 13,71 | 12,42 | 2,34 | 10,08 | -9,41 % |
| disjoint | 16 | 77,81 | 78,15 | 105,60 | 105,94 | 12,07 | 93,87 | 0,32 % |
| fan_out | 16 | 39,08 | 37,12 | 53,20 | 51,24 | 7,96 | 43,28 | -3,68 % |
| fan_in | 16 | 32,46 | 31,17 | 46,58 | 45,29 | 6,43 | 38,86 | -2,77 % |
| dense | 16 | 18,07 | 15,27 | 24,82 | 22,01 | 4,13 | 17,88 | -11,32 % |

La resta E−F es descriptiva, no una medición aislada de validadores: los tests de fixture verifican dimensiones, y compilación/evaluación pueden diferir. No usar la resta para afirmar que un lote entra o no en un límite de protocolo. La fila de 17 líneas corresponde a un rechazo esperado, no a una medición de capacidad válida. No confundir memoria de Plutus con RAM.

### 5.3 Costos de rechazo

| Caso | CPU D | CPU E | Variación |
|---|---:|---:|---:|
| `rejects_missing_need_input` | 559.08 M | 850.32 M | 52,09 % |
| `rejects_ineligible_category` | 678.46 M | 960.30 M | 41,54 % |
| `rejects_foreign_need` | 652.06 M | 880.44 M | 35,02 % |
| `rejects_replay_on_actual_successors` | 915.41 M | 968.87 M | 5,84 % |
| `rejects_negative_line` | 1.06 B | 529.01 M | -50,09 % |
| `rejects_extra_protocol_input` | 1.49 B | 627.35 M | -57,90 % |

El camino inválido requiere un presupuesto de análisis propio. No interpretar un mayor costo de rechazo unitario como ataque de denegación de servicio demostrado; evaluar comportamiento del constructor, evaluador, nodo y colateral según la fase de rechazo.

## 6. Hallazgos y acciones correctivas

Los identificadores GF-A y GF-B conservan trazabilidad con auditorías anteriores. El estado «mitigado unitariamente» no implica cierre del hallazgo en ledger.

| ID | Prioridad | Estado a 04-F | Acción / evidencia requerida |
|---|---|---|---|
| GF-A01 / GF-B08 | Crítica producción | Abierto | Implementar cierre irreversible, devolución al titular, recuperación de depósitos, contabilización y pruebas de disponibilidad. Prohibir fondos reales. |
| GF-A02 / GF-B03 | Alta | Abierto | Medir min ADA por salida y efecto de datums crecientes; top-up autorizado y separado del principal; pagos pequeños sin redondear ni perder dinero. |
| GF-A03 / GF-B02 | Alta | Abierto | Perfil normativo explícito, cerrado y versionado; rechazar restricciones no soportadas; hash de acuerdo no prueba su semántica. |
| GF-A04 | Media | Decisión pendiente | Distinguir titular del saldo, aportante y pagador de depósitos/fees; permitir patrocinio solo con reglas expresas. |
| GF-A05 / GF-B05 | Alta | Parcial | 04-D incorpora composición y balance sintético; siguen pendientes ledger, firmas reales, colateral, cambio, fee, min ADA y transacciones inválidas controladas. Revisar también fixtures de registro anteriores. |
| GF-A06 / GF-B04 | Alta | Parcial | 04-D/E/F establecen curvas y estimación de fixture; falta exUnits reales, CBOR y límites de capacidad por topología. |
| GF-A07 / GF-B07 | Media | Abierto | Medir conflictos de raíz y predecesores, estados compartidos/disjuntos, reintentos y reconciliación. |
| GF-A08 | Alta | Parcial | Registro económico de obligaciones implementado en 03; unicidad bajo referencia canónica y política. Aún falta idempotencia de registro de compromisos, normalización institucional y detección externa. |
| GF-A09 | Media | Abierto | Separar admisión, aprobación y titularidad; disponibilidad ante pérdida de claves y revocación. |
| GF-A10 | Alta producción | Abierto | Estrategia de migración/versionado: cambiar el script puede cambiar dirección y política; no recuperar fondos por simple recompilación. |
| GF-B01 | Alta | Mitigado unitariamente | 04-C registra identificador económico y hash; 04-D rechaza la misma orden sobre sucesores, acepta otra legítima. Falta comprobar ledger, idempotencia off-chain y asignación institucional de ID. |
| GF-B06 | Media | Mitigado unitariamente | Orden canónico de líneas semánticas; referencias técnicas separadas. Pendientes vectores interoperables, normalización y autorización semántica independiente. |
| GF-B09 | Media | Parcial | 04-D/E amplían escenarios y composición. Agregar generativas, invariantes de secuencias, mutaciones coherentes y causas de rechazo específicas. |
| GF-B10 | Media | Parcial | 04-E separa coordinación, participantes y autenticación de salidas. Mantener límites claros; revisar duplicación y dependencia al cambiar código. |
| GF-C01 (nuevo) | Alta | Abierto | Aumenta CPU de rechazo para necesidad ausente/categoría inválida/proyecto ajeno. Evaluar chequeos baratos antes de decodificaciones costosas sin debilitar autenticación. |
| GF-C02 (nuevo) | Alta | Abierto | Capacidad depende de participantes, entradas, salidas, redeemers, tamaños, no solo líneas. Medir el presupuesto antes de elegir tamaño máximo. |
| GF-C03 (nuevo) | Alta | Abierto | Registro persistente de órdenes incrementa almacenamiento, min ADA y contención de intervalos; estudiar recuperación segura únicamente tras cierre irreversible y conservación de trazabilidad. |
| GF-C04 (nuevo) | Media | Abierto | La prueba de fixture no aísla exactamente exUnits. Evaluar cada redeemer en contexto real y registrar versión del cost model. |

## 7. Criterios técnicos permanentes

| Dimensión | Evaluación | Próxima evidencia |
|---|---|---|
| Arquitectura | Núcleos conceptualmente separados; adaptador Cardano experimental | Comparación de interfaces y adaptador PostgreSQL equivalente |
| Contratos | Cumplimiento parcial; perfil de categoría única y firmas de transacción | Contratos explícitos, vectores de serialización y autorización |
| Seguridad | Cobertura unitaria relevante; no auditoría independiente ni prueba formal | Composición real, adversarial, propiedades y devolución |
| Fan-out | Cero llamadas externas dentro del script; múltiples ejecuciones locales | Número de redeemers y llamadas RPC/indexer por solicitud, caché y batching |
| SQL | No evaluado | Índices, cardinalidad, EXPLAIN (ANALYZE, BUFFERS), filas y N+1 en indexer/adaptador SQL |
| Latencia | Sin p95/p99 de operación real | Medir construcción, evaluación, firmas, envío, inclusión, confirmación, indexación; no impactar sitio público |
| Concurrencia | Raíz referenciada; conflictos por estados y registro de órdenes | Carga concurrente disjunta y compartida, tasa de conflicto/reintento |
| Complejidad | O(P·L) agregación y O(L·P) búsqueda de participantes; O(P·O), O(N·O), O(P·R) recorridos restantes | Medir con tamaños controlados; comparar índices/hints verificados, no asumir acceso O(1) en listas |
| Modularidad/cohesión/acoplamiento | Separación mejorada en 04-E | Evitar dependencias circulares, abstraer solo con beneficio medido |
| Independencia tecnológica | Cardano no define el modelo general | Mantener restricciones técnicas fuera del Allocation Engine y Governance Model |

## 8. Plan de evaluación de Cardano (fase experimental)

**Objetivo:** comprobar la viabilidad del mecanismo eUTxO bajo las garantías de GrantFlow, no volver a ejecutar indefinidamente pruebas de funciones. La red local ejecuta reglas del ledger configurado; no reproduce automáticamente los parámetros, carga ni finalización de una red pública.

### 8.1 Congelar y reproducir

1. Registrar commit, estado del árbol, versión de Aiken, MeshJS, cardano-node, cardano-cli, Yaci y Docker; SHA-256 del blueprint, política aplicada y configuración de red. No mezclar optimizaciones ni cambiar semántica durante la comparación.
2. Levantar devnet local existente; confirmar red privada, saldos de prueba, genesis, era, slot/block time, tip y parámetros efectivos. No usar credenciales o fondos de producción.
3. Guardar JSON de parámetros reales: maxTxSize, maxTxExecutionUnits (steps/memory), maxBlockExecutionUnits, costModels, prices, minFeeA/B, costo por byte de UTxO, collateralPercentage, límites de colateral, maxValueSize y costos de reference scripts si aplican. Capturar fecha y origen.
4. Construir transacciones GrantFlow reales: abrir proyecto, registrar compromisos y necesidades y liquidar. Reutilizar la infraestructura del scaffold, no el contrato GiftCard. Usar claves descartables y fondos de devnet.

### 8.2 Matriz experimental

| Caso | Configuración | Resultado esperado / medición |
|---|---|---|
| C-01 | Transferencia ADA sin script | Baseline de bytes, fees, latencia de red |
| C-02 | OpenProject | Raíz y dos centinelas auténticos; costo y capital inmovilizado |
| C-03 | RegisterCommitment | Custodia real, NFT, contador, fee, cambio y colateral |
| C-04 | RegisterNeed | Unicidad económica, predecesor y necesidad auténticos |
| C-05 | Settlement 1×1 | Primer pago confirmado, saldo y recibo exactos |
| C-06 | Settlement 2×2 | Cuatro líneas, dos firmas y mismo destinatario; verificar pagos distintos |
| C-07 | Repetición sobre sucesores | Rechazo de mismo ID, aceptación de nuevo ID con importes legítimos |
| C-08 | 4, 8, 16 líneas por topología | Evaluar, identificar primer límite; enviar solo si válido y dentro del presupuesto |
| C-09 | Fee, min ADA, colateral y depósitos | Distinguir límites de construcción, evaluación, fase 1, fase 2 y confirmación |
| C-10 | Firmas ausentes, pago incorrecto, ancla inválida | Rechazo y conservación de estados financieros; registrar consecuencias de colateral si procede |
| C-11 | Dos operaciones simultáneas | Disjuntas y compartidas; conflictos, raíz y predecesor; reconciliación |
| C-12 | Costos de infraestructura | RPC, indexer, construcción, almacenamiento, CPU/RAM local, latencia por etapa |

Para escenarios de rendimiento, registrar por cada ejecución: ID del escenario, commit, topología, L/C/N, entradas/salidas/referencias/redeemers/firmantes, bytes CBOR firmado, exUnits evaluados y declarados por propósito y sumados, fee, colateral, min ADA por salida, capital bloqueado, resultado de evaluación/envío/inclusión, tx hash, errores y tiempos. No guardar claves ni mnemonics. Para latencia y concurrencia, comenzar con repeticiones controladas y ampliar muestra (por ejemplo 100 o más por escenario viable) antes de interpretar p99; publicar tamaño muestral, percentiles y condiciones. Medir p95/p99 de la app por separado del tiempo de confirmación. No presentar latencia devnet como latencia mainnet.

### 8.3 Criterios de capacidad y decisión

Calcular utilización CPU = suma de steps declarados / maxTxExecutionUnits.steps, memoria análoga, y bytes / maxTxSize. Registrar además costos evaluados y margen entre presupuesto evaluado y declarado. Comprobar simultáneamente límites de tamaño, ejecución y reglas de saldo/valor. Propuesta experimental: margen inicial del 20 % bajo cada máximo para seleccionar lotes, no un requisito de dominio ni garantía de inclusión. El tamaño de lote será dependiente de la forma y parámetros de red. No dividir una operación económicamente indivisible para forzar su ejecución. Si la plataforma impide atomicidad requerida, registrarlo como limitación tecnológica.

Primero se mide 04-F sin cambios; solo después se optimizan los cuellos detectados y se repite exactamente la matriz. Completar devolución y cierre antes de cualquier uso con valor real. Posteriormente verificar en Preprod con fondos de prueba y comparar con PostgreSQL bajo las mismas invariantes, aislamiento, autorización, atomicidad, idempotencia y carga. La comparación debe reconocer diferencias de confianza y disponibilidad, no reducirse a TPS.

## 9. Incidencia de ejecución local

El filtro `aiken check -m settlement_fixture_cost_test` no seleccionó pruebas; el compilador sugirió `aiken check -m "settlement_fixture_cost_test.{..}"`. El intento con `/usr/bin/time -v` duró 15,58 s, CPU 1185 %, máximo RSS 61.648 KiB (~60,2 MiB), cero swaps. Corresponde a compilación con cero pruebas seleccionadas; no representa la suite completa. El check posterior completo aprobó 301 pruebas y es el baseline utilizado.

## 10. Fuentes y evidencia reproducible

### 10.1 Logs originales (SHA-256 de los archivos recibidos)

| Etapa | Archivo | SHA-256 |
|---|---|---|
| 02 | `Texto pegado(4).txt` | `f643c193afdb5828e5b4c1e94ccbc268eb7878c42e41862c93da91e4e67b6b81` |
| 02 modular | `Texto pegado(5).txt` | `28e30039121d31f34a7d248e39bd3934d95ef781030bc8bd905b2d09169e2c6a` |
| 03-A | `Texto pegado(6).txt` | `3a7081c5b879d7128d384b8e8267e92dfcb91f3f7aee1d592709a2031130fb38` |
| 03-B | `Texto pegado(7).txt` | `a0adb44bff229c5d98c623fc37580d374999dcad3e54f0aaa5f91dcd42ead716` |
| 03-C | `Texto pegado(8).txt` | `d9a6bfc5d1611a54f2b22a5c5e2e15157fa23d365f4edcdfc5b7d172d91ddf1a` |
| 04-A | `Texto pegado(9).txt` | `6a835999094bcb543319db17a638cb7ede259798e1fd8548b45d47a445bdf238` |
| 04-B | `Texto pegado(10).txt` | `09d03842ce40ecb2ed9bd16d4ffe88b0a5a032d70ef35c7eac8d4c83c2285cfb` |
| 04-C | `Texto pegado(20261211-010519).txt` | `09cf8c0f357aee0ac36af74f351b9377c99d88cee4b611f169b93f80f1f2f7f3` |
| 04-D | `Texto pegado(20261211-011646).txt` | `829e46dc99dbf6afd7288dd502421bcad77f6bdc925a06439a24604c0e6d6717` |
| 04-E | `Texto pegado(20261211-012349).txt` | `4228df00a3c2d949d204892e412b24362c5a3a5614bc4d231ac267f53e22baf3` |
| 04-F | `Texto pegado(20261211-013030).txt` | `2b12ee8caf2be338c4f23793141c9e310a363cae4ea96b7d0b3da9c5138944b5` |

### 10.2 Referencias técnicas consultadas

- [Cardano Developer Portal — redes locales Yaci](https://developers.cardano.org/docs/get-started/networks/development-networks/yaci-devkit/): parámetros configurables y diferencias con redes públicas.
- [Cardano Developer Experience — Yaci DevKit](https://devex.intersectmbo.org/docs/how-to-guide/advanced/yaci-devkit/): configuración local y consulta de parámetros.
- [Cardano Developer Portal — optimización](https://developers.cardano.org/docs/developers/onboarding/lectures/advanced/optimization/): presupuestos por propósito y tamaño.
- [Cardano Developer Portal — comisiones](https://developers.cardano.org/docs/learn/core-concepts/fees/): tarifas por tamaño, ejecución y scripts de referencia.
- [Mesh — Yaci](https://meshjs.dev/yaci/getting-started): endpoint local de consulta de parámetros, sujeto a configuración del scaffold.

## Anexo A. Inventario completo de 04-F

Los 301 resultados siguientes son los nombres y mediciones tal como se extrajeron del log final. Todos PASS; un test negativo PASS significa que la condición de rechazo prevista por el test se cumplió, no que se haya demostrado la causa exacta de rechazo en el ledger.


### `giftcard`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `success_mint` | 41.21 K | 13.75 M |
| `fail_mint_with_wrong_amount` | 40.81 K | 13.66 M |
| `fail_mint_without_param_utxo` | 42.70 K | 14.18 M |
| `success_burn_and_redeem_when_live` | 147.75 K | 47.33 M |
| `fail_redeem_when_paused` | 125.55 K | 40.54 M |
| `fail_redeem_without_settings_reference` | 21.12 K | 5.47 M |
| `fail_redeem_with_wrong_amount` | 127.11 K | 41.07 M |

### `grantflow/tests/obligation_registry_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_empty_registry` | 35.10 K | 13.69 M |
| `accepts_first_position` | 39.67 K | 15.39 M |
| `accepts_middle_position` | 45.46 K | 17.23 M |
| `accepts_last_position` | 42.30 K | 15.90 M |
| `accepts_zero_key` | 39.67 K | 15.39 M |
| `accepts_max_key_in_empty_registry` | 35.10 K | 13.69 M |
| `accepts_zero_key_in_empty_registry` | 35.10 K | 13.69 M |
| `rejects_equal_lower_bound` | 36.72 K | 11.28 M |
| `rejects_equal_upper_bound` | 39.42 K | 12.28 M |
| `rejects_duplicate_first_key` | 33.62 K | 10.65 M |
| `rejects_duplicate_last_key` | 34.88 K | 10.67 M |
| `rejects_key_below_lower_bound` | 36.72 K | 11.28 M |
| `rejects_key_above_upper_bound` | 39.42 K | 12.28 M |
| `rejects_inverted_existing_interval` | 36.72 K | 11.28 M |
| `rejects_equal_existing_bounds` | 39.42 K | 12.28 M |
| `rejects_empty_new_key` | 15.74 K | 4.51 M |
| `rejects_short_new_key` | 15.74 K | 4.51 M |
| `rejects_long_new_key` | 15.74 K | 4.51 M |
| `rejects_malformed_lower_key` | 24.67 K | 7.10 M |
| `rejects_malformed_upper_key` | 25.64 K | 7.83 M |
| `rejects_second_sentinel` | 6.46 K | 1.61 M |
| `rejects_changed_predecessor_key` | 42.02 K | 14.37 M |
| `rejects_unchanged_predecessor_link` | 42.02 K | 14.37 M |
| `rejects_dropped_successor` | 44.87 K | 16.45 M |
| `rejects_replaced_successor` | 44.87 K | 16.67 M |
| `rejects_fabricated_tail_link` | 41.71 K | 15.35 M |
| `rejects_sentinel_replaced_by_key` | 32.89 K | 11.25 M |
| `rejects_wrong_link_to_new_node` | 42.02 K | 14.37 M |
| `accepts_successive_disjoint_insertions` | 160.30 K | 60.32 M |
| `rejects_reinsertion_after_link_update` | 116.31 K | 40.15 M |

### `grantflow/tests/order_identity_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_valid_order_identity` | 15.58 K | 11.37 M |
| `rejects_empty_order_namespace` | 4.74 K | 1.20 M |
| `rejects_empty_order_reference` | 9.75 K | 2.86 M |
| `order_identity_distinguishes_namespace` | 6.00 K | 15.05 M |
| `order_identity_distinguishes_reference` | 6.01 K | 15.26 M |
| `order_identity_preserves_field_boundaries` | 6.00 K | 14.38 M |
| `receipt_domain_is_distinct` | 13.74 K | 31.72 M |
| `accepts_strictly_ordered_economic_lines` | 28.89 K | 9.26 M |
| `rejects_duplicate_economic_pair` | 25.00 K | 7.93 M |
| `rejects_reverse_economic_order` | 23.81 K | 7.52 M |
| `rejects_nonpositive_economic_line` | 13.10 K | 3.84 M |
| `content_binds_amount` | 19.36 K | 70.40 M |
| `content_binds_recipient` | 24.14 K | 72.06 M |
| `content_binds_agreement` | 21.75 K | 71.23 M |
| `content_binds_evidence` | 25.34 K | 72.47 M |
| `content_binds_project` | 19.53 K | 69.70 M |
| `content_binds_order_id` | 16.38 K | 62.08 M |

### `grantflow/tests/order_registry_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_insertion_between_existing_order_receipts` | 525.03 K | 232.53 M |
| `rejects_changed_historical_receipt_hash` | 469.19 K | 201.36 M |
| `rejects_dropped_order_successor` | 525.49 K | 231.45 M |
| `rejects_changed_historical_deposit` | 466.19 K | 197.84 M |

### `grantflow/tests/settlement_fixture_cost_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `fixture_disjoint_1` | 654.89 K | 248.59 M |
| `fixture_disjoint_4` | 2.03 M | 746.91 M |
| `fixture_fan_out_4` | 1.55 M | 600.86 M |
| `fixture_fan_in_4` | 1.48 M | 549.34 M |
| `fixture_dense_4` | 1.33 M | 513.31 M |
| `fixture_disjoint_8` | 4.57 M | 1.62 B |
| `fixture_fan_out_8` | 3.18 M | 1.19 B |
| `fixture_fan_in_8` | 2.82 M | 1.02 B |
| `fixture_dense_8` | 2.34 M | 905.53 M |
| `fixture_disjoint_16` | 12.07 M | 4.10 B |
| `fixture_fan_out_16` | 7.96 M | 2.84 B |
| `fixture_fan_in_16` | 6.43 M | 2.24 B |
| `fixture_dense_16` | 4.13 M | 1.58 B |

### `grantflow/tests/settlement_state_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_valid_commitment` | 51.60 K | 19.45 M |
| `accepts_valid_need` | 34.57 K | 12.37 M |
| `accepts_partial_debit` | 96.98 K | 39.10 M |
| `accepts_full_remaining_debit` | 104.15 K | 42.02 M |
| `accepts_partial_credit` | 60.52 K | 24.13 M |
| `accepts_full_remaining_credit` | 60.52 K | 24.13 M |
| `accepts_successive_debits` | 195.57 K | 78.65 M |
| `accepts_successive_credits` | 123.05 K | 48.76 M |
| `rejects_zero_debit` | 57.66 K | 21.56 M |
| `rejects_negative_debit` | 57.76 K | 21.58 M |
| `rejects_excess_debit` | 87.49 K | 33.10 M |
| `rejects_zero_credit` | 36.77 K | 12.95 M |
| `rejects_negative_credit` | 36.77 K | 12.95 M |
| `rejects_excess_credit` | 42.35 K | 15.10 M |
| `rejects_invalid_conservation` | 67.55 K | 25.15 M |
| `rejects_negative_balance_even_if_conserved` | 50.25 K | 17.77 M |
| `rejects_negative_disbursement_even_if_conserved` | 42.51 K | 14.64 M |
| `rejects_negative_refund_even_if_conserved` | 46.96 K | 16.49 M |
| `rejects_debit_after_refund` | 72.17 K | 26.80 M |
| `rejects_overpaid_initial_need` | 41.82 K | 14.57 M |
| `rejects_negative_initial_paid` | 33.98 K | 11.57 M |
| `rejects_changed_funder` | 101.53 K | 40.67 M |
| `rejects_changed_commitment_id` | 100.34 K | 40.25 M |
| `rejects_changed_commitment_deposit` | 113.59 K | 45.05 M |
| `rejects_wrong_debit_accounting` | 108.71 K | 43.40 M |
| `rejects_changed_commitment_agreement` | 102.73 K | 41.08 M |
| `rejects_changed_need_recipient` | 68.56 K | 26.92 M |
| `rejects_changed_need_limit` | 68.63 K | 27.07 M |
| `rejects_changed_need_identity` | 63.78 K | 25.26 M |
| `rejects_changed_need_deposit` | 74.18 K | 29.00 M |
| `rejects_changed_need_evidence` | 69.76 K | 27.33 M |
| `accepts_matching_category` | 8.10 K | 2.87 M |
| `rejects_different_category` | 13.36 K | 4.55 M |
| `rejects_cross_project` | 7.31 K | 2.15 M |
| `rejects_changed_commitment_category` | 103.93 K | 41.47 M |
| `rejects_changed_need_category` | 64.97 K | 25.65 M |

### `project_commitment_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_registration_mint` | 519.63 K | 198.25 M |
| `accepts_registration_spend` | 284.52 K | 113.64 M |
| `rejects_registration_without_admission` | 170.77 K | 63.05 M |
| `rejects_registration_without_funder` | 171.39 K | 64.67 M |
| `rejects_registration_zero_principal` | 171.20 K | 64.40 M |
| `rejects_registration_zero_deposit` | 171.49 K | 65.19 M |
| `rejects_registration_empty_category` | 171.88 K | 66.38 M |
| `rejects_registration_invalid_agreement_hash` | 171.58 K | 65.57 M |
| `rejects_registration_reference_only_root` | 192.24 K | 70.55 M |
| `rejects_registration_fake_root` | 234.91 K | 82.96 M |
| `rejects_registration_root_in_closing` | 319.23 K | 113.48 M |
| `rejects_registration_wrong_token_identity` | 360.85 K | 143.12 M |
| `rejects_registration_extra_mint` | 361.43 K | 138.78 M |
| `rejects_registration_missing_successor` | 424.58 K | 162.43 M |
| `rejects_registration_unchanged_counter` | 488.13 K | 186.81 M |
| `rejects_registration_double_increment` | 509.85 K | 193.94 M |
| `rejects_registration_root_deposit_changed` | 509.39 K | 192.52 M |
| `rejects_registration_missing_commitment` | 446.23 K | 170.38 M |
| `rejects_registration_wrong_custody` | 609.17 K | 227.67 M |
| `rejects_registration_wrong_refund_owner` | 600.83 K | 228.69 M |
| `rejects_registration_wrong_initial_balance` | 631.18 K | 246.61 M |
| `rejects_registration_wrong_commitment_address` | 562.04 K | 210.99 M |
| `rejects_registration_duplicate_commitment` | 592.82 K | 219.00 M |
| `rejects_registration_spend_without_mint` | 276.45 K | 104.69 M |
| `rejects_registration_spend_with_foreign_policy` | 277.06 K | 113.09 M |
| `rejects_registration_spend_fake_root` | 298.33 K | 113.07 M |
| `rejects_registration_spend_wrong_identity` | 297.04 K | 124.41 M |
| `accepts_second_registration_mint` | 650.65 K | 260.46 M |
| `rejects_registration_wrong_root_address` | 277.07 K | 97.28 M |
| `rejects_registration_extra_asset_in_commitment` | 610.03 K | 226.98 M |
| `rejects_registration_nonzero_disbursement` | 630.65 K | 246.45 M |
| `rejects_registration_nonzero_refund` | 630.65 K | 246.45 M |

### `project_need_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_initial_need_mint` | 1.02 M | 423.63 M |
| `accepts_initial_need_spend` | 418.65 K | 192.46 M |
| `accepts_first_need_before_existing` | 1.03 M | 426.01 M |
| `accepts_middle_need` | 1.05 M | 460.41 M |
| `accepts_last_need` | 1.04 M | 458.03 M |
| `accepts_non_sentinel_spend` | 431.44 K | 212.42 M |
| `identity_stable_after_price_or_evidence_change` | 17.60 K | 17.49 M |
| `token_domains_are_distinct` | 10.54 K | 19.27 M |
| `rejects_duplicate_at_lower_bound` | 701.38 K | 321.77 M |
| `rejects_duplicate_at_upper_bound` | 805.05 K | 330.50 M |
| `rejects_need_without_approval` | 278.21 K | 125.21 M |
| `rejects_zero_limit` | 278.93 K | 127.49 M |
| `rejects_empty_category` | 278.40 K | 126.04 M |
| `rejects_empty_namespace` | 257.52 K | 120.39 M |
| `rejects_empty_reference` | 277.93 K | 124.73 M |
| `rejects_wrong_recipient_length` | 299.29 K | 131.67 M |
| `rejects_wrong_evidence_length` | 299.69 K | 132.74 M |
| `rejects_zero_node_deposit` | 300.11 K | 133.85 M |
| `rejects_zero_need_deposit` | 300.49 K | 134.82 M |
| `rejects_missing_root_reference` | 362.86 K | 169.08 M |
| `rejects_closed_project_reference` | 489.82 K | 211.99 M |
| `rejects_predecessor_reference_only` | 553.44 K | 234.53 M |
| `rejects_extra_project_input` | 574.21 K | 241.98 M |
| `rejects_fake_predecessor_token` | 553.46 K | 235.71 M |
| `rejects_need_mint_only` | 363.91 K | 181.51 M |
| `rejects_node_mint_only` | 363.91 K | 181.52 M |
| `rejects_extra_mint` | 384.28 K | 176.94 M |
| `rejects_missing_need_output` | 976.78 K | 420.04 M |
| `rejects_missing_inserted_node` | 806.66 K | 340.64 M |
| `rejects_unchanged_predecessor_link` | 955.94 K | 401.02 M |
| `rejects_dropped_successor_link` | 1.02 M | 439.09 M |
| `rejects_predecessor_deposit_reduction` | 976.44 K | 408.89 M |
| `rejects_need_spend_without_mint` | 420.83 K | 192.71 M |
| `rejects_need_spend_with_wrong_key` | 414.88 K | 185.29 M |
| `rejects_need_spend_with_fake_datum` | 362.62 K | 164.24 M |
| `rejects_need_nonzero_paid` | 1.18 M | 506.47 M |
| `rejects_need_changed_recipient` | 1.19 M | 506.88 M |
| `rejects_need_changed_limit` | 1.18 M | 506.06 M |
| `rejects_need_changed_category` | 1.18 M | 505.62 M |
| `rejects_need_wrong_address` | 1.12 M | 472.83 M |
| `rejects_need_extra_value` | 1.17 M | 491.71 M |

### `project_opening_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_valid_opening` | 634.56 K | 205.08 M |
| `rejects_missing_seed` | 148.21 K | 41.62 M |
| `rejects_reference_only_seed` | 148.37 K | 42.02 M |
| `rejects_missing_opener` | 169.52 K | 49.62 M |
| `rejects_wrong_opener` | 169.65 K | 50.04 M |
| `rejects_wrong_quantity` | 253.23 K | 77.65 M |
| `rejects_wrong_token_name` | 273.84 K | 82.79 M |
| `rejects_additional_mint` | 253.16 K | 77.15 M |
| `rejects_wrong_address` | 684.94 K | 211.27 M |
| `rejects_missing_root` | 336.38 K | 96.77 M |
| `rejects_duplicate_root` | 420.61 K | 120.66 M |
| `rejects_nonzero_commitment_count` | 722.79 K | 227.48 M |
| `rejects_wrong_phase` | 721.60 K | 227.06 M |
| `rejects_wrong_agreement` | 720.40 K | 226.57 M |
| `rejects_missing_datum` | 716.38 K | 224.54 M |
| `rejects_wrong_deposit` | 723.23 K | 227.61 M |
| `rejects_extra_asset_in_root` | 744.16 K | 231.96 M |
| `rejects_unknown_spend_action` | 147.82 K | 40.64 M |
| `rejects_missing_registry_mint` | 252.96 K | 76.04 M |
| `rejects_double_registry_mint` | 273.42 K | 81.48 M |
| `rejects_missing_sentinel_output` | 378.26 K | 109.90 M |
| `rejects_duplicate_sentinel_output` | 524.37 K | 149.45 M |
| `rejects_sentinel_wrong_address` | 482.59 K | 139.23 M |
| `rejects_sentinel_wrong_project` | 524.55 K | 155.16 M |
| `rejects_sentinel_existing_link` | 504.36 K | 151.70 M |
| `rejects_sentinel_nonempty_key` | 504.36 K | 151.70 M |
| `rejects_sentinel_wrong_deposit` | 524.55 K | 155.16 M |
| `rejects_sentinel_extra_asset` | 545.31 K | 160.48 M |
| `rejects_sentinel_missing_datum` | 504.30 K | 150.81 M |
| `rejects_missing_order_registry_mint` | 252.90 K | 76.52 M |
| `rejects_double_order_registry_mint` | 253.03 K | 77.01 M |
| `rejects_missing_order_registry_output` | 482.82 K | 146.84 M |
| `rejects_nonempty_order_sentinel` | 651.25 K | 201.82 M |
| `rejects_order_sentinel_with_content` | 651.34 K | 202.05 M |

### `project_settlement_composition_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_all_handlers_one_line` | 3.86 M | 1.49 B |
| `accepts_all_handlers_two_by_two` | 7.96 M | 3.10 B |
| `accepts_second_distinct_order_on_actual_successors` | 8.52 M | 3.32 B |
| `replay_fixture_uses_updated_outputs_and_conserves_assets` | 2.63 M | 969.69 M |
| `rejects_replay_on_actual_successors` | 2.46 M | 968.87 M |
| `rejects_unlisted_input_even_with_correct_follower` | 1.46 M | 592.37 M |
| `accepts_reordered_outputs` | 7.00 M | 2.81 B |
| `unlisted_follower_passes_local_check_but_requires_anchor` | 1.67 M | 591.97 M |

### `project_settlement_scale_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `scale_anchor_disjoint_1` | 2.62 M | 1.06 B |
| `scale_all_disjoint_1` | 3.21 M | 1.29 B |
| `scale_anchor_disjoint_4` | 10.11 M | 4.02 B |
| `scale_all_disjoint_4` | 13.05 M | 5.13 B |
| `scale_anchor_fan_out_4` | 6.61 M | 2.73 B |
| `scale_all_fan_out_4` | 8.50 M | 3.43 B |
| `scale_anchor_fan_in_4` | 6.27 M | 2.51 B |
| `scale_all_fan_in_4` | 8.16 M | 3.21 B |
| `scale_anchor_dense_4` | 5.33 M | 2.19 B |
| `scale_all_dense_4` | 6.89 M | 2.76 B |
| `scale_anchor_disjoint_8` | 26.01 M | 10.20 B |
| `scale_all_disjoint_8` | 34.50 M | 13.38 B |
| `scale_anchor_fan_out_8` | 14.19 M | 5.87 B |
| `scale_all_fan_out_8` | 18.91 M | 7.55 B |
| `scale_anchor_fan_in_8` | 12.72 M | 5.09 B |
| `scale_all_fan_in_8` | 17.44 M | 6.77 B |
| `scale_anchor_dense_8` | 9.20 M | 3.85 B |
| `scale_all_dense_8` | 12.42 M | 4.97 B |
| `scale_anchor_disjoint_16` | 78.15 M | 30.28 B |
| `scale_all_disjoint_16` | 105.94 M | 40.55 B |
| `scale_anchor_fan_out_16` | 37.12 M | 15.29 B |
| `scale_all_fan_out_16` | 51.24 M | 20.19 B |
| `scale_anchor_fan_in_16` | 31.17 M | 12.44 B |
| `scale_all_fan_in_16` | 45.29 M | 17.34 B |
| `scale_anchor_dense_16` | 15.27 M | 6.48 B |
| `scale_all_dense_16` | 22.01 M | 8.72 B |
| `rejects_seventeen_lines` | 9.30 M | 3.27 B |

### `project_settlement_test`

| Prueba | Memoria | CPU |
|---|---:|---:|
| `accepts_two_funders_two_needs` | 4.73 M | 2.04 B |
| `accepts_all_three_followers` | 1.54 M | 641.57 M |
| `rejects_missing_funder` | 3.69 M | 1.60 B |
| `rejects_empty_batch` | 797.23 K | 383.88 M |
| `rejects_duplicate_line` | 2.48 M | 1.12 B |
| `rejects_negative_line` | 1.15 M | 529.01 M |
| `rejects_zero_line` | 1.15 M | 529.01 M |
| `rejects_missing_reference_root` | 1.00 M | 474.87 M |
| `rejects_closing_root` | 1.13 M | 517.77 M |
| `rejects_mint_in_same_policy` | 2.48 M | 1.18 B |
| `rejects_missing_commitment_successor` | 3.11 M | 1.41 B |
| `rejects_wrong_debit` | 3.39 M | 1.50 B |
| `rejects_changed_funder` | 3.39 M | 1.50 B |
| `rejects_wrong_credit` | 4.25 M | 1.83 B |
| `rejects_underpayment` | 4.31 M | 1.87 B |
| `rejects_wrong_recipient` | 4.31 M | 1.87 B |
| `rejects_double_satisfaction_same_recipient` | 4.23 M | 1.84 B |
| `rejects_duplicate_payment_tag` | 4.23 M | 1.82 B |
| `rejects_foreign_project_payment_tag` | 4.17 M | 1.81 B |
| `rejects_extra_protocol_input` | 1.34 M | 627.35 M |
| `rejects_missing_follower_redeemer` | 3.45 M | 1.53 B |
| `rejects_follower_without_anchor` | 775.61 K | 385.94 M |
| `rejects_follower_self_anchor` | 734.23 K | 370.03 M |
| `rejects_follower_delegating_to_follower` | 811.56 K | 400.06 M |
| `rejects_follower_delegating_to_unrelated_action` | 798.67 K | 392.63 M |
| `rejects_aggregate_debit_above_balance` | 3.39 M | 1.50 B |
| `rejects_aggregate_credit_above_limit` | 4.58 M | 2.11 B |
| `rejects_ineligible_category` | 2.10 M | 960.30 M |
| `rejects_foreign_need` | 1.92 M | 880.44 M |
| `rejects_fake_commitment_token` | 1.49 M | 684.89 M |
| `rejects_wrong_order_payment_tag` | 4.17 M | 1.81 B |
| `rejects_missing_need_input` | 1.86 M | 850.32 M |
| `rejects_missing_anchor_redeemer` | 776.89 K | 385.90 M |
| `accepts_receipt_mint` | 915.71 K | 424.30 M |
| `accepts_order_registry_follower` | 982.01 K | 452.23 M |
| `rejects_receipt_mint_without_anchor` | 713.10 K | 366.25 M |
| `rejects_receipt_mint_with_follower_as_anchor` | 750.46 K | 376.59 M |
| `rejects_receipt_mint_with_foreign_anchor` | 777.59 K | 389.75 M |
| `rejects_missing_receipt_mint` | 2.46 M | 1.17 B |
| `rejects_missing_receipt_output` | 2.79 M | 1.27 B |
| `rejects_receipt_wrong_content_hash` | 3.14 M | 1.49 B |
| `rejects_receipt_wrong_project` | 2.99 M | 1.42 B |
| `rejects_replay_at_existing_upper_bound` | 2.92 M | 1.32 B |
| `rejects_replay_at_existing_lower_bound` | 3.05 M | 1.46 B |
| `rejects_obligation_registry_as_order_registry` | 2.50 M | 1.19 B |
| `rejects_noncanonical_line_order` | 2.33 M | 1.05 B |
| `rejects_payment_for_different_economic_order` | 4.17 M | 1.80 B |
| `accepts_fresh_references_for_unexecuted_order` | 4.93 M | 2.13 B |
| `rejects_same_order_with_fresh_references` | 3.05 M | 1.38 B |
| `rejects_same_input_in_both_financial_roles` | 1.34 M | 622.84 M |
| `rejects_wallet_reference_as_commitment` | 2.18 M | 991.49 M |
| `rejects_order_predecessor_as_need` | 2.03 M | 929.09 M |

---
**Dictamen:** continuar evaluación experimental de Cardano. No aprobado para producción. No se modificaron contratos en esta revisión.
