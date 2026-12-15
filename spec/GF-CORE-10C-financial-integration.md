# GF-CORE-10C — candidato de integración y aceptación financiera

Base: cierre 10B `ad4a6251f30ab899a5158a86539dba881e916f21`. No se toca `gf_lab`, Cardano ni los archivos nominales históricos. El corte se ensaya sobre una base descartable con 001–004. La aceptación queda condicionada a las evidencias locales auténticas y a la evaluación de rendimiento; no se afirma conformidad general ni RF-ARQ-001.

## Contratos

- `read_planning` captura estado vigente en una sentencia consistente. Expone explícitamente `Live`/`Retired`, vigencia, saldo, versiones, cotización, reglas y bases actualmente referenciadas. No recompone el historial. Su costo crece con la configuración del proyecto, acotada por el perfil; no es una lectura paginada.
- `financial-planning` pertenece a la aplicación. Proyecta AE y GM existentes, prepara una orden `Atomic` sin consentirla ni ejecutarla. Comprueba identidad, ámbito, versiones, conversión exacta, ventana completa y máximo 16 líneas. Si una propuesta puntual no cabe en todo el intervalo, rechaza, no asegura encontrar otra solución intervalar. El tag hipotético de la proyección no equivale a simular la contabilidad SQL ni a autorizarla. SP valida de nuevo la transición.
- Reference v2 incorpora revisión consentida de fórmula/base y delegación por titulares directos, con versiones y consumos preservados. El verificador independiente mantiene evidencia inicial de reglas por recorrido causal. No se cambian identidades económicas, partes, ámbitos o elegibilidad general. Se conserva el motor nominal original y su huella. La revisión de fórmulas no crea capital.

## Frontera institucional

El gateway financiero reutiliza el verificador de aserciones Ed25519 y el almacén de sesiones institucional existente, sin exponer un endpoint ni volver a implementar OIDC. Principal estable `iss-v1:sha256(JSON([issuer,subject]))`. Dos pools de confianza con roles SQL separados, no un pool por organización. Verifica rol y contexto limpio, inicia transacción, instala principal/ámbito local mediante parámetros, ejecuta una función y confirma. Destruye conexión dudosa; no retry. Son cinco consultas cliente en el camino nominal del gateway (rol, BEGIN, contexto, operación, COMMIT), una sola llamada funcional en el puerto. El cálculo AE se realiza tras devolver la conexión. Los grants se administran en SQL por operador separado, no existe API de administración pública. La credencial de runtime es confiable y puede instalar un contexto; su compromiso permitiría suplantación. No se proclama RLS para este esquema, ni aislamiento de un operador malicioso.

Migración 004 distingue proyectos `Logical` (sólo logins de ensayo anteriores) y `Server` (sólo grupos de runtime). No convierte proyectos históricos. Se conserva el instante económico consentido `at` y se registra `acceptedAt` observado por PostgreSQL después del lock. Para ingresos y operaciones puntuales se exige at <= reloj < at+60 s; liquidación exige reloj en el intervalo consentido completo. El consentimiento permite hasta 24 h de anticipación, revisa vigencia y revocación al aplicar. El reloj es confiable del servidor, no prueba externa ni instante de COMMIT. No se registra automáticamente una transferencia externa. La evidencia de ingresos sigue dependiendo del acreditador; autenticidad externa requiere integración específica. Configuración y acreditación inicial no disponen de acuse idempotente general como las mutaciones contables; no repetir automáticamente si su resultado es incierto.

## Campañas independientes

| Batería | Controles |
|---|---|
| node | 6 planificación + 3 adaptación Reference + 5 identidad y conexión simulada |
| integration | 7 grupos SQL: integración, FULL_REQUIRED, stale CAS, dos órdenes distintas, lock por proyecto, desconexión antes de COMMIT/respuesta descartada después/reinicio, estado de compromiso |
| identity | 4 grupos SQL/Node: driver pg real y proveedor OIDC simulado con sesiones reales del módulo, principal, reloj, consentimientos, readReceipt tras reautenticación; rechazo de modo lógico |
| performance | 100 muestras por perfil 1/16 líneas; dos conjuntos pg_stat_statements anidados y tres EXPLAIN ANALYZE BUFFERS |

La campaña identity usa un puerto Docker aleatorio publicado exclusivamente en 127.0.0.1 y contraseñas SCRAM efímeras, no las de gf_lab. Las otras campañas no publican puertos. Requiere el paquete `pg` ya fijado en `off-chain/persistence-postgres`, Node, Docker e imagen PostgreSQL del corte anterior. Contenedores y volúmenes nuevos eliminados en finally. El ensayo de reinicio conserva un volumen sólo dentro de la campaña; no prueba pérdida física ni failover. La respuesta descartada no es un corte TCP; el gateway prueba COMMIT incierto con cliente simulado. El ensayo identity no usa un nuevo Keycloak real ni HTTP público.

## Medición y criterio de aceptación

El proyecto sigue siendo unidad de serialización. No se afirma que el lock sea óptimo, ni que la cardinalidad interna del SQL sea constante. `pg_stat_statements.track=all` recoge ejecuciones anidadas de la liquidación; suma de rows no equivale a filas examinadas, y los tiempos/blocos de llamadas inclusivas pueden solaparse. EXPLAIN mide tres consultas puntuales en la cardinalidad del fixture, no todos los planes del motor. Las muestras de psql autocommit excluyen preparación, consentimiento, gateway, HTTP y arranque de contenedor. Se informa p50/p95/p99 por rango más próximo. Sin presupuesto de producción inferido. No repetir 10A/B; el runner conserva logs 10C y exige HEAD y huellas anteriores. El cierre requiere revisar datos brutos, resultados, riesgos y cualquier defecto; el runner de este candidato no permite staging/accept automático. No se crea otro incremento.

Pendientes del alcance general, no eliminados: autenticidad externa/custodia, cambios generales de elegibilidad/autoridad y partición consentida; integración pública/multitecnológica y pruebas de producción; cardinalidades institucionales representativas; recuperación ante pérdida física; SP-Cardano y equivalencia completa entre tres motores. La aceptación SQL no convierte una transición contable en transferencia de activos.
