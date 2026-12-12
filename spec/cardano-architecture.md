# GrantFlow — Evaluación de adecuación y arquitectura Cardano

**Versión:** 0.1 · **Fecha:** 10 de diciembre de 2026 · **Estado:** hipótesis de arquitectura para prototipado; no es una auditoría de seguridad concluida ni autorización para operar con fondos reales.

> Evolución acordada: [GF-ECON-001](GF-ECON-001.md) define los requisitos objetivo del perfil cooperativo adaptativo. Este documento conserva su versión de línea base hasta la corrección correspondiente. No implica que las capacidades nuevas estén implementadas.

## 1. Base y criterio de aceptación

Se contrastan `allocation-engine.md`, `governance-model.md` y `settlement-protocol.md` v0.2 con `integration-contracts.md` v0.1. El perfil inicial es `max-flow/v1` con elegibilidad por categorías, acuerdos inmutables, un activo por proyecto, financiación parcial/conjunta, sin reservas ni promesas tratadas como saldo. Una asignación manual debe poder liquidarse. Los tres núcleos permanecen independientes de Cardano. Este documento describe exclusivamente el adaptador y su infraestructura.

Fuentes: documentación oficial de Cardano y Aiken, CIP-31/32/33, repositorio público ContractsLibrary y código GiftCard del entorno de referencia. Se distinguen capacidades documentadas, hipótesis de diseño y resultados experimentales. Los tests del scaffold no son evidencia de cumplimiento de GrantFlow. No se ha ejecutado código propio ni medido costo en este análisis.

## 2. Resultado preliminar

El ledger admite consumo exclusivo de salidas, transacciones con múltiples entradas y salidas, activos nativos, scripts, firmas y referencias de lectura. Esto permite explorar una implementación de las invariantes, no demuestra que las satisfaga. Una transacción tiene límites de tamaño, unidades de ejecución y costos; una transacción inválida en fase 2 puede consumir colateral, por lo que la atomicidad del principal debe distinguirse de los costos técnicos. La inclusión no es finalidad irreversible instantánea. No se promete soporte de lotes arbitrarios, cumplimiento jurídico ni pagos fuera del ledger.

## 3. Alternativas de representación

| Variante | Beneficio | Riesgo |
|---|---|---|
| UTxO único por proyecto | Comprobación global sencilla | Contención y crecimiento del datum |
| UTxO por compromiso solamente | Aislamiento de capital | No protege por sí solo el límite de cada necesidad |
| UTxO por compromiso y necesidad | Conflictos localizados, ambos límites verificables | Más entradas, validaciones y depósitos técnicos |
| Capacidades preasignadas por necesidad | Mayor paralelismo potencial | Fragmentación, reservas y redistribución; cambia el perfil inicial |

Se propone prototipar la tercera. No se introduce preasignación ni reserva para resolver una limitación del ledger.

## 4. Estados e identidad autenticada

- `ProjectState`: activo, versión de perfil, autoridades y condiciones acordadas, fase Open/Closing/Closed, contador de compromisos vivos. Referencia compartida para liquidar y devolver; se consume para registrar compromisos, iniciar cierre, retirar estados terminales y finalizar.
- `CommitmentState`: proyecto, identidad, titular/destino de devolución, acuerdo y categoría(s), autoridad, C, D, R, S, principal efectivamente bloqueado y depósito técnico separado.
- `NeedState`: proyecto, identidad, categoría, destinatario, L, P, aprobación vinculada y depósito técnico. No guarda el historial de líneas. El identificador no representa la autenticidad de una factura externa.

Patrón candidato: tokens de continuidad de estado (STT), bajo una política autenticada por proyecto. Un token no es auténtico por tener el nombre correcto: se comprueban política, nombre, cantidad exacta, dirección completa, tipo de datum, versión e identidad. El origen de confianza es el proyecto acordado por los participantes, no un identificador aportado por el cliente ni una dirección de script sin token. La emisión del proyecto requiere consumir una semilla única y respetar las autoridades de apertura acordadas. Las identidades de entidades pueden derivarse mediante hash con separación de dominios de una referencia de entrada consumida en su registro; la política comprueba esa derivación, tipo, cantidad, salida inicial y autorización, y no permite reemitirlas. No se acepta un ID arbitrario reutilizable como identidad efectiva. Se admite una entidad nueva por registro en el prototipo; la generalización de lotes de registro es posterior.

Hipótesis para evitar dependencias circulares entre hashes: probar un multivalidador Aiken por proyecto, parametrizado por la semilla y configuración de apertura, con propósitos mint/spend/withdraw. Sus ramas pueden compartir identidad criptográfica del script; se deberá demostrar la derivación de credenciales para cada propósito, incluida la dirección, y el rechazo de propósitos no previstos. Alternativa: scripts separados con raíz de autenticidad explícita. No se selecciona definitivamente hasta compilar y probar.

Continuidad: exactamente un sucesor legítimo por estado consumido, salvo retiro terminal expresamente autorizado. No se permite mover el STT a una salida libre, cambiar datos inmutables, duplicarlo, quemarlo anticipadamente, introducir una emisión no prevista ni sustituir el token por un datum imitador. Verificar también estados de referencia. Una salida depositada espontáneamente en la dirección del contrato no se convierte en estado oficial. El manejo de depósitos accidentales no forma parte del principal registrado; se debe informar que podrían quedar inaccesibles.

## 5. Liquidación conjunta y doble satisfacción

Para un lote de k líneas positivas distintas, con m compromisos y n necesidades afectados, consumir sus estados auténticos y leer el proyecto Open. Calcular q_i y p_j a partir de todas las líneas; exigir q_i <= S_i y p_j <= L_j-P_j. Verificar elegibilidad, destino, consentimiento y correspondencia exacta entre estados de entrada, sucesores y pagos. Cada estado financiero consumido debe pertenecer a la operación validada; no se aceptan entradas de protocolo sin contabilizar ni salidas oficiales adicionales no autorizadas.

Los sucesores conservan identidades y campos inmutables. Para compromiso: S'=S-q, D'=D+q; para necesidad: P'=P+p. El valor real bajo custodia debe coincidir con el principal declarado. Las comisiones y depósitos técnicos se financian externamente y se contabilizan aparte; no basta comprobar ecuaciones en datums. Para ADA se debe especificar la descomposición exacta del valor entre principal y depósito técnico; para otros activos verificar el principal del activo correcto y ADA técnico por separado. Las salidas de pago deben satisfacer mínimos del ledger, con complementos técnicos explícitos si corresponden, no recortando principal. El primer experimento puede usar ADA de prueba; no se presupone un valor estable ni se habilita mainnet.

Una salida de 50 a un destinatario común no puede satisfacer dos obligaciones de 50. Candidato: una salida de pago etiquetada por necesidad y orden, con valor principal exactamente igual a p_j, dirección acordada y correspondencia inyectiva con las obligaciones agrupadas. Las entradas/salidas ajenas y los activos adicionales no pueden sustituir obligaciones de GrantFlow. Validar globalmente los agregados por compromiso, necesidad y pago, no solo cada línea. Si otra aplicación compone scripts en la misma transacción, investigar posibles solapamientos de pagos; el MVP puede restringir la composición a una operación de GrantFlow por transacción y excluir otros scripts no previstos. Toda restricción de composición se declara como capacidad del adaptador, no del SP abstracto.

## 6. Validación local frente a validación global

La opción de referencia (A) comprueba las condiciones de la transacción desde cada spend, útil para establecer corrección pero potencialmente repetitiva. Con v=m+n validaciones, l entradas/salidas y k líneas, un recorrido de O(l+k) repetido v veces cuesta O(v(l+k)); no equivale a ExUnits medidas. Las búsquedas internas y la representación de mapas pueden elevar el costo.

Opción B: forwarding validation, usando el propósito withdraw con retiro de cero desde la credencial de script específica (documentado por Aiken). Cada spend comprueba la autenticidad de su estado y exige la ejecución del validador global correcto para la acción; el global debe verificar íntegramente todos los estados, líneas, pagos y autoridades, sin aceptar un subconjunto declarado por el cliente. Prohibir ramas alternativas que eludan esa validación; comprobar credencial, retiro, redeemer y propósito exactos. No se mueve principal por ese retiro. Verificar si el entorno actual exige registro de credencial y cómo construye/evalúa la transacción MeshJS. No dar por hecho soporte del builder. Una validación global no implica complejidad lineal ni evita por sí sola doble satisfacción.

Comparar A y B con la misma semántica, mismos lotes y casos adversariales. Elegir B solo si la reducción de costo y la verificabilidad justifican la complejidad. Los índices de entradas/salidas suministrados por el constructor son pistas, no hechos de confianza; verificar rango, identidad, unicidad y exhaustividad. No implementar un framework de validadores.

## 7. Autorización y vigencia

El GM define autoridades y ámbito; el adaptador materializa evidencia. Los acuerdos autenticados contienen autoridad de cada compromiso, aprobador de necesidades y condición de cierre. Las claves de pago no acreditan identidad legal. Para el prototipo, explorar firmas de transacción por todas las autoridades pertinentes, comprobadas mediante required signers/extra_signatories, con contenido de orden inequívoco vinculado al cuerpo firmado. No confundir firma del pagador de comisiones con consentimiento institucional. El cierre no puede depender de un administrador no acordado.

Existe una diferencia entre firma de una transacción concreta (que cambia al reconstruir inputs, fees o outputs) y consentimiento persistente sobre una intención semántica. La primera es un experimento, no cumplimiento completo de INT-T14. Evaluar evidencia separada con firma de mensaje y verificación on-chain sobre representación canónica de intención, incluida identidad de orden, dominio de protocolo/entorno, proyecto, activo, líneas, destinos, acuerdos y vigencia. Si se usa CIP-8/CIP-30 deben verificarse formato COSE, credencial y bytes exactos, no solo el hash declarado por el cliente. No se decide todavía formato final; comprobar soporte de wallets, Aiken y costo. Si solo se consiguen firmas de transacción, documentar la limitación, no afirmar que la autorización semántica permanece reutilizable sin nueva firma.

## 8. Prevención de repetición

El consumo del compromiso no basta: puede recrearse y recibir una segunda orden idéntica. Candidato: identidad efectiva de orden derivada de una entrada semilla dedicada, única, vinculada en la intención autorizada. La liquidación consume obligatoriamente esa referencia como entrada normal (no solo referencia o colateral). El validador exige que el ID corresponda a esa semilla y al ámbito del proyecto/protocolo; el contenido autorizado incluye ambos. El ledger impide consumirla de nuevo, aun si se reconstruyen los estados financieros. No se genera una nueva semilla para un reintento de resultado desconocido. El consumo ajeno de la semilla puede impedir la operación; no demuestra que hubo pago. Deben probarse colisiones de ámbito, sustitución de semilla, firma de contenido distinto y reutilización tras liquidación. El ID de orden no será un UUID arbitrario independiente de la semilla en este adaptador. Esta es una decisión candidata que requiere concretar la traducción al contrato abstracto.

Opcionalmente emitir un recibo autenticado de ejecución ligado a la misma identidad, si hace falta para reconciliación. Alternativa: historial autenticado/registro de IDs, con costos de prueba y contención. No almacenar una lista ilimitada de órdenes en cada datum. Ausencia de semilla no equivale a pago confirmado: verificar transacción y efectos en cadena, conservar registro de reconciliación y tratar reorganizaciones. Una firma semántica no es una reserva de saldo.

## 9. Cierre: problema de ausencia global

Un validador ve la transacción y sus referencias, no puede enumerar todos los UTxOs del proyecto. La lista que devuelve el indexer no es prueba on-chain de que no queden fondos. Candidato: contador autenticado de compromisos vivos en ProjectState. Al crear un compromiso se incrementa exactamente una vez junto con la emisión de su STT. El contador incluye incluso compromisos agotados hasta su retiro terminal; no representa monto de principal. En Open no se retiran estados. Al comenzar Closing se consume y reemplaza el proyecto, congelando registros y liquidaciones; las transacciones que referenciaban la salida anterior deben revalidarse.

Durante Closing, cada compromiso con saldo positivo puede devolver todo S al titular legítimo sin un veto nuevo. Su sucesor queda con S=0 y conserva STT, sin tocar el contador. Un compromiso agotado ya está listo para retiro. En una operación de mantenimiento, cualquiera puede consumir un lote de estados auténticos con S=0 y retirar exactamente sus STT, actualizando el contador en la misma transacción; no se retira dos veces ni se omite el pago de depósitos técnicos a su destinatario acordado. `finishClosing` exige Closing y contador=0, transiciona a Closed, sin firma discrecional adicional. Las necesidades ya no pueden recibir pagos; su eventual limpieza y destino de depósito técnico requieren un procedimiento explícito que no reabra el proyecto. Conservar prueba histórica de estados retirados y cierre.

Prueba inductiva candidata: inicial N=0; cada registro legítimo añade un estado vivo y aumenta N en uno; liquidación y devolución no cambian N; cada retiro legítimo elimina estados con saldo cero y reduce N por la misma cantidad. Si ningún otro camino modifica N o crea/elimina estados, N=0 implica ausencia de compromisos vivos y por tanto de principal registrado. Auditar esta inducción y las ramas alternativas. No prueba ausencia de depósitos accidentales ajenos.

Costo: registro y mantenimiento serializan el contador por proyecto; desembolsos y devoluciones ordinarias no. La finalización requiere mantenimiento adicional, incluso para compromisos ya agotados: limitación operativa de esta representación, no requisito financiero nuevo del SP. Debe ser permiso abierto, acotable en lotes y financiable sin cooperación de financiadores, aunque su progreso depende de que alguien pague comisiones y la red funcione. Si resulta inaceptable, investigar contadores segmentados o acumuladores autenticados; no introducirlos anticipadamente.

### Perfil experimental de cierre (CLOSE-002)

El inicio de cierre usa `BeginClosing` en el spend de PROJECT, con autoridad `opener` pactada desde la apertura de proyectos nuevos bajo esta versión del script. Consume una raíz Open auténtica y produce exactamente una raíz Closing con valor, acuerdo, versión, contador y depósito idénticos. No admite otros spends de script, activos de la política en otras entradas o salidas, mint, retiros de recompensas, certificados ni otras acciones de script. El fondeo ordinario permanece permitido. El predicado de raíz Open no cambia. Véanse [CLOSE-001](experiments/cardano/GF-CLOSE-001.md) y [CLOSE-002](experiments/cardano/GF-CLOSE-002.md). La implementación no está desplegada; la recuperación aún no está completa.

CLOSE-003 añade `Refund(supplement)` al spend de COMMITMENT. Exige una raíz Closing auténtica por referencia, contador positivo, un único compromiso consumido y saldo positivo; la operación no exige otra firma del financiador ni del opener. El sucesor conserva STT y depósito, fija S=0 y R'=R+S. El pago ADA puro se realiza a la dirección de clave sin stake derivada del funder, mediante etiqueta inline `ClosurePayment` con dominio `GRANTFLOW/REFUND/V1`, política, referencia consumida, identidad y principal exacto. Se exige una única etiqueta tipada para la política y referencia de la operación. El suplemento no negativo se añade al pago, no se registra como principal devuelto; el mínimo ADA y las comisiones quedan sujetos al ledger. Se preserva la restricción de composición de CLOSE-002. La devolución no quema el STT ni toca el contador. Véase [CLOSE-003](experiments/cardano/GF-CLOSE-003.md).

CLOSE-004 implementa retiro unitario (el retiro por lotes sigue como extensión): `RetireCommitment(commitment_ref, supplement)` en PROJECT Closing, `FollowRetirement(root_ref)` en COMMITMENT agotado y `BurnCommitment(root_ref)` en mint. El ancla comprueba exactamente dos entradas protegidas y tres propósitos de redeemer, quema exclusiva de una unidad del STT, conservación exacta de raíz salvo N−1 y pago íntegro del depósito del compromiso al funder conforme al perfil experimental acordado para proyectos nuevos. El pago utiliza `ClosurePayment` con dominio `GRANTFLOW/DEPOSIT/V1`, diferente del principal. Los otros dos handlers autentican la raíz consumida y delegan sólo al redeemer de retiro que identifica el compromiso exacto. No se exige firma discrecional. No se libera ningún otro depósito ni se modifica la contabilidad de principal. Véase [CLOSE-004](experiments/cardano/GF-CLOSE-004.md).

CLOSE-005 incorpora `FinishClosing`: consume una raíz Closing auténtica con contador exactamente cero y produce una única raíz Closed con valor, NFT, acuerdo, versión, contador y depósito intactos. No exige firma discrecional; reutiliza la composición aislada de CLOSE-002 y el mismo control de sucesor. Closed no implica liberar depósitos de raíz, necesidades, registros o recibos. La ausencia de principal registrado depende de la inducción del contador, de las reglas de emisión y custodia y de la aplicación efectiva de todos los handlers por el ledger; no es una consulta al indexador. Véase [CLOSE-005](experiments/cardano/GF-CLOSE-005.md). La implementación on-chain está pendiente de regresión, construcción off-chain y validación experimental sobre la red.

## 10. Matriz de trazabilidad

| Invariante | Mecanismo candidato | Evidencia pendiente |
|---|---|---|
| SP-I01 | Datos tipados, importes positivos y límites de estado | Unitarias negativas y estados falsos |
| SP-I02 | Valores reales, STT y conservación individual | Pruebas de principal, comisión y depósitos |
| SP-I03 | NeedState único y consumo exclusivo | Dos financiadores concurrentes y exceso agregado |
| SP-I04 | Acuerdo autenticado, categoría y autoridad | Firmas ausentes, categorías inválidas |
| SP-I05 | Intención vinculada y evidencia criptográfica | Alteración de contenido, ámbito y vigencia |
| SP-I06 | Semilla de orden consumida y vinculada | Reenvío con estados recreados, sustitución y reconciliación |
| SP-I07 | Destino inmutable de devolución | Terceros y devolución sin cooperación adicional |
| SP-I08 | Transacción conjunta y colateral separado | Fallo de una línea, pagos agregados y costos técnicos |
| SP-I09 | Proyecto autenticado, fase y contador | Cierre concurrente, omisión y retiro duplicado |
| SP-I10 | Identidad de proyecto, activo y perfil | Cruces de proyectos y activos |

Todas las filas son diseño pendiente de implementación; ninguna se marca como validada por el scaffold.

## 11. ContractsLibrary

El catálogo y README consultados describen paquetes on-chain y off-chain y pruebas formales de las especificaciones; indican que las versiones son preliminares hasta auditoría y Settings figura en desarrollo. Una prueba del modelo no demuestra automáticamente equivalencia con el binario desplegado ni seguridad de la composición. El ejemplo local usa Settings para pausa administrativa, no para custodia multi-financiador. No convertirlo en autoridad universal ni usar su pausa para bloquear devoluciones legítimas.

Evaluar reutilización de tipos/predicados de autorización o helpers tras inspeccionar el código de las versiones realmente fijadas en aiken.lock y package-lock.json y su correspondencia con el blueprint. No actualizar dependencias automáticamente. No se ha inspeccionado el código exacto instalado de `get_settings_datum`, ni probado las garantías internas de Settings o MeshJS en este análisis. Si no satisface las reglas, se mantiene fuera de las rutas críticas o se reutiliza únicamente la pieza compatible. El uso en GiftCard no es evidencia de cumplimiento del protocolo propio.

## 12. Auditoría de costo y concurrencia

| Criterio | Medición / riesgo |
|---|---|
| Fan-out | Llamadas al proveedor por lectura, construcción, evaluación, envío, confirmación; consultas agrupadas cuando exista API; no N+1 por línea |
| Costo SQL | Inspeccionar planes, índices, cardinalidad y filas examinadas del indexer si se tiene acceso; sin acceso, solo medir API y declarar costo interno desconocido |
| Latencia | p50/p95/p99 por etapa, separados firma humana, inclusión y política de confirmación; no extrapolar Yaci a preprod/mainnet |
| Concurrencia | Pares disjuntos, misma necesidad, mismo compromiso, mismo pagador y cierre concurrente; medir conflictos, relecturas, reconstrucción y firmas repetidas |
| Complejidad | Escalar m,n,k independientemente; distinguir recorridos de datos de ExUnits; evitar historial en datums |
| Presupuesto ledger | Tamaño CBOR, CPU/memoria por script y total, comisiones, depósitos mínimos, colateral y límites efectivos de red |

Consultar parámetros reales de devnet y preprod antes de fijar límites: maxTxSize, maxTxExecutionUnits, costos, min-ADA y colateral. Medir lotes crecientes 1×1, 2×1, 1×2, 2×2, 4×4, 8×8 y hasta el primer límite razonable; distinguir líneas dispersas de densas y controlar el resto de entradas/salidas. Comparar con implementación tradicional equivalente, no con un CRUD sin verificaciones. Registrar versión, red, parámetros, datos y repeticiones. No afirmar p99 confiable con muestras escasas. El tamaño máximo operativo debe surgir de resultados, no de un número inventado. Si un lote obligatorio excede capacidad atómica, rechazar explícitamente; no dividirlo unilateralmente.

## 13. Casos de prueba tecnológicos propuestos

| ID | Caso esperado |
|---|---|
| CA-T01 | Abrir proyecto válido y rechazar semilla repetida |
| CA-T02 | Rechazar token, datum o dirección de proyecto falsos |
| CA-T03 | Crear compromiso con principal real; rechazar discrepancia |
| CA-T04 | Rechazar identidad duplicada, emisión extra o sucesor duplicado |
| CA-T05 | Registrar necesidad con aprobación correcta; rechazar firma ajena |
| CA-T06 | Liquidar 2 compromisos a 1 necesidad, comprobar todos los valores |
| CA-T07 | Rechazar exceso agregado por compromiso y por necesidad |
| CA-T08 | Rechazar pago insuficiente común a dos obligaciones |
| CA-T09 | Rechazar estado omitido, salida de continuación ausente y cambio de destinatario |
| CA-T10 | Rechazar categoría, proyecto, activo, versión y evidencia incorrectos |
| CA-T11 | Rechazar reenvío tras recrear estados, ID/semilla alterados |
| CA-T12 | Dos lotes disjuntos con pagadores independientes; observar paralelismo |
| CA-T13 | Conflictos por compromiso/necesidad compartidos; revalidar |
| CA-T14 | Cierre concurrente con liquidación y registro |
| CA-T15 | Refund independiente, destino legítimo y principal íntegro |
| CA-T16 | Impedir cierre con estado omitido o contador manipulado |
| CA-T17 | Retirar estados agotados y reembolsados sin permiso discrecional; impedir retiro doble |
| CA-T18 | Finalizar cierre tras mantenimiento y rechazar reapertura |
| CA-T19 | Rechazar forwarding con credencial/redeemer erróneos u omisión de estado |
| CA-T20 | Equivalencia de aceptación A/B; medir ExUnits |
| CA-T21 | Colateral y comisiones no reducen principal al fallar |
| CA-T22 | Reconciliar envío incierto y detectar semilla consumida sin pago |
| CA-T23 | Reconstrucción con saldo suficiente; evaluar consentimiento semántico INT-T14 |
| CA-T24 | Lote por encima de presupuesto: rechazo explícito sin fragmentación |

No ejecutados. Ejecutar primero pruebas Aiken y después transacciones reales en Yaci, incluyendo negativos que no dependan de que el constructor honesto los filtre; repetir pruebas críticas en preprod. Verificar errores específicos y efectos, no solo excepciones genéricas.

## 14. Orden de experimentación y puertas de decisión

1. Autenticar raíz y estados (emisión, continuidad, rechazo de estados falsos); fijar representación mínima, sin frontend.
2. Implementar transición de liquidación pequeña, valor real, agregados y firmas; comparar validador directo y forwarding solo después de establecer corrección.
3. Probar identidad de orden y consentimiento, incluidos reintentos; determinar si el mecanismo satisface INT-T14 sin confundir autorización con firma de transporte.
4. Implementar cierre, devolución independiente y prueba de ausencia global; comprobar que el costo de mantenimiento no invalida el objetivo operativo.
5. Medir y comparar con el adaptador tradicional. Dictamen favorable solamente con pruebas de invariantes y costos compatibles con el alcance. Si alguna garantía no resulta viable, registrar la limitación y no debilitar el SP para ocultarla.

No se implementan extensiones de proporcionalidad, planificación dinámica, dependencias, reservas ni revisión presupuestaria en esta etapa. No se ha seleccionado definitivamente la topología de scripts, representación de intención, mecanismo de recibo, pago de costos técnicos ni política de finalidad. No se deben usar activos reales.

## 15. Referencias técnicas

- Aiken, [Common Design Patterns](https://aiken-lang.org/fundamentals/common-design-patterns) (one-shot, state thread tokens, double satisfaction, forwarding).
- Aiken, [Validators](https://aiken-lang.org/language-tour/validators) y [Hello, World](https://aiken-lang.org/example--hello-world/basics) (propósitos, parámetros, firmas requeridas).
- Cardano, [CIP-31](https://cips.cardano.org/cip/CIP-31), [CIP-32](https://cips.cardano.org/cip/CIP-32), [CIP-33](https://cips.cardano.org/cip/CIP-33).
- Cardano, [Protocol parameters reference guide](https://docs.cardano.org/explore-cardano/parameter-guide/), [Collateral mechanism](https://docs.cardano.org/about-cardano/learn/collateral-mechanism), [Transaction costs and determinism](https://docs.cardano.org/about-cardano/learn/transaction-costs-determinism).
- Cardano, [Time handling](https://docs.cardano.org/about-cardano/explore-more/time).
- [ContractsLibrary](https://github.com/input-output-hk/contracts-library), README y catálogo públicos; no equivalen a la versión local fijada.

### FIX-002B — Registro incremental de acuerdos

El [contrato y evidencia de preparación](experiments/cardano/GF-FIX-002B.md) definen el alta autenticada mediante la política del proyecto, referencia PROJECT Open y registro ordenado existente. Los dominios de identidad y NFT del acuerdo son distintos de los de necesidades. Se añaden `RegisterAgreement` e `InsertAgreementNode` al final de sus enumeraciones. Se preserva la ABI de constructores históricos, pero el nuevo código cambia la identidad del script al compilar. Los estados de acuerdo aún carecen de transición de gasto, actualización o retiro; se prohíbe desplegar esta versión intermedia. Los compromisos, límites y proyecciones no están integrados.

### FIX-002C — Elegibilidad cooperativa preparatoria

[Contrato y pruebas de preparación](experiments/cardano/GF-FIX-002C.md): el registro de acuerdo exige categorías canónicas y conserva el conjunto en `AgreementState` formato 2. El nuevo datum `LinkedCommitmentState` y sus predicados separan el compromiso cooperativo del histórico; no hay handler de emisión ni de gasto para el tipo nuevo. Se preservan los constructores históricos, pero cambia el ABI provisional de acuerdo de FIX-002B. Falta integrar consumo de límites, transiciones y recuperación antes de habilitar custodia cooperativa. No desplegar esta versión.

### FIX-002D1 — Contadores acumulados preparatorios

[Contrato y evidencia de preparación](experiments/cardano/GF-FIX-002D1.md): `AgreementState` formato 3 autentica un presupuesto nominal con contadores coherentes total, por categoría y por necesidad. Las relaciones no declaradas no admiten cargos. El alta exige consumos cero; `valid_agreement_debit` comprueba el sucesor exacto de datos, no una transacción válida por sí sola. Sin nuevos handlers, ni emisión cooperativa habilitada. Cotas pendientes de medir, ABI provisional modificado y compilación Aiken pendiente. No desplegar esta versión intermedia.

### FIX-002D2 — Ancla de liquidación cooperativa nominal

[Contrato y pruebas preparadas](experiments/cardano/GF-FIX-002D2.md): `LinkedBatchSettlement` (spend índice 10) comparte el registro antirreplay y los seguidores del perfil histórico. Exige consumir cada acuerdo utilizado y preservar un sucesor exacto con cargos derivados de las líneas autenticadas. Se mantiene el perfil nominal en lovelace y la emisión de compromisos vinculados deshabilitada. Compilación, costos, alta y recuperación pendientes. No desplegar esta versión intermedia.

### FIX-002D3 — Alta y retiro terminal de compromisos vinculados

[Contrato y pruebas preparadas](experiments/cardano/GF-FIX-002D3.md): el alta utiliza raíz Open consumida, acuerdo autenticado referenciado y firmas del opener y financiador; emite un NFT nuevo y aumenta el contador existente. El retiro consume raíz Closing y compromiso, quema el NFT, reduce el contador y paga saldo más depósito al financiador en una salida etiquetada. Los campos de principal y depósito permanecen diferenciados en la etiqueta. El acuerdo y su consumo no se modifican en ninguna de estas dos transiciones. Se añaden mint índices 6 y 7, spend índices 11 a 13. Este incremento nominal adelanta el retiro combinado sin habilitar la recuperación independiente del opener; faltan compilación, constructores, pruebas de ledger, vencimientos, mínimos ADA y contabilidad dual. No desplegar.

### Frontera cooperativa nominal (FIX-002E2)

La aplicación consume el blueprint fijado por SHA-256 y estados UTxO suministrados. El adaptador verifica su coherencia estructural y financiera, proyecta a AE y materializa una única transacción propuesta con ancla, seguidores, consumos de acuerdos, pagos y recibo. No admite particionar una orden automáticamente. El lector no es una prueba de procedencia del ledger: los UTxO deben reobservarse antes de una eventual autorización y el ledger valida la transición. Las cotas del adaptador experimental (uint64 y referencias económicas de hasta 64 bytes) son un subconjunto deliberado del ABI on-chain; no redefinen el modelo económico. Véase [GF-FIX-002E2](experiments/cardano/GF-FIX-002E2.md).

### FIX-002F4A — Separación experimental de liquidación

El límite de publicación observado obliga a evaluar un perfil modular. Ver [GF-FIX-002F4A](experiments/cardano/GF-FIX-002F4A.md) para mediciones previas, contrato candidato y matriz de pruebas. El núcleo fija el hash del especialista withdraw como parámetro inmutable y exige el retiro cero con redeemer vinculado a política, ancla y acuerdo de proyecto. La verificación global sigue a cargo de `validate_linked_batch`; el especialista no recibe ni custodia principal. La política y la dirección de los estados siguen siendo la misma identidad por proyecto. No se cambia el validador previo; la sonda no es un candidato desplegable ni una autorización de migración. Es preciso medir tamaño publicado, ExUnits, requisitos de registro/depósito y verificar la composición en ledger antes de seleccionar la arquitectura definitiva.

### FIX-002F4B — Presupuesto de infraestructura

[GF-FIX-002F4B](experiments/cardano/GF-FIX-002F4B.md) registra las 49 pruebas Aiken aprobadas y tamaños brutos informados (Core 14.495 B y especialista 11.094 B). Añade un laboratorio de publicación y registro de credencial Conway sin firma ni envío. Los mínimos de UTxO de código, depósito de registro y comisiones son infraestructura, no principal. La sonda no admite desregistro: su depósito no es recuperable con el código actual, y su política definitiva requiere decisión explícita. Las referencias son reemplazables por código del mismo hash; se debe evitar una dependencia de disponibilidad de un solo titular. Publicabilidad y ejecución modular integral pendientes; no desplegar.

### FIX-002F4C — Comparación de liquidación modular

[GF-FIX-002F4C](experiments/cardano/GF-FIX-002F4C.md) conserva la evidencia sintética de publicación/registro aportada por la operadora y prepara la comparación de la misma orden de 130 ADA con el validador original y la sonda modular. Se reutiliza la lógica de composición nominal y se añade un retiro cero autenticado por el hash fijado; el auditor exige ambos scripts referenciados, ocho redeemers y ausencia de otras operaciones. El contexto experimental sólo admite la fixture fijada y no acredita autenticidad de UTxOs. Evaluación sintética Mesh aprobada según evidencia archivada en F5; fase 1, disponibilidad de credencial y ledger no demostrados. No desplegar.

### FIX-002F5 — Cierre experimental y presupuesto arquitectónico

[Registro y criterios de aceptación](experiments/cardano/GF-FIX-002F5.md). Se mantiene la identidad inmutable del especialista fijada por el Core; cualquier modificación de su hash genera otra identidad de proyecto. No hay migración implícita. La publicación sintética debe medirse tras cada modificación relevante (`just check-modular-publication`); superar el máximo vigente bloquea aceptación. Los umbrales internos no son reglas de ledger. No desplegar ni inmovilizar fondos hasta completar disponibilidad, recuperación y validación integral.

### Sonda dual FIX-003F3C2 (no desplegable)

Se añaden, sin sustituir el ABI nominal, `project_dual_probe(seed, agreement_hash, settlement_hash)` y `settlement_dual_probe` sin parámetros. Se deriva primero el especialista y se fija su hash en el Core. Un retiro cero auténtico liga política, ancla, semilla y hash de acuerdo; el especialista lee el lote del spend del ancla, exige todos los seguidores y mint, verifica raíz Open por referencia, custodia, límites, firmas, pagos etiquetados y registro/recibo exactos. El registro de órdenes duales tiene dominio separado y titular técnico explícito. Sólo las excepciones de registro previamente comprobadas se excluyen de la correspondencia financiera; no se altera la transacción recibida. Las sondas no permiten crear los estados iniciales, revisar ni recuperar fondos: no existe aún ruta de despliegue. `just check-dual-publication` aplica desde blueprint y audita las nuevas publicaciones y registro sintéticos; el gate nominal se mantiene. Si excede el límite, no adelantar constructores ni eliminar invariantes. Ver [experimento F3C2](experiments/allocation/GF-FIX-003F3C2.md).

### FIX-003F3C4A — Evaluación vertical de C3D

[Laboratorio vertical](experiments/allocation/GF-FIX-003F3C4A.md): se conserva el perfil `dual-lean` y su evidencia de publicación sintética (margen crítico de registro 23 B). Se preparan tres escenarios con scripts reales desde CIP-57, referencias y fondos ficticios, intervalo finito y evaluación offline Mesh. Se auditan los presupuestos por propósito y su suma, tamaño y valores; no se presupone que caben. No se añade estado compartido, ni se altera el ABI o los validadores. Evaluación vertical C4A: 3/3 PASS. Memoria como recurso proporcionalmente más restrictivo en los escenarios medidos. Saturación, fase 1 y ciclo de vida pendientes. No desplegar.
