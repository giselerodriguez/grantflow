# GF-CORE-08C3A — Preparación y confirmación HTTP del borrador local

## Alcance y restricciones

Se incorporan dos acciones al servidor local existente, compartido por los frontends histórico y Vue. El nuevo cliente TypeScript valida sus respuestas. No hay formulario nuevo en este incremento. CORE-08C3B integrará el asistente y el gate de reconciliación de `createLab`; no se debe conectar el método de confirmación directamente a un botón que ignore ese gate.

No se cambia el constructor CORE-08C1 ni ninguna de las fuentes de identidad de CORE-06. No se utiliza PostgreSQL, no se cambia el perfil nominal, no se otorga consentimiento ni se constituye capital. No hay nuevos paquetes.

## Contrato HTTP

Las acciones utilizan el mismo `POST /api`, Host local, Origin local, `Content-Type: application/json` y `X-GrantFlow-Local: 1` existentes.

- `prepareDraft`: campos exactos `action,draft`. Ejecuta `prepareProjectDraft`; si se rechaza, devuelve su ruta y motivo. Si se prepara, responde `PreparedGenesis`, `scope: LocalTemporary`, `draftDigest`, `info`, `preview`, `effectiveAuthorization: false`. No devuelve la génesis ni inserta el escenario en el catálogo.
- `confirmDraft`: campos exactos `action,draft,expectedDigest`. Verifica la forma de la huella, vuelve a preparar el borrador, recalcula la huella, exige igualdad y verifica disponibilidad del identificador. Crea desde la génesis derivada en el servidor, comprueba raíz y cabeza y publica en el catálogo temporal. Devuelve `Created`, `info`, `effectiveAuthorization: false`, `scope: LocalTemporary` y `draftDigest`. Un cambio requiere nueva previsualización. No se aceptan una génesis, workspace o principal del navegador en estas acciones.

La huella SHA-256 se calcula sobre JSON de un objeto con dominio `grantflow-local-draft-confirmation/v1`, borrador validado, identidad de implementación, raíz y cabeza. Las claves de los objetos se ordenan recursivamente; el orden de las listas se conserva. Se incluyen el identificador y la etiqueta visible de la metadata, incluso cuando la etiqueta no modifica la raíz económica. Se utiliza exclusivamente esta representación para la vinculación, no para reemplazar el codec de archivo histórico.

La huella no acredita que un humano leyó el resumen, no es secreta, no es una firma, ni un token de autorización o reserva. El futuro asistente debe invalidar la preparación al editar, capturar una copia del borrador de cada solicitud y descartar respuestas de revisiones anteriores. Confirmar requiere una acción explícita. El servidor actual es de un solo proceso local; el ID permanece reservado solo mientras está en su catálogo. La acción histórica `create` sigue disponible para compatibilidad y no exige esta huella. No se afirma que toda creación de la API tenga este protocolo. No existe idempotencia durable en estas dos acciones. El cliente conserva `UnconfirmedWrite` para respuestas perdidas/incompatibles y no reintenta; el futuro formulario usará la reconciliación de `createLab` antes de permitir otras escrituras.

## Identidades, ámbito y complejidad

- Los identificadores económicos del borrador siguen siendo referencias estables. La etiqueta de escenario es presentación, no identidad económica. No se añade un padrón de organizaciones ni se inventan etiquetas institucionales. Un padrón futuro debe separar ID estable y nombre mutable y especificar su persistencia y ámbito.
- El filtro de workspace del repositorio no equivale a autorización HTTP. Estos endpoints no seleccionan workspaces ni principals; solo usan el catálogo en memoria existente. Antes de exponer escrituras durables, resolver autenticación, autorización de pertenencia, resolución server-side de identidad y pruebas negativas. No se publicará este servidor como servicio multiusuario.
- Preparar y confirmar hacen cero consultas SQL. Una confirmación requiere una solicitud HTTP y reconstruye el borrador, además de abrir la génesis en el catálogo. Esto duplica parte del trabajo de apertura, pero evita modificar la identidad del laboratorio; medir antes de optimizar. El futuro formulario no llamará al servidor por pulsación.
- No se optimiza el append frío. Medir historiales 128, 512, 1024, 2048 con SQL, transferencia, replay, validación y serialización por separado, p95/p99, cardinalidad, memoria y contención. Si un límite de archivo/nodos impide alcanzar un tamaño, registrar ese límite, no modificar el contrato para obtener el dato. La suma de replay de prefijos es al menos cuadrática si cada replay es lineal. La implementación de referencia puede tener costos adicionales. No introducir caché antes de medir.

## Aceptación

Siete pruebas nuevas contra HTTP real en loopback y el cliente TS, sin dependencias de Vue, más regresiones dirigidas del servidor y cliente: CORE-07A (11), 07B1 (11), 07B6A (8), 07B6B catálogo (9). No se suman regresiones al total de pruebas distintas. El check de tipos y build de Vue quedan pendientes en WSL, con el lockfile existente. No se ejecutó PostgreSQL. No se prueba interacción visual hasta 08C3B.

SP-Reference permanece como referencia hipotética. SP-PostgreSQL financiero y SP-Cardano son obligatorios para conformidad multitecnológica, no sustituidos por la persistencia del laboratorio.
