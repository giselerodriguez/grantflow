# GF-CORE-08D4 — Concurrencia y recuperación durable

## Contrato y alcance

El repositorio conserva su contrato de CORE-08A: una transacción para nodo, pertenencia, proyección, cabeza y acuse; clave `(workspace, principal, request_key)` y digest de solicitud; no rebase ni reintento automático. Si se pierde el resultado de COMMIT, `CommitOutcomeUnknown` obliga a reconciliar con el acuse propio bajo autorización vigente. Ausencia de acuse en una instantánea no demuestra rollback: la transacción original puede seguir en curso. El reenvío explícito con la misma clave y contenido se serializa con el lock de solicitud y recupera el resultado definitivo si existe. Otra clave no es un reintento seguro. Un rechazo determinista también puede tener acuse durable; los errores transitorios no se convierten en acuses exitosos.

No cambia el código operativo, las migraciones 001–006, el esquema, el núcleo ni la interfaz. D4 añade evidencia de transporte real y concurrencia al escritor ya implementado. El proxy es exclusivamente de pruebas, loopback, puerto efímero, sin TLS únicamente porque el laboratorio PostgreSQL existente usa conexión local sin TLS. Nunca registra mensajes ni credenciales. No se usa en el producto. Intercepta el mensaje simple COMMIT completo, y en el caso de respuesta perdida exige los mensajes PostgreSQL CommandComplete COMMIT y ReadyForQuery idle antes de destruir ambos sockets, sin entregar esos bytes al driver. Si el protocolo difiere, la prueba falla; no simula éxito. El escenario anterior a COMMIT corta antes de reenviar la consulta; también espera la desaparición del backend antes de comprobar ausencia de efectos. En ambos casos el driver experimenta una desconexión TCP real, el escritor devuelve incertidumbre y descarta el cliente, sin reintento automático.

## Controles

- Dos pruebas independientes del proxy: fragmentación de solicitud y de respuesta, pérdida antes del envío y después de confirmación; servidor TCP sintético, no acreditan PostgreSQL.
- Cinco pruebas PostgreSQL: pérdida antes de COMMIT (sin efectos, reenvío explícito); pérdida de la confirmación de append (acuse y archivo exacto recuperado desde otro proceso Node, conflicto de contenido y reproducción del acuse aunque avance la cabeza); rechazo durable con respuesta perdida y revocación; lectura sin acuse mientras hay transacción pendiente, segundo escritor espera lock real de clave; timeout SQL 55P03 sobre fila de escenario y reenvío posterior sin acuse transitorio.
- Fixtures aleatorios, limpieza administrativa y ausencia comprobada en ocho tablas más principal. No reiniciar el servidor, contenedor ni volúmenes. La recuperación en un proceso nuevo no constituye ensayo de caída del host o del servidor PostgreSQL, de pérdida de disco, replicación o failover. No se simulan transferencias financieras externas. No se introduce reintento automático, política de retención ni endpoint HTTP.

## Auditoría

Cero viajes SQL, tablas, índices, dependencias, pools o locks adicionales en el camino operativo. Los clientes adicionales y proxy pertenecen sólo a las pruebas. Los locks y timeouts existentes se mantienen sin relajación. No se infieren p95/p99, planes ni capacidad bajo carga de las duraciones de las pruebas. Riesgos residuales: operador compartido de confianza, autenticación final, semántica de SQL arbitrario, durabilidad frente a caída de servidor/almacenamiento y política de retención. D5 consolida garantías independientes A–E; 08E mide rendimiento y 08F integra la aplicación. SP-Reference, SP-PostgreSQL financiero y SP-Cardano siguen siendo obligatorios e independientes de AE y GM.

## Aceptación

La usuaria confirmó cierre D3 sin reportar el nuevo HEAD ni el SHA del resumen. El runner verifica localmente el padre D2 conocido, el inventario exacto del commit D3 (23 archivos), el manifiesto FIX01 y sus fuentes, el resumen ya versionado y los hashes de los ocho logs originales/finales. Contrasta además tres logs adjuntos recibidos. El HEAD real y SHA del resumen se registran en D4 sin inventarlos. Se valida cada campaña por separado y se hace staging exacto, excluyendo trabajos externos; no se ejecuta commit ni push automáticamente.
