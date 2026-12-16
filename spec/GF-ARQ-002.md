# GF-ARQ-002 — Protocolo universal con infraestructuras de ejecución desacoplables

**Estado:** decisión de alcance prospectiva aprobada por la responsable del proyecto el 15 de diciembre de 2026 (Argentina). Base de desarrollo: `3ccd7ecdbf927891bd6cb3947b9016144a6e351e`. Cierre experimental Cardano: `3192412c68095c749336e68a353c4753a6b5597f`. Esta decisión fija el objetivo de desarrollo, no certifica preparación para producción.

## 1. Principio rector y precedencia

GrantFlow es un protocolo adaptativo de financiación cooperativa, no una aplicación definida por una blockchain ni por una base de datos. Cooperar no significa renunciar a la autonomía. Su núcleo económico debe ser universal en el sentido de que sus reglas, identidades, derechos e invariantes no dependen de la infraestructura que los materializa. La universalidad no implica que cualquier infraestructura pueda satisfacer cualquier garantía.

Se adopta el desacoplamiento explícito de las implementaciones SP. Cada infraestructura podrá ofrecer garantías distintas mediante perfiles versionados y verificables; las diferencias tecnológicas no se ocultan ni se trasladan al núcleo económico. PostgreSQL será la primera implementación institucional destinada a producción, no la definición del protocolo.

Esta decisión complementa [GF-ECON-001](GF-ECON-001.md) y [GF-ECON-002](GF-ECON-002.md), conserva sus invariantes y reemplaza prospectivamente la prioridad de desarrollo y la condición de finalización del alcance activo de [GF-ARQ-001](GF-ARQ-001.md). RF-ARQ-001 permanece como requisito histórico incumplido. No se altera su texto, su criterio de aceptación de tres SP ni ninguna evidencia histórica. El nuevo requisito RF-ARQ-002 se evalúa separadamente. No se declara conformidad entre tres implementaciones.

## 2. Fronteras obligatorias

| Componente | Responsabilidad | Frontera |
|---|---|---|
| AE | Factibilidad y objetivos matemáticos del perfil, solución y certificado verificable. | No conoce SQL, blockchain, wallets, credenciales, custodia ni decisiones de autorización. |
| GM | Reglas económicas, elegibilidad, facultades, vigencias y consentimiento. | No invoca el optimizador ni ejecuta transiciones financieras; no depende de SQL o SDK de ledger. |
| Contratos comunes | Identidades económicas, unidades, cantidades, operaciones, versiones, precondiciones, efectos, evidencia, rechazos e invariantes. | Sin acceso a infraestructura ni servicios de ejecución; no constituye un cuarto motor. |
| SP | Verificación independiente y ejecución de transiciones de acuerdo con el perfil elegido. | No confía en un indicador de optimalidad, un booleano de GM ni una autorización de la interfaz. |
| Aplicación | Coordina AE, GM y SP mediante contratos y configura los perfiles por proyecto. | No adquiere facultades económicas por coordinar; las particularidades de infraestructura quedan en adaptadores y composición. |

La traducción de identidades, firmas, transacciones, referencias físicas, errores técnicos y estados de confirmación corresponde a los adaptadores. Los identificadores económicos opacos, las unidades y los importes históricos no se reemplazan por claves físicas del motor. No se exige una interfaz idéntica de firma o confirmación para todos los perfiles. Los resultados normalizados preservan su significado y nivel de acreditación.

La selección del perfil por proyecto no autoriza migración de fondos, cambio unilateral de garantías ni fallback automático hacia un perfil menos exigente. Una capacidad no soportada debe rechazarse explícitamente. No se degrada Atomic, FULL_REQUIRED, conservación, consentimiento, límites acumulados, vigencias ni recuperación para adaptar una infraestructura. Partitionable requiere alcance y particiones explícitamente consentidos conforme al contrato; no es una salida automática ante límites físicos.

## 3. Primera etapa: protocolo consolidado y producto institucional

RF-ARQ-002 exige consolidar AE y GM independientes, un contrato SP explícito y versionado, SP-Reference y SP-PostgreSQL con conformidad semántica acreditada sobre un perfil común, y una aplicación integrada, operable y segura dentro de su alcance institucional. La preparación para producción se acredita mediante controles efectivos, no por el cierre de un hito, un CI verde o la cantidad de pruebas.

| Perfil | Uso y garantías | Límite explícito |
|---|---|---|
| SP-Reference | Referencia ejecutable y simulación aislada, reproducible, hipotética. | No prueba custodia ni transferencias. |
| SP-PostgreSQL | Ejecución y registro contable institucional transaccional. | Operador de infraestructura confiable según modelo institucional aprobado; la atomicidad SQL no acredita custodia independiente ni transferencias externas. |
| SP-Cardano | Investigación preservada y evaluable históricamente. | Candidato 11B físicamente bloqueado, no aceptado ni desplegable. No forma parte del alcance operativo inicial. |
| SP futuros | Extensiones desacopladas, tras decisión y calificación experimental específica. | Ninguno seleccionado, implementado, autorizado ni certificado por este documento. |

La persistencia de una simulación no convierte el escenario en operación financiera institucional. La autonomía económica de las organizaciones no equivale a independencia del operador técnico. La aplicación debe hacer visibles estas distinciones, las capacidades del perfil y los estados de propuesta, aceptación, registro, confirmación y ejecución efectiva según corresponda.

### Condiciones de aceptación de la primera etapa

- Capacidades económicas objetivo completas en el perfil acordado: acuerdos, compromisos, elegibilidad, facultades, fórmulas, vigencias, revisiones, conversión exacta, límites y reconocimiento histórico, consentimientos, Atomic y Partitionable explícito, recuperación y cierre. Las divergencias entre motores se resuelven contra el contrato, no por igualar ciegamente una implementación a otra.
- Conformidad Reference/PostgreSQL mediante casos positivos, adversariales y concurrentes; verificadores independientes, estados y efectos intermedios/finales, rechazos, replay, conservación y titulares. La referencia no es un oráculo infalible. Separar pruebas históricas, regresiones y nuevas capacidades.
- Integración AE/GM/SP mediante puertos semánticos y composición explícita. Auditar dependencias, ausencia de importaciones de infraestructura en los núcleos y capacidad de sustituir el puerto en pruebas. No desarrollar una abstracción especulativa ni un SP ficticio sólo para afirmar extensibilidad.
- Seguridad institucional: autenticación y autorización separadas de facultades económicas, mínimo privilegio, aislamiento de principal/organización/workspace/proyecto, revocaciones efectivas, idempotencia, transacciones y recuperación de errores. Documentar el modelo de confianza y riesgos residuales; no afirmar protección frente a un operador privilegiado comprometido sin evidencia.
- Rendimiento: medir fan-out (incluidos viajes de red y ejecuciones internas por separado), costo SQL (índices, cardinalidad, filas y planes reales, N+1), latencias p95/p99 bajo carga mixta incluida la degradación de rutas públicas, locks, contención y reintentos, crecimiento temporal y espacial. Establecer presupuestos y cargas representativas antes de aceptar; no inventar SLA ni umbrales económicos. Conservar resultados negativos.
- Aplicación integrada con selección de perfil, gestión, simulación, planificación, ejecución institucional y trazabilidad; configuración reproducible, migraciones, respaldo y restauración probados, observabilidad, gestión de secretos, procedimientos operativos y despliegue validado. Ningún dato hipotético se promueve a efectivo por cambiar una etiqueta. Autorizar producción sólo tras acreditar los controles y límites del alcance.

## 4. Roadmap vigente

| Hito | Dirección y condición |
|---|---|
| CORE-11A | Mantiene su aceptación experimental sintética histórica, sin ampliarla. |
| CORE-11B | Cerrado experimentalmente con resultado negativo de los candidatos evaluados. Fuentes, variantes, manifiestos, blueprints, artefactos, parámetros y resultados preservados. |
| CORE-11C | Bloqueado; no ejecutar conformidad sobre una familia no publicable. |
| CORE-12A | Consolidación económica y conformidad Reference/PostgreSQL; resolver divergencias de consentimiento y facultades y completar capacidades pendientes. |
| CORE-12B | Integración institucional y operativa, seguridad, persistencia, concurrencia y rendimiento. |
| CORE-12C | Aplicación integrada, experiencia de usuario, operación y despliegue reproducible. |
| CORE-13 | Evaluación comparativa de Reference y PostgreSQL en el perfil acreditado; Cardano como resultado negativo separado, sin equivalencia multientorno ficticia. |

CORE-12 conserva un máximo de tres incrementos, sin subdivisiones recursivas. CORE-13 aporta evidencia para la aceptación del producto inicial; los controles necesarios para producción no se posponen por el orden de los hitos. El siguiente trabajo activo es CORE-12A. No se reabre investigación blockchain durante esta primera etapa. Los hitos históricos conservan sus alcances originales.

## 5. Segunda etapa: investigación de nuevas infraestructuras

Una vez consolidada y acreditada la primera etapa, se evaluarán otras blockchains o infraestructuras de ejecución sobre el protocolo estable. No se elige tecnología de antemano ni se abre ahora otra campaña. Cada nueva línea requerirá decisión expresa y un perfil contractual objetivo anterior a la implementación.

Antes de una implementación completa, se realizará una evaluación de factibilidad acotada y falsable:

1. Compatibilidad de identidad, autenticación, consentimiento, contabilidad dual, conservación, Atomic, FULL_REQUIRED, vigencias, límites y recuperación sin veto. Explicitar modelo de confianza, finalidad, disponibilidad y derechos de custodia.
2. Medir restricciones vigentes y costos efectivos de la infraestructura: tamaño/publicación cuando corresponda, ejecución por propósito y agregada, transacciones completas, costos y depósitos, contención, latencia de confirmación/finalidad y recuperación. No equiparar métricas sintéticas a ejecución efectiva.
3. Acreditar temprano una operación mínima y una cooperación multiparte representativa, así como constitución, revisión y recuperación terminal; fijar escenarios, presupuestos, umbrales de descarte y límite de inversión antes de la campaña. Seguridad, conservación, atomicidad y recuperación ejecutable son eliminatorias.
4. Sólo después de superar las puertas de factibilidad, implementar el perfil completo y ejecutar conformidad independiente contra los contratos del protocolo. Diferenciar resultados positivos, límites operativos y resultados negativos; no reducir garantías retrospectivamente para declarar éxito.

La prueba de desacoplamiento de una futura implementación es que su incorporación no obligue a modificar AE, GM, los contratos e invariantes vigentes del perfil ni SP-PostgreSQL. Se admiten el nuevo adaptador SP, la configuración de capacidades, las interfaces de firma/ejecución específicas y la composición de aplicación. Cualquier extensión contractual genuina requiere decisión y versión explícitas, con pruebas propias; no puede justificarse únicamente por una restricción tecnológica.

El [cierre de CORE-11B](GF-CORE-11B-cierre-negativo.md) acredita un bloqueo de los candidatos y parámetros registrados, no una imposibilidad general de Cardano. No se autoriza reabrirlo, rediseñar validadores ni eliminar evidencias. Una investigación futura no debe repetir campañas cerradas sin una pregunta nueva y autorización. No hay obligación de obtener un resultado positivo a costa del protocolo.

## 6. Regla de evolución

Primero se consolida el protocolo y su producto institucional; después se califican nuevas infraestructuras. La tecnología debe servir a las garantías de GrantFlow, no GrantFlow adaptarse para justificar la elección de una tecnología. Toda entrega posterior debe respetar estas fronteras, documentar desviaciones y someter a revisión las decisiones que alteren alcance o confianza.
