# GF-FIX-002E1 — Intercambio v2 y proyección nominal

**Fecha:** 2026-12-12. **Estado:** código y pruebas JS ejecutadas en entorno de preparación (Node 22.16.0); no integración real sobre ledger. Base reconstruida: entregas acumuladas hasta GF-FIX-002D3, no HEAD remoto verificado.

## Contrato y frontera

`allocation-engine/shared-exchange.mjs` implementa el intercambio canónico v2; `exchange-codec.mjs` concentra las primitivas comunes, conservando el esquema v1 y sus vectores. [Contrato de intercambio](../../allocation-exchange.md). La aplicación importa AE, nunca el código Aiken ni dependencias de Mesh. No cambia el blueprint ni el ABI.

`coordination/nominal-projection.mjs` recibe un **snapshot normalizado de confianza del llamador**. Este formato no es un datum, una prueba de autenticación ni una lectura del indexador. El adaptador de Cardano debe verificar política, NFT, identidad derivada, valor, datum, dirección, procedencia, referencias no gastadas y coherencia del punto observado antes de suministrar datos. No se presupone que un JSON con referencias hexadecimales sea auténtico. No se permite eliminar reglas no soportadas durante la normalización. La completitud de la selección y el punto de ledger son responsabilidad del lector; no se certifica viabilidad del proyecto entero a partir de un subconjunto.

| Registro | Campos exactos del contrato JS |
|---|---|
| Snapshot | `profile: 'nominal-snapshot/v1'`, `projectPolicy`, `rootRef`, `phase: 'Open'`, `agreements`, `commitments`, `needs` |
| Campos comunes de estado | `id`, `ref`, `projectPolicy`, `technicalDeposit` |
| Acuerdo | comunes, `version: 3`, `funder`, `totalLimit`, `spent`, `categories`, `needs` |
| Categoría del acuerdo | `id`, `limit`, `spent` |
| Relación del acuerdo | `id` (identidad de necesidad), `categoryId`, `limit`, `spent` |
| Compromiso | comunes, `version: 1`, `agreementId`, `funder`, `contributed`, `disbursed`, `refunded`, `balance` |
| Necesidad | comunes, `categoryId`, `approved`, `paid` |

Cantidades `bigint` no negativas de hasta 256 bits; unidad lovelace en todos los importes. Política y financiador: 28 bytes hex minúscula; identidades económicas de compromiso, acuerdo y necesidad: 32 bytes; categoría: 1..32 bytes. Referencias `txHash#index` canónicas, índice 0..65535. Identidad del compromiso corresponde al `commitment_id`, del acuerdo al `agreement_id` (no al nombre del NFT del acuerdo), de la necesidad al `obligation_key` (no al nombre de su NFT). Los estados se aceptan sin campos adicionales, listas de categorías y relaciones en orden estricto, con cotas 16 y 32 por acuerdo. Referencias únicas incluso entre tipos. Identidades únicas dentro de cada tipo.

La proyección exige conservación `C=D+R+S`, `R=0` para el perfil nominal abierto, `paid<=approved`, coherencia de contadores de acuerdo total/categoría/relación y vínculos de financiador/categoría/proyecto. Los desembolsos acumulados de compromisos observados no pueden exceder el consumo de su acuerdo; los consumos de acuerdos observados para una necesidad no pueden exceder su pago. No exige igualdad de estos últimos agregados: pueden existir compromisos retirados, acuerdos no seleccionados o pagos históricos de otro perfil. Las relaciones hacia necesidades no incluidas en la selección no generan aristas. Sus consumos siguen presentes en la verificación del presupuesto. No se inventan necesidades ni se afirma optimalidad fuera de la selección.

## Transformación

Fuentes: saldo `balance` de cada compromiso, sin depósito. Demandas: `approved-paid`. Capacidad de acuerdo: `max(0,totalLimit-spent)`. Categorías y relaciones: `max(0,limit-spent)`. No se multiplica un residual por cantidad de compromisos. No se utilizan importes prometidos. Se admite residual cero aunque el consumo supere un máximo, sin borrar historial; la revisión real de máximos aún no está habilitada.

`projectNominal(snapshot)` devuelve `{problem,context,contextHash}`. El problema canónico se puede resolver con `solveBounded`. El contexto incluye versión, política, raíz observada, `problemHash` y asociaciones ordenadas de identidad y referencia de los tres tipos de estado; `contextHash` es SHA-256 del JSON UTF-8 de ese objeto. Es huella de planificación, no firma, no hash de todos los datums ni garantía de actualidad. Con referencias auténticas, cada referencia identifica una salida inmutable; sin esa precondición no hay garantía criptográfica de los datos.

`prepareNominalLines(snapshot, contextHash, solution)` vuelve a proyectar y comprueba el contexto, verifica la solución mediante el codificador v2 y devuelve `{contextHash,lines}`. Cada línea contiene `commitmentRef`, `needRef`, `amount` bigint. Orden por identidad económica de compromiso y necesidad, no por referencia. Admite propuestas vacías o con más de 16 líneas: no construye una orden, no firma, no reserva, no divide automáticamente y no certifica ejecutabilidad. El control de contexto es conservador para la instantánea de planificación seleccionada: una raíz o estado seleccionado distinto obliga a revalidar. No se introduce un contador de versión global on-chain ni se afirma que una autorización independiente se invalide por un cambio ajeno.

## Resultados ejecutados

| Archivo de pruebas | Casos aprobados |
|---|---:|
| allocation-engine | 46 |
| allocation-limits | 15 |
| allocation-exchange | 29 |
| allocation-audit | 3 |
| allocation-shared | 42 |
| allocation-projection | 60 |
| Total | 195 |

El nuevo archivo incluye 729 instancias con roundtrip canónico y óptimo aritmético independiente para una categoría y un acuerdo; frontera de 256 bits, vectores fijos, datos adulterados, perfiles cruzados, distintos órdenes de entrada y cambio de referencias. La secuencia sintética de pago de 60 y posterior nuevo aporte conserva un residual contractual de 40 y deja equipamiento agotado. No ejecuta el código Aiken: los estados posteriores se construyen mediante un reductor aritmético de prueba. Cinco archivos JS nuevos/modificados comprobados con `node --check`. CI incorpora el nuevo archivo al objetivo existente, sin dependencia nueva. `just` y Aiken no disponibles en este entorno.

## Costos y límites

La proyección agrupa por mapas, O(S+D+A+K+N) para validación y cálculo de residuos, más ordenación y serialización canónicas O(M log M) y memoria O(M), donde M representa los elementos del problema y contexto. No consulta SQL ni red, no recorre recibos históricos, no adquiere locks. La aplicación debe controlar tamaño, admisión y coherencia del snapshot antes de proyectar; la latencia de extremo a extremo, p95/p99, contención y costo de ledger no se acreditan con la duración de estos tests. Un límite de acuerdo compartido sigue serializando sus débitos en SP. El adaptador conserva un estado de planificación inmutable por llamada; no garantiza atomicidad distribuida.

## Pendientes

FIX-002E1 cierra el intercambio y la proyección nominal sintética, no FIX-002 integral. Falta adaptar un lector/constructor al blueprint nuevo, validar los datums y referencias reales y contrastar las líneas con las transiciones de Cardano, incluyendo costos ExUnits. No se accedió al HEAD remoto ni se regeneró blueprint, compiló Aiken o transmitió transacciones. No se modifica evidencia histórica. La contabilidad dual, vigencias, recuperación independiente, suplementos mínimos y planificación atómica siguen pendientes. No desplegar.
