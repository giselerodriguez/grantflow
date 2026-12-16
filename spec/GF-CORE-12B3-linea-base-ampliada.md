# GF-CORE-12B3 — Ampliación de la línea base

Estado: `EXPANDED_BASELINE_CANDIDATE`. Base Git `ab2341615485b0120557995e88d8b424ddba7369`.
La campaña anterior permanece intacta. No se altera el producto, las 21 migraciones, el núcleo económico ni la seguridad. Los cuatro modos originales y sus cinco evidencias se preservan. Esta extensión sigue en el primer bloque experimental de 12B.3; no es un incremento adicional del roadmap.

## Hipótesis y metodología

La referencia acreditada en WSL registró 7 viajes SQL externos nominales; 177/797 sentencias anidadas en las aplicaciones aisladas de 1/16 líneas; p95 público 2,25/36,66 ms sin/con preparación de 512 necesidades. Es evidencia local descriptiva y no SLO. El costo interno de identificación, roles y bindings es candidato de optimización, no una autorización para quitar controles. Los costos de lectura de la observación, cálculo y codificación deben discriminarse.

Se conserva PostgreSQL 17.12, el contenedor descartable, las 21 migraciones, los pools reader/writer de 4 conexiones, OIDC de laboratorio, las ACL y RLS reales, `pg_stat_statements.track=all` sin utilidades y el proceso cliente independiente. No se acepta DSN de producción. Se utilizan las mismas métricas, límites y oráculos nominales, y se mantiene inalterado el camino de AE síncrono. El orquestador experimental es una derivación del original para preservar la reproducción del benchmark previo; reutiliza fixtures, funciones de percentiles, harness Python de PostgreSQL y código del producto. No se agrega una segunda implementación del gateway.

## Modos cerrados

### dense

* Control de 6 segundos con probes programados para página pública y sesión; sin preparación pesada.
* 64 necesidades, 4 acuerdos, 4 financiadores y compromisos; 256 relaciones elegibles. Cada financiador dispone de 16 unidades y todos pueden financiar las 64 necesidades. Total 64; cada necesidad requiere 6 cuantos equivalentes a 1 unidad.
* 128 necesidades, 16 acuerdos, 16 financiadores y compromisos; 2048 relaciones elegibles. Cada financiador dispone de 8 unidades. Total 128.
* Financiadores distintos, principales OIDC distintos y membresías en la misma organización de prueba (no prueba multi-organización). Ingresos reales, acreditados y contabilizados. Reglas de máximo y obligación, categorías, relaciones, grupo conjunto N000/N001; no se modifica AE.
* Diez calentamientos y 200 mediciones de readPlanning por caso, diez calentamientos de prepareAllocation y 200 preparaciones con probes programados. Se espera `Unsupported/atomic_line_limit` con total matemático exacto; no se realiza ninguna liquidación. Head igual al número de ingresos y capital íntegro sin desembolso. Los codecs y oráculo local verifican densidad y total; el runtime verifica efectos y planificación HTTP reales.

### partition

* 64 y 256 necesidades, 1 acuerdo, 1 compromiso compartido. Selección explícita de grupos de 16 líneas. N000/N001 quedan en el primer hijo. No se introduce un algoritmo de particionamiento en el producto.
* Diez calentamientos y 200 preparaciones por caso, con probes programados durante las mediciones. Se exige `PreparedPartitionableProposal`, total exacto y 4/16 hijos.
* Una ejecución de manifiesto completo por cardinalidad: nueva propuesta, registro de dos consentimientos reales por hijo y `applyPartition`, en orden de hijo con cabeza actualizada. Manifestación de versión inicial común del compromiso, no se modifica manualmente el manifiesto. 12/48 solicitudes mutantes; resultados `Accounted`, sucesores y progreso exactos. No se reintenta ni se declara atomicidad global.
* Oráculos: 64/256 unidades contabilizadas, 384/1536 cuantos reconocidos, saldo 0, 4/16 hijos confirmados. Sin transferencia externa. No se publican p95/p99 de las 4/16 aplicaciones (muestra insuficiente); se conservan muestras, latencia y trabajo SQL acumulado por flujo. La preparación sí tiene 200 muestras.

### history

* Proyecto con 1 necesidad parcial, 1 compromiso de 1 unidad, sin aplicación financiera. Identidad de reconciliación de recibo operativo inicial.
* Historial incremental de 512/1024/1536/2048 consentimientos efectivamente registrados y cancelados, con UUID y evidencias distintos. Cada bloque de 512 usa un proceso cliente independiente; no se inyectan contadores ni filas. Se comprueba número exacto de filas del proyecto, todos cancelados y ninguno pendiente. Capital permanece en 1, head 1, desembolso 0. No se borra ninguna identidad.
* En 0/512/2048: 200 reconciliaciones del recibo inicial, 200 lecturas de capital y 50 expiraciones de lote vacío (cada una con UUID distinto); se mide el costo real, incluidos recibos nuevos de esas expiraciones. No se atribuye el crecimiento exclusivamente a los consentimientos: se agregan dos recibos operativos por ciclo y los de las expiraciones. Estadísticas de tamaño intermedias y finales, estimaciones de tuplas muertas, WAL total, vacuum, índices y conteos exactos finales. No pretende representar meses de uso ni establecer todavía una política de retención.

## Probes programados

Por ruta: un slot cada 20 ms (50/s), hasta 4 solicitudes en vuelo; dos rutas (pública y sesión). El cliente usa reloj monotónico y no espera cada respuesta antes de programar el próximo slot. Si el proceso ya perdió un intervalo, se cuenta `droppedLate`; si el límite está ocupado, `droppedFull`. No se acumula una cola ni se sintetiza una latencia para un slot no emitido. `slots=sent+droppedLate+droppedFull` y `sent` debe coincidir con respuestas medidas. El tiempo HTTP desde envío y el tiempo desde el slot original se conservan separadamente; también el retraso de despacho. Las respuestas 503 se separan de las 200; no son éxito. Los probes finalizan al terminar las preparaciones y se drenan las solicitudes pendientes antes de cerrar la fase.

La tasa programada corresponde sólo a probes; la planificación y mutaciones siguen en lazo cerrado. No es un generador de tráfico de llegada abierta general. La tasa ofrecida es una referencia, no un SLO, y puede haber pérdidas explícitas. Un controlador de carga en otro host, múltiples instancias, CPU aislada, concurrencia pesada sostenida y más repeticiones alternadas siguen pendientes de la evaluación comparativa final. No se confunde tiempo de `monitorEventLoopDelay` de resolución 20 ms con demora adicional sobre cero; se compara con el control de la misma campaña.

## Evidencia y controles

Cada fase emite las muestras HTTP, series por estado, histogramas de etapas, consultas top/anidadas, tiempos de pool, CPU, RSS, ELU, demoras y contadores de conexiones; el runtime comprueba cobertura y 0/6/7 llamadas SQL por ruta exitosa según corresponda. No se incluyen credenciales, cookies, valores de comandos reales, datos privados ni parámetros SQL. Se registran sólo escenarios sintéticos y consultas normalizadas. La sonda de planes es desechable, con casos fijos y RLS activo, antes/después de ANALYZE; no incluye todos los planes internos. No se suman tiempos top y nested ni WAL top y nested como si fueran independientes. `rows` de pg_stat_statements no representa filas examinadas. `maxRSS` del proceso es acumulativo. No se presupone ausencia de deadlocks por un ensayo sin ellos.

## Decisiones pendientes de evidencia

Primero se compararán escenarios densos y Partitionable contra sus propias mediciones preoptimización; luego se priorizará aislamiento de AE, reducción de trabajo SQL repetido, observación y serialización. No se quita `DISCARD ALL`, autorización, generación, RLS, controles de versiones, consentimiento o recuperación por reducir conteos. Los cambios de índices deben responder a planes reales. No se fija objetivo productivo de p99 con 200 muestras. La aceptación exige además repetición, control de tasas, carga mixta y multiinstancia, retención y revocación sin degradar garantías. La implementación de 12B.3 continúa sin aumentar el roadmap.

## Corrección dirigida del orquestador (posterior a los intentos WSL fallidos)

Los tres modos llegaron a la preparación SQL y al almacenamiento BEFORE, pero no a Node/HTTP. El enlace de dependencias omitía `i`, aunque `main()` usa `i.ADMIN` para provisionar el rol administrativo sintético y construir el JSON de entrada. Se incorpora `i=baseline.i` mediante el mismo desempaquetado existente. No se cambian roles, SQL, contrato, cliente, fixture, sondas ni producto.

La versión fallida exacta queda en `spec/acceptance/artifacts/GF-CORE-12B3/benchmark-financial-expanded-before-fix.py.txt`; SHA-256 `3f60cce9e76eb76cf38e4e583aabc77369a997e46dd9c3618d859d1f17592a3e`. Manifiesto ampliado original: `faef54ac62c052a17c563304d173b34d7da443c25de034ca13350adb4c1ff7fd`; conservado en el snapshot original. Los cuatro logs WSL anteriores quedan fijados por hash en `preserved_run_sha256` del manifiesto actualizado. No sobrescribirlos.

La prueba dirigida `infra/financial-postgres/test-12b3-expanded-runner.py` revisa nombres globales mediante symtable, identidad del módulo importado y orquestación de los tres modos mediante dobles (lectura de migraciones reales sin ejecutarlas, roles, credenciales sintéticas, JSON de entrada, loopback, fallo del hijo, salida y salida del contexto). La evidencia de autoría está en `spec/acceptance/audit/GF-CORE-12B3-expanded-runner-fix-container.txt`. No acredita SQL, RLS, Node, HTTP, cleanup físico ni rendimiento reales. La prueba nueva inicialmente esperaba SystemExit en dos casos negativos; se corrigió a RuntimeError según el contrato existente de require(). No se modifica require().

Secuencia WSL: checker actualizado, prueba Python dirigida y luego dense, partition, history individualmente. Detener ante cualquier fallo. El harness Node 4/4 previo se conserva sin repetir: sus archivos y dependencias no se modifican. No consolidar la ampliación antes de verificar oráculos y mediciones.
