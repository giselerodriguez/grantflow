# GF-FIX-002D1 — Contadores acumulados del acuerdo

**Estado:** implementación incremental preparatoria, pendiente de compilación y pruebas Aiken. No desplegar ni custodiar capital cooperativo. Base: FIX-002C; la usuaria informó resultados verdes. No se consultó HEAD remoto.

## Contrato

En este incremento el presupuesto es nominal en lovelace. La identidad del acuerdo y su NFT no cambian respecto de FIX-002C; el formato provisional de `AgreementState` pasa a versión 3 y `AgreementTerms` incorpora `AgreementBudget`. No hay migración implícita. El nuevo script tendrá otra identidad al compilar. Las ramas históricas y sus constructores no se modifican.

`AgreementBudget` contiene límite total, consumo total, una entrada por categoría autorizada y una entrada por necesidad autorizada. Cada entrada tiene límite acumulado y consumo; la entrada de necesidad fija además su categoría. El alta exige consumos cero. Las claves se ordenan estrictamente, sin duplicados. Las categorías deben coincidir exactamente con las del acuerdo; cada necesidad de la lista debe pertenecer a una de ellas. Una relación no registrada no admite gasto, aun si su categoría está autorizada. La lista puede estar vacía (ningún débito posible). Los límites son finitos y no negativos; cero es un límite efectivo. El perfil no interpreta aún porcentajes, vigencias ni conversiones monetarias; no se atribuyen estas garantías a la versión nominal.

Cotas provisionales: 16 categorías, 32 relaciones acuerdo-necesidad, 16 cargas por llamada y cantidades entre 0 y 2^256−1. No son cotas de rendimiento demostradas. Los identificadores de necesidad son claves económicas de 32 bytes, no UTxOs ni precios. Esta lista fija de relaciones configuradas no es una lista de recibos históricos; agregar/modificar relaciones o límites exige una transición autorizada futura, sin reiniciar consumos. Los acuerdos con relaciones heterogéneas por compromiso no se proyectan como fuentes intercambiables.

## Predicados

- `valid_budget`: comprueba estructura, cotas, coincidencia de categorías y conservación de consumos: total = suma por categoría; para cada categoría, su consumo = suma de consumos de necesidades de esa categoría. Se admiten consumos históricos superiores a un límite reducido, pero no nuevos débitos en ese ámbito. No existe aún rama de modificación de límites.
- `zero_budget`: comprueba total cero, exclusivamente en conjunción con `valid_budget`.
- `debit_budget`: toma las cargas positivas derivadas de líneas autenticadas (futuro ancla). Aplica las tres capacidades residuales de cada línea al mismo estado sucesor. Rechaza toda la propuesta si falla cualquier cargo, falta una relación, la categoría no coincide o se supera la cardinalidad. No produce un resultado parcial.
- `valid_agreement_debit`: compara el sucesor completo esperado, preservando identidad, reglas, depósito y demás campos; no autentica el input, el output, la firma, el pago, el replay ni la exhaustividad de las líneas. Es una condición necesaria, no suficiente, del futuro gasto.

Dado un estado válido y cargas positivas, verificar secuencialmente cada residual equivale a exigir que la suma de los cargos de cada ámbito no supere su residual inicial (para todo ámbito que recibe cargos). Por positividad, ningún prefijo puede exceder la suma final. Cada carga incrementa el total y exactamente una categoría y una necesidad de esa categoría, preservando las igualdades. El estado sucesor esperado no puede reiniciar contadores ni incrementar límites. La seguridad entre transacciones necesita consumir el UTxO auténtico del acuerdo y verificar su sucesor; la doble utilización del mismo estado sólo se impide mediante el ledger y las futuras ramas de gasto. No se declara implementada esa garantía en D1.

Ejemplo: total 100, equipamiento 60, software 50, necesidades E1 40/E2 40/S 50. Cargas E1 40, E2 10, E2 10, S 40: total 100, equipamiento 60, software 40; E2 20. E1 40 + E2 21 se rechaza, incluso si se presenta en transacciones sucesivas sobre el sucesor correcto. El límite no se copia a cada compromiso.

## Costo y verificación

Sin consultas externas ni reconstrucción de recibos. K categorías, N relaciones explícitas, B cargas: validación estructural y coherencia por categoría O(K·N + K + N); aplicación de cargos O(B·(K+N)); almacenamiento O(K+N) y reconstrucción acotada de listas. No hay locks en los predicados. El futuro gasto serializa por acuerdo, no por proyecto debido a estos contadores; pueden existir otros estados compartidos del SP. No se midieron ExUnits, bytes de datum, latencia ni min ADA. La cota de relaciones es una limitación del perfil, no una restricción del dominio económico general. Se deberá medir el peor caso antes de habilitar la custodia y evaluar un esquema alternativo si no cabe.

43 nuevas declaraciones de pruebas en `project_agreement_test.ak`, 115 en total. Se adaptó el fixture de registro al formato nuevo. Casos de agregación, permutación, fraccionamiento, transacciones sucesivas, límites, claves, categorías, conservación, rechazo de alta con consumos previos, alteración del sucesor y cotas. No se ejecutaron porque Aiken no está instalado en el entorno de preparación; comprobación estructural de delimitadores y nombres únicos no equivale a compilación.

Regresiones AE ejecutadas por archivo con Node 22.16.0: 46+15+29+3+42=135 aprobadas, 0 fallidas. Comprobación aritmética independiente en Python: 19.683 combinaciones de seis límites y tres cargas (valores 0..2), sin discrepancias entre desigualdades agregadas y consumo secuencial; no ejecuta la implementación Aiken y omite cargos nulos en la comparación. No se generó blueprint ni se enviaron transacciones.

## Siguiente incremento

D2 debe autenticar las entradas y vincular todas las líneas de liquidación a los acuerdos y sucesores correctos, preservar el pago, consentimiento y anti-replay. Completar alta, débito y recuperación de compromisos vinculados antes de habilitar su emisión. D1 no introduce nuevos handlers ni habilita emisión de `LinkedCommitmentState`. FIX-003 incorporará la contabilidad dual y las revisiones autorizadas; FIX-002E comprobará proyección e intercambio. No desplegar D1.
