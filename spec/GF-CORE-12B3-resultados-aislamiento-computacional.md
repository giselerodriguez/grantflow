# GF-CORE-12B3 — Resultados del aislamiento computacional

Fecha: 16/12/2026 UTC.
Estado: COMPUTE_ISOLATION_ACCREDITED_EXPERIMENTAL.
Sin aceptación productiva ni cierre de CORE-12B.3.

Base Git: 4de7d561876a22b9aa9c46ee7e7aed340abd6831.

## Validación

Pruebas WSL: 29/29.
Aislamiento 8/8, executor 7/7, F2 4/4,
telemetría 4/4, seguridad y sesión 6/6.
Campañas dense direct, dense worker y partition worker: 3/3.
Todos los logs con EXIT_CODE=0.

PostgreSQL 17.12 y Node 24.16.0.
14 fases, 7692 solicitudes HTTP, todas con estado 200.
31292 invocaciones SQL externas y 472762 sentencias anidadas.
168 cuantiles recalculados mediante nearest rank.
5634 slots programados, 5632 emitidos, dos perdidos.
Sin descartes de conexión ni deadlocks observados.

## Comparación contemporánea dense direct/worker

p95 desde slot, en ms:

Escenario              Pública       Sesión
Control                4.60/3.87     8.95/9.08
64 necesidades x 4     9.19/6.91    12.68/11.91
128 necesidades x 16  29.43/14.65   35.30/18.83

En el escenario mayor, reducción pública p95 50.2% y
sesión p95 46.7%. Pública p99 40.03/21.86 ms.
Sesión p99 42.37/28.28 ms.
Event loop p95 38.93/23.56 ms.
Utilización event loop 50.8%/25.7%.

## Costos y riesgos

Preparación densa 64x4 p95 20.49/28.07 ms,
p99 24.20/48.43 ms.
Preparación densa 128x16 p95 63.44/74.15 ms,
p99 69.53/91.76 ms.

Campaña de preparación mayor: 11.41/12.99 s.
CPU acumulada proceso: 6.49/8.65 s.
Máximo RSS acumulado: 265.8/428.8 MiB.
Dos slots tardíos en worker mayor, ninguno en directo.

Puerto SQL medio en preparación mayor: 21.98/22.97 ms.
Cálculo directo medio: 15.85 ms.
Despacho worker medio: 22.20 ms, incluye transferencia.
Codificación de respuesta: 5.00/5.05 ms.

Los costos adicionales no se atribuyen exclusivamente
a serialización ni se interpretan como fuga de memoria.
Una sola pareja A/B no acredita causalidad exclusiva.
Carga financiera closed-loop: tasas efectivas diferentes.
CPU y RSS corresponden al proceso completo.

## Partitionable

64/256 líneas, 4/16 hijos confirmados.
Desembolso contable 64/256.
384/1536 cuantos reconocidos y saldo restante cero.
12/48 mutaciones, 84/336 invocaciones SQL externas.
24306/381990 sentencias SQL anidadas.
Aplicación completa: 535/4570 ms.

La referencia histórica para 256 líneas fue 524726
sentencias anidadas. La diferencia no se atribuye al
worker: el código SQL permanece intacto.
Persisten 73728 invocaciones ident_field(l,k) y
revalidaciones completas por hijo.
Crecimiento observado 15.72x al cuadruplicar líneas.
No inferir complejidad asintótica con dos tamaños.

## Dictamen

Se conserva el aislamiento computacional por su beneficio
sobre rutas ligeras y la equivalencia funcional acreditada.
Se registran explícitamente las regresiones financieras,
el incremento de CPU/RSS y la necesidad de reducir
el costo de transferencia y observación.

Sin cambios a contratos, migraciones ni garantías económicas.
Siete invocaciones SQL nominales por operación financiera;
seis en sesión y cero en pública.
AE, GM y SP independientes; GF-ARQ-002 vigente.

Siguiente intervención: reducir el trabajo SQL redundante
de Partitionable, conservando binding, causalidad, identidad,
grupos conjuntos, autorización vigente y atomicidad de cada hijo.

Pendiente: revisión de expiración, observación, serialización,
presupuesto de recursos y comparación final bajo carga mixta.
No constituye un nuevo subincremento del roadmap.
