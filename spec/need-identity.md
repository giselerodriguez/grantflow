# GrantFlow — Identidad de necesidades y obligaciones económicas

Versión 0.1 — propuesta de diseño para la implementación 03. No implementada ni verificada en ledger.

> Evolución acordada: [GF-ECON-001](GF-ECON-001.md) define los requisitos objetivo del perfil cooperativo adaptativo. Este documento conserva su versión de línea base hasta la corrección correspondiente. No implica que las capacidades nuevas estén implementadas.

## 1. Alcance y relación con especificaciones existentes

Este documento complementa AE/GM/SP v0.2, los contratos de integración y la arquitectura Cardano v0.1. Trata GF-A08 de la auditoría 02. No modifica la independencia de los tres núcleos. El perfil experimental continúa limitado a ADA, categorías explícitas, acuerdos y necesidades aprobadas inmutables, y no habilita reservas ni pagos futuros condicionados. La ampliación de identidad no autoriza liquidaciones. Las revisiones, agrupaciones, sustituciones y pagos de obligaciones compartidas entre proyectos siguen siendo extensiones.

## 2. Entidades y relaciones

- `FundingNeed`: unidad del presupuesto o de planificación, con objetivo, categoría y estimaciones. Puede existir antes de identificar proveedor, contrato o acreedor. Una estimación no autoriza pago.
- `EconomicObligation`: unidad económica individualizable cuyo pago puede aprobarse; puede ser una adquisición, anticipo contractual, cuota o prestación, según el acuerdo. Una factura no es requisito universal.
- `DocumentaryEvidence`: documentos o registros que respaldan la identidad y el contenido. Un documento puede cubrir varias obligaciones; una obligación puede tener varias evidencias. El hash de un archivo prueba vinculación a bytes, no autenticidad fiscal ni exclusividad económica.
- `NeedApproval`: decisión autenticada de la autoridad competente que vincula proyecto, obligación, categoría, límite, destinatario y evidencia/condiciones exigibles. No autoriza disponer de fondos de un financiador.
- `SettlementOrder`: instrucción autorizada de pago; conserva identidad propia independiente de los conceptos anteriores.

En el perfil inicial se propone una correspondencia 1:1 entre obligación aprobada para liquidación y `NeedState`. Las necesidades de planificación que aún no tienen obligación individualizada pueden proyectarse al AE en un escenario separado, nunca como orden ejecutable. La denominación FundingNeed en SP se aplica a la unidad aprobada ejecutable en este perfil. La separación es semántica: no obliga a crear cinco tablas, tipos Aiken ni UTxOs por operación.

Ejemplo: la intención de reequipar una sala da origen a una orden de compra que establece una obligación por equipos. El presupuesto, la orden y la factura se vinculan a esa adquisición; no generan tres límites financiables independientes. Si existe un anticipo que forma parte del precio final, no puede contabilizarse además de ese precio como un gasto autónomo. El perfil inicial no admite desglose, anticipo con saldo superpuesto ni reparto documental complejo sin una individualización aprobada no solapada.

## 3. Contrato de identidad

| Identidad | Semántica |
|---|---|
| `PlanningNeedId` | Identidad de planificación, independiente del proveedor y de las cotizaciones. |
| `ObligationId` | Identidad estable de una obligación dentro del espacio de nombres de un registro económico autorizado. |
| `NeedId` | Identidad del estado financiable, vinculada 1:1 a ObligationId en el perfil inicial. |
| `EvidenceHash` | Compromiso criptográfico de evidencia específica, que no sustituye a ObligationId. |
| `OrderId` | Identidad de una orden de liquidación, con su propio control de repetición. |

El registro económico autorizado asigna una clave estable y no reutilizable. Debe existir una regla institucional para identificar y reconciliar documentos y alias. No se generan identificadores económicos aleatorios por cada reintento. La clave no depende del importe, categoría, destinatario, fecha de revisión, nombre de archivo o hash de PDF. Esos datos se vinculan al contenido aprobado, no a su identidad.

Candidato de contrato canónico: `(authority_namespace, obligation_reference)`, con campos binarios no vacíos de longitud acotada, codificación estructurada inequívoca y versión explícita. El espacio de nombres identifica al emisor del registro, no necesariamente al proveedor. La autoridad debe acreditar el vínculo entre referencia y obligación; el usuario no elige arbitrariamente su significado. El adaptador Cardano puede derivar una clave de 32 bytes mediante Blake2b-256 sobre CBOR de una estructura versionada con dominio `GRANTFLOW/OBLIGATION/V1`. El formato exacto de CBOR y los límites deben fijarse con vectores interoperables antes de producción. El ámbito de unicidad técnica inicial es una instancia de proyecto autenticada por su política. La identidad económica lógica no se redefine por migrar de tecnología.

## 4. Garantía y límites de confianza

Garantía objetivo: dentro de un proyecto, para cada clave económica canónica K, existe a lo sumo un registro histórico de admisión y un estado financiable asociado. No se permite volver a admitir K aunque la necesidad haya sido pagada completamente. La admisión duplicada no se corrige con otra identidad técnica.

El registro no demuestra que K represente una obligación real, que dos claves diferentes no describan el mismo gasto, que una factura no esté financiada fuera del proyecto o que no existan obligaciones parcialmente superpuestas. La gobernanza y el registro económico deben evitar alias, fraudes y solapamientos. Una autoridad deshonesta puede aprobar dos claves diferentes para un mismo gasto; no se afirma una garantía criptográfica contra ese caso. El alcance entre proyectos o sistemas exige otra fuente de unicidad y acuerdo de gobernanza.

## 5. Perfil de aprobación y estados

Un `NeedState` inicial candidato contiene identidad de proyecto, clave de obligación, identidad del estado (derivada, no elegida libremente), categoría, límite aprobado L > 0, liquidado P = 0, destinatario inequívoco, referencia de aprobación/evidencia y depósito técnico. No contiene principal custodiado. Una aprobación vincula exactamente estos hechos económicos y el perfil, no permite condiciones obligatorias desconocidas. La firma de la autoridad habilitada debe cubrir la operación concreta. Una aprobación externa no se presume auténtica por incluir su hash.

Se conserva 0 ≤ P ≤ L. El pendiente es L-P. Aprobación no equivale a pago, reserva ni consentimiento de un financiador. Se mantiene inmutabilidad del límite y destinatario en el perfil inicial. Las futuras revisiones preservan identidad y desembolsos anteriores; no se implementan aquí. En el futuro, una relación muchos-a-muchos entre necesidades y obligaciones exige controlar asignaciones no solapadas y topes acumulados por obligación además de por necesidad.

## 6. Alternativas de unicidad para Cardano

| Alternativa | Ventaja | Limitación |
|---|---|---|
| NFT de nombre determinista sin registro | Sencillo | Una política que permita emitir el mismo nombre otra vez no garantiza unicidad. |
| Una semilla distinta por solicitud | Evita reutilizar esa semilla | Dos semillas pueden representar la misma clave económica. |
| Lista de claves en ProjectState | Implementación directa | Datum y recorridos crecen O(n); contención global. |
| Raíz de conjunto autenticado con prueba de ausencia | Estado compacto | Costos de prueba, actualización global, complejidad de generación y verificación. |
| Registro ordenado distribuido en UTxOs | Inserción localizada, prueba de ausencia por intervalo | UTxO y depósito por entrada; índice off-chain, contención por intervalo y mantenimiento. |

Se selecciona experimentalmente el registro ordenado separado como candidato a implementar y medir. No se selecciona todavía una librería. Referencia: https://developers.cardano.org/docs/developers/curriculum/smart-contracts/advanced/design-patterns/linked-list/ ; https://developers.cardano.org/docs/developers/onboarding/lectures/advanced/design-patterns/linked-list/ .

## 7. Representación candidata del registro ordenado

Por proyecto existe un centinela autenticado y una secuencia estrictamente ordenada de nodos autenticados. Cada nodo tiene una clave K y un enlace a la siguiente clave o None. El centinela actúa como extremo inferior sin clave económica y apunta al primer nodo o None. El centinela debe crearse una sola vez en una apertura autenticada (o mediante bootstrap único probado). Preferencia inicial: emisión atómica al abrir proyecto, lo cual modifica deliberadamente el contrato de apertura actual; no es una refactorización sin cambio funcional.

Cada nodo y cada NeedState se autentica con tokens separados, derivados por dominios distintos de K, bajo la política de proyecto; centinela y PROJECT tienen nombres reservados distintos. Los hashes completos de 32 bytes respetan el límite de nombre de activo; no se añade un prefijo a un hash completo de 32 bytes. Toda comparación de claves se hace sobre bytes con un orden total explícito. Los distintos dominios se asumen resistentes a colisiones. Los nodos deben conservar claves y vínculos de forma íntegra, nunca permitir emisión ajena a la transición autorizada ni gasto libre. No se mezclan datos de liquidación con enlaces del registro; así una actualización de enlace no consume NeedState y una liquidación no consume el nodo de unicidad.

Para insertar K se consume exactamente su predecesor auténtico A, cuyo siguiente es B o None. Se comprueba A < K < B, usando los extremos abstractos cuando corresponde. Se recrea A con enlace K, se crea K con enlace B y se crea el NeedState vinculado. El resto del contenido de A y su token se preservan; el depósito técnico se trata con reglas explícitas. Se exige proyecto Open mediante referencia auténtica (no una lectura confiada del frontend), aprobación válida, emisión exacta de los tokens correspondientes y correspondencia uno a uno de las salidas. No se consume ProjectState en la inserción ordinaria. La coexistencia con los handlers actuales requiere ampliar el dispatch de spend para autenticar diferentes tipos de entrada; no confiar en datum o redeemer sin verificar el token correspondiente.

Prueba de unicidad por inducción: el registro vacío inicial es ordenado y no contiene duplicados. Una inserción con predecesor auténtico y adyacencia preservada, estrictamente dentro de su intervalo, añade una clave que no pertenece al conjunto anterior. Los dos enlaces resultantes conservan orden y continuidad. La propiedad se mantiene si todas las transiciones preservan estas invariantes, no hay rutas alternativas de mint/gasto, y cada predecesor se consume una sola vez según el ledger. Es un argumento de diseño, no una prueba formal del código. Una segunda inserción de K no tiene intervalo estricto válido. No basta con referenciar el predecesor sin consumirlo.

No borrar nodos mientras puedan admitirse obligaciones: borrar una clave reabre la posibilidad de registro. La conservación histórica no implica guardar todos los documentos dentro de datums. En cierre se requerirá una política explícita de retiro de depósitos y limpieza autenticada tras prohibición irreversible de registrar; no se implementa ni se promete recuperar esos depósitos todavía. Cero principal custodiado no equivale a cero depósitos técnicos. Debe quedar evidencia suficiente para auditoría y reconciliación histórica. No desplegar con fondos reales.

## 8. Idempotencia, concurrencia y cierre

Si una solicitud de registro tiene resultado desconocido, buscar la misma clave K y reconciliar la aprobación y estado auténticos. Si existe con contenido idéntico, tratarla como ya admitida; si difiere, conflicto, no sobrescritura. Un reintento no genera otra clave. El mismo mecanismo no sustituye al control de OrderId de una liquidación.

Dos inserciones sobre el mismo intervalo compiten por consumir A; una debe reconstruirse contra el registro vigente. Dos inserciones en intervalos distintos no necesitan consumir un mismo nodo, aunque pueden compartir una referencia de proyecto o entradas de fees; si el proyecto entra en cierre, una transacción construida con la raíz anterior puede quedar obsoleta. No se garantiza paralelismo efectivo hasta probarlo. La aprobación de una necesidad es distinta del consentimiento sobre una liquidación. Conservar el cierre financiero de SP; el registro no incrementa live_commitments.

## 9. Criterios técnicos y modularidad

- Fan-out: recuperar predecesor, raíz de proyecto y entradas de financiación en consultas acotadas; no recorrer toda la lista por RPC. El indexer propone el predecesor, el ledger autentica y verifica el intervalo.
- SQL: índice compuesto (project_id, obligation_key) sobre vista de nodos vigentes; buscar predecesor por rango ordenado y LIMIT 1; medir EXPLAIN ANALYZE y filas examinadas, no asumir el plan. Base tradicional con UNIQUE(project_id, obligation_key), transacción de registro y persistencia histórica.
- Latencia: medir p95/p99 de búsqueda, construcción, evaluación, firma, envío y confirmación; separar reintentos y evitar afectar el sitio público. Sin mediciones actuales.
- Concurrencia: contención de intervalo, no lock global de registro ordinario; medir tasa de conflictos y reintentos, incluido registro inicial y cierre.
- Complejidad: cantidad acotada de nodos por inserción, no O(n) de historial on-chain; los recorridos sobre entradas/salidas de la transacción y costos de autenticación sí cuentan. El índice off-chain y el número total de nodos crecen O(n); depósitos técnicos crecen con ellos. Medir y comparar con una alternativa más simple antes de comprometer producción.
- Modularidad: `identity.ak` para derivación; `obligation_registry.ak` para invariantes de orden/continuidad; `need.ak` para aprobación y estado económico; `project_state.ak` para apertura/estado; `project.ak` para dispatch, sin incorporar optimización, base de datos ni documentos. Pruebas de handlers en `validators/` de acuerdo con el compilador ya probado, fixtures en `lib/grantflow/tests/`. No crear archivos vacíos ni nuevas dependencias hasta necesitarlos.

## 10. Escenarios de aceptación propuestos

| ID | Caso | Resultado esperado |
|---|---|---|
| NI-01 | Necesidad estimada sin obligación individualizada | Solo planificación; no liquidación. |
| NI-02 | Presupuesto y factura de la misma adquisición | Misma clave económica; no duplicar techo. |
| NI-03 | Dos archivos distintos de la misma factura | Misma clave si el registro los reconcilia; hashes de evidencia pueden diferir. |
| NI-04 | Cambio de importe del mismo registro | No genera nueva clave; revisión no soportada en perfil inicial. |
| NI-05 | Dos obligaciones legítimas de igual importe y proveedor | Claves distintas si individualizadas por autoridad. |
| NI-06 | Aprobación ausente o firmante sin facultad | Rechazar. |
| NI-07 | Destinatario o importe alterado respecto a aprobación | Rechazar. |
| NI-08 | Creación de centinela auténtico y registro vacío | Aceptar una vez. |
| NI-09 | Inserción inicial | Aceptar; conservar orden y crear NeedState. |
| NI-10 | Inserción al inicio, medio y final | Aceptar cada intervalo válido. |
| NI-11 | Inserción de clave ya existente | Rechazar. |
| NI-12 | Repetición tras pago total | Rechazar nuevo registro. |
| NI-13 | Predecesor falso, ajeno o no consumido | Rechazar. |
| NI-14 | Enlace sucesor alterado o nodo intermedio omitido | Rechazar. |
| NI-15 | Emisión adicional o falta de NeedState/nodo | Rechazar. |
| NI-16 | Datum de NeedState con P distinto de cero | Rechazar. |
| NI-17 | Registro durante Closing/Closed | Rechazar. |
| NI-18 | Dos altas concurrentes de la misma clave | Como máximo una admisión. |
| NI-19 | Altas concurrentes en mismo intervalo, claves distintas | Conflicto y reconstrucción segura. |
| NI-20 | Altas en intervalos disjuntos | Comprobar ejecución sin consumo de raíz común. |
| NI-21 | Mismo identificador, contenido diferente tras timeout | Conflicto; nunca duplicar ni sobrescribir. |
| NI-22 | Dos claves diferentes para gasto real duplicado | Límite reconocido; exige control institucional, no afirmar rechazo automático. |
| NI-23 | Eliminación de nodo con proyecto abierto | Rechazar. |
| NI-24 | Registro intenta consumir o alterar capital de un compromiso | Rechazar. |
| NI-25 | Factura con obligaciones solapadas o reparto no representable | No activar en perfil inicial; revisión institucional. |

## 11. Secuencia de implementación y bloqueos

1. Fijar codificación de identidades y probar vectores deterministas entre Aiken y TypeScript cuando exista adaptador. Definir representación verificable de la aprobación y política inicial antes de habilitar pagos (GF-A03).
2. Implementar predicados de registro ordenado y pruebas aisladas, sin nueva librería por defecto.
3. Integrar creación de centinela, NeedState y registro con handlers mint/spend; preservar las pruebas anteriores adaptando los escenarios cuyo contrato cambie. Auditar posibles combinaciones de redeemers y emisión; probar en ledger con fondos descartables.
4. Medir costo y concurrencia, incluyendo depósito técnico por nodo y por necesidad. Comparar alternativa de registro autenticado compacto si el costo resulta desproporcionado.
5. Antes de producción: cierre y recuperación, titularidad de depósitos y top-up (GF-A01/A02), estrategia de migración, verificación de dependencias, autorizaciones y liquidación. La clave económica necesita un mecanismo institucional de normalización/reconciliación, todavía no implementado.

No se modificó código ni se ejecutaron pruebas. La propuesta se basa en los módulos de implementación 02 modularizados y en las especificaciones existentes. El registro ordenado, la correspondencia 1:1, el ámbito por proyecto y la creación del centinela al abrir son decisiones provisionales de diseño, sujetas a evaluación. No se acredita unicidad económica universal ni conformidad de producción.
