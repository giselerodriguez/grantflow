# CORE-12B.2 — Reconciliación operativa por comando exacto

Estado: candidato IN_PROGRESS, base `9de818347af1b7f1ced4b249b899e607db563418` informada limpia y con origin/main en la misma identidad. CORE-12B.1 tiene campaña funcional acreditada (6 Node y 21 grupos SQL institucionales acumulados); CI remoto y cierre formal todavía no acreditados aquí. Esta entrega es un commit de trabajo dentro de 12B.2, no un incremento nuevo ni aceptación productiva.

## Hallazgo y contrato

`withFinancialSession` no reintenta una mutación tras un COMMIT incierto; `readReceipt` existente recupera por (workspace, proyecto, principal, requestId), pero devuelve el resultado sin comparar el comando original. El recibo de un hijo Partitionable no incluye por sí mismo los metadatos adicionales devueltos por apply_partition. No se puede inferir que un resultado por clave pertenece al comando del cliente, ni que la ausencia de recibo equivale a rollback (puede haber una transacción en vuelo o un snapshot anterior a su confirmación).

Añadimos la consulta de reconciliación explícita, no un nuevo motor de idempotencia. Ruta POST `/api/financial/v2/workspaces/{workspace}/reconcileMutation`, argumentos en codec canónico `[workspace, action, originalArgs]`. Acciones cerradas: `applyIncome`, `applyTransition`, `applyPartition`. La comparación reutiliza los codecs de ejecución; para ingreso compara el comando almacenado; para transición el objeto command + consentIds (incluido el orden de la lista); para partición verifica el manifiesto registrado completo, deriva el mismo comando hijo y compara su bundle. No se recalculan AE, resultados económicos ni saldos. Se reconstruyen sólo planId, partitionIndex y orderId que ya devuelve la función pública de partición. Las identidades `part-v2:` se reservan para el camino de manifiesto en esta recuperación, no se reinterpretan como Atomic directo. No se cambia la API histórica de recibo.

| Resultado | Significado operativo |
|---|---|
| Confirmed + receipt | Recibo propio, durable, visible en el snapshot y exactamente coincidente con el comando canónico de ejecución. Registro contable, no prueba de transferencia externa. |
| Conflict | La clave propia existe pero el comando/bundle no coincide. No devuelve el otro comando ni su recibo. No reintentar con una clave distinta para forzar la operación. |
| NotObserved | No hay recibo coincidente observable para esa clave/plan en el snapshot. No prueba rollback, fracaso definitivo ni inexistencia de una escritura concurrente. No autoriza reejecución automática. |
| HTTP 401/403 | Sesión o autorización no vigente. No inferir estado financiero. |
| Otros errores o desconexión | Estado indeterminado para el cliente; mantener la identidad y consultar cuando se disponga de autorización. |

La consulta no exige Execute/Write vigente porque OwnReceipt es una facultad separada; no ejecuta ni reautoriza una mutación. La sesión y el permiso OwnReceipt deben estar vigentes en el snapshot de lectura autorizado, tal como se definió en 12B.1. No permite enumerar recibos de otros principales. Se conserva RLS, modo Server, identidad de contexto, preflight de ACL, transacción REPEATABLE READ READ ONLY del pool writer y descarte de conexiones inciertas. No retiene lock institucional de mutación ni introduce reintentos. El nuevo arranque financial-v2 exige explícitamente la ACL de 020; la construcción histórica de gateway y preflight 019 conserva su lista exacta anterior (opción interna recovery=false, sin autodetección ni fallback de despliegue). Migración aditiva sin tablas ni cambios de datos; ejecutar fuera de servicio antes del nuevo servidor.

## Inventario de las demás mutaciones

| Acción | Evidencia existente y límite |
|---|---|
| openProject | Identidad de proyecto, configuración y apertura; no recibo genérico de solicitud. |
| configureTerms | Génesis y términos persistidos; no recibo genérico de solicitud. |
| accreditIncome | Evidencia y referencia externa única; no equivale al recibo de aplicación de ingreso. |
| registerConsent / registerPartitionConsent | Identidad permanente de evidencia, registro y plan; no recibo genérico de solicitud. |
| cancelConsent | Retiro persistente e identidad no reutilizable; repetición no equivale a nueva autorización. |
| expireConsents | Lote acotado dependiente del tiempo y estado; repetir puede retirar otro lote. No tratarlo como replay. |

Estas siete acciones HTTP (incluidas las dos de registro) no quedan cubiertas por reconcileMutation. La siguiente consolidación de 12B.2 debe cerrar su recuperación explícita y ciclo de vida operativo sin duplicar indiscriminadamente historial ni inventar comprobantes para el pasado. No se presenta este commit como idempotencia integral. El cliente futuro conservará el comando canónico exacto y su identidad antes del envío; no se implementa todavía almacenamiento de comandos en navegador ni se cambia el contrato económico. Si se necesitara un registro adicional para una acción sin recibo, se justificará y acotará su costo antes de adoptarlo.

## Costos, seguridad y pruebas

No se añade un viaje SQL, tabla, índice ni escritura al camino nominal anterior. La nueva consulta usa los mismos siete viajes externos de la frontera (incluido el guard, reset, contexto y epoch); internamente verifica permiso, modo y busca por PK del recibo. Para partición se consulta también el plan por PK y se reutilizan validaciones acotadas del manifiesto y selección; se evalúa el descriptor dos veces en esa rama de recuperación. No se afirma costo cero ni se mide todavía p95/p99. No se toca la matemática AE, GM, Reference ni las migraciones 001–019. El costo de los codecs y copias de entrada se mantiene sujeto a medición.

Pruebas dirigidas: Node comprueba igualdad de wire con puertos de ejecución, estados acotados, rechazo de ámbito y operación no soportada, ACL exacta por versión y uso de transacción sólo lectura. PostgreSQL real prueba migración y ACL, recibo visible después de commit y no visible durante transacción en vuelo/rollback, conflictos, permisos, ingreso y partición reales. El fixture de HTTP/OIDC/pg real inyecta pérdida de respuesta DESPUÉS de un COMMIT exitoso, verifica HTTP 503 y consulta posterior sin reintento y con revocación. La inyección no es una caída física real del socket; el commit sí debe llegar a PostgreSQL. Contenedor descartable y driver existente. No se ejecutó el fixture PostgreSQL en autoría por ausencia de Docker/psql. CI nuevo pendiente.

## Requisitos obligatorios de rendimiento para 12B.3

Conservar línea base antes de optimizar; siete viajes secuenciales de frontera, costo de guard de membresías transitivas por checkout y DISCARD ALL, planes/buffers/cardinalidades/N+1 internos de SP (especialmente bindings y consentimientos), p50/p95/p99 con tamaño muestral explícito, espera del pool, locks por principal/proyecto/grant, contención y recuperación de 40P01, crecimiento de evidencias y almacenamiento. Medir carga mixta y degradación de rutas ligeras/sitio público, incluso cuando se comparten CPU/memoria. El AE síncrono de prepareAllocation/preparePartitionedAllocation en el gateway financiero libera la conexión primero, pero puede bloquear el event loop; comparar con ejecutor separado existente, costo de serialización, heap/RSS, admisión, timeout y equivalencia matemática exacta. No usar el máximo o el p95 exploratorio de 20 muestras como SLA; no declarar p99 con esa evidencia. No retirar controles de seguridad sin equivalencia demostrada. El traslado de la aritmética pura y nomenclatura histórica pendiente se mantiene dentro de consolidación 12B.2 y preservación de reproducibilidad.
