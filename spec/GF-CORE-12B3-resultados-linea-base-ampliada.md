# GF-CORE-12B3 — Resultados de la línea base ampliada

Fecha: 16/12/2026.

Estado: EXPANDED_BASELINE_ACCREDITED.
Alcance experimental local. No cierre total de CORE-12B.3
ni aceptación productiva.

Base Git: ab2341615485b0120557995e88d8b424ddba7369.
Producto financiero: 028ddb323051b874bab5298bbdfb3b1bbe2df4bc.

## Integridad y procedencia

Se conserva el manifiesto experimental y sus 2333 rutas congeladas.
Se preservan los tres fallos originales del runner, el harness
original y los cuatro logs posteriores a la corrección.
No se alteraron contratos, migraciones ni código del producto.

## Resultados

Harness JavaScript anterior: 4/4.
Regresión Python nueva: 6/6.
Campañas dense, partition e history: 3/3, EXIT_CODE=0.
PostgreSQL 17.12, Node 24.16.0, pools de 4 conexiones por rol.

22 fases medidas, 10189 solicitudes HTTP 200,
57370 invocaciones SQL externas, 841760 sentencias SQL anidadas.
3484 slots programados, 3483 emitidos, uno perdido por demora.
Sin descartes de conexiones ni deadlocks observados.
150 cuantiles no nulos contrastados con muestras crudas.

## Dense

64 necesidades, 4 financiadores, 256 relaciones.
128 necesidades, 16 financiadores, 2048 relaciones.
Cobertura matemática completa, Unsupported/atomic_line_limit,
capital conservado y ausencia de desembolso.

p95 de preparación: 20.65 y 65.28 ms.
p95 público desde slot: control 2.98 ms,
escenarios densos 8.95 y 30.70 ms.
p95 sesión desde slot: 7.13, 11.91 y 37.52 ms.

En el escenario mayor, medias de puerto SQL, cálculo y
codificación: 22.83, 16.60 y 5.21 ms.
No atribuir toda la degradación al AE.

## Partitionable

64/256 líneas, 4/16 hijos confirmados.
64/256 unidades desembolsadas contablemente.
384/1536 cuantos reconocidos; saldo cero.
12/48 mutaciones HTTP; 84/336 invocaciones SQL externas.
24306/524726 sentencias anidadas.
Duración de aplicación completa: 521/5407 ms.

El manifiesto crece 4 veces y las sentencias anidadas 21.59 veces.
partition_selection vuelve a invocar partition_descriptor sobre
el manifiesto completo por consentimiento y aplicación.
Investigar eliminación de trabajo estructural redundante
sin relajar identidad, binding, autorización ni causalidad.
No hay muestras suficientes para p95/p99 de aplicación.

## History

2048 consentimientos registrados y cancelados.
Cero pendientes, cabeza 1, capital restante 1, desembolso cero.
4250 recibos operativos totales y 2066 identidades de evidencia.

p95 reconciliación en checkpoints 0/512/2048:
7.45/7.62/7.92 ms.
p95 capital: 7.77/5.08/7.00 ms.
p95 expiración vacía: 12.10/9.44/9.85 ms.

Anomalía de buffers compartidos en sentencias top-level de
expiración: 1409/162676/2354 accesos para 50 operaciones.
Investigar planes y estadísticas; causalidad no acreditada.

## Dictamen y continuidad

Línea base ampliada acreditada en los escenarios ejecutados.
Prioridades de optimización:
1. Aislamiento de cálculo respecto del proceso HTTP.
2. Reducción de trabajo SQL redundante, especialmente Partitionable.
3. Observación, serialización, expiración y gestión de recursos.

Mantener independencia AE/GM/SP y GF-ARQ-002.
No modificar garantías económicas ni frontera de seguridad.
Medir antes/después con instrumentos comparables.
Los escenarios actuales no acreditan SLO productivos,
complejidad asintótica ni ausencia general de contención.
