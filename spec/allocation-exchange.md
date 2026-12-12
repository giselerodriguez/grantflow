# GrantFlow — Intercambio matemático AE

**Versión:** `allocation-exchange/v1`. **Perfil:** `max-flow/v1`.

Este contrato ejecutable es un subconjunto del futuro `integration/v1`. No representa identidad de proyecto, activo, instantánea, autorización, orden de liquidación ni firma. La aplicación debe conservar esas asociaciones separadamente. Una huella no acredita origen ni vigencia.

## 1. Representación

Un mensaje es texto JSON canónico, codificado en UTF-8 sin BOM, sin espacios de formato ni salto final. La API Node recibe y entrega cadenas; el transporte de bytes debe decodificar UTF-8 estrictamente, sin reemplazar secuencias inválidas. Se aplica la serialización de cadenas de ECMAScript `JSON.stringify` sin sustituidor ni sangría, sobre objetos reconstruidos con el orden fijo indicado abajo. No se afirma conformidad general con JCS/RFC 8785. No hay números JSON en el esquema. Las cantidades se representan con `0` o `[1-9][0-9]*` (ASCII, sin espacios, signo ni exponente), y se convierten a `bigint` sin pasar por `Number`.

Identidades no vacías, Unicode bien formado, sin normalización ni comparación regional. El orden es lexicográfico por unidades UTF-16 sin signo (prefijo más corto primero); dos representaciones Unicode visualmente equivalentes pueden ser identidades distintas. Las relaciones y líneas se ordenan por fuente y luego demanda; capacidades, saldos y pendientes por `id`; listas de corte por identidad. No se agregan duplicados. Las claves de cada objeto aparecen en el orden exacto del esquema. El decodificador exige igualdad con la recodificación, también para escapes y orden; esto rechaza claves duplicadas que `JSON.parse` perdería. No es un decodificador de JSON arbitrario de terceros.

## 2. Problema

Orden de claves y ejemplo canónico completo (el bloque Markdown tiene salto final de presentación, no parte del mensaje):

```json
{"version":"allocation-exchange/v1","kind":"problem","problem":{"profile":"max-flow/v1","sources":[{"id":"A","capacity":"70"},{"id":"B","capacity":"60"}],"demands":[{"id":"E","amount":"100"},{"id":"S","amount":"30"}],"eligibility":[{"sourceId":"A","demandId":"E"},{"sourceId":"A","demandId":"S"},{"sourceId":"B","demandId":"E"}]}}
```

Huella SHA-256 hexadecimal minúscula de los bytes UTF-8: `130f3e130133717e85e4a67c490e26566b62e7032665a0cdec055e1c8e3c392a`.

## 3. Solución

Orden de claves exacto para `Optimal`:

```json
{"version":"allocation-exchange/v1","kind":"solution","problemHash":"130f3e130133717e85e4a67c490e26566b62e7032665a0cdec055e1c8e3c392a","solution":{"status":"Optimal","allocations":[{"sourceId":"A","demandId":"E","amount":"40"},{"sourceId":"A","demandId":"S","amount":"30"},{"sourceId":"B","demandId":"E","amount":"60"}],"total":"130","remainingSources":[{"id":"A","amount":"0"},{"id":"B","amount":"0"}],"uncoveredDemands":[{"id":"E","amount":"0"},{"id":"S","amount":"0"}],"certificate":{"sourceIds":[],"demandIds":[]}}}
```

Huella del mensaje: `14f2384512bf26841e8a847135bb2f5b15951da3ab9ea9e5a528c8aa2f7b21bf`.

`Feasible` usa exactamente las mismas claves salvo el certificado, que se omite. Sólo se codifican resultados matemáticos verificados: no se intercambian `Unknown`, `Unsupported`, `InvalidInput` o `Infeasible` como soluciones. Los estados de error del solucionador conservan su contrato en memoria; un sobre de errores de aplicación queda pendiente. El codificador y decodificador comprueban factibilidad, y para `Optimal` también el corte, sin ejecutar nuevamente el solucionador. Las huellas distinguen dominio y versión a través de `version` y `kind`; la solución incluye `problemHash`. Dos soluciones óptimas diferentes (o certificados diferentes) pueden tener huellas distintas para el mismo problema. No hay unicidad de asignación óptima ni objetivo secundario implícito.

## 4. API y límites

`off-chain/allocation-engine/exchange.mjs` exporta `encodeProblem`, `decodeProblem`, `problemHash`, `encodeSolution`, `decodeSolution`, `solutionHash`. Las funciones de solución requieren el problema pertinente como primer argumento. Las infracciones del contrato lanzan `ContractError` con `status` (`InvalidInput`, `Unsupported` o `Unknown`) y mensaje. Los fallos internos inesperados se propagan. El adaptador usa Node, no es un módulo de navegador; una implementación de navegador deberá respetar los mismos bytes y vectores.

Se aplican los límites de AE-002 de 512 fuentes, 512 demandas, 8192 relaciones, identidades de hasta 128 unidades UTF-16 y cantidades individuales de hasta 256 bits. El total admite hasta 512 × (2^256 − 1), por lo que puede exceder 256 bits. Límite provisional de mensaje: 16 MiB UTF-8, antes de parsear. No constituye una cuota global de memoria ni un límite de transporte HTTP. Una aplicación pública debe controlar tamaño antes de decodificar y concurrencia antes de llamar al adaptador. Se admiten registros de datos planos, no objetos activos de terceros como proxies o getters no confiables.

Para reproducir una propuesta con la misma versión del solucionador, usar `solveBounded(decodeProblem(encodeProblem(problem)))`. Esto fija el orden de exploración sin modificar la API en memoria existente. La canonicalización del resultado no obliga a dos algoritmos a escoger la misma solución.

## 5. Garantías y no garantías

Las operaciones son puras respecto al estado financiero, no consultan red ni persistencia, y no adquieren locks. Canonicalizar cuesta O((m+n+k+a) log(m+n+k+a)) comparaciones en el peor caso habitual de ordenación, más validación, serialización y hashing lineales en tamaño; la comparación de identidades está acotada por longitud. Se materializan texto y objetos temporales proporcionales al mensaje. No se incluye latencia de red ni se garantiza un p99 de servicio. La implementación no cambia los contratos SP ni GM, no autoriza una liquidación y no sustituye los hashes específicos de Cardano.

## 6. Extensión `allocation-exchange/v2` (FIX-002E1)

El módulo `off-chain/allocation-engine/shared-exchange.mjs` exporta las mismas seis funciones que v1, pero sólo admite `max-flow/v2`. Los dos módulos comparten primitivas en `exchange-codec.mjs`; no se modifica el sobre ni los vectores v1. No hay degradación automática entre perfiles. Se conservan cadenas decimales, UTF-8, orden UTF-16, límite de 16 MiB y recodificación exacta. Los errores usan `ContractError`. No se intercambian errores como soluciones.

Vector canónico de problema (sin salto final):

```json
{"version":"allocation-exchange/v2","kind":"problem","problem":{"profile":"max-flow/v2","sources":[{"id":"A","agreementId":"G","capacity":"5"}],"demands":[{"id":"N","categoryId":"E","amount":"6"}],"agreements":[{"id":"G","capacity":"4","categories":[{"id":"E","capacity":"3"}]}],"eligibility":[{"agreementId":"G","demandId":"N","capacity":"2"}]}}
```

SHA-256: `163dcf2a9d629411e7a8677f9906324e0fa12930890a3a195a6e54fb88fe8335`.

Vector canónico de solución (sin salto final):

```json
{"version":"allocation-exchange/v2","kind":"solution","problemHash":"163dcf2a9d629411e7a8677f9906324e0fa12930890a3a195a6e54fb88fe8335","solution":{"status":"Optimal","allocations":[{"sourceId":"A","demandId":"N","amount":"2"}],"total":"2","remainingSources":[{"id":"A","amount":"3"}],"uncoveredDemands":[{"id":"N","amount":"4"}],"certificate":{"agreementIds":["G"],"categories":[{"agreementId":"G","categoryId":"E"}],"demandIds":[]}}}
```

SHA-256: `8c48a9aee3e79f0e1f108acb2401a1db30913cbc36513fcf79fabada7d4eada5`.

Fuentes, demandas y acuerdos se ordenan por `id`, categorías de cada acuerdo por `id`, relaciones por `(agreementId,demandId)`, asignaciones por `(sourceId,demandId)`, residuos por `id`; los vértices de corte se ordenan por identidad y las categorías del corte por `(agreementId,categoryId)`. `Feasible` omite el certificado. El verificador v2 comprueba los cinco ámbitos y el corte sin resolver nuevamente el problema. Se acotan acuerdos a 512, categorías totales a 8192 y relaciones a 8192, además de las cotas de v1. El sobre admite hasta 8704 asignaciones (8192 relaciones más 512 compromisos); la desagregación con cursor monotónico del solucionador produce a lo sumo ese número, pero una solución factible arbitraria más densa puede quedar fuera de esta política operativa. No se confunde esta cota con los 16 movimientos de una transacción SP ni con su presupuesto real. Una huella AE no es una firma ni un compromiso sobre la totalidad del estado económico observado.
