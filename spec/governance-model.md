# GrantFlow — Especificación del modelo de gobernanza

**Versión:** 0.2 · **Estado:** propuesta para revisión.

> Evolución acordada: [GF-ECON-001](GF-ECON-001.md) define los requisitos objetivo del perfil cooperativo adaptativo. Este documento conserva su versión de línea base hasta la corrección correspondiente. No implica que las capacidades nuevas estén implementadas.

## 1. Propósito, independencia y límites

El Governance Model (GM) expresa acuerdos de financiación mediante reglas inequívocas, determina la admisibilidad de las operaciones y define las autoridades y evidencias requeridas. No calcula asignaciones óptimas, custodia capital, firma por terceros ni ejecuta transferencias. No depende del Allocation Engine (AE), del Settlement Protocol (SP), de una blockchain, de una base de datos o de un proveedor de identidad concreto. La capa de aplicación traduce los contratos de cada componente y coordina su uso.

Una política institucional no equivale a un permiso de ejecución. Una asignación elegible puede no estar autorizada; una autorización válida puede dejar de ser ejecutable por falta de saldo, cierre o cambios de reglas aplicables. La factibilidad, la preferencia, el consentimiento y la ejecución son propiedades distintas.

No se interpretarán automáticamente contratos en lenguaje natural. La representación estructurada debe ser acordada por las autoridades competentes. El modelo no acredita por sí mismo la identidad legal de una institución, la autenticidad de una factura ni el cumplimiento jurídico de un convenio.

## 2. Conceptos y responsabilidades

| Concepto | Semántica |
|---|---|
| `Party` | Identidad de una parte institucional o de un actor reconocido; independiente de sus credenciales tecnológicas. |
| `Authority` | Facultad verificable para una acción y ámbito determinados, con vigencia explícita. |
| `FundingAgreement` | Acuerdo autenticado que vincula un compromiso con su proyecto, titular, políticas y condiciones de autorización y devolución. |
| `Policy` | Conjunto identificado y versionado de reglas obligatorias y preferencias. |
| `Rule` | Condición declarativa de semántica definida, con ámbito, parámetros y tipo conocidos. |
| `Preference` | Criterio de selección entre soluciones admisibles; no es por sí mismo autorización ni restricción. |
| `NeedApproval` | Aprobación verificable del importe, categoría, destinatario e identidad de una necesidad; en extensiones, versión y condiciones temporales/funcionales pertinentes. |
| `AuthorizationRequirement` | Condición de consentimiento exigida para una acción específica. |
| `AuthorizationEvidence` | Evidencia verificable del cumplimiento del requisito, vinculada al contenido autorizado. |

Son nombres conceptuales, no clases que deban crearse necesariamente. Un financiador puede controlar varios compromisos con políticas distintas. Una credencial no es una identidad institucional ni una autorización ilimitada.

## 3. Semántica explícita de las reglas

Para toda regla deben estar determinados, cuando corresponda: sujeto, ámbito, magnitud, referencia, operador, valor, unidades, período, instante de evaluación, carácter obligatorio o preferencial, autoridad, versión y vigencia. No se exige un registro genérico de diez campos ni un lenguaje de expresiones arbitrarias. Se prefieren tipos pequeños con semántica cerrada por familia.

Ejemplo: «hasta el 40 % de equipamiento» puede significar un máximo por necesidad aprobada, un límite agregado por categoría sobre el capital comprometido o una cuota sobre desembolsos acumulados. Es inválido cargar la frase como una regla ejecutable sin especificar cuál es su significado.

Para un compromiso i y una necesidad j, sean L_j el importe aprobado, P_j el desembolso previo total, H_ij el desembolso previo de i hacia j, C_i el capital comprometido y a_ij el importe propuesto. Ejemplos diferentes:

- Tope del 40 % del importe aprobado de cada necesidad: 5(H_ij + a_ij) ≤ 2L_j.
- Tope del 40 % del capital propio para una categoría K: 5 Σ_(j∈K)(H_ij + a_ij) ≤ 2C_i.
- Tope del 40 % de lo efectivamente liquidado de cada necesidad: 5(H_ij + a_ij) ≤ 2(P_j + Σ_k a_kj), para cada necesidad y ámbito pertinente.

El último caso acopla aportes y puede impedir desembolsos individuales que serían admisibles en un lote conjunto. Si se exige solo en el cierre, debe definirse una condición de cierre distinta; no se presume equivalencia con el control en cada transición. Estas reglas porcentuales son candidatas futuras, no soporte de la primera versión.

Las proporciones obligatorias se representan con racionales exactos (numerador y denominador positivo), sin coma flotante; las cantidades monetarias son enteras. Un máximo admite solo cantidades que satisfagan la desigualdad exacta. Una igualdad proporcional puede no ser representable en unidades mínimas: si se permite una tolerancia o un método de reparto, debe estar expresamente acordado. Nunca se redondea una obligación al alza para hacerla factible.

## 4. Familias y alcance

| Familia | Ejemplo | Alcance inicial |
|---|---|---|
| Elegibilidad binaria | Un compromiso admite categorías explícitas de necesidades | Incluida |
| Capacidades | Saldo disponible y demanda residual | Datos del estado financiero; no se redefinen por política |
| Identidad y ámbito | Mismo proyecto y activo; acuerdo vinculado al compromiso | Incluida |
| Autorizaciones | Aprobación de necesidad, consentimiento sobre orden concreta | Incluida conceptualmente; mecanismo de evidencia pendiente |
| Objetivo de cobertura | Maximizar importe total financiable | Incluido como preferencia de propuesta |
| Límites por par o agregados | Tope por necesidad o categoría | Futuro |
| Proporcionalidad | Cuota obligatoria o criterio de equidad | Futuro |
| Condicionales | A participa si B participa | Futuro |
| Temporalidad económica | Vencimientos, ventanas, prioridad por fecha | Futuro; no confundir con vigencia de evidencia |
| Indivisibilidad | Financiar todo o nada | Futuro |
| Dependencia funcional | Paquetes, sustituciones, precedencias y umbrales | Futuro |
| Revisión presupuestaria | Nueva versión de importe, cotización o condiciones | Futuro |
| Reservas y aportes proyectados | Derechos temporales sobre capacidad y obligaciones de aporte | Futuro |

El perfil inicial admite solamente la semántica necesaria para el perfil `max-flow/v1` del AE, más controles de identidad, autoridad y liquidación que no corresponden al problema de flujo. Una regla no soportada no se omite, no se degrada a preferencia ni se presume cumplida: se rechaza su activación para ese perfil o se declara la operación no evaluable. Una política con semántica no verificable en el SP tampoco puede habilitar pagos automáticamente, aunque el AE sea capaz de resolverla.

No se fija un límite universal de participantes. No se implementan un DSL de reglas, expresiones de usuario ejecutables, plugins ni negociación automática.

## 5. Composición y conflictos

La admisibilidad exige el cumplimiento conjunto de todas las restricciones obligatorias aplicables. Una política del proyecto no puede ampliar unilateralmente los derechos sobre un compromiso. La ausencia de una autorización o de elegibilidad explícita no se interpreta como permiso.

Una preferencia nunca anula una restricción. Dos preferencias pueden coexistir si se define el orden de objetivos o se acuerda una función de combinación. Si el orden no está acordado, no se selecciona arbitrariamente. En el perfil base solo hay un objetivo de cobertura; los empates algorítmicos reproducibles no se presentan como equidad institucional.

Un acuerdo puede ser válido aunque no haya una asignación positiva posible con el estado actual. Deben distinguirse una política ambigua o inválida, una política no soportada, una asignación no admisible y una instancia sin financiación posible. Una contradicción entre obligaciones no se resuelve eliminando una de ellas. No se garantiza decidir en general la satisfacibilidad de toda política imaginable.

## 6. Proyección al problema matemático

Dados compromisos y necesidades autenticados, sus saldos y las políticas aplicables, la gobernanza determina qué pares son elegibles y qué restricciones y objetivos corresponden a la instancia. La aplicación puede proyectarlos a las fuentes, demandas y relaciones del AE sin que el GM importe sus tipos o invoque su solucionador.

Para el perfil inicial, un par (i,j) es elegible si pertenece al mismo proyecto y activo, la necesidad está aprobada, el acuerdo de i admite explícitamente su categoría y no existe una prohibición aplicable. Solo se consideran saldos y demandas residuales del estado relevante. Las autoridades necesarias pueden identificarse, pero una arista no prueba que hayan consentido la asignación propuesta.

La proyección puede perder información de dominio deliberadamente (identidades legales, destinatarios y requisitos de firma no son variables de flujo). No puede perder una restricción matemática obligatoria relevante. El perfil inicial no admite reglas acopladas adicionales ni preferencias que el solucionador no pueda representar. El resultado matemático es una propuesta, no una reserva ni autorización. También pueden formularse órdenes manuales con la misma semántica de admisibilidad.

## 7. Autorización y separación de facultades

Se distinguen cuatro pasos: definir quién está habilitado, obtener consentimiento sobre un contenido concreto, verificar evidencia y ejecutar únicamente si el estado vigente admite la operación. Una parte que propone una asignación no adquiere por ello facultad para ejecutarla. Una aprobación de necesidad no autoriza a gastar cualquier compromiso.

Matriz de autoridades propuesta para el MVP, sujeta a acuerdo explícito al abrir el proyecto:

| Acción | Requisito conceptual propuesto |
|---|---|
| `openProject` | Autoridad de apertura definida por los participantes; acuerdo inicial verificable. |
| `commitFunds` | Consentimiento del titular del compromiso respecto del depósito y acuerdo; ingreso efectivo verificado por el SP. |
| `registerNeed` | Aprobador de necesidades habilitado en el proyecto; aprueba importe, categoría y destinatario. |
| `settle` | Consentimiento de la autoridad de cada compromiso utilizado sobre el contenido íntegro de la orden, además de requisitos del proyecto expresamente acordados. |
| `beginClosing` | Autoridad o combinación de autoridades de cierre acordada desde la apertura; no puede presumirse una facultad unilateral del operador. |
| `refund` | Derecho derivado del acuerdo y cierre válido, con destino al titular legítimo; propuesta: no exigir un nuevo consentimiento discrecional de terceros. |
| `finishClosing` | Condición objetiva de cierre cumplida, sin autorización adicional arbitraria, conforme al SP. |

El requisito de cada financiador se refiere a los compromisos afectados, no necesariamente a todos los participantes del proyecto. Los roles pueden coincidir en un actor si el acuerdo lo permite; no se impone un administrador universal. Se posponen umbrales complejos, delegaciones, rotación y revocación operativas, recuperación de credenciales, disputas y mecanismos de identidad institucional. La tecnología concreta deberá demostrar que las evidencias satisfacen los requisitos y son verificables independientemente del frontend.

## 8. Contenido autorizado y vigencia

Una autorización de liquidación se vincula, como mínimo, al tipo de operación, ámbito del protocolo, proyecto, activo, identidad única de orden, conjunto canónico de asignaciones positivas (compromiso, necesidad, cantidad), destinatarios y contexto de acuerdos, aprobaciones y requisitos de autoridad aplicables. Debe impedir reutilizar el consentimiento para otra operación, entorno o proyecto. El adaptador definirá representación canónica, dominio criptográfico cuando corresponda y mecanismo de evidencia; no se elige todavía un formato de firma o hash.

Una modificación de importe, destinatario, compromiso, necesidad o contenido semántico relevante exige una autorización nueva. Una modificación de saldo que no altera lo autorizado no obliga por sí sola a renovar evidencias: se revalida capacidad, vigencia y demás condiciones sobre el estado relevante antes de ejecutar. La evidencia no concede reserva de fondos. El SP debe impedir el doble efecto de una orden ejecutada.

Las políticas y acuerdos tienen identidad y versión explícitas; una versión no se reinterpreta. En el MVP se propone mantener inmutables los acuerdos activos, las autoridades acordadas y las necesidades registradas, sin mecanismo de reforma en caliente. Nuevos compromisos y nuevas necesidades pueden incorporarse en estado `Open` con sus aprobaciones correspondientes. Para producción, las reglas de cambio, revocación y aplicación temporal tendrán que impedir que cambios posteriores amplíen unilateralmente derechos o invaliden silenciosamente obligaciones existentes. No se garantiza recuperación frente a pérdida de credenciales en esta versión.

Si se requiere vencimiento de una evidencia, deberá especificarse la referencia temporal confiable, límites inclusivos o exclusivos y comportamiento en los bordes; este mecanismo concreto queda pendiente. No se admite expiración automática económica del compromiso en el MVP.

## 9. Equidad, proporcionalidad y devolución

Ejemplo: A compromete 70 y B 60 para una misma necesidad de 100. Si ambos son elegibles, maximizar cobertura no determina un reparto único. Una preferencia proporcional puede seleccionar 53,85 y 46,15 (si se admiten centésimas); sobran 16,15 y 13,85 respectivamente. Si la unidad mínima es 1, el reparto más próximo es 54 y 46, sujeto al criterio de redondeo acordado. No se presume una política proporcional universal.

Se debe distinguir proporcionalidad de aportes por necesidad, utilización acumulada por compromiso y equidad entre fuentes comparables. La referencia, historial, grupo, función objetivo, prioridad y tolerancia deben estar acordados. Si se exige como obligación, puede disminuir la cobertura o hacer imposible una liquidación; si es preferencia secundaria, no debe reducir el óptimo primario.

La devolución no recalcula retrospectivamente el reparto: cada compromiso recupera su saldo custodiado conforme al SP. Redistribuir el excedente global según una cuota nueva podría transferir capital perteneciente a otro titular. En la versión inicial la devolución solo ocurre en `Closing`; devoluciones por necesidad completada y liberaciones anticipadas requieren una extensión expresa del SP.

## 10. Contrato conceptual de evaluación

El GM puede describir y evaluar políticas, determinar elegibilidad, identificar requisitos de autoridad y validar la semántica de un consentimiento a partir de hechos y evidencia verificable suministrados. No consulta directamente la infraestructura en el núcleo conceptual. Se proponen resultados diferenciados:

- `Admissible`: condiciones de política evaluadas satisfechas para la operación y hechos suministrados; no afirma que la transferencia se haya ejecutado.
- `Denied`: condición obligatoria o requisito de autoridad incumplido.
- `InvalidInput`: regla ambigua, datos malformados o incoherentes.
- `Unsupported`: regla o evidencia cuya semántica no está soportada.
- `Indeterminate`: falta información confiable para resolver una condición.

La ausencia de evidencia requerida no habilita operaciones. No se exige que el resultado sea un tipo concreto ni una API definitiva. Una decisión del GM no sustituye la verificación independiente de condiciones críticas en el SP; la aplicación debe transportar hechos, reglas y evidencias auténticos, no un booleano de confianza. Las preferencias no se reevalúan como optimalidad obligatoria en la liquidación salvo que se formalice una obligación verificable distinta.

## 11. Invariantes

| ID | Propiedad |
|---|---|
| GM-I01 | Toda regla activa tiene identidad, semántica y ámbito inequívocos. |
| GM-I02 | Las reglas obligatorias aplicables se satisfacen conjuntamente; ninguna se descarta silenciosamente. |
| GM-I03 | Una preferencia no concede permisos ni anula obligaciones. |
| GM-I04 | Cada autoridad actúa únicamente en las acciones, ámbitos y vigencia que le corresponden. |
| GM-I05 | El consentimiento está vinculado al contenido exacto y contexto pertinente de la operación. |
| GM-I06 | Una identidad, necesidad aprobada, acuerdo o evidencia no se acepta por declaración arbitraria del cliente. |
| GM-I07 | Una regla desconocida, ambigua o no verificable nunca habilita una operación. |
| GM-I08 | Las partes no pueden ampliar unilateralmente sus derechos sobre compromisos de terceros. |
| GM-I09 | Elegibilidad, propuesta, consentimiento y ejecución se mantienen separados. |
| GM-I10 | El GM no mueve, reserva ni modifica capital ni depende de un algoritmo o tecnología de liquidación. |
| GM-I11 | La devolución respeta los derechos del titular de cada compromiso; las facultades de cierre no se confunden con apropiación de remanentes. |

## 12. Pruebas de aceptación propuestas

| ID | Caso | Resultado esperado |
|---|---|---|
| GM-T01 | A permite software y equipo; B solo equipo | Proyección de elegibilidad exacta |
| GM-T02 | Categoría no reconocida o no autorizada | No elegible |
| GM-T03 | Necesidad sin aprobación auténtica | Rechazar registro y no proyectar como aprobada |
| GM-T04 | Dos compromisos de una institución con políticas diferentes | Evaluar cada compromiso independientemente |
| GM-T05 | Regla «hasta 40 %» sin referencia | Entrada inválida |
| GM-T06 | Regla porcentual obligatoria sin soporte en v1 | No activar ni ignorar |
| GM-T07 | Objetivo secundario de equidad no soportado | No afirmar que se optimizó; rechazar ese perfil de solicitud |
| GM-T08 | Restricciones obligatorias de proyecto y compromiso incompatibles para un par | No elegible; no aplicar precedencia arbitraria |
| GM-T09 | Autorización de un compromiso ausente en lote conjunto | Rechazar lote |
| GM-T10 | Aprobador de necesidad pretende autorizar gasto ajeno sin facultad | Rechazar |
| GM-T11 | Cambiar destinatario, importe o identidad de orden autorizada | Exigir nueva evidencia |
| GM-T12 | Reutilizar evidencia en otro proyecto, activo u operación | Rechazar |
| GM-T13 | Cambia un saldo sin afectar la orden y todavía hay capacidad | Revalidar; no exigir renovación solo por ese cambio |
| GM-T14 | Cambia un saldo y deja de alcanzar | No ejecutar, aun con consentimiento válido |
| GM-T15 | Intento de modificar unilateralmente acuerdo activo en v1 | Rechazar |
| GM-T16 | Cierre solicitado por parte sin facultad | Rechazar |
| GM-T17 | Cierre válido, devolución al titular según acuerdo sin nuevo veto arbitrario | Habilitar devolución; SP verifica y ejecuta |
| GM-T18 | Devolución a un tercero no legitimado | Rechazar |
| GM-T19 | Asignación manual admisible y autorizada, no óptima | No rechazar solo por suboptimalidad |
| GM-T20 | Evidencia malformada o hechos insuficientes | No habilitar ejecución |

Casos futuros, no exigidos al perfil base: desigualdades porcentuales exactas en frontera, proporcionalidad imposible por unidad mínima, dependencia entre aportes, revisión/versionado de políticas, vencimiento y revocación de evidencia. Deben diseñarse antes de habilitar cada extensión. Las pruebas son especificaciones, no resultados ejecutados.

## 12.1. Extensiones normativas para la planificación adaptativa

**Estado: semántica candidata.** No habilita reglas nuevas en el MVP ni modifica la inmutabilidad inicial de acuerdos y necesidades. Cada familia tendrá un contrato verificable y un perfil explícito de soporte antes de su activación.

### Dependencias funcionales y etapas

Una política debe establecer qué necesita un objetivo para considerarse financiable: componentes indispensables, alternativas aceptadas, orden de adquisición, umbrales y dependencias entre grupos. La autoridad competente declara dichas relaciones y los criterios de valor; el motor no interpreta por sí solo la utilidad de una compra.

Para la sala de computación con hardware 60, software 30 y cableado 10, son acuerdos distintos: (a) permitir cada compra independiente; (b) exigir financiación íntegra del paquete antes de autorizarlo; (c) permitir pagos separados después de acreditar disponibilidad asegurada; (d) exigir la compra simultánea; (e) exigir una entrega o puesta en funcionamiento comprobada antes de otra operación. Cada condición identifica su instante de evaluación, evidencia, autoridad y consecuencia del incumplimiento. No se confunde financiación con entrega ni autorización con reserva. Si la regla exige reservas o evidencia funcional y la implementación no puede verificarlas, no se habilita la operación.

### Semántica del tiempo

Una fecha debe identificar su evento: disponibilidad del aporte, vigencia del acuerdo, validez de cotización, autorización, compra, pago, entrega o rendición. Debe especificar reloj o fuente de tiempo confiable, zona cuando corresponda, límites inclusivos/exclusivos, consecuencias y autoridad capaz de extenderla. Una fecha de cotización vencida no es necesariamente un plazo de pago vencido; no se reutiliza el precio sin base autorizada.

Un aporte prometido para el día 90 puede figurar en planificación, pero no habilita liquidaciones al día 30. Si el capital ya está custodiado pero restringido hasta una fecha, existe una condición de disponibilidad distinta de una mera promesa. En el MVP no se admiten ventanas económicas ni obligaciones condicionales que requieran esta verificación adicional.

### Presupuestos variables y versiones

«Financiar el 100 %» exige definir referencia, tope, momento de valoración, moneda/unidad, método de actualización, índice o fuente de evidencia si corresponde, y autoridad que aprueba la revisión. No equivale necesariamente a depositar cualquier importe futuro. Ante un costo inicial 100 que pasa a 150, las cláusulas de límite fijo, cobertura sin tope y cobertura con tope130 darían, respectivamente, un aporte contractual máximo de 100, 150 y 130 en este ejemplo, suponiendo nuevo importe aprobado. Solo 100 está custodiado si no hubo un ingreso adicional. No se presume una obligación legal automática ni se infiere un precio de una fuente no autenticada.

Propuesta de evolución: mantener identidad estable de necesidad y versiones inmutables de sus condiciones aprobadas. Una revisión es una operación autorizada, no un `update` genérico. Debe declarar versión anterior, nueva, motivo, evidencia, vigencia y tratamiento de órdenes pendientes. Si altera su importe, destino, categoría o condiciones relevantes, se requiere revalidación y, cuando cambia el contenido consentido, nueva autorización. No se reinician los desembolsos acumulados. Si el nuevo límite cae por debajo de lo desembolsado se requiere un mecanismo de ajuste separado; no se activa una revisión incompatible con la conservación y el tope vigentes. No se modifica retroactivamente una política ni se amplían derechos sobre fondos ajenos.

### Plan, reserva, autorización y recuperación

Un plan describe una alternativa; una reserva, si se implementa, restringe capacidad custodiada para un ámbito y período acordados. Una autorización expresa consentimiento; ninguna de estas acciones demuestra pago. El acuerdo de reserva debe especificar titular, importe, destinatario o conjunto, condiciones de consumo/liberación, expiración, cancelación y efectos del cierre. Una promesa de aporte no puede convertirse en reserva de dinero inexistente. El GM no realiza reservas ni custodia capital.

La replanificación puede sugerir ampliaciones de plazo, sustituciones, nuevos aportes o cambios de alcance; no modifica unilateralmente acuerdos. Las alternativas deben identificarse como propuestas condicionadas a aprobación cuando corresponda.

Casos futuros de aceptación (sin ejecución habilitada en v1):

| ID | Caso | Resultado esperado |
|---|---|---|
| GM-T21 | Paquete exige cobertura íntegra; software no financiable | No habilitar la activación según esa regla |
| GM-T22 | Cotización vence día 30; aporte disponible día 90 | Distinguir precio vencido y plazo de pago; pedir referencia válida cuando corresponda |
| GM-T23 | Cláusula «100 %» sin referencia ni tope definido | No interpretar automáticamente; exigir semántica inequívoca |
| GM-T24 | Revisión 100→150 autenticada | Nueva versión bajo facultad acordada, sin borrar historial |
| GM-T25 | Nueva versión modifica contenido autorizado | Revalidar y exigir nueva evidencia pertinente |
| GM-T26 | Aporte futuro presentado como custodia efectiva | No habilitar gasto ni reserva sobre ese importe |
| GM-T27 | Reserva expirada o dependencias sin evidencia | No tratarla como garantía vigente; aplicar transición acordada cuando se soporte |

## 13. Auditoría y decisiones pendientes

- Fan-out: cargar una vez los hechos y acuerdos relevantes por operación; evitar consultas por cada par y por cada firma. El núcleo conceptual no realiza I/O; medir la capa de aplicación y el adaptador separadamente.
- Costo SQL: no aplica dentro del núcleo; en una implementación SQL evaluar índices por identidad de proyecto, compromiso, necesidad y versión de acuerdo; medir cardinalidad, filas examinadas y N+1. No se prescribe un esquema ni se afirman costos sin medición.
- Latencia: separar evaluación de política, obtención humana de consentimientos, verificación de evidencia y liquidación; medir p50/p95/p99 de etapas automatizadas y su efecto en el sitio público. La espera humana no equivale a tiempo de CPU.
- Concurrencia: verificar el contexto relevante sin serializar todo el proyecto innecesariamente. Las condiciones dependientes de estado agregado requieren una estrategia atómica en SP; el GM no adquiere locks de custodia.
- Complejidad: evitar una matriz densa de elegibilidad si las relaciones son dispersas; evaluar el costo real de construir las relaciones elegibles y de verificar cada regla. No asumir que una política agregada puede evaluarse localmente ni que todas las extensiones son tratables en tiempo polinómico.
- Seguridad: autenticidad de acuerdos y aprobaciones, ámbito de credenciales, repetición de autorizaciones, sustitución de destinatario, ausencia de evidencia, revocación, confianza en hechos externos y caminos de recuperación. No almacenar documentación institucional sensible en registros públicos.

Decisiones pendientes: aceptación de la matriz de autoridades; representación de identidad y evidencia, canonicalización, política de comisiones, reglas de vigencia y recuperación, semántica de aprobación institucional y formato concreto de intercambio. La inmovilidad de acuerdos y autoridades activos es una limitación del MVP y no una solución de gobernanza productiva. Las políticas adicionales deben incorporarse con soporte matemático y verificación financiera explícitos. No se elige una tecnología ni se afirma que ContractsLibrary resuelva estos requisitos.

La especificación se contrasta con `allocation-engine.md` y `settlement-protocol.md` v0.2. No altera el alcance de sus perfiles iniciales: no hay reserva automática, devolución anticipada, exigencia de optimalidad al liquidar ni reglas proporcionales activas por defecto. Las interfaces concretas se formalizarán en `integration-contracts.md`.
