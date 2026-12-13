# GF-ECON-002 — Frontera económica agnóstica y modalidades de ejecución

Fecha: 2026-12-13. Versión documental 1.0. Incremento GF-CORE-01. Contrato objetivo para revisión y adopción; no certificación de implementación.

## 1. Alcance y precedencia

GrantFlow — Adaptive Cooperative Financing Protocol permite evaluar decisiones económicas antes de comprometer recursos y materializarlas después conforme a los derechos y garantías acordados. Cooperar no significa renunciar a la autonomía económica, institucional ni tecnológica.

Este suplemento conserva ECON-I01–I15 de [GF-ECON-001](GF-ECON-001.md). Para el nuevo trabajo agnóstico, precisa la interpretación de las representaciones físicas de sus secciones 2, 4, 5, 7 y 8, y sustituye la prioridad de desarrollo de su sección 10 por la secuencia de §9 de este documento. No modifica la semántica de los perfiles históricos, sus ABI, pruebas, manifiestos ni criterios de cierre. Los documentos de AE, GM, SP e integración siguen siendo líneas base y requieren actualización vertical antes de afirmar conformidad con este suplemento. Una discrepancia se registra y resuelve explícitamente; no se acepta una orden nueva mediante un perfil antiguo.

Primera entrega funcional: un proyecto individual, escenarios hipotéticos, revisiones, asignación máxima con el AE existente, liquidación y recuperación simuladas. Se excluyen nuevas funciones objetivo, optimización multiproyecto, predicción, DSL, multiactivo, transferencias reales e interoperabilidad financiera entre motores. La elección de infraestructura por proyecto es una capacidad futura; no se implementa migración de fondos ni cambio unilateral de garantías.

## 2. Fronteras y responsabilidades

| Unidad | Entrada / salida semántica | Responsabilidad y prohibición |
|---|---|---|
| AE | Problema matemático / solución y certificado | Factibilidad y optimalidad del perfil; sin autoridad, persistencia, reloj, pagos ni importación de GM/SP. |
| GM | Acuerdos, hechos, evidencia y contexto / admisibilidad y restricciones | Reglas, facultades, elegibilidad, vigencias; no invoca AE ni ejecuta SP. |
| SP | Estado, operación, reglas y evidencia / transición o rechazo | Conservación, límites, autorización, replay, recuperación y efectos. No confía en la etiqueta Optimal ni en un booleano de GM o aplicación. |
| Aplicación | Casos de uso / propuestas, escenarios, conciliación | Coordina los contratos, conserva correspondencias, no adquiere autoridad por coordinar. |
| Contratos comunes | Identidades, unidades, cantidades, versiones y significado de evidencia | No es un cuarto núcleo: sin servicios, acceso a datos, motor de reglas, optimizador ni ejecución financiera. |

Se permite compartir primitivas económicas puras cuando exista una responsabilidad común demostrada. No se prescribe aún un paquete, clase, ABI, árbol físico definitivo o lenguaje. El esquema completo de integración y la autenticación concreta de evidencia siguen pendientes. Un adaptador no debe decidir por sí solo la semántica económica. La aplicación no puede inyectar un verificador arbitrario que sustituya las comprobaciones de SP. Las dependencias de Mesh y los contratos CIP-57 permanecen dentro del perfil Cardano.

## 3. Identidades, cantidades y tiempo

Identidades económicas opacas, estables e inequívocas dentro de un ámbito explícito (tipo y proyecto cuando corresponda). Una versión nueva no crea una nueva obligación ni restablece consumos. La identidad institucional es distinta de las credenciales que acreditan facultades. El destino de pago, la titularidad de devolución y el beneficiario no se confunden. El adaptador conserva una correspondencia auténtica entre identidades económicas y referencias físicas; no se requiere que un identificador de dominio sea un policy ID, hash de transacción, clave SQL o hash de credencial de 28 bytes. Los ámbitos de orden y evidencia deben vincular el perfil y entorno efectivos, y en simulación el escenario; un hash de transporte no sustituye identidad o consentimiento.

Un proyecto mantiene una moneda presupuestaria, un activo de liquidación y sus unidades mínimas explícitas. La formulación dual exacta de ECON-001 §4 y FIX-003A se conserva: Q cuantos por unidad monetaria menor; p/q positivo, reducido, en unidades menores por unidad mínima del activo; q divide Q; k=p*(Q/q); reconocimiento b=k*l. En simulación nominal de ARS, por ejemplo, Q=1, p=q=1, activo hipotético en centavos. No se agregan monedas o cotizaciones simultáneas incompatibles en un flujo. La cotización y la evidencia se versionan; un cambio no revaloriza P ni H históricos.

C,D,R,S son enteros no negativos de la unidad mínima del activo; C=D+R+S por compromiso. En operación efectiva C sólo aumenta con ingreso acreditado. En simulación esta ecuación se refiere exclusivamente a un capital hipotético explícitamente constituido dentro del escenario. No se suman cantidades de unidades distintas. Los movimientos son positivos; se aplican máximos agregados, no por línea. P y H históricos en cuantos permanecen; residual de necesidad max(0,V-P), exceso max(0,P-V), residual de autorización max(0,L-H). Para necesidad con tope propio usar también su residual autorizado. Una reducción bajo consumo impide gasto adicional pero no revierte pagos ni libera límites. La indivisibilidad exige cobertura residual íntegra verificable; si no es soportada o representable se rechaza la operación, no se cambia el requisito.

En memoria usar enteros exactos; en fronteras JSON cantidades como cadenas decimales canónicas no negativas (sin float, exponente, signo ni aproximación). Las cotas y cardinalidades finitas son necesarias, pero se declaran por contrato de intercambio/perfil. MAX_U64, 16 líneas y mínimo ADA no son invariantes universales. Los límites operativos de AE se mantienen sin modificación. La validez matemática no implica representabilidad, custodia, autorización ni ejecutabilidad.

Conservar intervalos semiabiertos [inicio,fin) y vigencias independientes de proyecto, compromiso, valoración, autorización y demás ámbitos de ECON-001 §5. El instante de evaluación se suministra explícitamente en simulación; en ejecución se exige evidencia temporal adecuada al perfil. Una ventana técnica de transacción no sustituye las vigencias económicas. No se prorrogan derechos unilateralmente.

## 4. Tres dimensiones de SP y garantías de perfiles

Contabilidad determina derechos, saldos, obligaciones y consumos; custodia protege recursos efectivos; liquidación materializa las transferencias. Separación semántica, no tres servicios obligatorios. Sólo se declara un efecto real satisfecho cuando exista evidencia suficiente del movimiento y su confirmación bajo el perfil. Una autorización, reserva, asiento, envío o respuesta de transporte no equivale a pago confirmado.

| Perfil candidato | Contabilidad | Custodia y liquidación | Garantía y límite |
|---|---|---|---|
| SP-Reference | Modelo de transición aislado | Exclusivamente hipotéticas | Oráculo semántico a contrastar con casos independientes; sin efectos reales. |
| SP-PostgreSQL | Ejecución contable ACID a implementar | No por sí solo | No acredita fondos externos ni atomicidad de pagos. |
| SP-PostgreSQL + Payments | Contabilidad y conciliación | Proveedor externo, según contrato | Resultados inciertos, idempotencia y reconciliación deben resolverse; no se promete atomicidad entre SQL y proveedor. |
| SP-Cardano | Estados financieros autenticados | Activos nativos conforme al perfil | Garantías condicionadas a validadores, ledger, disponibilidad, costos y fase de confirmación; implementación adaptativa integral pendiente. |

Cada proyecto efectivo fija un perfil compatible con sus requisitos y derechos. Capacidades declaran alcance de atomicidad, activo y unidad, autoridad de custodia, evidencia de confirmación, recuperación, límites operativos y recursos técnicos. No basta con un nombre de backend ni con booleanos de capacidad ambiguos. La selección es explícita; garantía obligatoria no soportada implica rechazo. No hay degradación automática. `Atomic` requiere una unidad de efectos; `Partitionable` sólo admite efectos independientes consentidos y no rompe `FULL_REQUIRED`. Desconocimiento de resultado no equivale a rechazo ni autoriza reenvío con nueva identidad. La aplicación debe conciliar antes de reintentar.

Las comisiones, depósitos, suplementos, colateral, sus titulares y costos de desmantelamiento siguen separados de principal y reconocimiento. Si un perfil no requiere depósito técnico no se inventa uno positivo. Si existe, se conserva titularidad y recuperación; no se apropia ni se utiliza principal implícitamente. El cierre financiero no equivale a desmantelamiento técnico; no se destruyen marcadores necesarios para replay o irreversibilidad. La recuperación de un compromiso vencido conserva sus condiciones contractuales y no puede depender de un nuevo veto discrecional. La infraestructura y disponibilidad de fondos siguen siendo precondiciones externas; no se promete ejecución automática.

## 5. Simulación como caso de uso, no núcleo

Un escenario tiene identidad propia, referencia a una instantánea coherente de origen, versiones, instante de evaluación, hipótesis explícitas, perfil y versión de AE, entradas y resultados verificables. Puede empezar sin financiación real. Un aporte prometido puede representarse como hipótesis de ingreso en el escenario; no modifica el compromiso real ni se cuenta en disponibilidad operativa. Una propuesta de acuerdo o facultad sólo tiene significado dentro del escenario. Una transición simulada conserva el histórico de origen y añade exclusivamente hechos hipotéticos; no crea recibo de liquidación real. Escenarios hermanos parten de la misma base y sus modificaciones no se propagan entre sí.

La modalidad simulada no es un booleano que autoriza cambiar de ejecución. El caso de uso sólo tiene acceso a capacidades de Reference y lectura autorizada de instantáneas; no recibe credenciales de firma/pago, clientes de envío ni una interfaz que permita ejecutar liquidación efectiva. Los resultados y evidencias llevan su ámbito hipotético; la frontera operativa debe rechazar su reutilización, aun si coinciden importes e identidades locales. El paso a operación exige una nueva intención, estado efectivo actualizado, verificación de perfil, autorizaciones auténticas y recursos acreditados. La simulación no bloquea la operación real ni modifica derechos por ejecutar AE.

## 6. Proyección y conformidad

GM aporta restricciones y requisitos de evidencia; la aplicación construye la instancia matemática en una unidad conforme al contrato existente. No agrupa fuentes con reglas diferentes ni duplica límites por compromiso. Conserva el residual económico de necesidad incluso si el autorizado o convertible es menor, para no ocultar la insuficiencia. No se trata un certificado de corte como prueba de cuál revisión contractual es óptima, ni el máximo flujo como equidad. Los estados Unknown, Unsupported, InvalidInput y los restantes estados contractuales se preservan; no se presentan como óptimo o pago ejecutable.

Reference recibe estado aislado y operación, no un resultado AE como autorización. Verifica contratos incluso para órdenes manuales. Comparación futura con adaptadores sobre la proyección económica y las condiciones de confirmación; nunca comparar directamente filas SQL con UTxOs. Reference debe tener resultados esperados derivados independientemente, invariantes y negativos. La coincidencia entre implementaciones no demuestra corrección si comparten un defecto.

## 7. Trazabilidad de invariantes

| Invariantes existentes | Requisito preservado en nueva modalidad |
|---|---|
| ECON-I01–I05 | Identidad, capital efectivo vs hipotético, elegibilidad, límites acumulados y distinción obligación/autorización. |
| ECON-I06–I08 | Contabilidad dual exacta, históricos inmutables y vigencias/consentimiento independientes. |
| ECON-I09–I11 | Exactitud de AE, no equidad implícita, indivisibilidad y atomicidad. |
| ECON-I12–I14 | Replay, efectos no parciales indebidos, recuperación legítima y depósitos técnicos. |
| ECON-I15 | Independencia, versiones soportadas y reproducibilidad. |
| SIM-I01 | Un escenario no produce efectos financieros reales ni credenciales reutilizables. |
| SIM-I02 | El origen y los escenarios hermanos permanecen inalterados; reproducción con las mismas entradas, versiones y parámetros. |

Estas son obligaciones de implementación. No hay conformidad acreditada de GM, Reference, aplicación o adaptadores nuevos. Los casos concretos se fijan en [GF-CORE-01-acceptance](acceptance/GF-CORE-01-acceptance.md).

## 8. Criterios permanentes

Dependencias auditables y contratos versionados; seguridad fail closed en capacidades, evidencia y perfiles desconocidos; fan-out agrupado, no N+1. Cuando exista SQL medir planes, índices, cardinalidades y filas examinadas; no copiar toda la base por escenario. Capturar instantánea coherente y liberar locks antes del cálculo; medir conflictos y reintentos. Presupuestar CPU/memoria, tamaño y concurrencia; medir p95/p99 de simulación y operación bajo carga conjunta, evitar degradación del sitio público. No se fijan SLA sin mediciones ni se introduce complejidad estructural sin un riesgo/capacidad demostrable. No reescribir rutas históricas para acomodar la arquitectura nueva.

## 9. Secuencia aprobada como objetivo

01 contrato común y vector inicial; 02 AE público independiente; 03 GM; 04 SP-Reference; 05 integración vertical; 06 simulación individual y comparación; 07 frontend; 08 SP-PostgreSQL; 09 SP-Cardano; 10 comparación experimental. Pruebas verticales incrementales desde 01. Los números no son releases ni acreditan implementación. El hito inicial es el recorrido de 11 pasos de aceptación sin dependencias de liquidación real. No se reanuda la compactación Cardano ni se elimina su corpus. Commits pequeños locales; cada incremento aporta una capacidad, reduce un riesgo demostrado o acredita una garantía necesaria.
