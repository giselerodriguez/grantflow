# GF-FIX-002A — Capacidades compartidas y elegibilidad matemática

**Estado:** implementación matemática en memoria; primera parte de FIX-002, no cierre de la unidad vertical. **Base:** GF-ECON-001 y AE-004. No se modifica SP ni se habilitan órdenes nuevas en Cardano.

## Contrato

Las operaciones existentes `solve`, `solveBounded`, `verifyFeasibility` y `verifyOptimality` aceptan `max-flow/v2` además de `max-flow/v1`. Se reutiliza Edmonds-Karp; no hay un segundo algoritmo ni un lenguaje genérico de reglas. Entrada v2 cerrada, cantidades `bigint` no negativas, una única unidad previamente proyectada:

```js
{
  profile: 'max-flow/v2',
  agreements: [{ id: 'A', capacity: 100n,
    categories: [{ id: 'E', capacity: 60n }, { id: 'S', capacity: 50n }] }],
  sources: [{ id: 'a1', agreementId: 'A', capacity: 50n },
            { id: 'a2', agreementId: 'A', capacity: 50n }],
  demands: [{ id: 'e1', categoryId: 'E', amount: 40n },
            { id: 'e2', categoryId: 'E', amount: 40n },
            { id: 's1', categoryId: 'S', amount: 50n }],
  eligibility: [{ agreementId: 'A', demandId: 'e1', capacity: 40n },
                { agreementId: 'A', demandId: 'e2', capacity: 40n },
                { agreementId: 'A', demandId: 's1', capacity: 50n }]
}
```

`agreements.capacity` es el máximo residual compartido del acuerdo; `categories.capacity`, el máximo residual compartido de una categoría dentro del acuerdo; `eligibility.capacity`, el máximo residual compartido de la relación acuerdo-necesidad. Un par ausente prohíbe asignación positiva. Una categoría permitida por sí sola no crea una relación. El máximo de una fuente es el capital disponible de un compromiso, no una promesa. Todos los máximos deben expresarse explícitamente (si no existe otro máximo, la proyección puede usar una cota redundante demostrablemente suficiente). Cada demanda tiene una única categoría. Los ámbitos son separados aun si sus identificadores textuales coinciden. Las fuentes tienen exactamente un acuerdo; todas las fuentes proyectadas en ese acuerdo deben compartir elegibilidad y condiciones pertinentes. No se admite un campo de restricciones particulares por fuente, reglas cruzadas, objetivos distributivos obligatorios u otros campos no soportados. **La ausencia de esos campos no demuestra homogeneidad real:** GM y la aplicación deben comprobarla antes de proyectar; no se permite perder restricciones. Los saldos y límites de entrada son residuales, no totales contractuales sin descontar consumos históricos.

Salida: mismos campos de asignación y balances de v1, con líneas por compromiso concreto. Para `Optimal` el certificado tiene `{agreementIds, categories: [{agreementId, categoryId}], demandIds}`. Un resultado factible manual puede no llevar certificado. Ninguna etiqueta acredita autorización o ejecutabilidad. El intercambio histórico `allocation-exchange/v1` rechaza el nuevo perfil; su ampliación se hará explícitamente, sin cambiar los hashes v1.

## Equivalencia y verificación

Sea x(i,j) la asignación de compromiso i a demanda j; a(i) es su acuerdo, c(j) su categoría, s(i) su saldo, d(j) demanda residual, A(a) máximo de acuerdo, K(a,c) máximo de categoría y U(a,j) máximo de relación. Las restricciones son positividad, unicidad de líneas y los cinco máximos agregados: por compromiso, necesidad, acuerdo, acuerdo-categoría y acuerdo-necesidad. Para una relación ausente x=0.

Red: fuente artificial → acuerdo con capacidad min(A(a), suma s(i)) → categoría de ese acuerdo con capacidad K(a,c) → necesidad con capacidad U(a,j) → sumidero con capacidad d(j). Los vértices de categoría están separados por acuerdo; no hay rutas que cambien el acuerdo en la red directa. Las aristas residuales inversas son operaciones de cálculo, no pagos.

**Asignación a flujo:** sumar x(i,j) por acuerdo y necesidad y después por categoría. Los cinco máximos garantizan las capacidades de cada nivel y la conservación de flujo. El valor se conserva.

**Flujo a asignación:** por acuerdo, distribuir el flujo de cada arista categoría-necesidad entre sus compromisos con saldo. Como todas las fuentes del acuerdo admiten las mismas relaciones y no hay otros límites particulares, la suma de sus saldos basta. El cursor agota compromisos sucesivamente; nunca se supera el saldo de ninguno. Se conservan exactamente los flujos agregados por relación, categoría, acuerdo y demanda. La integralidad de las capacidades y del algoritmo garantiza cantidades enteras. El argumento no se aplica a compromisos heterogéneos ni a restricciones arbitrariamente superpuestas. Por ejemplo, dos compromisos de 50, uno exclusivamente para E y otro exclusivamente para S, no se pueden agregar como 100 indistinguibles que financian cualquier categoría.

El verificador comprueba los cinco máximos directamente sobre líneas concretas, balances, unicidad y total, sin construir la red residual. Para certificar optimalidad calcula la capacidad del corte declarado sumando las aristas directas que cruzan del lado fuente al lado sumidero. Si coincide con el flujo factible, acredita el óptimo del perfil. No vuelve a ejecutar Edmonds-Karp. No certifica que los datos originales fueran auténticos.

## Evidencia ejecutada

Node 22.16.0. Pruebas focalizadas: 42/42. Oráculo independiente que enumera asignaciones sobre compromisos concretos: 6.561 instancias exhaustivas con dos compromisos, dos necesidades y ocho cantidades en 0..2; 512 instancias generadas con semilla fija de dos acuerdos, dos categorías y tres compromisos. En las 7.073 instancias coinciden el valor óptimo, el modo acotado y los verificadores. Se ensayan excesos acumulados que respetan cotas individuales, restricciones desconocidas, categorías no autorizadas, certificados falsos, cantidades grandes y agotamiento del presupuesto. Regresiones v1 ejecutadas por archivo: 46+15+29+3=93, todas aprobadas; se preserva el vector canónico histórico. Total 135 pruebas de AE. No es una prueba formal de la implementación para entradas arbitrarias.

Caso A70/B60: 130/130 con dos compromisos de A y uno de B. Caso del contrato anterior: 100/130, equipamiento 60 como máximo y software 40 en el resultado observado. Con máximo global 55, se asignan 55; no se multiplica por dos compromisos. Con límite por relación 5 y otras relaciones a cero, se asignan 5. No se prueba persistencia histórica del consumo: es responsabilidad de los estados autenticados de SP.

## Costos y límites

V=2+A+K+N, E=A+K+R+N para A acuerdos, K pares acuerdo-categoría, R relaciones y N demandas. Construcción O(V+E+C), C compromisos. Edmonds-Karp O(V·E²), memoria O(V+E+C). La desagregación usa cursor monotónico por acuerdo; O(C+R+L) para L líneas emitidas, L≤C+R (cada iteración agota una relación o un compromiso). Verificación esperada O(C+V+E+L) mediante mapas y conjuntos, sin consultar historial ni construir matrices densas. Fan-out externo cero; SQL no aplica; sin locks internos. Se mantiene ejecución sincrónica. El modo acotado limita acuerdos, fuentes y demandas a 512 cada uno, total de categorías por acuerdo sumadas y relaciones a 8.192 cada uno, identidades a 128 unidades UTF-16, cantidades individuales a 256 bits y trabajo residual a 2.000.000. Cotas provisionales reutilizadas, no SLA. Se verifica agotamiento en 512 acuerdos/8.192 relaciones. Latencia p95/p99 bajo carga y costos on-chain pendientes. No se agrega dependencia externa.

## Integración pendiente y biblioteca

Se incorpora la prueba focalizada a `just test-allocation`; CI descubre los archivos automáticamente. No se dispone de `just` ni Aiken en el entorno de preparación. El verificador y codec v1 continúan separados de la custodia. No se firmó, transmitió ni modificó un blueprint.

La inspección de `on-chain/aiken.toml`, `aiken.lock`, `off-chain/package.json` y `on-chain/lib/protocol_settings.ak` confirma que el repositorio fija contracts-library-aiken v0.1.0 y MeshJS de ContractsLibrary 0.2.0. El helper local usa `get_settings_datum` con política y nombre de token parametrizados. La documentación pública de la biblioteca (https://github.com/input-output-hk/contracts-library) anuncia predicados componibles; la versión actual de su documentación no acredita la API exacta de la versión Aiken fijada y no se pudo abrir su tag en esta revisión. No se actualizan versiones ni se integra una pausa todavía. Cualquier uso debe autenticar el estado correcto, no permitir veto de recuperación y medirse antes de cambiar ABI.

FIX-002 sigue abierto: falta autenticar identidad y unicidad del acuerdo, categorías y acumulados en SP; demostrar que crear/retirar compromisos no reinicia límites; construir/adaptar órdenes; verificar consumo de varias líneas y operaciones sucesivas, concurrencia y costo; ampliar intercambio y proyección sin introducir acoplamiento. ECON-I03/I04/I09 tienen evidencia matemática parcial, no aprobación integral financiera. La contabilidad dual, vigencias y recuperación son unidades posteriores.
