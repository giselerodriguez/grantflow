# GF-FIX-003D — Límites adaptativos y fórmulas institucionales

**Estado:** modelo puro experimental, JS ejecutado, Aiken pendiente de aceptación local. No habilita liquidación dual ni modifica ABI, mint, spend, withdraw, blueprint, configuración o evidencias previas. Basado en FIX-003B/C. La operadora informó que todas las pruebas y el gate de C pasaron; no se recibió en este turno su salida cruda.

## Contrato

`DualAgreement` conserva identidad de proyecto, acuerdo y financiador; versión de términos positiva uint64, hash de evidencia de 32 bytes y ventana POSIX UTC ms finita semiabierta; presupuesto en cuantos uint256. El módulo Aiken reutiliza **sólo** `AgreementBudget`, `AgreementCharge` y sus predicados estructurales/acumulativos nominales, porque sus operaciones son invariantes frente a la unidad; no usa `AgreementState` nominal ni sus handlers. JS implementa el contrato equivalente usando mapas. No se deben pasar cantidades nominales a los campos presupuestarios del perfil dual.

- Alta: versión 1, todos los consumos cero, ámbitos canónicos y acotados (16 categorías, 32 necesidades). Categorías disjuntas; cada necesidad pertenece a una categoría. Identidades y unicidad de NFT corresponden al futuro handler.
- Revisión: versión esperada exacta, sucesor v+1 sin overflow, preservación de identidad, topología, categoría y cada contador histórico, incluidos los de importe cero. Pueden cambiar los máximos, la evidencia y la ventana propuesta. No se cambian facultades ni se prueba consentimiento. No se admiten altas/bajas/reclasificaciones de ámbitos mediante esta operación; una extensión futura deberá conservar identidades y contadores, exigir autorización y demostrar compatibilidad con AE. No se fuerza suma de límites hijos igual al límite padre: son restricciones simultáneas, no repartos de dinero.
- Débito: 1..16 líneas de **un acuerdo**, misma tasa k previamente derivada/autenticada; cada lovelace positivo uint64. Cargos b=k*l derivados por línea y agregados por los tres ámbitos. Debe mantenerse versión, identidad, máximos, evidencia y ventana. No se recalculan importes antiguos cuando cambia k. Un fallo de cualquier línea rechaza todo el resultado puro; no se altera la entrada JS. El caller debe verificar la totalidad y autenticidad de las líneas de la orden, su unicidad según el contrato de settlement, saldo nominal, pago, replay, need global, consentimiento, cotización, vigencia y sucesor único. No se prueba atomicidad de ledger con una función pura.

Para cada ámbito x: `residual_x=max(0,limit_x-spent_x)`. Débito positivo delta exige delta<=residual_x; el sucesor suma exactamente delta. `spent_total=sum(spent_category)` y para cada categoría `spent_category=sum(spent_need)`. Reducir un máximo por debajo de lo consumido no invalida el historial ni obliga a devolver capital; sólo impide nuevos cargos de ese ámbito hasta recuperar residual. Otros ámbitos con capacidad pueden seguir utilizándose si también queda límite total. Aumentar un límite no aporta fondos.

## Fórmulas: obligación y autorización no se sustituyen

`evaluateAuthorization` / `evaluate_authorization` aplica piso. `evaluateObligation` / `evaluate_obligation` requiere política explícita Floor o Ceil (redondeo contractual). Las fórmulas puras son fijo, porcentaje de base explícita y porcentaje con tope. Perfil inicial: 0<=p<=q<=2^64-1, q>0 y mcd(p,q)=1 (0/1 y 1/1 canónicos), base, fijo y tope uint256 no negativos. No se aproxima una razón no canónica. El cap se aplica al resultado redondeado. No se exige base positiva, pero sí una base válida aun para la fórmula fija. Esta restricción de 0..100% y las dos modalidades de redondeo son decisiones del perfil experimental, no límites económicos universales.

Con B=aq+r, 0<=r<q:

`floor(B*p/q)=a*p+floor(r*p/q)`.

Para techo se añade uno exactamente cuando `(r*p) mod q != 0`. Dado p<=q, `a*p<=B`, `r*p<2^128`, y el resultado redondeado no supera B. Se evita materializar un producto de 320 bits. El porcentaje se aplica una sola vez a la base agregada; no por transferencia. Ejemplo: base 101 y 2/5 producen máximo 40, obligación con techo 41, o tope de 30 en ambas. Una obligación por 41 puede coexistir con autorización fija de 20 y capital efectivo de 10. AE sólo conoce recursos efectivos y capacidades autorizadas, nunca el monto prometido como oferta.

Los evaluadores **no vinculan** fórmulas a un datum ni prueban la base económica, su identidad/versionado, ámbito, autoridad, exigibilidad o vencimiento. El contrato de GM y los handlers futuros deben autenticar estos elementos y los máximos resueltos. No hay evaluación automática de incumplimiento ni mecanismo jurídico. No se presume que la obligación se mida por el gasto reconocido: aportes y desembolsos son fenómenos distintos.

## Relación con FIX-003C

El presupuesto de cada acuerdo no sustituye el residual de valoración y autorización global de la necesidad. Dos cargos individualmente válidos de acuerdos diferentes (6 y 6) no pueden acreditar 12 sobre una necesidad de 10. La prueba cruzada JS verifica este rechazo; no es una integración completa de órdenes. FULL_REQUIRED se verifica sobre la suma de todas las líneas a la necesidad, no sobre cada cargo por separado. FIX-003E incorporará semántica de vigencias; FIX-003F autenticará y compondrá estos predicados. No se habilita gasto dual en esta entrega.

## Evidencia y costos

- Node 22.16.0, seis archivos por separado: 77/77 dual-agreement, 69/69 dual-valuation, 97/97 dual-arithmetic, 15/15 dual-accounting-model, 42/42 allocation-shared, 60/60 allocation-projection; 360/360 total.
- 9.728 instancias de fórmula comparadas con producto directo y 15.625 instancias de débito con desigualdades originales (25.353 total); son casos internos de dos pruebas, no pruebas adicionales de runner. Vectores de fórmula Aiken esperados calculados por Python independiente.
- 61 pruebas Aiken preparadas; no ejecutadas aquí. No se dispone de Aiken, Mesh ni just en este entorno. No se afirma igualdad de ejecución de ambos lenguajes hasta aceptar esas pruebas. Control estructural no sustituye compilación.
- Fan-out cero. SQL no aplica. JS O(C+N+B) en operaciones de mapas (coste esperado), más aritmética acotada. Aiken reutiliza `valid_budget`: O(C*N) y cargos O(B*(C+N)), con validación estructural repetida (una antes de conversión y otra en `debit_budget`). No se optimiza a ciegas: medir con FIX-006/007. Ningún recorrido del historial. Euclides O(log q) pasos; aritmética acotada. No hay locks off-chain; futuro consumo del acuerdo serializará sólo operaciones que comparten su presupuesto. Latencia p95/p99, ExUnits y publicación siguen pendientes de integración/medición.

## Aceptación local

```bash
cd ~/proyectos/grantflow/off-chain
node --test --test-reporter=spec experiments/tests/dual-agreement.test.mjs
cd ../on-chain
aiken check --deny -m 'grantflow/tests/dual_agreement_test.{}'
cd ..
just check-modular-publication
```

Esperados: 77 JS y 61 Aiken. El gate debe mantener el presupuesto de los validadores activos; revisar cualquier cambio de hash/tamaño inesperado. Se conserva el aviso del Core >=90%. No firmar, no enviar, no desplegar. Los hallazgos de FIX-002F5 permanecen abiertos según su roadmap.
