# GF-FIX-003B — Primitivas de contabilidad dual exacta

Fecha: 2026-12-12. Estado: implementación aritmética preparatoria, sin ABI ni transiciones nuevas. Base: FIX-003A. La operadora confirmó F5 y 003A aprobados localmente; la ejecución F5 presentada en conversación conserva el blueprint 3492bbdb75ccef9deb04b3251c1a9aab18f7e40576178ab08189c691428727f1, epoch 331, mismos hashes de transacción, comisiones y ExUnits. El margen estimado de publicación Core permanece en 1625 B (90,08% ocupado). No desplegar ni migrar.

## 1. Dominio y cotas del perfil

Sea U=2^64-1 y M=2^256-1. Las cotas son una decisión de perfil aritmético, no equivalen a restricciones del ledger ni acreditan que todos los extremos sean ejecutables. Se preservan los significados de FIX-003A.

| Magnitud | Dominio |
|---|---|
| Q, cuantos por unidad monetaria menor | 1..U |
| p, q de la razón en unidades menores/lovelace | 1..U, gcd(p,q)=1 y Q mod q=0 |
| k, cuantos/lovelace | p*(Q/q), 1..U² |
| l, cantidad de una línea en lovelace | 1..U; cero sólo para cálculo puro |
| b, reconocimiento de una línea | k*l <= U³ < 2^192 |
| V, P, L, H, deltas agregados y residuales presupuestarios | 0..M |
| Capacidad proyectada de un ámbito compartido | 0..M, no truncada a U |

Q es inmutable por proyecto, pero esta biblioteca no autentica ni verifica esa inmutabilidad. Las cotas se verifican antes de gcd, división y multiplicación. La prueba del producto se sigue de p,Q<=U y q>=1, por lo que k<=U²; l<=U implica b<=U³. Las magnitudes temporales de un presupuesto se comprueban antes de sumar: delta<=M-before. Esta regla es necesaria aunque el entero de JS o Aiken tenga precisión arbitraria. No se acumula en tipos de máquina ni se interpreta un desborde como saturación.

Una capacidad agregada puede superar U; limitarla a U cambiaría el problema de flujo. La cota nominal por compromiso, el número de líneas y los límites de UTxO/transacción se verifican en las futuras transiciones y constructores. Si algún valor externo no cabe en el perfil, se rechaza explícitamente, no se redondea ni aproxima. Q no puede representar todos los denominadores posibles. La adopción de estos límites no garantiza que el mercado produzca cotizaciones admisibles; su utilidad y costo requieren medición. No hay conversión automática de moneda ni oráculos.

## 2. Contrato de biblioteca

JS: `off-chain/coordination/dual-arithmetic.mjs` (BigInt estricto). Aiken: `on-chain/lib/grantflow/dual_arithmetic.ak` (Int). Mismas funciones con convenciones camelCase/snake_case. `null` y `None` representan rechazo aritmético, nunca cero, éxito parcial ni una autorización. Los argumentos inválidos en JS se rechazan sin coerción de Number/string. La futura decodificación canónica de cantidades es responsabilidad de la frontera de integración; no se añade un ABI en B.

| JS / Aiken | Resultado válido |
|---|---|
| deriveRate / derive_rate | k, razón reducida y representable |
| recognize | k*l; acepta cero para cálculo, no para línea |
| budgetCapacity / budget_capacity | floor(B/k) |
| budgetRemainder / budget_remainder | B mod k |
| residualBudget / residual_budget | max(0,L-H) sin modificar H |
| addQuanta / add_quanta | acumulación acotada, permite cero |
| debitBudget / debit_budget | H+delta, exige delta positivo y <= residual |
| fullRequiredLovelace / full_required_lovelace | d/k si d<=autorizado y d mod k=0; 0 si d=0 |

Las funciones que reciben k verifican sólo su dominio numérico: el caller futuro debe derivarlo desde la razón/Q de una autorización auténtica y no confiar en k suministrado por el cliente. `addQuanta` no comprueba límites de autorización; `debitBudget` opera sobre un único ámbito y no comprueba el resto de los acuerdos ni estados. `fullRequiredLovelace` no prueba factibilidad, autorización de todos los ámbitos, vigencias ni atomicidad. Debe verificarse contra todos los ámbitos, no contra un límite sustituido por la menor demanda. No se cambian AE, GM ni SP nominal ni se crea otro núcleo. No se introducen importaciones entre componentes; el contrato matemático documentado y los vectores son el punto de correspondencia, no el código fuente del otro componente.

## 3. Exactitud e historia

Ejemplo Q=10, p=3, q=5: k=6, 5 lovelace reconocen 30 cuantos (=3 unidades menores). La partición no cambia el reconocimiento. Para un límite compartido B=100 y k=7, el máximo transferible agregado es 14 lovelace; quedan 2 cuantos. Si B es demanda íntegra, ese pago no la satisface: `fullRequiredLovelace(7,100,100)` rechaza. Con d=98 pero autorizado=70 también rechaza. No confundir residual no representable con comisión o pérdida de derechos.

Pagos históricos de 100 lovelace a tasas 7, 9, 5 suman 2100 cuantos, no 1500. Si luego L=2000, residual cero y cualquier débito positivo rechaza sin borrar H. Si una autorización posterior L=2200 es válida, residual=100. Estas funciones no autorizan la revisión. La valoración y la identidad de la necesidad se incorporarán en C, los límites acumulados en D y las vigencias en E.

## 4. Evidencia

91 vectores fijos de frontera, generados con Python entero/Fraction y transcritos en ambos lenguajes; los resultados esperados están escritos como literales, no calculados con la función bajo prueba. Incluyen ceros y negativos, razón reducible, denominador no divisor, cotas ±1, máximo producto, tasa con Fibonacci consecutivos (12200160415121876738/7540113804746346429), máximos de 256 bits, autorización insuficiente y desborde de acumulación. Se prueban 6 casos adicionales JS: rechazo de tipos, enumeración de 32768 razones con búsqueda independiente de divisores, 4128 pares capacidad/tasa con búsqueda del máximo por desigualdad, fragmentación extrema, reconocimiento histórico y límite compartido. No sumar estos casos internos al contador de tests del runner.

Ejecutado con Node 22.16.0, por archivo:

| Archivo | Resultado |
|---|---:|
| dual-arithmetic.test.mjs | 97/97 |
| dual-accounting-model.test.mjs | 15/15 |
| allocation-shared.test.mjs | 42/42 |
| allocation-projection.test.mjs | 60/60 |
| Total de esta ejecución | 214/214 |

Aiken: 91 casos preparados, no ejecutados en el entorno de preparación. La correspondencia de los vectores se verificó textualmente; no equivale a equivalencia de ejecución. La documentación de Aiken describe Int arbitrario y operadores / y %: https://aiken-lang.org/language-tour/primitive-types. No se agregó dependencia. Sin importaciones desde los validadores: ninguna ruta financiera nueva, ninguna modificación de parámetros ni ABI. El tamaño de scripts activos debería conservarse; confirmar al compilar, no se ha medido aquí. No se modifica blueprint generado.

## 5. Aceptación y límites

Ejecutar JS `node --test --test-reporter=spec experiments/tests/dual-arithmetic.test.mjs` desde off-chain; Aiken `aiken check --deny -m 'grantflow/tests/dual_arithmetic_test.{}'` desde on-chain. Luego `just check-modular-publication` desde raíz como gate preventivo (sólo lecturas Preprod, construcción sintética; sin envío). Comparar hashes de los scripts aplicados con los anteriores; el hash del archivo blueprint puede variar por metadatos. Si hay cambio inesperado de los scripts o excedente de publicación, detener. El test Fibonacci caracteriza el peor caso candidato del algoritmo euclidiano para operandos de hasta 64 bits; su presupuesto real no se ha verificado. No se estima p95/p99 a partir de tiempos unitarios.

Fan-out y SQL: cero I/O, no aplica SQL. Gcd O(log min(p,q)) pasos aritméticos; operaciones restantes en número constante de operaciones sobre enteros acotados, no costo constante en bits para enteros arbitrarios. Sin locks, sin estado compartido, sin recorrido de recibos. La futura liquidación debe derivar k una vez por contexto auténtico y utilizarlo para todas las líneas; no ejecutar gcd por participante. El gate sigue siendo obligatorio después de incorporar estas primitivas en rutas reales. Persisten todos los hallazgos abiertos de F5. No desplegar.
