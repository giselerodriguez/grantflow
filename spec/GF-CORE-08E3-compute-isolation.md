# GF-CORE-08E3 — Aislamiento computacional (candidato)

Base: `4327ab6061d28626cf4c93ffe4bde7facf2536ac` (E2). No se modifican AE, GM, SP-Reference, fuentes de identidad CORE-06, Cardano, migraciones, dependencias ni límites económicos. E2 permanece como comportamiento predeterminado: la composición confiable debe inyectar explícitamente `compute` para activar el perfil experimental. No hay fallback automático.

## Contratos y frontera

- `createComputeExecutor({size=1,timeoutMs=60000})`: uno o dos slots reutilizables, cero cola interna, una tarea por lease, respuesta/entrada serializada de hasta 64 MiB, timeout de tarea despachada, cierre explícito. El límite es de sobre de transporte, no cambio de los límites CORE-06. Se comprueba después de serializar; no constituye garantía de memoria total. Heap viejo del worker limitado a 768 MiB, no límite de RSS/external.
- Composición confiable `createReader(pool,workspace,principal,{compute})`, `createWriter(...,{compute})` y gateway con `compute`. Los llamadores existentes sin opción conservan el camino local. El gateway no admite elección del executor por solicitud; conserva verificación de identidad, permisos y mapeo de errores. `ComputeUnavailable` es transitorio, no rechazo económico durable; no hay reintento ni SQL de escritura automático. La admisión puede denegar por saturación antes de evaluar membresía; no devuelve información del dominio.
- `restore()` conserva el handle opaco que pertenece al WeakMap del núcleo, y por tanto permanece local. `restoreArchive()` es una nueva operación de lectura con los mismos permisos, pin y replay, y devuelve `{header,project,archive,archiveDigest,verified}` o null, sin handle. El gateway expone ese nuevo nombre como acción de laboratorio. La futura capa HTTP debe elegir explícitamente la ruta DTO y no exponer el handle local como opción arbitraria.
- `inspect`/`history`: si payload de vista o página >=128 KiB, usan el worker tras captura autorizada y liberación; lo demás sigue local. No cambia tamaño de página ni se omiten verificaciones. El umbral es inicial, no óptimo demostrado. La captura ocurre antes de admisión en estos dos caminos; pool limita conexiones simultáneas, no solicitudes HTTP acumuladas.
- Escrituras `create/apply/fork/import` reservan slot antes de captura, validan/ensamblan/reconstruyen/preparan en el worker, liberan slot antes del lock y escritura SQL. `remove` no requiere cómputo pesado. Revalidación de autoridad, CAS, locks, orden de transacciones, deduplicación y acuse durable quedan en proceso principal. Una repetición puede recibir sobrecarga transitoria antes de consultar su acuse; consulta explícita de acuse sigue disponible.
- Mismas funciones puras compartidas por ambos caminos; v8 serialization conserva Buffer y BigInt. El worker no recibe pools, credenciales, callbacks SQL, scopes de autorización ni entorno heredado (env vacío, execArgv vacío). Los threads no son sandbox de seguridad: comparten permisos del proceso/FS. Fallo/timeout/resultado inválido descarta el worker; no se reintenta. El próximo trabajo explícito puede crear uno nuevo. El operador debe drenar solicitudes y cerrar el executor al detener la app.

## Evaluación

E2 vs E3: mismo harness, PostgreSQL 2 CPU/2 GiB, seis migraciones, mismo lockfile, contenedores aislados sucesivos, una instancia de executor con un slot en E3. Se compara DTO contra DTO, descartando solamente el handle opaco del resultado E2. 20 casos por variante: 4 aislados (35 muestras) y dos rondas de 8 casos de carga mixta (1600 solicitudes livianas y 8 pesadas por variante). Total 40 casos, 3270 muestras livianas/aisladas, 16 pesadas. Los arribos livianos se ofrecen cada 10 ms, 100 por caso, la operación pesada comienza a 25 ms. Se registran p95/p99 desde llegada programada, métricas de consulta/retención, retraso de timer y RSS muestreado durante cada carga mixta. No es pico exacto de memoria ni servidor HTTP real. Percentiles no se informan en n<20/p95 o n<100/p99.

Criterios de decisión (no SLA): controles funcionales y efectos exactos obligatorios, mismos viajes SQL, cero deadlocks observados. Aspiración experimental: p95 de llegada bajo cada carga pesada <=250 ms y p99 <=500 ms, y reducción >=50% respecto del mismo caso E2; evaluar cada ronda, no promediar percentiles. Registrar costo de transferencia y RSS, latencia pesada y controles sin carga. Si no cumple objetivos, no habilitar el perfil de manera general en 08F: dictaminar qué operaciones requieren restricción/admisión o ejecución diferida, sin otro incremento de optimización. Sin atribuir causalidad fuerte a corridas sucesivas no aleatorizadas.

## Estado vigente antes de la validación E3

| Capacidad | Alcance / evidencia |
|---|---|
| Puertas A–E del repositorio | D1–D5 acreditadas en laboratorio institucional; no HTTP ni financiera externa |
| Durabilidad | D4 pérdida TCP real, D5 reinicio controlado; no pérdida de almacenamiento, caída abrupta o failover |
| Línea base | E1 34 casos/2912 muestras/25 planes; descriptivo |
| Retención | E2 40 casos/2320 muestras, reducción observada 87.3–91.8% en restauraciones; no mejora total generalizada |
| Aislamiento computacional | Candidato E3; validación PostgreSQL y medición local pendientes |
| Pruebas acreditadas | 506 distintas, 25 grupos SQL antes de E3 |
| Próxima capacidad | 08F integración institucional durable, identidad real, rutas HTTP y admisión de solicitudes |
| Posteriores obligatorias | 09 conformidad común; 10 SP-PostgreSQL financiero; 11 SP-Cardano; 12 integración multitecnológica; 13 comparación experimental |

La evidencia histórica es inmutable. El dictamen final E3 consolidará el estado vigente sin copiar todos los indicadores heredados; no sustituye manifiestos y registros originales.

## Pendientes delimitados

La serialización del transporte, parsing/parametrización de pg (en especial importación), validación/hash inicial de solicitudes y serialización HTTP futura aún pueden consumir CPU principal. El límite de slots no limita acumulación de resultados preparados que esperan SQL, ni la cantidad de capturas livianas simultáneas; la capa 08F debe establecer admisión de extremo a extremo por cantidad/bytes, límites de respuesta y traducción controlada de sobrecarga. No se acredita aislamiento absoluto del event loop. No se agregan cachés, checkpoints, paginación resumida, Redis, nuevas tablas ni índices. SQL multiworkspace de mayor cardinalidad sigue pendiente de comparación bajo el perfil institucional de despliegue.
