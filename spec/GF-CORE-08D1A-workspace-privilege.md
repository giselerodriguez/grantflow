# GF-CORE-08D1A — Privilegio mínimo de aprovisionamiento

Estado: entregado, ejecución SQL y aceptación local pendientes. Base: GF-CORE-08C4B, 407 pruebas distintas y cinco grupos SQL históricos. No es SP-PostgreSQL financiero.

## Evidencia y decisión acotada

Inventario local de 08D1: `spec/acceptance/runs/GF-CORE-08D1-security-baseline-20261214T210445Z.txt` (salida comunicada por Gisele, EXIT_CODE=0; bytes del log local pendientes de verificación). PostgreSQL 17.12; migración 001 con digest coincidente; los roles de aplicación carecen de atributos administrativos. Reader SELECT en las ocho tablas; writer/runtime INSERT en siete, incluido workspace; UPDATE acotado en scenario y scenario_view. Sin RLS. TEMP permitido; writer puede hacer SET ROLE runtime. El inventario no es prueba de autorización institucional.

La inspección de reader.mjs y writer.mjs no identifica INSERT en workspace; los fixtures de integración writer y catálogo aprovisionan sus ámbitos mediante la cuenta administrativa. Se retira exclusivamente INSERT sobre workspace del rol runtime. Si existen grants alternativos, incluidos grants por columna, la postcondición falla y la transacción revierte. No se otorgan privilegios nuevos, no se crean tablas ni se modifican filas de dominio. No se altera 001 ni el aprovisionamiento histórico. El registro de la migración 002 se añade en la misma transacción. Se utiliza el mismo advisory lock de migración, sólo para operaciones administrativas.

La migración se ejecuta una vez, después de 001 y del aprovisionamiento de reader/writer; no ejecutar `migrate.sh` histórico nuevamente. En una instalación nueva, el orden es 001, provisionadores, 002. No cambiar configuración de otras bases ni contraseñas. La prueba histórica `001_schema.sql` pertenece al perfil de privilegios 001: crea un workspace como runtime y no es una regresión compatible después de 002. Se conserva intacta como evidencia histórica. Las pruebas de repositorio con workspace creado por administración mantienen sus precondiciones.

## Modelo de amenazas: propuesta pendiente de decisión

Separar usuarios HTTP, errores de aplicación, compromiso de credenciales SQL y administrador/host. El servicio debe resolver identidad autenticada y membresía/facultad institucional antes de acceder al repositorio; nunca usar principal/workspace declarados por el navegador como autoridad. Los roles económicos GM no sustituyen permisos de aplicación. Acuses acotados a workspace y principal resuelto. No se prescribe un proveedor de identidad ni una política RLS definitiva en 08D1A.

RLS con contexto transaccional puede defender de omisiones de filtro; no basta contra control arbitrario del mismo rol SQL si éste puede elegir el contexto. Revocación de membresías, ciclo de vida de sesión, resolución de permisos, cuotas y acceso directo a SQL son decisiones pendientes. Reader y writer todavía acceden a todos los workspaces por SQL. No habilitar HTTP durable hasta cerrar las puertas obligatorias y acreditar la autorización de todos los caminos.

Se mantiene TEMP y SET ROLE en este incremento: no hay evidencia de escalada administrativa por esos permisos; su necesidad y tratamiento se revisarán con el modelo de amenazas, incluyendo funciones, search_path y pool. No confundir default_transaction_read_only con prohibición irrevocable de escritura. La mutabilidad estructural de scenario/view y la inserción de eventos/acuses se evalúan en 08D2 y siguientes.

## Validación

Ejecutar `002_lab_workspace_privilege.sql` con psql -X -v ON_ERROR_STOP=1 y variable migration_sha calculada del archivo de migración; luego ejecutar por separado `tests/002_lab_workspace_privilege.sql`. Los cinco grupos de controles SQL verifican matriz efectiva, rechazo INSERT por writer, reader y runtime mediante SET LOCAL ROLE, lectura de workspace aprovisionado, escritura estructural permitida de un acuse sintético y rollback. No prueban autenticación real de login, replay, economía ni aislamiento por workspace. El acuse sintético no es un acuse semántico y jamás se confirma. No ejecutar todas las baterías históricas. Los nuevos grupos SQL se contabilizan aparte, sin aumentar las 407 pruebas distintas de Node.

## Auditoría transversal

Arquitectura: sin cambios de AE/GM/SP ni frontend. Contratos: se separa aprovisionamiento de uso. Seguridad: reducción verificable, no autorización real. Fan-out/costo SQL: cero sentencias nuevas por operación ordinaria; comprobaciones sólo en migración y ensayos. Latencia p95/p99: no medida; no se supone impacto nulo de una migración en operación concurrente. Concurrencia: lock de instalación y timeout; ejecutar sin escrituras concurrentes de aplicación. Complejidad: no aumenta la complejidad de caminos de datos. Mantenibilidad: migración pequeña, histórica intacta, ninguna dependencia nueva. Pendiente 08D1B: aprobar modelo de amenazas y diseñar frontera de autorización; la ubicación del frontend y campaña UX permanecen pendientes.
