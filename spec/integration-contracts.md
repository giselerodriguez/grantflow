# GrantFlow — Contratos de integración

**Versión:** 0.1 · **Estado:** borrador para revisión. Compatible conceptualmente con AE, GM y SP documentales v0.2. No constituye una API implementada ni un formato criptográfico definitivo.

> Evolución acordada: [GF-ECON-001](GF-ECON-001.md) define los requisitos objetivo del perfil cooperativo adaptativo. Este documento conserva su versión de línea base hasta la corrección correspondiente. No implica que las capacidades nuevas estén implementadas.

## 1. Propósito y límites

La aplicación coordina el Allocation Engine (AE), el Governance Model (GM) y el Settlement Protocol (SP), preservando la independencia de cada núcleo. Los contratos definen semántica, datos, garantías, responsabilidades y errores observables. No fijan un lenguaje de programación común, infraestructura, persistencia ni blockchain. Una aplicación puede usar cualquiera de los núcleos por separado; el SP admite órdenes manuales sin AE y verifica sus condiciones sin confiar en la decisión de un GM externo.

Referencias normativas internas: [allocation-engine.md](allocation-engine.md), [governance-model.md](governance-model.md), [settlement-protocol.md](settlement-protocol.md). Este documento no habilita capacidades futuras de esas especificaciones.

## 2. Dependencias y fronteras de confianza

| Componente | Recibe | Entrega | No garantiza |
|---|---|---|---|
| AE | Problema matemático de una instantánea | Solución, cantidades residuales y certificado cuando corresponda | Consentimiento, custodia ni vigencia financiera |
| GM | Acuerdos, aprobaciones, hechos y evidencias | Admisibilidad, requisitos de autoridad y condiciones de proyección | Optimalidad ni ejecución de pagos |
| SP | Estado financiero auténtico, operación, reglas y evidencias pertinentes | Transición financiera válida o rechazo | Optimalidad ni veracidad de hechos externos no acreditados |
| Aplicación | Datos y resultados de los núcleos | Coordinación, traducción y preparación de operaciones | Autoridad para gastar por sí misma |

La aplicación depende de contratos de los núcleos. Ningún núcleo importa la implementación de otro. Los adaptadores implementan acceso a estado, autenticación, firmas, persistencia y ejecución con las garantías del núcleo correspondiente. Un verificador de reglas utilizado en la ejecución debe comprobar su semántica y autenticidad; no puede sustituirse por una función arbitraria inyectada por el solicitante. Compartir vocabulario no obliga a compartir clases, una base de datos ni un paquete común.

## 3. Perfil, versión y soporte explícito

Distinguir versiones documentales (0.2 de los núcleos), perfil matemático (`max-flow/v1`), perfil normativo y financiero inicial, versión del contrato de intercambio y versión de implementación. Se propone `integration/v1` como identificador del primer formato de intercambio; su esquema integral ejecutable queda pendiente. El subcontrato matemático [allocation-exchange/v1](allocation-exchange.md) ya está implementado y no sustituye `integration/v1`. La compatibilidad exige semántica soportada en los tres componentes relevantes, no igualdad de números de versión.

El perfil inicial admite un activo por proyecto, cantidades enteras, categorías de elegibilidad explícita, acuerdos y necesidades activas inmutables, consentimiento de cada compromiso afectado, liquidaciones parciales y conjuntas, y cierre con devolución por compromiso. La matriz de autoridades de GM requiere concretarse para cada proyecto. El objetivo de cobertura es una preferencia de propuesta, no una condición automática de pago.

Proporcionalidad, restricciones por par distintas de las capacidades implícitas, mínimos conjuntos, paquetes, reservas, ventanas económicas, revisión presupuestaria, aportes futuros y objetivos funcionales no se habilitan por esta interfaz. Se rechaza una solicitud que exija una capacidad no soportada; tampoco se descarta una preferencia solicitada para afirmar que se optimizó. Las extensiones tendrán contratos específicos, sin un DSL genérico ni plugins en v1. La selección del perfil inicial puede ser explícita, sin despachador automático.

## 4. Identidades y cantidades

- Identidades de proyecto, compromiso, necesidad, aprobación, acuerdo y orden son opacas, estables e inequívocas en su ámbito. Un titular puede tener varios compromisos. La aplicación conserva una correspondencia inyectiva entre compromisos y fuentes AE y entre necesidades y demandas AE; no agrupa por titular o categoría.
- El activo y su unidad mínima se determinan para el proyecto. No se mezclan activos. La identidad del activo debe ser verificable por el adaptador, no una etiqueta de interfaz.
- En memoria, enteros de precisión suficiente (por ejemplo, `bigint`); en JSON se proponen cadenas decimales canónicas: `0` o `[1-9][0-9]*`, sin signo, exponente, separadores ni decimales. Los movimientos requieren importe positivo; capacidades y contadores admiten cero. Rechazar pérdida de precisión, identificadores duplicados y referencias inexistentes.
- El formato concreto de identidad, límites de longitud, tamaños de mensajes y codificación binaria se establecerá con pruebas de interoperabilidad y límites de ejecución. La validez matemática no supone que un importe pueda representarse en un ledger concreto.
- Las líneas son dispersas, positivas y únicas por par. Un orden de presentación distinto no cambia el contenido semántico. Se rechazan duplicados, no se agregan silenciosamente al reconstruir una orden autorizada.

## 5. Lectura del estado y evaluación de gobernanza

La aplicación obtiene una instantánea coherente de los hechos financieros pertinentes: identidad y estado del proyecto, activo, compromisos y saldo custodiado, necesidades y pendiente aprobado, referencias de acuerdos y aprobaciones y requisitos de autoridad. La instantánea puede llevar una referencia de observación (revisión, posición del ledger o equivalente) propia del adaptador. No equivale a un lock, reserva ni garantía de vigencia futura. La lectura debe corresponder a un estado coherente, o declararse insuficiente para proponer.

El GM determina qué pares son elegibles, qué restricciones y objetivos deben proyectarse y qué condiciones no corresponden a la optimización (por ejemplo, consentimiento). En el perfil inicial los pares elegibles pertenecen al mismo proyecto y activo, tienen necesidad aprobada y categoría explícitamente permitida sin prohibiciones aplicables. Una regla desconocida o un hecho no acreditado no se convierte en permiso.

No se exige una aprobación de gasto concreta para generar una propuesta; se identifican los requisitos de consentimiento que deberán satisfacerse antes de ejecutar. La identidad y autenticidad de acuerdos y aprobaciones se verifican, no se infieren de declaraciones del cliente. La proyección matemática no reemplaza esos documentos ni su evidencia.

## 6. Proyección GM → aplicación → AE

Para cada compromiso elegible en un proyecto abierto, `capacity = S_i`; para cada necesidad aprobada, `amount = L_j - P_j`. Se incluyen solamente relaciones permitidas. La aplicación conserva el contexto no matemático fuera de la entrada del AE. Una ausencia de relaciones puede generar una solución óptima de valor cero; no implica por sí sola política inválida ni inexistencia de soluciones factibles.

Ejemplo de intercambio conceptual JSON (los nombres de campos ilustran la semántica y no afirman compatibilidad literal con una API existente):

```json
{
  "sources": [
    {"id": "C01", "capacity": "70"},
    {"id": "C02", "capacity": "60"}
  ],
  "demands": [{"id": "N01", "amount": "100"}],
  "eligibility": [
    {"sourceId": "C01", "demandId": "N01"},
    {"sourceId": "C02", "demandId": "N01"}
  ]
}
```

El perfil `max-flow/v1` se selecciona explícitamente fuera del núcleo si la instancia cumple sus condiciones. Si no puede expresarse una restricción matemática obligatoria, no se invoca este perfil como sustituto. Las condiciones de ejecución no matemáticas se preservan y verifican después; no se inventan aristas para representar firmas o derechos de devolución.

## 7. Resultado AE y reconstrucción financiera

El AE devuelve líneas positivas, total, residuos de fuente, pendientes de demanda y certificado de corte para el perfil base. La aplicación verifica factibilidad mediante el verificador independiente y, si presenta la solución como óptima, verifica el certificado correspondiente. Un resultado no verificable no se presenta como óptimo. No se requiere un certificado de optimalidad para liquidar una orden manual admisible.

Ejemplo de solución factible de cobertura máxima (una entre varias): C01→N01 por 40 y C02→N01 por 60. Total 100, residuos de fuente 30 y 0, pendiente de N01 igual a 0. No demuestra equidad. Si la política exige proporcionalidad, el perfil inicial no admite la solicitud.

La aplicación comprueba las correspondencias de identidad, reconstruye destinatarios y contexto de acuerdos y aprobaciones a partir de datos auténticos, no de los parámetros devueltos por el AE, y prepara una propuesta. Una propuesta no reserva saldo, no mueve dinero, no aumenta P ni D, y no requiere almacenarse como entidad financiera. La instantánea de cálculo puede conservarse para auditoría sin formar parte obligatoria del contenido autorizado.

## 8. Intención y consentimiento

Se propone separar `SettlementIntent` (contenido semántico), `AuthorizationEvidence` (prueba de consentimiento) y `SettlementOrder` (intención y evidencias). Los nombres son conceptuales. La intención se vincula al menos a:

| Campo semántico | Finalidad |
|---|---|
| Ámbito de protocolo, entorno y tipo de operación | Impedir reutilización entre dominios |
| Identidad única de orden | Impedir repetición del efecto |
| Proyecto y activo | Aislamiento |
| Líneas canónicas de compromiso, necesidad e importe | Vincular el reparto íntegro |
| Destinatario de cada necesidad afectada | Impedir redirección |
| Contexto pertinente de acuerdos, aprobaciones y autoridades | Verificar las reglas consentidas |

La evidencia de cada autoridad afectada debe vincular el contenido íntegro de la misma intención, no solo su propia línea. Los requisitos adicionales del proyecto se verifican si fueron acordados. No se acepta un booleano `authorized`, `eligible`, `verified` o `optimal` como evidencia suficiente. Identificar una autoridad y autenticar su consentimiento son pasos distintos. No se obliga a firmar a financiadores no afectados salvo regla de proyecto válida.

El formato canónico de bytes, hash, mecanismo de firma, dominios y resolución de autoridades quedan pendientes. El orden canónico se definirá con una comparación inequívoca de identidades; no se firmará `JSON.stringify` sin un contrato canónico. Si se utilizan firmas de una transacción tecnológica, se deberá demostrar que vinculan toda la semántica exigida y no únicamente importes globales. No se presupone que una firma pueda reutilizarse al reconstruir una transacción.

Las versiones de acuerdos activos son inmutables en el MVP; las revisiones futuras no reutilizan una evidencia que haya cambiado de significado. Una variación de saldo compatible no invalida por sí sola el consentimiento semántico. Un adaptador puede requerir nuevas firmas técnicas al reconstruir una operación, aunque el consentimiento institucional siga vigente. La vigencia temporal de evidencia no se presume; cualquier vencimiento exigido requiere mecanismo soportado y referencia temporal confiable.

## 9. Ejecución SP: revalidación y efectos

La orden, reglas y evidencias no son hechos confiables solo por provenir de la aplicación. Antes de aplicar una transición, el SP y su implementación verifican el estado pertinente vigente, proyecto abierto, activo, identidad de orden no ejecutada, identidad auténtica de compromisos/necesidades, elegibilidad y consentimiento, importes positivos, sumas salientes por compromiso y entrantes por necesidad, destino y ejecución exacta de pagos. En una transacción conjunta las comprobaciones se aplican a agregados y obligaciones individuales: un pago de salida no puede satisfacer dos obligaciones por simple repetición de una comprobación global.

Se verifican SP-I01–SP-I10. La liquidación aceptada reduce S, incrementa D y P y registra la ejecución de la orden; el principal no paga implícitamente comisiones o depósitos. La comprobación y los efectos deben ser atómicos en el mecanismo elegido. Un rechazo no altera el estado financiero del lote; costos técnicos externos, si existen, se contabilizan por separado. Ninguna evidencia de AE es necesaria para las invariantes financieras.

La prevención de repetición requiere evidencia durable, vinculada a la identidad y contenido de la orden. No basta con un identificador aleatorio, una caché local, el hash del transporte ni el hecho de consumir un estado que después se recrea. La representación eficiente queda pendiente y debe auditarse sin exigir cargar todo el historial por operación.

### Otras operaciones

| Operación SP | Contenido relevante y condiciones |
|---|---|
| `openProject` | Identidad, activo y acuerdo inicial; autoridad de apertura válida |
| `commitFunds` | Identidad nueva, titular, acuerdo, importe e ingreso efectivo bajo custodia |
| `registerNeed` | Identidad nueva, aprobación auténtica, categoría, importe y destinatario |
| `beginClosing` | Proyecto abierto y consentimiento de cierre acordado; impedir nuevas liquidaciones |
| `refund` | Proyecto en cierre, saldo positivo, destino legítimo; devolver todo el saldo del compromiso sin veto adicional arbitrario |
| `finishClosing` | Proyecto en cierre y prueba de ausencia de capital bajo custodia; no requiere nuevo consentimiento discrecional |

Las operaciones se distinguen por su semántica y ámbito; no hay `update` o `delete` genéricos. Queda por resolver la comprobación eficiente de ausencia de saldos en el cierre sin confiar en una enumeración incompleta del cliente.

## 10. Concurrencia, reintentos y observación

Dos órdenes que caben individualmente en la instantánea pueden ser incompatibles en conjunto. Se revalida con garantías atómicas sobre los compromisos y necesidades afectados y sobre el estado de apertura/cierre. Operaciones disjuntas deben poder progresar independientemente en la medida permitida por el adaptador. No se impone un lock global ni una versión global como requisito de consentimiento.

Distinguir reenvío idéntico (consultar resultado previo o rechazar sin nuevo pago), misma identidad con contenido diferente (conflicto), conflicto por estado obsoleto (releer y revalidar), y resultado de transporte desconocido (reconciliar antes de generar una nueva orden). No asignar automáticamente un nuevo identificador para reintentar una orden cuyo resultado se desconoce. Si cambia el contenido consentido, obtener nueva evidencia y una identidad apropiada. No ejecutar efectos financieros parciales por reintento.

La aplicación puede observar `Prepared`, `Submitted`, `Observed`, `Settled`, `Rejected` o `Unknown` como estados operativos candidatos, no como estados del núcleo SP ni garantía de finalidad. Envío y observación no equivalen necesariamente a liquidación definitiva. El adaptador define criterio de confirmación, tratamiento de reorganizaciones o reversión, reconciliación y evidencia de ejecución. No se promete atomicidad de pagos externos múltiples por utilizar una transacción SQL.

## 11. Resultados y errores de integración

Preservar la semántica de los resultados AE (`Optimal`, `Feasible`, `Infeasible`, `Unsupported`, `InvalidInput`, `Unknown`) y GM (`Admissible`, `Denied`, `InvalidInput`, `Unsupported`, `Indeterminate`). No convertir una solución de valor cero en error ni un timeout en imposibilidad demostrada. En SP se distinguen rechazo de política/evidencia, falta de capacidad, conflicto de identidad, estado no permitido, capacidad no soportada, y ejecución/observación indeterminada. La enumeración definitiva y los códigos de transporte quedan pendientes.

Un resultado negativo confirmado no se confunde con un fallo de red. Los errores deben indicar etapa, causa y posibilidad de reintento sin exponer credenciales. Ningún error habilita un pago. Un fallo de optimización no bloquea por sí mismo la ruta manual si la política y las garantías SP permiten la orden manual.

## 12. Evolución y compatibilidad

Cada ampliación debe declarar qué hechos incorpora, qué restricciones proyecta, qué autoridad las define, cómo se verifica su cumplimiento y qué operaciones financieras añade o modifica. El AE puede soportar un modelo que todavía no sea ejecutable por el SP; ese resultado puede servir de planificación identificada como tal, no de orden automática. Una obligación de paquete no se reduce a elegibilidad; una reserva no se reduce a una firma; una promesa no se convierte en saldo; una revisión no reinicia el historial. Los campos que alteren semántica requieren nueva versión o perfil; no se ignoran por compatibilidad. La aceptación de metadatos inocuos se definirá en el esquema concreto.

## 13. Auditoría de integración

| Criterio | Requisito de diseño y medición |
|---|---|
| Fan-out | AE sin consultas externas; agrupar lectura y verificación de hechos pertinentes, medir consultas y validaciones por orden |
| SQL | Cuando corresponda, revisar índices, cardinalidades, filas examinadas, planes y ausencia de N+1 |
| Latencia | Medir p50/p95/p99 por lectura, proyección, resolución, verificación, construcción, firma, envío y confirmación; distinguir tiempo humano y de red |
| Concurrencia | Medir conflictos, alcance de locks/estados consumidos, reintentos y tiempos; no bloquear recursos disjuntos por defecto |
| Complejidad | Representación dispersa; agregación por compromiso y necesidad; evitar recorridos globales repetidos e historial ilimitado por orden |
| Seguridad | Evidencias auténticas, integridad de intención, rechazo explícito de reglas no soportadas, conservación y prevención de doble satisfacción |
| Presupuesto tecnológico | Medir tamaño de mensajes/transacciones, memoria, CPU y comisiones; definir límites explícitos a partir de pruebas |

No se fijan umbrales de rendimiento sin mediciones. El tamaño del lote debe estar acotado por las capacidades reales del adaptador; dividirlo automáticamente no es equivalente si el acuerdo exige atomicidad.

## 14. Escenarios de aceptación propuestos

| ID | Escenario | Resultado esperado |
|---|---|---|
| INT-T01 | Compromisos del mismo titular con distintas reglas | Identidades y capacidades independientes |
| INT-T02 | Proyección de A70, B60 y necesidad100 | Relaciones y cantidades correctas |
| INT-T03 | Política obligatoria no soportada | Rechazo explícito, sin degradación a flujo máximo |
| INT-T04 | Preferencia secundaria solicitada no soportada | No afirmar que se optimizó |
| INT-T05 | Flujo óptimo cero | Resultado factible de valor cero |
| INT-T06 | Certificado inválido | No declarar optimalidad |
| INT-T07 | Asignación manual no óptima, admisible | Puede liquidarse sin AE |
| INT-T08 | Cantidades mayores que el entero seguro de JS | Intercambio exacto, sin redondeo |
| INT-T09 | Líneas duplicadas o identidad inexistente | Rechazo |
| INT-T10 | Reordenación de líneas | Mismo contenido semántico; verificar codificación canónica futura |
| INT-T11 | Alterar destinatario o importe autorizado | Rechazo |
| INT-T12 | Evidencia de otra orden, operación, activo o entorno | Rechazo |
| INT-T13 | Un consentimiento requerido ausente | Rechazo del lote completo |
| INT-T14 | Saldo cambia pero sigue siendo suficiente | Revalidar; no exigir nuevo consentimiento semántico solo por ese cambio |
| INT-T15 | Dos órdenes exceden juntas saldo o pendiente | Solo efectos conjuntamente válidos |
| INT-T16 | Reenviar orden efectuada o reutilizar ID con otro contenido | Sin pago nuevo; distinguir conflicto de identidad |
| INT-T17 | Timeout después del envío | Resultado desconocido; reconciliar antes de crear otra orden |
| INT-T18 | Cierre concurrente con liquidación | Solo transición compatible con estado vigente |
| INT-T19 | Devolución a titular con cierre válido | Sin veto nuevo arbitrario |
| INT-T20 | Finalización con compromiso omitido y saldo positivo | Rechazo |
| INT-T21 | Una salida pretende satisfacer varias obligaciones indebidamente | Rechazo por pago agregado/individual insuficiente |
| INT-T22 | Plan con aporte futuro sin custodia | No autorizar liquidación por la proyección |
| INT-T23 | Lote demasiado grande para ejecución atómica | Rechazo explícito; no dividirlo sin consentimiento compatible |
| INT-T24 | Versión de semántica desconocida | No aceptar por compatibilidad supuesta |

Escenarios documentales; todavía no ejecutados. Complementan, no reemplazan, las pruebas de cada núcleo.

## 15. Decisiones pendientes

Formalizar esquemas ejecutables e identidades, representación canónica, prueba de consentimiento, autoridades concretas de apertura/cierre, mecanismo de repetición, autenticación y unicidad de estados, verificación de cierre, comisiones, confirmación/reconciliación y límites tecnológicos. No se decide todavía estructura de carpetas de código, repositorios, base de datos, tokens, UTxOs ni selección automática de solucionadores. La arquitectura Cardano deberá demostrar el cumplimiento del contrato financiero inicial y declarar cualquier incapacidad; no se debilitarán invariantes para acomodar una tecnología.
