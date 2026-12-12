# GF-FIX-003A — Formalización de la contabilidad dual exacta

Fecha: 2026-12-12. Estado: contrato matemático de referencia y comprobaciones experimentales; sin nuevo ABI, proyector productivo ni transición SP. Depende conceptualmente de ECON-001 y de FIX-002 nominal; F5 documenta el cierre experimental y requiere confirmación local del nuevo gate. No desplegar ni migrar estados.

## 1. Magnitudes y dominios

Un proyecto fija moneda presupuestaria, unidad monetaria menor de esa moneda, activo liquidable ADA y entero positivo inmutable Q (cuantos por unidad menor). Un cuanto vale 1/Q de esa unidad. Todas las magnitudes de custodia y transferencia se expresan en lovelace enteros; las magnitudes presupuestarias, en cuantos enteros. Nunca se suman las dos unidades. La cotización p/q expresa unidades menores por lovelace, no ADA ni unidades monetarias mayores. La razón es positiva, reducida (gcd(p,q)=1) y q divide Q. Una razón no canónica o no representable se rechaza en la frontera del perfil; la normalización de entradas externas, si se ofrece, debe ser explícita antes del consentimiento. Se deriva k=p*(Q/q)>0, en cuantos/lovelace. No se confía en un k aportado independientemente: se comprueba o deriva. No hay oráculo ni verificación automática de precio de mercado.

| Magnitud | Unidad | Invariante |
|---|---|---|
| C,D,R,S de cada compromiso | lovelace | C=D+R+S; no negativos |
| T, depósito técnico | lovelace | valor custodiado S+T; T excluido de AE |
| V, P de necesidad | cuantos | V vigente; P reconocimiento histórico no negativo |
| L, H de cada ámbito de autorización | cuantos | L vigente; H consumo histórico no negativo |
| l de línea financiera | lovelace | l>0, debitado de S |
| b de línea financiera | cuantos | b=k*l, íntegro y exacto |

No se especifica igualdad entre desembolso acumulado en lovelace y consumo acumulado en cuantos. En particular, no se conserva la comparación nominal `sum(disbursed)<=agreement.spent` al trasladarla al perfil dual: son unidades distintas. La relación histórica entre ambos se acredita por las transiciones autorizadas y sus recibos. Si se necesita un total nominal por acuerdo, es otro acumulador explícito en lovelace, no una reconversión de H. Los recibos vinculan moneda/unidad/Q, cotización versionada, cantidades de ambas unidades, identidad de orden y ámbito. Los acumuladores en estado vivo se actualizan sin escanear recibos históricos.

## 2. Conservación, aditividad y cambios

Un pago l tiene delta nominal D'=D+l, S'=S-l; C,R,T se conservan. El reconocimiento se incrementa en b=k*l: P'=P+b y H'=H+b para cada ámbito aplicable. Si varias líneas afectan un ámbito, el delta es la suma de sus b. La ecuación nominal se conserva por sustitución. Para el mismo k, k*(l1+l2)=k*l1+k*l2; dividir un pago en líneas no altera su reconocimiento ni permite ahorrar presupuesto mediante redondeo. Esta propiedad no autoriza particionar una orden atómica. Un cambio autorizado de k no modifica P ni H: P=sum(k_r*l_r), con k_r vigente en cada pago histórico. La devolución de principal no revierte pagos ya realizados ni restaura límites. Los depósitos, suplementos y fees no se reconocen como cumplimiento financiero por defecto.

Tras revaloración V o revisión L: demanda d=max(0,V-P), exceso e=max(0,P-V), capacidad presupuestaria B=max(0,L-H). H y P no se recalculan. Una reducción debajo de consumo no crea devolución, saldo negativo ni autorización positiva. Un aumento habilita sólo el nuevo residual; su autorización/versionado se implementarán en C/D. La coherencia H_acuerdo=sum H_categoria y H_categoria=sum H_relacion se mantiene en cuantos; no se relabelan consumos históricos para liberar capacidad. El modelo conserva las identidades y categorías del perfil nominal hasta definir explícitamente cambios de reglas.

## 3. Teorema de proyección entera para una cotización común

Instancia con x_ij en lovelace enteros no negativos. Los compromisos elegibles de un acuerdo comparten las mismas relaciones en la instancia; cada necesidad tiene una categoría disjunta. Los saldos S_i ya están en lovelace. Los máximos presupuestarios residuales B_a, B_ak, B_aj se calculan por ámbito; d_j es demanda residual. Si existe otro límite vigente de gasto de la necesidad, su residual también limita el gasto: usar min(d_j, residual autorizado de necesidad) para la capacidad de pago, conservando d_j como objetivo económico distinto.

Para cada ámbito con máximo residual B y suma entera y de lovelace que lo consume, dado k entero positivo:

`k*y <= B` si y sólo si `y <= floor(B/k)`.

Demostración: división euclídea B=k*m+r, 0<=r<k. Si y<=m, k*y<=k*m<=B. Si y>=m+1, k*y>=k*m+k>B. Aplica independientemente a todos los ámbitos, sin transformar un mismo máximo compartido en capacidades por participante. El conjunto factible en lovelace coincide exactamente con el conjunto que cumple todas esas desigualdades duales y los saldos nominales. La correspondencia inversa no requiere redondear: cada flujo entero induce reconocimientos b=k*x. Maximizar sum(x) equivale a maximizar k*sum(x), pues k>0 es común. Por lo tanto `max-flow/v2` y su certificado de corte son reutilizables sin cambiar Edmonds-Karp. El verificador económico debe reconstruir las capacidades desde el snapshot autenticado y comprobar las cantidades y las restricciones originales; el certificado AE sólo acredita la instancia proyectada.

| Campo de AE v2 | Proyección |
|---|---|
| sources.capacity | saldo nominal S_i de compromiso elegible y vigente |
| agreements.capacity | floor(B_a/k) |
| agreements.categories.capacity | floor(B_ak/k) |
| eligibility.capacity | floor(B_aj/k) |
| demands.amount | floor(min(d_j, residual autorizado adicional si existe)/k) |

La agregación de compromisos exige homogeneidad de elegibilidad y autorización pertinente; excluir vencidos antes de agregar. No se suman tasas distintas ni se convierten saldos a cantidades fraccionarias. Una instancia con tasas incompatibles o restricciones cruzadas sin transformación demostrada debe rechazarse. El residual B mod k es no representable bajo la tasa actual, no un costo ni un pago; persiste hasta una revisión o cotización posterior autorizada. Las cotas estructurales de AE y del adaptador no garantizan ejecución en ledger.

## 4. Cobertura íntegra estricta y selección

Para necesidad con residual económico d>0, `FULL_REQUIRED` exige d mod k=0, autorización residual >=d y cobertura exactamente d en la transición que satisface la necesidad. Si d=0, ya no se requiere pago; si P>V se reporta exceso, no nueva cobertura. Si el residual es 100 y k=7, 14 lovelace reconocen 98; 15 reconocen 105, prohibido si el máximo es 100. El flujo puede saturar su demanda proyectada de 14 sin que la compra íntegra sea factible. Si una necesidad tiene d=98 pero tope de autorización 70, la saturación de 10 tampoco satisface la compra. No se sustituye d por el mínimo autorizado en el criterio de satisfacción.

La aplicación elige explícitamente un subconjunto de necesidades íntegras. Rechaza o informa las no representables/autorizables, sin reclasificarlas como parciales. Para la selección representable y autorizable, proyecta únicamente esas demandas (las demás quedan excluidas o en cero). Existe una cobertura íntegra de la selección si y sólo si el flujo máximo alcanza la suma de sus demandas proyectadas: cada arco al sumidero tiene ese máximo y todos los residuos son no negativos. Es un certificado de factibilidad de la selección, no una optimización global de qué necesidades elegir. Un resultado `Unknown` no demuestra factibilidad ni imposibilidad.

Si se añaden necesidades parciales, la cobertura seleccionada debe quedar protegida: una estrategia conservadora permitida es fijar las líneas de la primera solución y resolver una instancia residual de las parciales con todos los saldos y límites descontados. Esto preserva factibilidad pero puede sacrificar cobertura parcial global por la elección inicial de fuentes. No etiquetar el conjunto como óptimo condicionado sin una prueba adicional (por ejemplo, transformación con cotas inferiores o flujo residual que preserve demandas íntegras, fuera de esta entrega). Revalidar agregados y totalidad de cada necesidad íntegra en SP; la factibilidad matemática no prueba que la orden quepa en una transacción.

## 5. Fronteras de implementación y aceptación

FIX-003B: primitivas enteras, validación canónica de razón/Q, cotas explícitas de operandos/productos/acumuladores y vectores cruzados JS/Aiken. Cotas candidatas no adoptadas: respetar 256 bits por cantidad individual de AE y el subconjunto uint64 de transferencia del adaptador actual; no se deduce que cualquier combinación de Q, p, q, k y l sea válida. Los productos se comprueban antes de actualizar acumuladores; límites concretos y su presupuesto Aiken requieren medición. Nada de coma flotante en cantidades, ni conversiones silenciosas. El proyector adaptativo deberá tener perfil propio y un hash de contexto que vincule moneda, Q, versión/hash de tasa, condiciones vigentes, estados y política; no reutilizar `nominal-snapshot/v1` para datos duales. AE no interpreta moneda ni autorización; SP deriva y comprueba importes duales desde la autorización auténtica, y GM definirá autoridades y reglas. FIX-003C/D: versiones de valoración y límites, conservación histórica; FIX-003E: intersección de vigencias; FIX-003F: integración, pruebas de obsolescencia, cobertura íntegra y presupuesto de publicación. FIX-004/005 siguen abiertos. No introducir un UTxO global de consumo obligatorio para cotización ni un nuevo núcleo.

## 6. Evidencia de referencia

`off-chain/experiments/tests/dual-accounting-model.test.mjs` es un conjunto de pruebas matemáticas, no un módulo productivo. Contrasta desigualdades directamente en cuantos con soluciones AE v2 en lovelace mediante enumeración independiente de instancias pequeñas; prueba división euclídea, reconocimiento histórico, fragmentación, excesos, autorización y selección íntegra. No certifica autenticación, contrato Aiken ni límites reales. Los resultados se reportan por separado de la regresión nominal. Las decisiones de cotas y ABI quedan abiertas hasta B; ningún validador fue modificado.
