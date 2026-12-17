# GF-CORE-12B3 — Resultados de optimización SQL Partitionable

Fecha de acreditación: 17/12/2026 UTC.
Estado: PARTITION_SQL_ACCREDITED_EXPERIMENTAL.
Sin aceptación productiva ni cierre total de CORE-12B.3.

Base Git: 176b4cb8865c6c11c17802c04c8cda2d43b77bf8.

## Integridad y procedencia

2365 rutas congeladas preservadas.
Migraciones 001–021 intactas.
Migración aditiva 022 sin modificaciones posteriores
a las campañas de rendimiento.
Se preservan el manifiesto y la sonda originales,
el fallo de contexto RLS y la evidencia corregida.

## Validación

Runner Python: 8/8.
Campañas baseline y optimized: 2/2.
Seguridad y equivalencia SQL corregida: 4/4 grupos.
PostgreSQL 17.12, Node 24.16.0.

La sonda original falló por ausencia de contexto
institucional bajo FORCE RLS.
La corrección no modifica políticas ni código financiero.

Visibilidad: contexto vacío 0 filas, W2 0 filas,
workspace correspondiente 1 fila.
Index Scan sobre partition_plan_pkey.
Cardinalidad estimada/real: 1/1.
Una ejecución, cero filas eliminadas por filtro o recheck.
25 accesos a buffers compartidos, cero bloques leídos.
Execution Time: 0.352 ms.
Plan representativo de fixture pequeño, no garantía
universal de selección del índice.

Se acredita reutilización exacta y fallback obligatorio,
compatibilidad histórica 010/012, ACL/RLS, autoridad,
scope, causalidad, replay, consentimiento, conservación,
grupos conjuntos y ambos órdenes de ejecución.

## Rendimiento comparativo

Worker en ambas variantes.
Control: 21 migraciones. Optimizado: 22 migraciones.

Indicador                          Control       Optimizado
SQL anidado 64 líneas               24306          12230
SQL anidado 256 líneas             447214         131926
Aplicación 64 líneas (ms)          555.48         454.29
Aplicación 256 líneas (ms)        4887.28        2312.40
Buffers top-level 64 líneas         6777           6819
Buffers top-level 256 líneas      322734          86927
ident_field(l,k), 64 líneas          4608            384
ident_field(l,k), 256 líneas        73728           1536

Reducción SQL anidado: 49.68% y 70.50%.
Reducción duración: 18.22% y 52.69%.
Reducción ident_field(l,k) en 256 líneas: 97.92%.
Buffers top-level en 256 líneas: reducción 73.07%.
En 64 líneas los buffers aumentaron levemente.

Lookup del descriptor: 11/12 y 47/48 coincidencias.
Comprobaciones de grupos conjuntos: 12/48, intactas.
Invocaciones externas: 84/336, intactas.
Hijos confirmados: 4/16.
Desembolso contable: 64/256.
Reconocimiento: 384/1536 cuantos.
Saldo restante: cero.

8 fases, 3464 solicitudes HTTP 200,
14060 invocaciones SQL externas,
84 cuantiles de cliente recalculados.
2544 slots programados y emitidos.
Sin descartes de conexiones ni deadlocks observados.

## Dictamen y límites

Optimización funcional y experimentalmente acreditada.
Se reutiliza evidencia estructural persistida sin
sustituir validaciones económicas dinámicas.

Sin nuevas tablas, índices, cachés ni locks de fila.
AE, GM, SP y contratos comunes permanecen intactos.
GF-ARQ-002 vigente.

El primer registro y los misses incorporan costo adicional.
Persisten recorridos completos del manifiesto por operación.
No se acredita complejidad asintótica lineal.
No sumar tiempos SQL top-level y nested.
Los conteos SQL no equivalen a filas examinadas.

Una pareja de campañas no acredita SLO ni capacidad
productiva. Las 4/16 muestras por clase de mutación
no permiten establecer p95/p99 fiables.
Pendiente caracterización bajo contención.

La migración 022 debe aplicarse fuera de servicio;
el arranque HTTP no comprueba aún su instalación.

Continuidad: expiración, observación, serialización
y costo de transferencia computacional.
Posteriormente auditoría comparativa y endurecimiento.
