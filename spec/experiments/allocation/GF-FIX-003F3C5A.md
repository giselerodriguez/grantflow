# GF-FIX-003F3C5A — Validación única del presupuesto de acuerdo

**Estado:** candidato intermedio aceptado experimentalmente. 179 pruebas locales aprobadas, identidad de controles preservada y reducción computacional medida. No desplegar.

## Línea base y alcance

Base de fuente: archivo `grantflow-main(5).zip` (commit c616d1fb1f3eb56546c44d90581814fedeb179b4), más deltas C4A y C4B. Los cierres locales C4A/B no están montados en autoría; no sobreescribir sus documentos ni logs. C4B informó 13 escenarios: 8 PASS y 5 EXUNITS_EXCEEDED por memoria. Referencia: `GF-FIX-003F3C4B.md` y evidencia local. Blueprint base `37236b00160a2f4de1acc9d23f4b53a01bee5cc4e6409a051d6f125b3067f3ff`, época 331, memoria 17500000, pasos 10000000000 y tamaño 16384. Los valores siguientes proceden de las salidas WSL informadas por la operadora, no de una nueva ejecución en autoría.

| Familia | PASS frontera (memoria) | Rechazo frontera (memoria) |
|---|---:|---:|
| Shared | 8 (17016374) | 9 (18756181) |
| Independent | 4 (15037970) | 5 (18320257) |
| Full | 4 (15110388) | 5 (18400553) |
| Distributed | 6 (17363553) | 7 (19802693) |
| Recipients | 5 (15920393) | 6 (18579733) |

Foco: Distributed-6 (Withdraw 10989563, CPU 4549808254; memoria total 17363553 y pasos 7457800092; tamaño firmado estimado 11971). No atribuir el incremento a funciones sin medir. El especialista C3D mide 15957 B de transporte, registro sintético con 23 B de margen. Nominal y C3D se mantienen como controles.

## Auditoría de recorridos

Sea L líneas, C compromisos, A acuerdos, N necesidades, K categorías del acuerdo, M necesidades registradas en el acuerdo, P destinatarios, I inputs y O outputs. No son necesariamente independientes ni se corresponden uno a uno.

| Ruta | Observación estática | Acción |
|---|---|---|
| `valid_line` | búsquedas en C, A y N por línea | posterior: medir y evitar repetir resolución |
| `commitment_effect`, `need_effect` | filter + fold por estado, O((C+N)L) | posterior: fusión sin listas intermedias |
| `agreement_effect` | filter por acuerdo, lookup de necesidad por cargo | posterior: resolución común o agrupación |
| `debit_dual_agreement` / `debit_budget` | validación completa del mismo presupuesto dos veces; cada validación incluye membresía de categorías y sumas por categoría O(KM) | C5A: validar una vez |
| `charge_all` | reconstrucción de categorías y necesidades por cargo, O(L(K+M)) por acuerdo en peor caso | posterior: agrupar cargos y aplicar deltas una vez, prueba de equivalencia requerida |
| `historical_consistency` | búsqueda de consumo por necesidad y acuerdo | posterior: conservar coherencia histórica |
| `matches_positions` / `successors` | validaciones de autorización y necesidad antes/después | posterior: revisar redundancias demostrables |
| `lean_exact_outputs` | cardinalidad, unicidad y pertenencia por igualdad completa, O(I²+O²) en peor caso | posterior: medir, no debilitar biyección |
| Mint | agrupación de pagos y búsqueda de salida por destinatario, O(LP+PO) | posterior: medir |
| Spend | búsqueda de input y ancla por invocación, coste agregado dependiente del contexto | posterior: medir |

El modelo permanece acotado: L<=16, categorías<=16, necesidades presupuestarias<=32. Estas cotas no son capacidad de ledger. El análisis describe recorridos del código, no complejidad medida en UPLC ni consumo atribuido por función.

## Transformación y argumento de equivalencia

`valid_dual_agreement` = identidad válida AND términos válidos AND `valid_dual_budget`. Este último exige `within_count` de categorías/necesidades y `agreement_budget.valid_budget(b, map(b.categories, category))`. La llamada posterior a `agreement_budget.debit_budget` repite exactamente `valid_budget` con el mismo presupuesto y el mismo vector de categorías, antes de `charge_all`. No hay modificación del presupuesto entre ambas comprobaciones.

`debit_dual_agreement_once` conserva identidad, términos, versión, tasa, no vaciedad y **ambas cotas tempranas** `within_count` (antes de construir el vector de categorías). Conserva `charges`, su cota y `recognize`, y ejecuta `debit_budget` sin cambios. Por lo tanto para argumentos tipados y finitos, si ambas rutas terminan dentro del presupuesto, aceptan los mismos estados y producen el mismo sucesor; en caso de presupuesto inválido la comprobación obligatoria de `debit_budget` sigue rechazando. El orden de algunos rechazos cambia: se derivan cargos acotados antes de la comprobación estructural completa. No se presupone igualdad de coste en entradas rechazadas. Se mantienen las cotas explícitas para no introducir recorridos no acotados antes de validar estructura. No se modifica `agreement_budget.ak`, ni la ruta nominal, ni las revisiones de acuerdo, ni los predicados históricos.

La ruta `compose_dual_state_effects_once` conserva íntegramente la composición C3D salvo la llamada a `agreement_effect_once`. Autorización, custodia exacta, registro, hashes, Mint y Spend conservan las comprobaciones originales. Se usan dos sondas adicionales con ABI idéntica y selección explícita `--dual-budget-once`; el Core se parametriza por el hash del nuevo especialista, por lo que cambiarán identidades de política y hashes de contenido en los fixtures. La comparación vertical mantiene topología y parámetros, no CBOR idéntico entre perfiles. No se reutiliza estado de una política en otra. Se preservan las rutas antiguas temporalmente para comparar; factorizar sólo tras seleccionar y volver a medir el candidato.

## Pruebas y procedimiento

238 JS ejecutadas por archivo: perfiles 19, vectores 47, saturación 85, fixture 15, auditoría liquidación 42, publicación 30. Node 22.16.0. Se preservaron los cuerpos de 412 pruebas Aiken anteriores en los tres módulos editados (61+107+244). Se preparan 24 casos directos de acuerdo (incluye cardinalidades exactas 16/17 categorías, 32/33 necesidades, límites, historial, versiones y estructura), 46 vectores diferenciales contra el mismo oráculo JS y 43 casos de integración C3D reproducidos para el candidato. Aiken no instalado; no afirmar que compilan o pasan antes de WSL. Las pruebas de equivalencia no son una prueba formal de todo el ledger.

```bash
cd off-chain
node --test --test-reporter=spec experiments/tests/modular-profile.test.mjs
node --test --test-reporter=spec experiments/tests/dual-settlement-vectors.test.mjs
cd ../on-chain
aiken check --deny -m 'grantflow/tests/dual_agreement_test.{once_budget}'
aiken check --deny -m 'grantflow/tests/dual_settlement_vectors_test.{once_vector}'
aiken check --deny -m 'grantflow/tests/dual_order_io_test.{once_split}'
cd ..
just build-on-chain
cd off-chain
BLUEPRINT_SHA=$(sha256sum ../blueprint/plutus.json | cut -d' ' -f1)
node experiments/modular-size-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" --dual-lean
node experiments/modular-size-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" --dual-budget-once
```

Antes de comparar presupuestos, exigir que los hashes C3D sigan siendo `d552c14b3f8f2ee9daafc6a1ee17af2f5fb05a45d5b29dccd6961d54` y `68251cbeb8f64d4e14cf69b1d7ac1ea89f66a799c5c05ad8db6cf2ec` (Core aplicado y especialista). Comprobar nominal antes de seleccionar candidato. Evaluar primero `distributed-6` con el nuevo perfil y log original separado; comparar presupuestos por propósito, acumulados, bytes y comisión con C4B. Si la época/parámetros cambian, no combinar directamente. Comparar cost models cuando se disponga de una evidencia independiente; C4B no la tiene. Posteriormente medir Distributed-7 y las demás fronteras seleccionadas, no repetir toda la matriz sin necesidad. Medir publicación y registro si tamaño bruto permite. La mejora de coste y tamaño no está garantizada. No desplegar aunque pasen.

## Auditoría transversal

AE y GM sin cambios; SP exclusivamente experimental. No se agregan consultas REST ni llamadas Mesh, estados de escritura, locks, parámetros de ABI o dependencias. SQL no aplica. Complejidad asintótica de esta intervención no cambia: se elimina un recorrido duplicado, no se rediseña el débito. El límite temprano protege el trabajo sobre colecciones inválidas. P95/p99 y concurrencia efectiva siguen pendientes. Sin firma, envío o validación de fase 1. Las sondas no implementan ciclo de vida. Se documentan hipótesis y limitaciones sin reemplazar los logs de C4B.

Referencia técnica: [Cardano dev skills — optimize-validator](https://github.com/cardano-foundation/cardano-dev-skills/blob/main/skills/optimize-validator/SKILL.md): medir y preservar corrección antes de aceptar una optimización.


## Resultados locales de aceptación

- 66 pruebas JavaScript aprobadas.
- 113 pruebas Aiken aprobadas.
- Compilación sin errores ni advertencias.
- Identidad de nominal y dual-lean preservada.
- Publicación y registro sintéticos aprobados.

| Indicador | C3D | C5A |
|---|---:|---:|
| Specialist (bytes de transporte) | 15957 | 15927 |
| Memoria Distributed-6 | 17363553 | 17100522 |
| CPU Distributed-6 | 7457800092 | 7371525152 |
| Memoria Distributed-7 | 19802693 | 19508469 |
| CPU Distributed-7 | 8569320387 | 8472917331 |
| Comisión Distributed-6 (lovelace) | 2595668 | 2573821 |
| Margen de registro (bytes) | 23 | 53 |

Distributed-6 conserva exactamente los presupuestos de Mint y Spend.
El ahorro observado corresponde íntegramente a Withdraw:
263031 unidades de memoria y 86274940 pasos.

Distributed-7 continúa excediendo el presupuesto de memoria.
Su reducción adicional necesaria respecto de C5A es aproximadamente 10,29 %.

La complejidad asintótica permanece sin cambios.
La mejora elimina trabajo redundante.

Se acepta C5A como candidato intermedio, no como implementación definitiva.
La evaluación diferencial completa se reserva para la variante seleccionada.

Evidencia: `runs/GF-FIX-003F3C5A-local-summary.json`.
Se preservan los dos logs verticales originales.
Los resultados de pruebas, tamaños y publicación se registran a partir
de las salidas locales informadas por la operadora.

Pendientes: margen crítico de publicación, p95/p99, concurrencia,
identidad independiente del cost model y fase 1.

Sin firma, envío ni despliegue.

## Siguiente hipótesis: C5B

Agrupar cargos positivos por identidad y evitar reconstrucciones
sucesivas del presupuesto, preservando la semántica de débito,
los límites acumulados y el historial.
