# GF-CORE-08D1B — Frontera de autorización institucional

Estado: propuesta de contrato para revisión. No implementa autenticación, RLS, migraciones ni exposición HTTP. Base local informada: `86aa136b75b477dbd9d2cc74eba28e69030e379c` (08D1A). Se conserva la separación entre el laboratorio hipotético, la persistencia institucional del laboratorio y los futuros SP efectivos.

## 1. Evidencia y alcance

El inventario `GF-CORE-08D1-security-baseline-20261214T210445Z.txt` registra PostgreSQL 17.12, propietario administrativo, roles lector y escritor sin atributos administrativos, membresía heredable del escritor en runtime, acceso global de lectura y ausencia de RLS. La migración 002 y sus cinco controles locales retiran INSERT sobre workspace a runtime sin retirar lectura ni las escrituras restantes. Los diez grupos SQL acumulados son históricos; no se revalidaron todos bajo 002. El inventario previo a 002 no acredita el resto de los privilegios actuales independientemente de la prueba posterior.

Fuentes revisadas: `infra/postgres/migrations/001_lab.sql`, `002_lab_workspace_privilege.sql`, `off-chain/persistence-postgres/{reader,writer,connection,writer-connection}.mjs`, `spec/GF-CORE-08A-persistence-design.md` y documentación de cierre 08D1A. El lector usa `pool.query` para lecturas simples y una transacción REPEATABLE READ READ ONLY para restore; el escritor consulta acuses antes de preparar el sucesor, vuelve a consultarlos bajo advisory lock de solicitud y bloquea el escenario para aplicar cambios. La preparación y replay de escritura se realizan fuera de la transacción escritora. Los dos factories son internos, aceptan identificadores de confianza, no verifican membresías; `receipt(principal,key)` permite seleccionar principal. Las claves SQL incluyen workspace, pero los roles tienen acceso entre workspaces. No se considera expuesto ese repositorio por HTTP.

## 2. Modelo de amenazas y garantía propuesta

| Amenaza | Respuesta requerida |
|---|---|
| Cliente no autenticado, identidad inventada, UUID ajeno | Identidad verificada en servidor, denegación por defecto, sin consulta privada previa a la autorización |
| Miembro lector intenta mutar; miembro intenta consultar acuse ajeno | Capacidad por operación y ámbito; principal no seleccionable por cliente |
| Filtro de workspace omitido en SQL legítimo | Defensa RLS por contexto transaccional y filtros explícitos conservados |
| Contexto ausente, malformado, reutilizado del pool | Denegar; contexto local a transacción, nunca a sesión persistente |
| Inyección SQL | Consultas parametrizadas, superficie cerrada, privilegio mínimo; no afirmar que RLS con GUC modificable contiene SQL arbitrario |
| Compromiso de credencial SQL compartida | Riesgo residual explícito de acceso entre workspaces y de inserciones/actualizaciones permitidas; no afirmar aislamiento frente a este actor |
| Compromiso de administrador/host | Fuera de la garantía de esta instalación institucional; no atribuir garantías de custodia a la persistencia |

Propuesta para una instancia institucional bajo operador confiable: autorización de aplicación más RLS como defensa frente a errores de filtrado, con pools compartidos. El contexto que el propio rol SQL puede establecer no es prueba criptográfica de identidad ni frontera frente al compromiso de ese rol. Si se exige aislamiento fuerte contra un rol SQL comprometido, comparar roles/credenciales separados por ámbito, un mediador confiable que no permita elegir el ámbito arbitrariamente o aislamiento de instancia; evaluar coste y modelo operativo antes de elegir. Una función SECURITY DEFINER que acepte un workspace/principal libremente no resuelve por sí sola el problema. La aceptación del riesgo residual requiere decisión explícita antes de declarar listo un despliegue multiusuario. No se elige proveedor de identidad, login propio, JWT ni IdP en esta propuesta.

## 3. Identidades y capacidades

La identidad autenticada se deriva de un mecanismo de autenticación verificado, no de los campos del cuerpo HTTP, del archivo importado, del UUID de escenario ni de una identidad económica de GM. Un principal interno estable corresponde a una identidad institucional verificada (p. ej. mapeo de emisor y sujeto estable, nunca email mutable como clave). La organización económica, su nombre descriptivo y el workspace son conceptos distintos; compartir un escenario u origen no concede membresía en otro ámbito. No traducir la identidad institucional automáticamente a actor económico. El modo de laboratorio permanece Hypothetical con effectiveAuthorization=false.

El selector de workspace del usuario es una solicitud de ámbito, no una concesión. El servidor resuelve principal, ámbito y capacidad a partir de identidad autenticada y membresía vigente. Contrato lógico mínimo, no DDL definitivo: principal estable, workspace, estado y capacidades acotadas de la membresía; unicidad por (workspace, principal). Sin permiso implícito, sin herencia universal, sin autoridad por coincidencia de nombres. El alta, revocación, modificación de capacidades y aprovisionamiento pertenecen a una frontera administrativa separada, no al escritor financiero ni a los factories actuales. Si existe desactivación global de principal, debe participar en la misma garantía de revocación; no asumirla resuelta por un chequeo de token previo.

| Capacidad lógica | Acciones |
|---|---|
| read | list, head, inspect, history, restore, export, comparación (ambas ramas dentro del mismo ámbito) |
| simulate | create, import, fork, apply (fork requiere también read de la fuente; apply requiere lectura de su estado para preparar) |
| retire | remove; requiere acceso al escenario |
| own-receipt | Consulta de acuses propios y reconciliación sin reenviar una mutación |
| administer | Alta/baja de membresías y aprovisionamiento; fuera del repositorio operativo |

Estas son capacidades propuestas, no roles laborales ni facultades GM. La implementación deberá explicitar si simulate y retire incluyen read o requieren su concesión independiente. Por defecto no se concede ninguna. Repetir una solicitud de mutación requiere la capacidad correspondiente vigente, incluso si ya existe acuse; consultar el resultado propio requiere own-receipt vigente. Revocar escritura no elimina un acuse, pero revocar todo acceso al ámbito impide consultarlo desde la API. No se aceptará un principal objetivo en una consulta ordinaria de acuse; acceso administrativo a acuses ajenos, si se necesita, requiere contrato separado y auditoría. No revelar existencia de ámbitos o escenarios inaccesibles ni registrar payloads privados o secretos en errores.

## 4. Frontera de ejecución y revocación

El adaptador de entrada resuelve identidad; un único punto de autorización centralizado traduce acción a capacidad y crea un contexto interno no fabricable desde datos de entrada. No exponer factories, pool, callbacks SQL, identidad de contexto ni prepared successor como parámetros HTTP. Un objeto congelado por sí solo no acredita procedencia. Mantener el repositorio existente interno hasta sustituir todos los caminos sin ámbito autorizado; inventariar consumidores de pruebas/CLI y conservar su carácter de herramientas de confianza.

Lecturas simples: autorizar y leer dentro de una instantánea coherente (una sentencia autorizada o transacción corta, dependiendo del diseño RLS). Lecturas múltiples fijan ámbito, principal y snapshot en una sola transacción; exportación/replay realiza CPU fuera de la conexión una vez obtenidos bytes de la instantánea autorizada. Política propuesta: una lectura ya autorizada puede terminar tras revocación; la revocación impide nuevas lecturas autorizadas. No prometer retirar datos entregados. Si el producto exige cancelación de respuestas en vuelo, requiere contrato adicional.

Mutaciones: 1) autorizar antes de consultar acuse o datos para preparación; 2) preparar sucesor fuera de locks y sin efectos; 3) abrir transacción escritora y revalidar autoridad vigente con serialización respecto de revocación; 4) conservar protocolo de idempotencia, lock por escenario, revisión y cabeza; 5) persistir acuse y efectos en la misma transacción; 6) confirmar solo tras COMMIT. El camino rápido de acuse previo también requiere autorización; si devuelve un acuse ya existente, no aplica una nueva mutación. La pérdida de respuesta no concede facultad de repetir automáticamente.

Candidato para el punto 3: bloquear en modo compartido la fila de membresía correspondiente antes de los locks existentes; la revocación/modificación de la misma fila toma lock incompatible. Si la revocación se confirma primero, la mutación se deniega sin efecto; si la mutación obtiene autoridad primero, la revocación espera su commit/rollback. FOR KEY SHARE no basta si se actualizan columnas no clave. FOR SHARE exige privilegio UPDATE en al menos una columna; no conceder UPDATE amplio sobre membresías al escritor. Evaluar una función de autorización/lock de alcance estrecho, propietario sin login, search_path seguro, objetos cualificados, EXECUTE retirado a PUBLIC y sin escalada; no dar por elegida esta solución antes de probarla. Si la autoridad depende de otra fila mutable (p. ej. principal activo), fijar su orden y protección equivalente. Orden propuesto: principal si corresponde, membresía, clave de solicitud, escenario(s) en orden estable. Sin lock global por workspace; miembros o ramas independientes no deben bloquearse por autorización ordinaria. Una membresía compartida permite lectores/validadores concurrentes; revocación espera operaciones breves, no AE/replay. No mezclar timeouts de autorización con rechazo económico determinista ni almacenar rechazo de acceso como acuse de negocio.

## 5. RLS y pools: diseño candidato, no migración

Abarcar las siete tablas con workspace (`workspace`, `origin`, `event_node`, `scenario`, `scenario_step`, `scenario_view`, `request_receipt`); `schema_migration` queda fuera del ámbito de datos privados. Evaluar USING y WITH CHECK por acción y rol; receipt además limita principal en rutas ordinarias. Verificar privilegios de columnas y que las políticas no reabran INSERT de workspace ni permitan actualizar membresías. Conservar filtros explícitos e índices de alcance. Si se usa contexto local (set_config(..., true) o SET LOCAL), establecerlo en el mismo cliente y dentro de la misma transacción que cada consulta protegida, parametrizar y validar, rechazar contexto ausente/vacío/inválido sin acceso, nunca permitir que un parámetro del cliente se convierta directamente en contexto autorizado. Auditar roles propietarios, BYPASSRLS, SET ROLE, funciones y PUBLIC. El dueño normalmente puede eludir RLS salvo FORCE; un superusuario conserva bypass. RLS no garantiza integridad semántica de eventos ni elimina todos los canales laterales de restricciones/errores; sanitizar respuestas y probar. No hacer una consulta por fila para verificar la misma membresía.

Impacto conocido: `reader.mjs` usa pool.query y writer lee acuse previo directamente desde pool. Un SET LOCAL seguido de pool.query no garantiza mismo cliente ni transacción. Se requiere adaptación explícita de ambos caminos y restore, y de la consulta de acuse dentro del writer, antes de habilitar políticas. No desactivar RLS para conservar comodidad del API. En error, rollback/descarte de conexión; pruebas alternando ámbitos/principales en pool de tamaño 1 y en paralelo. Los permisos TEMP y SET ROLE quedan en revisión; no afirmar que se retiraron. No duplicar las cuentas por cada necesidad ni crear pools por solicitud.

## 6. Presupuesto y pruebas de cierre (propuesto)

Autorización por solicitud, no por fila o entidad económica. Objetivo de consulta de membresía por clave única (workspace, principal), una fila; lecturas simples una comprobación, escrituras una inicial y una final; posible coste adicional de BEGIN/COMMIT y contexto RLS debe contarse explícitamente, no ocultarlo tras helpers. No presentar estos objetivos como mediciones. Medir consultas y viajes SQL reales, planes EXPLAIN/BUFFERS, filas/bloques, p95/p99 de autorización, adquisición de pool, duración de transacción y espera de locks. Pool lector y escritor hasta 8 cada uno por rol en instancia actual; no confundir límites con demanda efectiva. Fijar presupuestos basados en 08E antes de exposición; no mantener conexión durante cálculo externo. No añadir índices no justificados ni caché de autorización con vigencia indefinida. Revocación no debe depender de TTL de una caché para writes.

| ID | Control futuro (no ejecutado) |
|---|---|
| AUTH-01 | Principal ausente/falsificado, membresía inexistente o revocada: rechazo antes de datos y acuses |
| AUTH-02 | Miembro de A intenta listar/inspeccionar/exportar/restore/historial/compare de B, incluyendo UUID real y mismo visible_id: no acceso |
| AUTH-03 | Miembro read intenta todas las mutaciones; simulate/retire se distinguen y no implican administración |
| AUTH-04 | Acuse ajeno dentro de mismo ámbito, mismo request_key en distintos principales/ámbitos y reutilización con otro digest: aislamiento e idempotencia |
| AUTH-05 | Acuse preexistente con escritura revocada: no nueva mutación, lectura propia solo con permiso vigente |
| AUTH-06 | Revocación confirmada durante preparación; mutación posterior rechazada sin acuse de negocio ni efecto |
| AUTH-07 | Revocación concurrente con commit y ambas órdenes, sin locks globales; escenarios independientes |
| AUTH-08 | SQL legítimo omite filtro: RLS restringe lectura e inserción/actualización; contexto ausente/inválido falla cerrado |
| AUTH-09 | Pool 1, alternancia A/B, error y rollback, reutilización posterior, concurrencia con varios clientes: sin contaminación |
| AUTH-10 | Demostrar alcance residual de rol compartido capaz de fijar contexto, no etiquetar como garantía fuerte; verificar permisos negativos de administración |
| AUTH-11 | Instalación limpia 001 + aprovisionamiento + 002 + futuras migraciones, prueba 001 en su contexto original y pruebas actuales separadas |
| AUTH-12 | Fan-out, planes, p95/p99, memoria, waits, ausencia de N+1, presupuesto y no degradación pública no inferida |

No hay nueva prueba de Node ni nuevo grupo SQL acreditado por este documento. La prueba histórica 001 debe ejecutarse en una instancia con esquema/privilegios 001; para el esquema vigente crear una prueba versionada con aprovisionamiento administrativo y preservar el histórico. El script `infra/postgres/migrate.sh` aplica únicamente 001; todavía no es un runner reproducible de la secuencia completa.

## 7. Secuencia y decisiones abiertas

08D1B: revisar y aprobar contrato, modelo de confianza, capacidades y semántica de revocación. Implementación y aceptación adversarial de autorización/aislamiento se planifican como subincrementos posteriores de 08D1, o se ordenan explícitamente con 08D2–D4; no cerrar puerta E por aprobar diseño. Decidir fuente de identidades y alcance del modelo de compromiso de credenciales antes de diseñar DDL. 08D2: continuidad, vistas, retiro irreversible y revisión monotónica. 08D3: límites acumulados y exportabilidad. 08D4: concurrencia, pérdida real de conexión y recuperación. 08D5: verificar cinco puertas. 08E: coste SQL y rendimiento. 08F: integración durable solo después de garantías y autorización efectivas. AE, GM y SP permanecen independientes. No modificar 001/002, Cardano, frontend ni contratos financieros en este incremento documental.

Referencias externas de semántica SQL, no evidencia de ejecución local: PostgreSQL 17, [Row Security Policies](https://www.postgresql.org/docs/17/ddl-rowsecurity.html), [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html), [Privileges](https://www.postgresql.org/docs/17/ddl-priv.html).
