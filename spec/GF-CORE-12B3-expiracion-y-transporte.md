# GF-CORE-12B3 — Expiración y transporte de observación

Estado: FINAL_OPTIMIZATION_CANDIDATE. Sin aceptación productiva.
Base: f442515246c7d0d116e4c248fb32d44dc4857976.
Continúa el bloque 2 (optimización), no un subincremento de roadmap nuevo.

## Expiración

En el historial acreditado, 50 expiraciones vacías con 512 consentimientos
produjeron 162676 hits top-level, 161414 en el CTE de expiración. No se
conservó el plan de ese CTE en ese checkpoint: no atribuir causalidad
exclusiva a un join o al planificador.

023 reemplaza sólo expire_consents_detail, fuera de servicio después de 022.
Se conservan firma, propietario, ACL, search_path, grant, modo de reloj,
lock de proyecto, cutoff, predicado, orden y límite 256. Selecciona IDs
reales y sólo ejecuta la actualización si existe un lote. No utiliza el
contador como prueba de ausencia. UPDATE por claves dentro del mismo lock;
se verifica cardinalidad del UPDATE RETURNING y se revierte ante discrepancia.
Los contadores se ajustan por filas realmente retiradas y plazas protegidas.
Se conserva la respuesta, el recibo privado, las identidades y el replay.
No altera datos históricos, contratos, índices, tablas, AE, GM ni Reference.

Prueba dirigida: migración sobre evidencia, ACL, scope, equivalencia de la
lectura textual real; lote real 256+2 con plaza protegida; rollback, carrera
de UUID duplicado, recuperación exacta, futura, cancelada y consumida.
Se usa el reloj real del contenedor y una ventana acotada de 30 segundos.
No declarar aprobación hasta ejecutar PostgreSQL real.

Comparación SQL directa en contenedores aislados sin puertos: 001–022 vs
001–023. 0/512/2048 registros cancelados mediante los puertos reales, por
lotes de 128 en la preparación (no HTTP ni recibos operativos de esos ciclos).
50 expiraciones con UUID distintos y fence de sesión por checkpoint, antes
y después de ANALYZE; DISCARD ALL por transacción. 6 fases por variante.
Se registran estadísticas de puerto y sentencias relevantes y EXPLAIN
ANALYZE BUFFERS JSON del CTE original y selección bajo FORCE RLS y contexto
válido. Son sondas con literales, no planes cacheados capturados durante el
benchmark anterior. No se fuerza ningún índice. No sumar top y nested.
La ausencia de UPDATE en lote vacío se verifica por estadísticas.
No se promete que se reproduzca la anomalía ni mejora no vacía de p95/p99.

## Observación textual

readPlanning conserva API e interpretación originales. readPlanningText
es un método interno: mismo read_planning autorizado, sólo cast ::text
para evitar decodificar JSONB en el hilo HTTP antes de volver a serializarlo.
El gateway captura una única observación dentro de la sesión, confirma y
libera, después despacha el cálculo. El worker financiero decodifica JSON
si la representación es textual y llama a la misma aplicación pura.
No cambia AE/GM/SP, DTO público, cantidades, permisos, ni los siete viajes.
No se mueve SQL, credenciales o sesiones al worker. No se relajan los
controles de conexiones, ni se introduce reintento o fallback computacional.

Para observaciones de más de 8 Mi unidades UTF-16 se usa la representación
objeto histórica (parse tras release, antes de despachar); es un umbral de
transporte, no un nuevo límite de negocio. Se mantiene el límite V8 de
64 MiB por mensaje. Este camino puede recuperar trabajo en el hilo HTTP
para observaciones grandes; no se afirma aislamiento universal ni se
recomienda elevar límites. El control objeto es la representación activa por defecto. El texto queda como
variante interna experimental, no seleccionada por el arranque financiero.

Microbenchmark local, Node 22.16.0, observaciones declarativas compactas:
4 fixtures, 100 muestras de preparación por variante, 30 del ejecutor
por variante, orden alternado, calentamiento y equivalencia de bytes.
Dense 128x16: preparación mediana objeto/texto 2.270/0.314 ms;
ejecutor mediana 21.221/18.449 ms; bytes 228339/253931 (+11.2%).
No es una prueba SQL/HTTP ni del uso de memoria a largo plazo.

Comparación HTTP: mismo runner dense ya acreditado, mismo worker, misma
migración 021 en ambas variantes (022 y 023 no intervienen planificación).
GF_BENCH_FINANCIAL_OBSERVATION=object vs text; se registra la etiqueta.
La prueba SQL dirigida además contrasta la salida real de JSONB y ::text.
Pendiente medir CPU/RSS, tiempo del puerto, latencias p95/p99, slots,
planificación y oráculos en WSL. No se introduce nueva dependencia.

## Criterios y límites

Validar equivalencia y seguridad primero. En expiración distinguir el
costo de selección del UPDATE; comparar ambos tamaños y estadísticas.
En observación no atribuir mejora exclusivamente al parse sin evidencias.
Si hay regresión, decidir con mediciones, no ampliar pools ni desactivar
RLS. PostgreSQL real no está disponible en autoría; la ejecución de
023 y los benchmarks WSL permanecen pendientes. No comprometer cambios
hasta analizar las evidencias. La evaluación integrada con 023, carga
mixta y contención pertenece al bloque 3; no se ha hecho aquí.

## Decisión posterior a las campañas WSL

Expiración 023: 3/3 grupos SQL y 600 expiraciones vacías medidas.
En 512 registros antes de ANALYZE, 108672/2509 hits top-level
y 106253/200 en la sentencia relevante. Después de ANALYZE,
2669/2541 top-level. Se acepta 023; no afirmar causalidad exclusiva
ni optimización universal. Las sondas no capturan el plan cacheado.

Transporte: 34/34 pruebas Node y dos campañas dense exitosas.
126 cuantiles recalculados. Dense 128x16 objeto/texto: p95 preparación
67.47/70.44 ms, p99 76.40/83.00 ms; pública p95 desde slot
13.79/14.95 ms, sesión 17.63/19.00 ms. Máximo RSS 422.7/420.2 MiB.
No se demuestra una ventaja HTTP neta del texto; se restaura objeto
como default y se preserva el código textual para reproducibilidad.
No cambia el cálculo aislado, ni la ruta SQL ni el contrato económico.
Se conserva la fuente exacta de ambas campañas y los diez logs.
La decisión requiere sólo regresión dirigida de selección por defecto.
Sin aceptación productiva; auditoría integrada pendiente.
