# GF-ECON-001 — Modelo económico cooperativo y contratos transversales

**Fecha:** 12 de diciembre de 2026. **Estado:** alcance conceptual acordado; requisitos objetivo, no certificación de implementación. **Versión:** 1.0 del documento de diseño.

GrantFlow — Adaptive Cooperative Financing Protocol (Protocolo adaptativo de financiación cooperativa) permite a organizaciones autónomas coordinar, asignar y liquidar recursos destinados a objetivos compartidos, adaptarse a cambios económicos y preservar los acuerdos, restricciones y derechos de cada participante.

**Cooperar no significa renunciar a la autonomía.** El problema de negocio es la cooperación financiera sin delegar completamente la custodia y el cumplimiento de reglas a una organización común. No se presume que blockchain sea superior a una base de datos cuando existe un administrador de confianza compartido. La demanda comercial, originalidad y aplicabilidad jurídica no están acreditadas por este diseño.

## 1. Alcance y relación con las especificaciones existentes

Este documento fija el alcance objetivo de las correcciones verticales. Las especificaciones de AE, GM, SP, identidad, integración y Cardano conservan sus versiones como línea base; no deben interpretarse como implementaciones de las capacidades nuevas. Cuando exista discrepancia, ECON-001 define el requisito objetivo y la unidad de corrección correspondiente deberá actualizar el contrato particular, su implementación y sus pruebas en conjunto. No se aceptará una orden de un perfil nuevo mediante un validador antiguo. No hay migración implícita ni modificación de evidencias históricas.

Tres núcleos independientes: GM interpreta acuerdos y autoridades; AE resuelve y verifica problemas matemáticos; SP verifica y ejecuta transiciones financieras. La aplicación coordina proyecciones, planificación, consentimiento y conciliación. El modelo económico es un contrato común, no un servicio ni un cuarto núcleo. Cardano es el primer adaptador experimental de SP; el blueprint CIP-57 y la configuración del scaffold siguen siendo fronteras tecnológicas.

Se incluyen adaptación reactiva, contabilidad dual acotada, límites compartidos, compras completas, recuperación y ejecución verificable. Se excluyen predicción, optimización robusta/estocástica, nuevos algoritmos de equidad, liquidación multiactivo, oráculos automatizados, DAO, votos, reputación, préstamos, seguros, DSL universal y microservicios adicionales. No se promete viabilidad futura, consenso institucional, verdad de hechos externos ni democracia económica.

## 2. Identidades y relaciones

| Concepto | Semántica y cardinalidad |
|---|---|
| `Participant` | Identidad institucional estable; corresponde al concepto `Party` existente. Roles por relación, proyecto, acción y vigencia, nunca permisos globales ni subclases excluyentes. |
| `Project` | Objetivo compartido, moneda presupuestaria, unidad contable, activo de liquidación, horizonte y fase. |
| `Need` | Identidad económica permanente, categoría, beneficiario económico y destino de pago autorizado (pueden ser distintos). La identidad de obligación no se reinicia con una revisión de precio. |
| `Valuation` | Una necesidad tiene N versiones; máximo una vigente y autenticada en un instante. Importe, unidad, evidencia, autoridad, versión anterior y vigencia. |
| `FundingAgreement` | Acuerdo identificado, participantes, reglas, autoridades, vigencia y versiones autenticadas. Identidad estable independiente de la versión. |
| `Commitment` | Un acuerdo tiene 0..N compromisos; cada compromiso pertenece a un único acuerdo y proyecto. Capital efectivamente ingresado, titular de devolución, vigencia, saldo e identidad propios. |
| `Allocation` | Propuesta sobre una instantánea pertinente, perfil matemático y criterio declarado; no constituye reserva ni derecho a desembolsar. |
| `SettlementOrder` | Intención concreta con identidad económica, líneas, versiones, cotización, destinatarios, modalidad atómica y evidencias requeridas. |
| `SettlementReceipt` | Evidencia de efectos confirmados, cantidades en ambas unidades y contexto autorizado. No constituye por sí sola prueba de entrega comercial. |

Una organización puede aportar, beneficiarse y ejercer facultades simultáneamente cuando las relaciones lo permitan. Ser beneficiaria no concede autorización sobre capital ajeno; un pago a sí misma requiere las mismas comprobaciones y las facultades aplicables. No hay doble contabilización por coincidir roles. Los beneficios compartidos no se duplican artificialmente como demandas monetarias individuales. Se preservan las garantías previas de unicidad de necesidad y orden.

## 3. Acuerdos, autonomía y límites

Las reglas distinguen elegibilidad, obligación de aporte, límite de autorización, condición obligatoria y preferencia. Obligación y autorización pueden coexistir; ninguna sustituye la otra. Las fórmulas iniciales son importe fijo, porcentaje de base explícita y porcentaje con tope. Toda regla declara identidad, ámbito, base, unidad, vigencia, fórmula, efecto y autoridad. El porcentaje se expresa racionalmente y su redondeo se pacta; para máximos se redondea hacia abajo una vez sobre la base agregada, no por línea. Una obligación requiere condición de exigibilidad y vencimiento; una diferencia antes de ser exigible no es incumplimiento. Su cumplimiento jurídico es externo al protocolo.

El capital prometido no entra a AE. La ampliación incrementa C y S únicamente por ingreso efectivo comprobado; requiere consentimiento del aportante, no reinicia historial ni prorroga implícitamente vencimiento. Las facultades de modificación deben estar delimitadas previamente. Cambios fuera de esa delegación exigen consentimiento de los titulares afectados; no pueden aumentar unilateralmente sus obligaciones, ampliar destinos, alterar beneficiarios ni prolongar su inmovilización.

Elegibilidad multicategoría explícita, no vacía, canónica, sin duplicados y autenticada. Los máximos pueden ser por acuerdo, categoría y necesidad; el saldo por compromiso es independiente. Cada máximo debe tener ámbito inequívoco (total acumulado, no por transacción). Los consumos históricos pertenecen a identidades estables de las reglas y no se reinician al sustituir versiones, retirar o crear compromisos. Las revisiones no pueden borrar pagos históricos; si un máximo disminuye por debajo de lo consumido se bloquea nuevo gasto de ese ámbito. Un cambio de categoría no puede relabelar pagos antiguos para liberar un límite. El significado del consumo histórico de categorías y las migraciones de reglas deberá verificarse explícitamente.

SP debe comprobar agregados de todas las líneas de una orden contra todos los límites aplicables, incluidos los compartidos. No basta validar cada línea individual. El estado autenticado del acuerdo puede serializar operaciones que consumen su presupuesto; no se introduce por ello un contador mutable global por proyecto. La autenticación, creación única y retiro de estos estados forman parte de FIX-002; no se reconstruye el historial para cada pago. No se copia un límite de acuerdo a cada compromiso ni un límite de categoría a cada necesidad.

## 4. Cantidades y contabilidad dual

Una moneda presupuestaria por proyecto, coincidente con la moneda de las reglas monetarias del perfil inicial; ADA como único activo liquidable del adaptador Cardano. El saldo de custodia está en lovelace, no en el valor estimado de ese saldo. Toda conversión identifica fuente, evidencia, autoridad, unidades, razón racional positiva, vigencia y versión. No hay oráculos automáticos ni garantía de precio de mercado. La cotización es una condición económica aceptada, no una verdad demostrada por su hash.

La conservación nominal se comprueba en lovelace para cada compromiso: C = D + R + S, todos enteros no negativos. La contabilidad presupuestaria reconoce cada pago a su cotización autorizada histórica; una cotización posterior no revaloriza lo ya reconocido. Se registran ambas cantidades, no se suma ADA con moneda presupuestaria. Los movimientos financieros son positivos; depósitos, comisiones, colateral y suplementos no son principal ni cumplimiento de obligaciones por defecto.

### Formalización de referencia (FIX-003A)

Se propone un cuanto contable fijo por proyecto: Q subunidades exactas por unidad monetaria menor (por ejemplo, por centavo). Q es entero positivo, acotado e inmutable. Una cotización p/q en unidades menores por lovelace, reducida y positiva, es representable si q divide Q; entonces k = p·(Q/q) es entero positivo y un pago l reconoce exactamente b = k·l cuantos presupuestarios. Se rechazan cotizaciones no representables, no se las aproxima silenciosamente. Para una moneda con Q=10, cinco pagos de un lovelace a 0,6 centavos reconocen 5·6=30 cuantos, es decir tres centavos, con independencia de su partición. La presentación redondeada al usuario nunca alimenta los contadores. Q y las cotas de p, q, k, cantidades y productos se fijarán por perfil tras pruebas; no se introducen denominadores acumulativos ni coma flotante.

Con residual presupuestario B y una cotización común k vigente para la instancia, el límite de lovelace es floor(B/k). El remanente B mod k se informa como residual no convertible bajo esa cotización; no se contabiliza ficticiamente. La demanda íntegra estricta sólo es ejecutable si su residual es exactamente representable y los demás requisitos se cumplen. No se sacrifica un tope por redondear al alza. La solución de referencia usa una sola razón común por instancia AE: distintas cotizaciones históricas son válidas para pagos ya realizados, pero cotizaciones simultáneas incompatibles no se mezclan en un flujo simple. No se afirma equivalencia con un problema multimoneda o con tasas diferentes por arista.

El modelo de cuanto fijo queda formalizado como contrato matemático de referencia en [FIX-003A](experiments/allocation/GF-FIX-003A.md), no como formato de dato ya aprobado por mediciones. Si las cotas o la granularidad resultan inadecuadas, se deberá presentar una alternativa exacta con prueba de resistencia al fraccionamiento antes de habilitar el perfil. No se habilita una aproximación por defecto.

## 5. Adaptación y temporalidad

Se preserva la identidad de la necesidad al modificar su valoración. Sea V el importe vigente en cuantos y P la suma reconocida históricamente. Demanda residual d=max(0,V-P), exceso e=max(0,P-V). La nueva valoración no cambia P, no crea dinero y no genera por sí sola una devolución del proveedor. El límite autorizado de gasto vigente es distinto de V; cada nuevo pago exige delta positivo y no superior al residual de ambos. Si P supera uno de los límites actualizados, no se autoriza gasto positivo en ese ámbito. Se sustituye en el perfil adaptativo el requisito estático P<=L por la validez histórica de cada transición y el control del residual vigente; el perfil histórico no se altera retrospectivamente.

Cuatro vigencias independientes: proyecto, compromiso, valoración y autorización. Además, acuerdo, autoridad, cotización y reglas tienen vigencias aplicables. Usar intervalos semiabiertos [inicio, fin), instantes y unidades temporales explícitos. Las operaciones ordinarias deben estar dentro de todas las vigencias relevantes; una transacción cuyo intervalo cruza el límite no demuestra la condición. La recuperación por vencimiento exige intervalo íntegramente posterior o igual al vencimiento. El adaptador debe probar extremos inclusivos/exclusivos e infinitos según la semántica real del ledger; no confiar en reloj del backend. No se extiende un plazo unilateralmente.

Una valoración sustituida o vencida invalida las órdenes que la vinculan. Para reutilizar consentimiento se exige una facultad explícita y verificable de revalidación del nuevo contenido; por defecto se requiere nueva autorización. Una orden independiente no se invalida por cambios ajenos. Un resultado que ya no es globalmente óptimo puede seguir siendo autorizado y ejecutable. Reoptimizar la instancia afectada (todo el componente conectado si corresponde); no asumir localidad matemática a partir de localidad documental.

## 6. Proyección a AE y equidad

Se conserva Edmonds-Karp y el perfil `max-flow/v1` histórico. El contrato extendido `max-flow/v2` tiene una primera implementación matemática en memoria ([GF-FIX-002A](experiments/allocation/GF-FIX-002A.md)): admite capacidades por arista y límites compartidos jerárquicos. El intercambio v2 y la proyección nominal desde estados normalizados están implementados en FIX-002E1; la autenticación del snapshot y la ejecución integral SP permanecen pendientes. En el perfil acotado de referencia: compromisos de un mismo acuerdo comparten las reglas de elegibilidad del acuerdo, conservan saldos y vencimientos propios; la proyección puede agregar sólo los compromisos vigentes e indistinguibles respecto de las reglas pertinentes. Se desagrega el resultado en movimientos concretos verificando saldos individuales. Si una diferencia de elegibilidad, autoridad o restricción hace que esa agregación pierda información, se exige otra transformación demostrada o se rechaza la instancia.

Una red candidata: fuente → acuerdo (límite total y capital disponible) → categoría disjunta (máximo acumulado) → necesidad (límite por relación) → sumidero (demanda residual). Cada necesidad pertenece a una categoría en este perfil; no se prometen restricciones cruzadas arbitrarias. Toda capacidad se calcula sobre saldos vigentes y cotización común; cada camino debe conservar identidad del ámbito. La equivalencia de la transformación y desagregación debe demostrarse en ambos sentidos, con verificador independiente de la factibilidad original y corte sobre la red reconstruida. No se afirma que cualquier conjunto de límites compartidos tenga representación como flujo máximo. Los perfiles o reglas obligatorias sin soporte se rechazan. La asignación nula es factible para el perfil de máximos; una insuficiencia de cobertura no implica infactibilidad matemática.

El objetivo implementado seguirá siendo máxima cobertura monetaria dentro de la instancia representable. El criterio distributivo se declara y los participantes aceptan la propuesta conforme a sus acuerdos. El desempate determinista no es equidad. Una regla distributiva obligatoria no soportada impide emitir una propuesta como conforme; se admite una propuesta manual cuando pueda verificarse integralmente. No se añade max-min ni se promete justicia, proporcionalidad, maximizar número de compras o minimizar comisiones.

Necesidades `PARTIAL_ALLOWED` y `FULL_REQUIRED`. Para el segundo caso la aplicación selecciona explícitamente un subconjunto conforme a criterios acordados y comprueba su cobertura residual completa mediante AE. No se declara óptima globalmente la selección. Si se mezclan con demandas parciales, primero se verifica y protege la cobertura completa de la selección; un flujo global que la reduzca no es una propuesta válida. SP verifica que el pago de una necesidad íntegra cubra el residual completo en una transición autorizada; no simula una compra completa mediante secuencias parciales. Si no cabe en una transacción, se rechaza la ejecución de ese requisito. No implica verificar la entrega física.

## 7. Consentimiento, ejecutabilidad y concurrencia

La orden vincula dominio y red, proyecto, activo y unidad contable, identidad económica, acuerdo y reglas relevantes, compromisos, necesidades y versiones, cotización y vigencias, cantidades exactas en ambas unidades, destinatarios, suplementos, modalidad de atomicidad y evidencias. Se autentican autoridades y contenido íntegro, no booleanos provenientes de la aplicación. Se preserva la separación entre aceptación institucional y firma técnica; reconstruir una transacción puede exigir nuevas firmas.

La aplicación verifica límites de construcción, tamaño firmado, ExUnits, mínimos, comisiones, recursos y vigencias. Un óptimo no es autorización ni garantía de ejecutabilidad. Un lote `Atomic` sólo se ejecuta como una unidad; uno `Partitionable` autoriza efectos independientes explícitos, sin prometer atomicidad global ni reversión automática. Cada orden tiene identidad y autorización propias; la partición conserva líneas y cantidades totales, no puede omitir obligaciones conjuntas. Después de un conflicto se concilia lo efectivamente ejecutado antes de reconstruir, revalidar y, si procede, reoptimizar. No reenviar a ciegas tras timeout. Se mantienen garantías de replay y estados observables, incluso en caso de rollback o índice atrasado.

## 8. Recuperación y recursos técnicos

El proyecto tiene vencimiento finito; se impiden nuevas operaciones ordinarias después de él aunque la fase no se haya actualizado. Cierre anticipado según facultad acordada, inicio sin firma discrecional después del vencimiento. Un compromiso vencido puede recuperar íntegramente el saldo legítimo sin cerrar el resto del proyecto. No se requiere un consentimiento nuevo para esa salida ni se permite que pausa administrativa o valoración vencida la impidan. El ledger y la disponibilidad de fondeo/ejecutor siguen siendo precondiciones externas, no se promete ejecución automática.

Devolución y retiro terminal combinables en una transición que conserva la ecuación de capital, paga al titular autenticado, quema el identificador y actualiza exactamente el contador de compromisos vivos. Con N compromisos, el objetivo de costo es 2+N operaciones exitosas para inicio, retiros y cierre, sin incluir desmantelamiento o reintentos; medir antes de decidir lotes. Un retiro vencido mientras el proyecto sigue abierto no borra el consumo del acuerdo. La prueba de autenticidad y no recreación es obligatoria.

Cada depósito técnico tiene titular identificado, separado de principal. Los suplementos de mínimo de pago se autorizan explícitamente y no se cuentan como principal ni como satisfacción presupuestaria del acuerdo. Los aumentos de depósito de estado se financian externamente: perfil inicial con un titular técnico por estado; incremento financiado por ese titular o por un tercero que autorice expresamente la transferencia económica al titular, nunca un derecho implícito de apropiación. Comisiones se reconocen como gasto operativo. Probar min ADA de salidas y estados sucesores, incluido saldo cero y cambios de parámetros.

Cierre financiero y desmantelamiento técnico son distintos. Recuperar depósitos de todos los estados y scripts según titularidad cuando sea seguro. No destruir registros antirreplay mientras sean necesarios. Retiro de raíz sólo con prueba de irreversibilidad y no recreación; si no se demuestra, conservar marcador terminal mínimo y declarar costo residual. No depender de un historial externo no autenticado para validar una transición. Conservar evidencia histórica independiente de los UTxOs vivos.

## 9. Invariantes y matriz de aceptación

Los requisitos siguientes son objetivos de las unidades de corrección, no resultados de pruebas ya ejecutadas.

| ID | Garantía | Caso mínimo de aceptación/adversarial |
|---|---|---|
| ECON-I01 | Identidad y roles contextuales | Participante aporta y recibe; autoridad de proyecto A no opera en B; pago a proveedor correcto. |
| ECON-I02 | Capital efectivo y conservación nominal | Obligación 100, depósito 40: capacidad máxima 40; ampliación y devolución preservan C=D+R+S. |
| ECON-I03 | Elegibilidad auténtica | A70 cubre E40/S30, B60 cubre E60; categoría no permitida y cambio no consentido se rechazan. |
| ECON-I04 | Límites acumulados y compartidos | Dos compromisos del mismo acuerdo y dos necesidades de categoría no duplican máximo; retirar/recrear no lo reinicia. |
| ECON-I05 | Obligación no equivale a autorización | Regla de aporte 40% y tope automático menor coexisten; falta de aporte antes de vencimiento no se declara incumplimiento. |
| ECON-I06 | Exactitud dual y reconocimiento histórico | 5×0,6 centavos=3, cambio de cotización no revaloriza pagos; cantidades no representables, tasa cero y conversión adulterada se rechazan. |
| ECON-I07 | Adaptación sin retroactividad | P700/V600 produce residual 0 y exceso 100, sin crear fondos; aumento autorizado habilita sólo residual permitido. |
| ECON-I08 | Consentimiento y vigencias | Sustitución de valoración, expiración de cada ámbito, intervalo que cruza frontera y prórroga unilateral se rechazan; orden independiente no se invalida por cambio ajeno. |
| ECON-I09 | Exactitud matemática | Capacidades por relación y red compartida verificadas contra oráculo exhaustivo; proyección no equivalente se rechaza, `Unknown` no es óptimo. |
| ECON-I10 | Equidad no implícita | Dos óptimos distintos tienen igual cobertura; regla distributiva obligatoria no soportada no se omite. |
| ECON-I11 | Necesidades íntegras y atomicidad | Cobertura parcial de `FULL_REQUIRED` y partición de lote atómico se rechazan; selección factible no se etiqueta óptimo global. |
| ECON-I12 | Ausencia de replay y efectos parciales indebidos | Órdenes concurrentes consumen saldo/límite una sola vez; timeout no autoriza reenvío; error de lote no altera principal. |
| ECON-I13 | Recuperación independiente | Compromiso vencido recupera capital en proyecto abierto sin firma del opener; pausa no bloquea; gasto después del vencimiento falla. |
| ECON-I14 | Separación de depósitos y salida segura | Aumento min ADA, suplemento, retiro combinado y pago desviado; raíz no se recrea o queda marcador terminal. |
| ECON-I15 | Independencia y reproducibilidad | AE no consulta red/BD; GM no llama solucionador; SP no confía en etiqueta Optimal; perfiles desconocidos y versiones cruzadas rechazados. |

## 10. Roadmap único y criterios de cierre

| Unidad | Cambio vertical y condición de avance |
|---|---|
| ECON-001 | Alcance, invariantes y contratos objetivo; formalización aritmética pendiente de pruebas. |
| FIX-002 | Multicategoría, identidad de acuerdo, límites acumulados y extensión AE; comprobar equivalencia y autenticidad, regresiones y costos. |
| FIX-003 | Valoraciones, ampliaciones, vigencias, contabilidad dual y órdenes obsoletas; probar exactitud, fraccionamiento y concurrencia temporal. |
| FIX-004 | Recuperación independiente, mínimos ADA, suplementos y titularidad técnica. |
| FIX-005 | Retiro combinado, desmantelamiento y evidencia de irreversibilidad. |
| FIX-006 | Selección íntegra, planificación, autorización y atomicidad. |
| FIX-007 | Admisión, aislamiento del cálculo y campañas de contención; medir antes de particionar. |
| FIX-008 | Auditoría adversarial, regresión y consistencia de evidencias. |
| GM | Completar implementación de acuerdos y autoridades sobre los contratos ya definidos. |
| Integración | ContractsLibrary, Devnet, Preprod, frontend, configuración, reproducción de entrega y auditoría final. |

Los contratos mínimos de gobernanza que necesita cada corrección se definen y prueban en esa unidad; no se espera a GM para descubrir incompatibilidades. Investigar compatibilidad real de ContractsLibrary desde el comienzo; no introducir un veto financiero para cumplir formalmente la competencia. No se cambia un script sin renovar identidad, constructores, pruebas y evidencia correspondiente. Las campañas que transmiten operaciones requieren autorización separada; no tocar estados históricos ni reiniciar redes existentes.

Criterios de cada auditoría: arquitectura y fronteras, contratos, seguridad, sintaxis y pruebas; fan-out medido (sin lectura por arista); SQL con consultas agrupadas, índices, cardinalidad y filas examinadas cuando exista persistencia; p95/p99 y degradación de servicio bajo carga; concurrencia, alcance de transacciones/locks, reintentos y UTxOs obsoletos; complejidad sin historial creciente en datums ni enumeración global. Los límites de cardinalidad, longitud, magnitud y presupuesto se verifican y miden, no se presumen por la especificación. El aislamiento de AE debe limitar admisión, cola, CPU y cancelación sin añadir servicios innecesarios. Las cotas temporales locales no equivalen a SLA de producción.

**Regla de alcance:** corregir todos los defectos del alcance acordado no significa ampliarlo indefinidamente. No abrir funcionalidades nuevas sin necesidad demostrada. Ninguna garantía se declara implementada hasta contar con código, pruebas y evidencia pertinentes. Mantener advertencia de no utilizar capital real.

**Avance FIX-002B:** [registro autenticado del acuerdo](experiments/cardano/GF-FIX-002B.md), identidad estable y unicidad por política, financiador inicial y referencia económica. Registro compartido con necesidades y dominios separados. Compilación y pruebas Aiken pendientes; todavía no se vinculan compromisos ni se consumen límites.

**Avance FIX-002C:** [categorías autenticadas y vínculo preparatorio](experiments/cardano/GF-FIX-002C.md). El acuerdo es fuente única de categorías para sus compromisos homogéneos. Cota provisional de 16, pendiente de medición. No se habilita emisión de compromisos vinculados antes de disponer de las transiciones financieras completas; compilación y pruebas Aiken pendientes.

**Avance FIX-002D1:** [contadores nominales acumulados del acuerdo](experiments/cardano/GF-FIX-002D1.md). Se incorpora el formato provisional 3, registro con consumo inicial cero y predicados puros de débito total, por categoría y por relación. Cotas provisionales y relaciones explícitas; la liquidación, emisión cooperativa, conversión dual y validación Aiken quedan pendientes. No desplegar.

**Avance FIX-002D2:** [liquidación cooperativa nominal](experiments/cardano/GF-FIX-002D2.md). Se conecta el ancla a los predicados de elegibilidad, presupuesto, crédito y recibo. El consumo del acuerdo es obligatorio y el cargo deriva de estados autenticados. La emisión de compromisos vinculados sigue deshabilitada; pruebas Aiken preparadas, no ejecutadas en el entorno de preparación. No acredita aún ECON-I04 ni liquidación integral sobre ledger.

**Avance FIX-002D3:** [alta y retiro terminal de compromisos vinculados](experiments/cardano/GF-FIX-002D3.md). Se incorporan las ramas nominales de alta y retiro combinado, con contador autenticado común, pago etiquetado de saldo más depósito y conservación de los límites consumidos del acuerdo. No acredita todavía ECON-I13: el retiro requiere Closing y el inicio de cierre depende del opener. Compilación Aiken, constructores, pruebas verticales y ledger pendientes. No desplegar.

**Avance FIX-002E1:** [intercambio y proyección nominal](experiments/allocation/GF-FIX-002E1.md). Se verifica la factibilidad y, cuando corresponde, la optimalidad en `allocation-exchange/v2`; la aplicación proyecta saldos y límites acumulados del perfil nominal y materializa propuestas de líneas por referencia. Las pruebas verticales son sintéticas. No se certifica procedencia, completitud o actualidad del snapshot, no se construye una transacción y no se acredita todavía la integración sobre ledger.

**Avance FIX-002E2:** [constructor nominal y laboratorio de ABI](experiments/cardano/GF-FIX-002E2.md). Comprueba coherencia de datums, valores, identidades y límites del snapshot suministrado, vincula propuesta v2 y construye partes Mesh para una liquidación indivisa. El laboratorio usa UTxOs sintéticos; no acredita vigencia, procedencia, autorización ni inclusión. Evaluación con blueprint real pendiente.

**Avance FIX-002F4A:** [sonda de arquitectura modular](experiments/cardano/GF-FIX-002F4A.md). Se detectó un exceso de tamaño del script original mediante mediciones locales. La sonda mantiene la política/dirección de estado por proyecto y prueba delegación obligatoria de la validación global de liquidación a un especialista withdraw fijado por hash. No añade un núcleo económico, no altera el modelo nominal ni sustituye el validador existente. La composición de scripts, publicación y recuperación independiente siguen pendientes; no desplegar. El resultado de FIX-002E2 y los diagnósticos de tamaño se conservan en el documento experimental nuevo.

**Avance FIX-002F4B:** [presupuesto de infraestructura modular](experiments/cardano/GF-FIX-002F4B.md). Se conservan las evidencias locales de la sonda y se prepara medición separada de depósitos de referencia, registro de credencial y comisiones. No se modifica el modelo económico ni se autoriza inmovilizar fondos. El depósito de staking de la sonda no es recuperable; su tratamiento debe resolverse antes de adoptar la arquitectura definitiva.

**FIX-002F4C:** [comparación nominal modular](experiments/cardano/GF-FIX-002F4C.md). Publicaciones y registro sintéticos aprobados en epoch 331 según evidencia local; margen firmado estimado Core 1625 B. Se prepara comparación de 130 ADA original/modular bajo un mismo contexto de red, sin introducir nuevos cargos económicos ni cambiar validadores. Evaluación Mesh sintética aprobada según evidencia archivada en FIX-002F5; no equivale a inclusión en ledger. La contabilidad dual y los vencimientos permanecen pendientes.

**FIX-002F5:** [cierre documental y controles](experiments/cardano/GF-FIX-002F5.md). Se conserva la arquitectura modular experimental como base de la contabilidad dual, sin migración implícita. Los resultados locales de F4C están archivados; el nuevo gate de parámetros y publicación requiere confirmación local. Los hallazgos abiertos no se declaran resueltos por cambiar de etapa.

**FIX-003A:** [contabilidad dual exacta](experiments/allocation/GF-FIX-003A.md). Se prueba la equivalencia de desigualdades en cuantos y capacidades enteras en lovelace para una tasa común positiva. La cobertura íntegra exige representabilidad y autorización del residual económico completo; un corte óptimo AE no acredita ambas por sí mismo. La selección explícita y su verificación se preservan; no se afirma optimalidad global de una extensión parcial que congele líneas previas. Los operandos y límites concretos, autenticación, ABI y transiciones siguen pendientes.

**FIX-003B:** [primitivas duales acotadas](experiments/allocation/GF-FIX-003B.md). Se adoptan cotas del perfil aritmético experimental (no límites de ledger): Q,p,q y línea nominal uint64, k derivado <= (2^64-1)^2, producto <= (2^64-1)^3, cantidades y acumuladores presupuestarios uint256. Las capacidades agregadas AE no se truncan a uint64. Se rechaza razón no reducida/no representable, dominio inválido y desborde de acumulador; cero aritmético no autoriza línea. `recognize` requiere k previamente derivado de una tasa autenticada por el caller; no confundir el predicado puro con autenticación. 97 pruebas JS nuevas y 91 vectores Aiken preparados; la autenticación, ABI y transiciones quedan pendientes.

**FIX-003C:** [valoraciones versionadas](experiments/allocation/GF-FIX-003C.md). Modelo preparatorio puro: identidad, modalidad y autoridad de valoración inmutables en esta transición; versión positiva uint64 y sucesor exacto, importe y reconocimiento uint256, ventana finita POSIX UTC ms, evidencia de 32 bytes. Revisión preserva P, incluso con V=0 o V<P; el crédito comprueba versión, residual de valoración y residual autorizado, con k común y agregado nominal acotado antes de multiplicar. FULL_REQUIRED exige el residual económico completo. No se extiende autorización por revaloración. Las facultades, autenticación de estados, vigencias efectivas y sucesores UTxO se deben integrar antes de habilitar el nuevo perfil. 69 casos JS aprobados, 65 Aiken preparados. No cambia ABI ni validador.

**FIX-003D:** [acuerdos adaptativos y fórmulas](experiments/allocation/GF-FIX-003D.md). Perfil puro en cuantos con versión uint64, ámbitos fijos canónicos, contadores históricos preservados y débitos positivos derivados de líneas lovelace a tasa común. Revisión de máximos no equivale a aporte ni permite cambiar ámbitos o reiniciar consumos. Evaluadores separados para obligaciones y autorización: fijo, porcentaje reducido 0..100% y porcentaje con tope; piso para máximos, piso/techo explícito para obligación, base agregada autenticada externamente. No se autentican identidad de base, autoridad, ventana ni exigibilidad; se integrarán con GM y handlers. El residual global de necesidad sigue siendo independiente de límites por acuerdo. 77 JS nuevas aprobadas; 61 Aiken preparadas. Sin cambio de ABI.
