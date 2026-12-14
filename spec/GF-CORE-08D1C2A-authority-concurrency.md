# GF-CORE-08D1C2A — Concurrencia real de la autoridad institucional

Estado: campaña preparada, ejecución PostgreSQL pendiente. Base: 08D1C1 aceptado en PostgreSQL 17.12; modelo A aprobado. Este incremento agrega solamente un controlador de pruebas y su documentación. No modifica la migración 003, el repositorio, AE, GM, SP ni el frontend. No habilita acceso HTTP durable.

## Objetivo y alcance

Acreditar el comportamiento de `gf_lab.auth_lock_write` con sesiones PostgreSQL independientes en READ COMMITTED. La función debe retener locks compartidos sobre el principal y la concesión efectiva hasta el final de la transacción. La comprobación inicial `auth_check` no sustituye la autorización definitiva. Los cambios que afecten la concesión deben competir por las mismas filas. No se simula todavía una escritura económica ni se mide rendimiento de producción.

## Ejecución reproducible

Desde la raíz: `python3 infra/postgres/tests/004_auth_concurrency.py`. Requiere Python 3, Docker local y el contenedor `grantflow-postgres` con migraciones 001–003 exactamente identificadas. Sin dependencias Python adicionales ni lectura de contraseñas. El controlador usa `docker exec -i ... psql -X -qAt -v ON_ERROR_STOP=1` como administrador local de pruebas; las transacciones que llaman al guard usan `SET LOCAL ROLE gf_lab_writer`. No acredita login SCRAM independiente. Cuatro PID distintos (observador, escritor, administrador y segundo escritor) se verifican explícitamente. Una respuesta de cada sesión está delimitada por un marcador; el observador confirma el PID del bloqueador mediante `pg_blocking_pids` antes de liberar la transacción. El sondeo tiene deadline, no presupone el orden mediante sleeps. Las sentencias, locks, espera de marcadores y transacciones inactivas tienen límites temporales. No hay reintentos de operaciones.

Los fixtures son dos workspaces y dos principales con IDs aleatorios, más tres concesiones. El aprovisionamiento requiere commit para que sean visibles a otras sesiones. Las pruebas no crean escenarios, eventos ni acuses. El cierre de sesiones precede a la limpieza administrativa delimitada a los IDs propios; comprueba ausencia de las filas. Si la confirmación del aprovisionamiento queda indeterminada, no se realiza borrado automático; los identificadores se imprimen antes de crear filas para permitir inspección. Un fallo de limpieza impide PASS final. No se ejecuta sobre una base de producción. No se reinicia ni borra el volumen.

## Grupos de control nuevos

| Grupo | Criterio de aceptación |
|---|---|
| C2A-01 | El escritor obtiene autoridad primero; el administrador espera al escritor, revoca después de COMMIT y el nuevo guard deniega. |
| C2A-02 | El administrador modifica primero `can_simulate`, `can_read`, `active` o `can_retire`; el escritor espera al administrador y deniega después de la confirmación, para cada variante. |
| C2A-03 | Dos escritores mantienen simultáneamente locks compartidos sobre el mismo principal y concesión; el segundo completa antes de liberar al primero. |
| C2A-04 | La desactivación global del principal compite en ambos órdenes, incluso en otro workspace; las comprobaciones posteriores deniegan. |
| C2A-05 | Una revocación de concesión no bloquea otro workspace del mismo principal ni otro principal en el mismo workspace. |
| C2A-06 | El rollback del escritor libera la autoridad retenida y permite confirmar la revocación. |
| C2A-07 | Una revocación abortada permite al guard bloqueado continuar con la autoridad vigente. |
| C2A-08 | La comprobación inicial permite una revocación concurrente; la revalidación posterior deniega. |
| C2A-09 | Las filas de fixture se eliminan y su ausencia se verifica. |

Los resultados deben ser nueve líneas PASS en orden, nueve observaciones de bloqueo exacto (1+4+2+1+1) y limpieza confirmada. La observación de compatibilidad exige que la segunda operación termine antes de liberar la primera, no un tiempo de espera arbitrario. El fallo de cualquier condición termina con código distinto de cero.

## Auditoría y límites

- Fan-out: ninguna consulta añadida a las rutas de producto. El guard existente tiene dos búsquedas por clave; el sondeo es exclusivo del controlador de pruebas.
- Costo SQL: no modifica tablas, índices o planes. No mide filas examinadas ni buffers.
- Latencia: los timeouts son límites de prueba, no p95/p99 ni SLA. No hay medición representativa de tráfico.
- Concurrencia: se prueba la autoridad aislada; no se acredita todavía el orden completo de locks de la escritura de escenarios, idempotencia ni efectos económicos.
- Complejidad: no hay pools por organización ni dependencias nuevas. La campaña usa cuatro sesiones de prueba, no cuatro por solicitud del producto.
- Seguridad: el administrador de pruebas es parte del modelo A; no se acredita todavía autenticación, RLS de dominio, protección de acuses ni exposición HTTP. La autoridad no puede derivarse de parámetros no autenticados.

## Continuidad

08D1C2B implementará y verificará el contexto transaccional de conexiones y el descarte ante estado incierto, antes de integrar lector/escritor y RLS de dominio. La división C2A/C2B separa la comprobación de la semántica SQL de los cambios del cliente. Deben mantenerse bloqueadas las escrituras durables HTTP hasta cerrar las puertas del repositorio.

Validación independiente: sintaxis Python y prueba local de transporte con proceso simulado. Sin servidor PostgreSQL disponible; nueve grupos SQL pendientes de acreditación local. El acumulado previo permanece en 407 pruebas Node y 16 grupos SQL.
