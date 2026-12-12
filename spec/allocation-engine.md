# GrantFlow — Especificación del motor de asignación

**Versión:** 0.2 · **Estado:** propuesta para revisión.

> Evolución acordada: [GF-ECON-001](GF-ECON-001.md) define los requisitos objetivo del perfil cooperativo adaptativo. Este documento conserva su versión de línea base hasta la corrección correspondiente. No implica que las capacidades nuevas estén implementadas.

## 1. Propósito y límites

El Allocation Engine (AE) resuelve problemas de asignación de recursos bajo restricciones y objetivos explícitos. No interpreta acuerdos institucionales, autoriza operaciones, reserva recursos ni ejecuta transferencias. No depende del Governance Model (GM), del Settlement Protocol (SP), de una blockchain, de una base de datos ni de un proveedor externo. La aplicación coordina los tres componentes independientes.

El carácter adaptativo comprende tres dimensiones: (a) temporal, recalcular y eventualmente planificar ante cambios en recursos, demandas, precios y ventanas; (b) normativa, admitir distintas restricciones y criterios de selección; (c) estructural, representar dependencias, sustituciones y objetivos compuestos. No implica conocer el futuro ni resolver cualquier problema con el mismo algoritmo. La versión documental 0.2 amplía el modelo conceptual, no las capacidades comprometidas para la primera implementación.

## 2. Modelo abstracto

Sea P = (R, N, E, C, O), donde R es el conjunto finito de fuentes, N el conjunto finito de demandas, E ⊆ R × N las relaciones permitidas, C las restricciones obligatorias y O los objetivos ordenados. X representa cantidades asignadas. Una formulación concreta puede incorporar variables auxiliares; el contrato de resultado distingue dichas variables de los movimientos propuestos.

En la primera versión cada instancia utiliza un recurso homogéneo, divisible en unidades mínimas enteras. Los identificadores son opacos al motor. Se admiten conjuntos vacíos y capacidades nulas. No se mezclan activos ni unidades. Los datos del perfil base describen una instantánea de disponibilidad efectiva, no una reserva ni una previsión. El modelo general admite extensiones temporales y variables auxiliares declaradas; no se exige que toda extensión se represente mediante un único grafo.

Para i ∈ R y j ∈ N, b_i es capacidad residual disponible, c_j es demanda residual y x_ij es asignación propuesta. Las restricciones base son:

$$x_{ij}\in\mathbb Z_{\ge 0},\quad x_{ij}=0\;\forall(i,j)\notin E$$

$$\sum_j x_{ij}\le b_i,\qquad \sum_i x_{ij}\le c_j$$

Las restricciones adicionales definen el conjunto factible F(P). En el perfil base la asignación nula siempre pertenece a F(P). En perfiles futuros con mínimos obligatorios o dependencias, F(P) podría estar vacío.

## 3. Restricciones, objetivos y desempate

- Una restricción obligatoria determina si una solución pertenece a F(P); no se omite para aumentar la cobertura.
- Un objetivo ordena soluciones factibles. Una preferencia no se convierte implícitamente en una obligación.
- Un criterio de desempate determina qué solución devolver entre equivalentes para los objetivos declarados. No sustituye una política económica.

Para objetivos lexicográficos se optimiza f_1, luego f_2 restringiendo el espacio a las soluciones óptimas de f_1, y así sucesivamente. No se reemplazan por pesos arbitrarios que puedan alterar las prioridades. El sentido de cada objetivo (minimizar/maximizar), sus parámetros, ámbito, unidades y semántica forman parte del problema. La elección del orden corresponde a quien define la política, no al solucionador.

## 4. Perfiles de expresividad

| Perfil | Restricciones y objetivos | Estado de alcance |
|---|---|---|
| `max-flow/v1` | Capacidades por fuente, demanda residual, elegibilidad binaria y maximización de cantidad total | Único perfil comprometido para la primera entrega |
| `max-flow/v2` | Límites residuales por acuerdo, categoría disjunta y relación acuerdo-necesidad; fuentes homogéneas por acuerdo | Implementado en memoria en FIX-002A; intercambio v2 en FIX-002E1; integración real SP pendiente |
| Flujo de costo mínimo | Costos lineales por unidad y cobertura fijada cuando esta sea prioritaria | Candidato |
| Optimización lineal/entera | Límites agregados, proporciones, variables auxiliares | Candidato; preservar unidades enteras |
| Optimización entera mixta | Condiciones, activación de fuentes, cobertura íntegra y costos fijos | Candidato |
| Optimización temporal | Ventanas y capacidades por período; redes expandidas en el tiempo cuando sean compatibles | Investigación posterior |
| Planificación estructural | Paquetes funcionales, precedencias, sustituciones y activación discreta | Investigación posterior |
| Optimización bajo incertidumbre | Escenarios, proyecciones y criterios de riesgo explícitos | Investigación posterior |

Los nombres de perfiles futuros no son contratos de API. Un perfil define semántica verificable, no una lista abierta de funciones ejecutables suministradas por usuarios. No se introducirán plugins, un DSL universal ni un selector automático hasta contar con casos que los justifiquen.

## 5. Perfil inicial: flujo máximo

Objetivo único: maximizar Z = Σ_(i,j) x_ij. Construir una red dirigida con fuente artificial s, sumidero t, un vértice por recurso y otro por demanda. Las aristas s→i tienen capacidad b_i, i→j para (i,j)∈E tienen capacidad min(b_i,c_j), j→t tienen capacidad c_j. Las identidades de ambos tipos de vértice se mantienen separadas. Una asignación factible induce un flujo del mismo valor; un flujo entero factible induce una asignación respetando las cotas. Por tanto ambos problemas comparten óptimo. Las capacidades enteras permiten una solución de flujo máxima entera.

El algoritmo de referencia es Edmonds-Karp con listas de adyacencia y aristas residuales inversas. Esas aristas permiten reconsiderar propuestas durante el cálculo; nunca representan devoluciones ni reversión de pagos efectuados. Dinic es una alternativa que solo se evaluará si las mediciones justifican la sustitución.

La cobertura máxima no significa máxima cantidad de demandas completamente satisfechas, igualdad de esfuerzo, menor número de participantes ni optimalidad frente a futuras demandas desconocidas.

## 6. Proporcionalidad: caso de referencia

Para capacidades 70 y 60, una demanda 100, ambas fuentes elegibles y ninguna otra restricción, toda distribución x_A ∈ [40,70], x_B = 100 - x_A es óptima en cantidad total (si las cantidades son enteras, se restringe el intervalo a enteros). El criterio proporcional debe declararse separadamente.

Si la unidad admite centésimas y la proporcionalidad es respecto del capital comprometido, los aportes ideales son 700/13 ≈ 53,8461538 y 600/13 ≈ 46,1538462. Los remanentes ideales son 210/13 y 180/13. Una distribución en centésimas que suma exactamente 100 es 53,85 y 46,15; con unidad mínima indivisible de 1, la pareja más cercana es 54 y 46. No usar coma flotante para decidir límites contractuales.

Ejemplo de criterio candidato: dentro de un grupo explícito G de fuentes comparables, con referencias positivas w_i, minimizar max_i u_i - min_i u_i, donde u_i = (h_i + Σ_j x_ij)/w_i y h_i es utilización previa pertinente. Para un cálculo aislado se puede tomar h_i=0. El ámbito, referencia (capital inicial, residual, cuota acordada), historial, pertenencia al grupo, redondeo, tolerancia y desempate requieren decisión explícita. No se promete equidad universal. Una función de equidad puede diferir entre desembolso por necesidad y esfuerzo acumulado por proyecto.

Contraejemplo: A70 admite equipamiento y software; B60 solo equipamiento; demandas equipamiento100 y software30. Proporcionalidad local aplicada primero a equipamiento deja 13,85 sin utilizar y cubre 116,15 si se admiten centésimas. La cobertura máxima global es 130: A aporta 40 y 30 respectivamente, B aporta 60 a equipamiento. Si la proporción es obligatoria, puede reducir la cobertura; si es secundaria, se conserva el óptimo primario. El resultado se autoriza y liquida externamente.

No se implementa todavía un objetivo de equidad. Tampoco se obliga a que todas las fuentes tengan idéntica proporción, especialmente si sus restricciones difieren. Una propuesta manual factible puede ser admisible si las reglas y autorizaciones lo permiten.

## 7. Contrato conceptual de entrada y salida

Entrada del perfil base: fuentes `{id, capacity}`, demandas `{id, amount}`, relaciones `{sourceId, demandId}`. Cantidades internas enteras de precisión arbitraria (`bigint` en TypeScript). La relación permitida no es una autorización financiera.

Salida: asignaciones positivas y dispersas `{sourceId, demandId, amount}`, cantidad total, saldos no asignados por fuente, cantidades no cubiertas por demanda y, para el óptimo de flujo máximo, certificado de corte. No se requiere una matriz densa.

Operaciones de referencia: `solve`, `verifyFeasibility`, `verifyOptimality`. La verificación de factibilidad acepta soluciones subóptimas. El verificador no necesita invocar al solucionador. Los resultados son reproducibles para una entrada y versión de algoritmo dadas; cambiar el orden de entrada no debe cambiar el valor óptimo, pero no se promete una matriz óptima única.

Una evolución del contrato debe distinguir explícitamente:

| Resultado | Significado |
|---|---|
| `Optimal` | Solución factible y optimalidad demostrada para los objetivos declarados |
| `Feasible` | Solución factible, optimalidad no demostrada |
| `Infeasible` | Inexistencia de solución factible demostrada |
| `Unsupported` | Restricción u objetivo sin soporte |
| `InvalidInput` | Entrada inválida o semántica ambigua |
| `Unknown` | No se pudo determinar el resultado, por ejemplo por un límite de ejecución |

La primera implementación en memoria (`off-chain/allocation-engine/`) utiliza `Optimal`, `Feasible`, `Unsupported`, `InvalidInput` y `Unknown` según el perfil base. `Infeasible` queda reservado a perfiles donde la asignación nula no sea necesariamente factible. Véase [GF-AE-001](experiments/allocation/GF-AE-001.md). No se etiquetará una solución aproximada como óptima ni se reducirá silenciosamente un problema no soportado al perfil base. El adaptador `allocation-exchange/v1` utiliza cadenas decimales canónicas y huellas SHA-256; véase [contrato de intercambio AE](allocation-exchange.md). No es un formato de órdenes financieras ni de consentimiento.

## 8. Invariantes y verificación

| ID | Propiedad |
|---|---|
| AE-I01 | Cantidades enteras no negativas; entradas dispersas estrictamente positivas. |
| AE-I02 | La suma por fuente no supera su capacidad. |
| AE-I03 | La suma por demanda no supera su cantidad residual. |
| AE-I04 | Toda asignación positiva pertenece a una relación permitida. |
| AE-I05 | No hay pares duplicados, referencias inexistentes ni saldos/totales inconsistentes. |
| AE-I06 | Toda restricción obligatoria del perfil se verifica independientemente del algoritmo. |
| AE-I07 | Una afirmación de optimalidad corresponde a la instancia y objetivos exactos y tiene evidencia adecuada. |
| AE-I08 | No se modifica el estado financiero ni se realizan operaciones externas. |
| AE-I09 | Restricciones y objetivos desconocidos no se ignoran. |

Sean r_i = b_i - Σ_j x_ij y u_j = c_j - Σ_i x_ij. Las identidades de balance son Σ_i b_i = Z + Σ_i r_i y Σ_j c_j = Z + Σ_j u_j. No son sustitutos de la conservación del capital custodiado del SP.

Para flujo máximo, el certificado consiste en los vértices del lado de s en un corte que excluye t. El verificador reconstruye el valor del corte a partir de las capacidades originales y comprueba que coincide con el valor de la asignación factible. Por el teorema flujo máximo/corte mínimo, la igualdad demuestra optimalidad. No basta verificar ese certificado para objetivos secundarios adicionales.

## 9. Rendimiento y seguridad del contrato

Sean m fuentes, n demandas, k relaciones permitidas, N=m+n+2 y M=m+n+k. La representación dispersa utiliza O(N+M) espacio. Edmonds-Karp tiene cota O(NM²) de operaciones bajo costo aritmético unitario. La verificación de balances y corte puede hacerse mediante índices en memoria y recorridos O(m+n+k+a), con a asignaciones, bajo costo esperado de acceso a tablas hash; el costo de ordenar, validar identificadores y operar con enteros grandes se mide por separado.

| Criterio | Evaluación |
|---|---|
| Fan-out | Cero consultas externas dentro del núcleo; medir aristas y aumentos. |
| SQL | No corresponde al núcleo; medir separadamente la obtención de instantáneas. |
| Latencia | Medir construcción, resolución y verificación; p50/p95/p99 con tamaños y densidades representativos. |
| Concurrencia | Instancias independientes sin estado mutable compartido; la disponibilidad financiera se revalida en SP. |
| Complejidad | No materializar relaciones inexistentes; evitar recorridos redundantes y algoritmos más generales sin necesidad. |
| Recursos | Medir memoria, tiempo, tamaño de entrada y longitud de cantidades enteras. Los límites operativos serán explícitos. |

La entrada operativa `solveBounded(problem)` establece límites de 512 fuentes, 512 demandas, 8192 relaciones, identificadores de hasta 128 unidades UTF-16 y cantidades individuales de hasta 256 bits. El presupuesto determinista de búsqueda es de 2 000 000 unidades (una por vértice inicializado en cada BFS y una por arista residual examinada). Los recorridos de construcción, aumento y verificación tienen costos adicionales; no es un límite de tiempo real. Si se excede una cota retorna `Unknown` sin asignación parcial. Los límites no son restricciones económicas ni prueban infactibilidad. `solve(problem)` conserva el contrato matemático sin estas cotas y se reserva a datos internos de confianza. El verificador independiente conserva su contrato original; una frontera externa deberá limitar también la entrada, el resultado y el costo de deserialización. Véase [GF-AE-002](experiments/allocation/GF-AE-002.md).

Un perfil nuevo exige especificar su complejidad, límites y verificador. La existencia de una formulación matemática no garantiza resolución eficiente. No se establecen objetivos numéricos de rendimiento sin una línea base medida.

## 10. Casos de aceptación propuestos

| ID | Caso | Resultado esperado |
|---|---|---|
| AE-T01 | Instancia vacía | Óptimo 0 |
| AE-T02 | Fuente10, demanda6, elegible | 6; remanente4 |
| AE-T03 | Fuente4, demanda9, elegible | 4; faltante5 |
| AE-T04 | A10→X,Y; B10→X; X10,Y10 | 20; reconsideración residual |
| AE-T05 | A12→X; B8→Y; X5,Y15 | 13 |
| AE-T06 | A6,B4→X10 | 10; cofinanciación |
| AE-T07 | Fuente20, demanda15, sin relaciones | 0 factible y óptimo |
| AE-T08 | Cantidades negativas, fraccionarias, IDs duplicados o aristas huérfanas | Rechazo |
| AE-T09 | A70,B60→X100 | 100; diferentes distribuciones factibles y óptimas |
| AE-T10 | A70→X,Y; B60→X; X100,Y30 | 130 |
| AE-T11 | Alterar total, balance o certificado | Rechazo del verificador |
| AE-T12 | Solución factible inferior al óptimo | Factibilidad válida; optimalidad rechazada |
| AE-T13 | Permutar entradas, aumentar capacidad o añadir arista | Valor óptimo invariante a permutación; no decrece con ampliaciones base |
| AE-T14 | Cantidades superiores a 2^53 | Exactitud sin pérdida de precisión |
| AE-T15 | Restricción adicional no soportada | Rechazo explícito en frontera del perfil generalizado |
| AE-T16 | Proporcionalidad secundaria en A70,B60→X100, unidad 1 | 54 y 46 para la medida de diferencia de utilización; futuro |
| AE-T17 | Regla obligatoria incompatible con cobertura total | No relajarla; futuro |

Estos son requisitos y resultados esperados, no evidencia de pruebas ejecutadas. AE-T15 exige una frontera explícita que valide campos y perfil, y AE-T16–17 corresponden a extensiones no implementadas. Se utilizará un oráculo exhaustivo en instancias pequeñas para contrastar resultados y certificados. Registrar versiones, datos y condiciones de benchmarks.

## 11. Fronteras con gobernanza y liquidación

GM define la semántica de los acuerdos, identifica restricciones obligatorias y objetivos y establece autoridades. La integración traduce esos datos al perfil matemático soportado y vincula una propuesta a la instantánea y versiones de política pertinentes. AE no tiene autoridad sobre los fondos. SP verifica reglas financieras y autorizaciones sobre el estado vigente y ejecuta transiciones válidas. No confía en el resultado del AE ni requiere una prueba de optimalidad por defecto. Una preferencia matemática solo se vuelve exigible en SP si el acuerdo la convierte en condición obligatoria con semántica verificable. El soporte de una restricción en AE no demuestra automáticamente que GM o SP puedan aplicarla.

## 11.1. Extensiones de expresividad: estructura, tiempo y revisión

**Estado de toda esta sección: diseño candidato, no soportado por `max-flow/v1`.** No introduce dependencias de dominio o de infraestructura en el motor. Las extensiones se incorporarán por perfiles con semántica y verificador propios.

### Dependencias y valor funcional

Las demandas pueden tener relaciones distintas de la elegibilidad fuente-demanda: independencia, requisito conjunto (AND), alternativas (OR), precedencia, exclusión, opcionalidad o umbral mínimo. Un grafo de dependencias es una representación posible; las relaciones de grupo pueden necesitar hiper aristas o restricciones explícitas. No se presume que todo ciclo de dependencias sea inválido: una dependencia conjunta mutua puede representar un paquete, mientras un ciclo de precedencia estricta no admite orden temporal.

Ejemplo: hardware 60, software 30, cableado 10, todos indispensables. Si solo pueden cubrirse hardware y cableado, el flujo máximo base es 70. Si el acuerdo exige cobertura íntegra del paquete antes de activarlo, introducimos y ∈ {0,1} y Σ_i x_iH=60y, Σ_i x_iS=30y, Σ_i x_iC=10y. En este caso el paquete no se activa y su asignación es 0. No se prohíbe adquirir hardware por defecto: la restricción depende de la definición del problema. Si existe una sustitución autorizada (p. ej. software libre), debe aparecer con sus requisitos y costos, no ser inferida por el motor.

La financiación íntegra proyectada no equivale a compra, entrega o funcionamiento efectivo. Para paquetes con progreso previo, los importes pendientes y condiciones de activación deben incorporar ese historial; la formulación anterior solo representa un paquete inicialmente no financiado. Un objetivo de valor puede usar Σ_g v_g y_g con valores acordados y variables de activación, en lugar de maximizar únicamente dinero asignado. El orden de objetivos debe ser explícito; no se asigna una utilidad económica arbitraria ni se confunde cobertura monetaria con utilidad funcional.

### Disponibilidad y planificación temporal

Una instancia de planificación distingue flujos disponibles efectivamente de ingresos futuros proyectados. Para períodos discretos t se pueden introducir x_ijt ≥ 0 enteros, con x_ijt=0 fuera de las ventanas aplicables. Sea B_i(t) la capacidad inicial más ingresos admitidos acumulados hasta t, neta de otras salidas no modeladas; en un modelo sin reservas adicionales se exige Σ_(τ≤t,j) x_ijτ ≤ B_i(t). Para cada demanda se limita la asignación acumulada al pendiente válido del escenario. Debe especificarse cuándo se incorpora cada ingreso y el orden de operaciones dentro de un período; no se permite usar capacidad posterior para cubrir un vencimiento anterior.

Ejemplo: capacidad inmediata 70, capacidad adicional de otra fuente 30 en día 90, pago exigido hasta día 30. Cobertura nominal 100, cobertura oportuna máxima 70, si se permite financiación parcial. Si el pago debe ser completo, no hay pago íntegro viable en ese plazo. Si día 30 es solo vencimiento de una cotización, no se infiere que la compra o el pago deban hacerse antes: se requiere una nueva referencia válida o un acuerdo de extensión.

Se distinguen dos clases de problemas: asignación instantánea y planificación dinámica. Una red temporal es candidata para casos con capacidades y ventanas compatibles; dependencias discretas o incertidumbre pueden exigir otra formulación. El motor no asume que un ingreso proyectado será efectivamente recibido.

### Precios, escenarios y replanificación

Una revisión de datos produce una nueva instancia, identificable y vinculada a los parámetros pertinentes. No modifica los resultados históricos ni convierte asignaciones ejecutadas en aristas residuales reversibles. Si una demanda tenía importe 100, ya recibió 60 y pasa a un nuevo importe aprobado de 150, la nueva demanda residual es 90, no 150. Una disminución del límite por debajo de lo ejecutado no se representa con capacidad negativa: requiere un tratamiento de dominio externo.

Las proyecciones pueden comparar escenarios explícitos de precios, disponibilidades y necesidades. No se confunde una solución óptima bajo un escenario con un resultado garantizado en todos ellos. No se asignan probabilidades o valores de riesgo sin datos suministrados. Un plan se reevalúa cuando cambian hechos pertinentes; las decisiones ejecutadas son datos fijos. Los planes no son órdenes de pago ni reservas.

### Costos y verificación de extensiones

Con T períodos, una expansión ingenua puede multiplicar variables por T; con K escenarios puede multiplicarlas nuevamente. Las activaciones discretas pueden introducir búsqueda combinatoria. No se materializarán productos cartesianos innecesarios. Cada perfil documentará tamaño efectivo, complejidad, límites de tiempo/memoria, evidencia de factibilidad y criterio de optimalidad. Un límite alcanzado sin prueba no se reporta como óptimo ni como infactibilidad demostrada.

Casos de aceptación adicionales (futuros; en el perfil base, la solicitud que incluya estas obligaciones debe rechazarse como no soportada):

| ID | Caso | Resultado esperado en perfil compatible |
|---|---|---|
| AE-T18 | Paquete indivisible H60,S30,C10, sin capacidad para S | No activar el paquete; asignación nula para él |
| AE-T19 | Mismas demandas independientes | Cobertura 70, si no existen otros límites |
| AE-T20 | Sustituto autorizado con condiciones y costo explícitos | Evaluar alternativa; no inventar sustitutos |
| AE-T21 | A70 inmediato, B30 día 90, pago antes de día 30 | Cobertura parcial máxima 70; no usar B anticipadamente |
| AE-T22 | Importe revisado 100→150, previo 60 | Pendiente 90; no duplicar desembolsos |
| AE-T23 | Variación futura de precio o aporte incierto | Resultado condicionado al escenario, no promesa de ejecución |
| AE-T24 | Paquete no activable y objetivo funcional prioritario | No gastar solo para maximizar importe si contradice el objetivo acordado |

## 12. Decisiones y cuestiones pendientes

- Aceptar un único perfil inicial de flujo máximo y un recurso homogéneo por instancia.
- Separar el problema abstracto de sus formulaciones y solucionadores.
- Mantener separadas factibilidad, optimalidad, equidad y autorización.
- Posponer la interfaz genérica de restricciones, el selector de solucionadores, objetivos secundarios, dependencias funcionales, planificación temporal y escenarios hasta contar con requisitos y verificadores. No incorporar variables temporales o binarias al perfil de flujo máximo inicial.
- Definir en GM la proporcionalidad contractual, grupos, historial y prioridades; en integración, el formato versionado y el rechazo estricto de capacidades no soportadas.
- El perfil inicial en memoria tiene revisión de trazabilidad, pruebas y presupuestos provisionales documentados en [GF-AE-004](experiments/allocation/GF-AE-004.md). No constituye verificación formal ni certificación de producción. Las extensiones y la integración conservan sus propias obligaciones de aceptación.

## Extensión implementada: FIX-002A (`max-flow/v2`)

El mismo algoritmo admite una red jerárquica de capacidades residuales de una única unidad. El perfil base y sus vectores canónicos no cambian. Véase [GF-FIX-002A](experiments/allocation/GF-FIX-002A.md) para contrato exacto, condiciones de aplicabilidad, demostración de equivalencia, resultados y límites. El nuevo perfil no autentica saldos, acuerdos, vigencias ni reglas; la proyección debe acreditar que las fuentes de un acuerdo son intercambiables respecto de todas las restricciones aplicables. Si no se puede demostrar, no se permite proyectarlas a este perfil. La salida no constituye una orden ni una autorización. `allocation-exchange/v1` sigue limitado a `max-flow/v1`.

**FIX-002E1:** el adaptador `shared-exchange.mjs` implementa `allocation-exchange/v2` con el mismo esquema de cantidades exactas y canonicalización; véase [intercambio AE](allocation-exchange.md) y [evidencia FIX-002E1](experiments/allocation/GF-FIX-002E1.md). Las primitivas compartidas no cambian los vectores v1. `off-chain/coordination/nominal-projection.mjs` proyecta datos normalizados por la aplicación; AE no autentica entradas del ledger ni reserva fondos.
