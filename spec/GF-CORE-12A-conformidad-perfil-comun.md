# CORE-12A — Consolidación y conformidad del perfil económico común

**Estado: CANDIDATE_PENDING_SQL.** Base Git informada: `f08936a2b646a1285434228dee762a5a94b848a2`. No certifica producción, custodia ni transferencia externa. El cierre formal requiere los resultados SQL reales, la revisión de los límites de alcance y su aceptación explícita. GF-ECON-001/002, GF-ARQ-002 y los perfiles históricos no se reescriben. Este documento especifica el candidato `dual-adaptive/v2` y su evidencia, no un nuevo motor.

## 1. Cotas y disponibilidad de operaciones legítimas

- La cabeza SQL es un ordinal técnico de estado, no un máximo económico. Se retira el rechazo genérico en 20.000 **sólo para v2**. Sigue el control de igualdad de cabeza, vigencias, idempotencia y transacción. v1 conserva su conducta previa, incluida la excepción histórica de recuperación. Los ingresos ya tenían cotas independientes.
- Cota conservadora de cabeza alcanzable desde una constitución normal: 4.096 ingresos + 4.096 órdenes + 4.096 revisiones no revocatorias + 4.095 cotizaciones + 512 retiros + 2 transiciones de cierre + 8.192 grants iniciales + 4.096×512 grants incorporables mediante revisiones + 4.096 revocaciones de representantes = 2.126.337. Cada revocación de acuerdo elimina al menos un grant; cada revocación de representante retira uno previamente otorgado. Es una sobreestimación, no una capacidad económica adicional ni una historia medida. No incluye operaciones sin avance de cabeza (registro/cancelación/expiración de consentimiento, acreditación). El bigint de SQL es suficiente para este conjunto cerrado de operaciones; nuevas operaciones requieren recalcular la cota. Ejemplo de alcanzabilidad teórica superior a 20.000: cinco titulares, una revisión que otorga cinco mandatos, cinco revocaciones individuales, ciclos repetidos hasta 4.096 revisiones; 24.576 transiciones, 20.480 consentimientos ordinarios de revisión, sin consumir capacidad de liquidación. Requiere identidades y vigencias válidas. No se ejecutó esa trayectoria extensa.
- Constitución v2 y evolución admiten 8.192 mandatos de acuerdo totales, 512 por política, 512 titulares por política; v1 mantiene 512 totales en constitución. La cota de bytes del configurador (8 MiB) sigue siendo operativa y separada. No se eleva ninguna cota de saldo, reconocimiento, orden o líneas.
- Revocar una delegación de acuerdo se reclasifica como ciclo de vida, igual que revocar representante. No consume cupo de revisión/evidencia económica; conserva recibo y evidencia histórica. SQL migra sólo contadores derivados de las revocaciones ya aplicadas; no modifica filas de historia o recibos. Reference conserva los recibos y separa su cantidad del contador de revisiones ordinarias. La instalación requiere ventana fuera de servicio.
- Se conserva la cota operativa de 65.536 consentimientos ordinarios pendientes. Plaza protegida por (proyecto, facultad/objeto, titular) para `RevokeAuthorityMandate`, por (proyecto, acuerdo, titular) para `RevokeDelegation` y por (proyecto, autoridad) para `BeginClosing` consentido. La admisión protegida comprueba titular, alcance y sucesor pertinente, además de permiso de consentimiento; no autoriza la transición. Una plaza nueva del mismo titular cancela la anterior atómicamente y nunca recicla su evidencia. La cota de 264.705 plazas es una sobreestimación derivada de 512×512 titulares de acuerdo + 3×512 necesidades + 512 reglas + una cotización + 512 autoridades de cierre. El índice único parcial limita a una plaza pendiente por clave. Ningún representante por esa sola calidad obtiene una plaza del titular. Si no corresponde una plaza, aplica el cupo ordinario. Consumo, cancelación y expiración ajustan contadores en la misma transacción. No se concede nuevo permiso de ejecución ni se omiten ventanas o consentimiento. Un vencimiento no reactiva representación. La devolución conserva su vía anterior. No equivale a disponibilidad frente a caída de servicio, credenciales revocadas, operador malicioso ni saturación física de almacenamiento.

## 2. Perfil soportado y límites explícitos

| Dominio | Contrato del candidato |
|---|---|
| Capital y contabilidad | Activo explícito, cantidades enteras, conversión exacta por cotización versionada, acumulados y conservación. |
| Elegibilidad y máximos | Ampliación/restricción/rehabilitación y máximos acumulados con facultades diferenciadas; no borrado de historia. |
| Reglas, bases, valoración, autorización y cotización | Revisión versionada, consentimiento y autoridad específicos. |
| Representación | Mandatos de acuerdo y cinco facultades de objeto. Titular estable, un representante por objeto/facultad, sin subdelegación. Sustitución y revocación no reescriben decisiones anteriores. Transferencia real de titularidad entre organizaciones no soportada. |
| Obligación conjunta | Grupos disjuntos explícitos desde génesis, sólo FULL_REQUIRED, cobertura residual íntegra. Pertenencia fija; revisión de integrantes no soportada. No detecta obligaciones externas no declaradas. |
| Atomic / Partitionable | 16 líneas por ejecución indivisible, manifiesto de hasta 256 líneas, hijos expresamente consentidos; necesidades y grupos no se fragmentan. Compromiso compartido con versiones causales; sin reserva global, compensación automática ni garantía de éxito de todos los hijos. |
| AE | Selección explícita de necesidades/grupos; flujo máximo y verificador independiente. No se promete optimización combinatoria global de selección. |
| SP-Reference | Simulación hipotética. |
| SP-PostgreSQL | Registro contable transaccional bajo operador institucional confiable. No acredita transferencia externa ni custodia independiente. |

La factibilidad económica no se degrada para caber en el perfil tecnológico. Los límites del perfil de ejecución no se convierten en axiomas universales. Las restricciones expresadas arriba no representan aceptación automática de capacidades omitidas. No se declara RF-ARQ-002 completo; Cardano sigue preservado como investigación histórica, no como SP acreditado en este candidato.

## 3. Trazabilidad y conformidad

Cada entrega previa cuenta con su manifiesto, verificación de preservación, código y evidencia de ejecución. El manifiesto de este delta fija 163 rutas de base, incluidas las pruebas de autoridades ya consolidadas. Las 14 migraciones previas permanecen intactas. La matriz siguiente identifica evidencia primaria (nombres abreviados de las familias `gf-core12a-*.test.mjs` / `test-*.py` y logs `GF-CORE-12A-*`):

| Requisito | Evidencia dirigida previa |
|---|---|
| Activo y elegibilidad | eligibility |
| Consentimiento relevante y rebase de cabeza | settlement-consent |
| Restricción, rehabilitación, máximos directos | eligibility-status |
| Mandatos de acuerdo y revocación | agreement-mandates |
| Cotas y ciclo de consentimiento | consent-lifecycle |
| Atomic / Partitionable y conservación | partitionable |
| Constitución | initial-mandates |
| Compromiso compartido | shared-partition |
| Obligaciones conjuntas | joint-obligations |
| Continuidad de autoridades | authority-continuity |
| Fronteras corregidas y trayectoria diferencial | common-profile (nueva) |

Los 66 casos Node y 57 grupos SQL anteriores acreditados por WSL no se suman como pruebas nuevas. Los 66 casos Node se ejecutaron además individualmente como regresiones de este cambio de Reference. Tres casos nuevos Node: constitución real de 8.192 y rechazo de 8.193 en Reference, DTO parametrizado y trayectoria económica con oráculo literal. Seis grupos SQL preparados: migración y preservación de evidencias, cardinalidad real, cabeza inyectada, saturación/reemplazo/cierre, revocación de acuerdo y ciclo protegido, trayectoria diferencial. Los contadores de frontera se inyectan deliberadamente; no equivalen a 20.000/65.536 transiciones reales.

La trayectoria común usa seis checkpoints de 10 magnitudes, con esperados literales independientes de ambos SP: capital, desembolsado, retornado, disponible, reconocimiento, versión de compromiso, pagos de N00/N01/N02, versión de mandato. Incluye liquidación conjunta en un hijo, revocación, rechazo del consentimiento previo sin efectos, segundo hijo y devolución; verifica conservación y reconocimiento acumulado adicionalmente. Se comparan las observaciones de Reference y SQL real; no se comparan hashes físicos entre motores. Esta prueba integra garantías, no constituye prueba exhaustiva de equivalencia para toda historia posible. La ejecución SQL aún no se realizó en autoría.

## 4. Auditoría técnica y puerta de aceptación

AE y GM no se modifican. El cambio SQL mantiene las envolturas privadas de Partitionable; se modifica el registrador interno, no se elimina la protección de namespace. No se agregan llamadas de red. Contadores y plaza protegida son acotados; índice único parcial y búsqueda por clave. Registro de revocación de acuerdo inspecciona hasta 512 grants; no recorre la historia. Reclasificación histórica es un costo de migración, fuera de línea. No se acreditan planes reales, ausencia integral de N+1 interno, p95/p99 ni contención bajo carga. Se mantiene lock por proyecto y validación de permisos al consumir, sin lock durante AE. No se modifica el modelo institucional de autorización; queda para CORE-12B la serialización de revocación de credenciales, el provisioning de titulares estables, límites de frecuencia, aislamiento, EXPLAIN y pruebas de rendimiento. Se conserva el costo de revalidación del manifiesto en cada hijo.

Criterio de cierre: integridad y base Git verificadas; Node y los seis grupos SQL nuevos exitosos; evaluación explícita de alcance y de los riesgos residuales; ningún cambio en garantías para ocultar fallos. El cierre de CORE-12A sólo acredita el perfil candidato y el alcance delimitado, no aceptación productiva. No se cambia el roadmap ni se agregan hitos. Si aparece una divergencia material, corregirla y conservar evidencia del fallo, no declararla fuera del alcance sin decisión.
