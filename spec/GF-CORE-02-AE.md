# GF-CORE-02 — API pública de AE

Fecha: 2026-12-13. Contrato `allocation-api/v1`. Suplemento de `allocation-engine.md`, `allocation-exchange.md` y `GF-ECON-002.md` para consumidores nuevos. No sustituye interfaces históricas ni modifica sus algoritmos, ABI, mensajes, huellas o rutas. La capa de aplicación y el futuro GM/SP no deben importar internamente el solucionador ni usar su resultado como autorización financiera. GM y SP tampoco importan AE: la aplicación coordina entradas y resultados mediante contratos.

## Punto de entrada

`off-chain/allocation-engine/index.mjs` (ESM, Node >=22). Puede ejecutarse con los 11 módulos de ese directorio, sin instalar dependencias ni cargar el paquete histórico GiftCard. Sólo usa la biblioteca estándar `node:crypto` para el intercambio. No es un paquete npm publicado ni un módulo de navegador. No se mueven archivos y no se cambia `off-chain/package.json`.

| Exportación | Contrato |
|---|---|
| `AE_API_VERSION` | `allocation-api/v1`, versión de esta frontera, distinta de los perfiles y del intercambio. |
| `PROFILE`, `SHARED_PROFILE` | `max-flow/v1`, `max-flow/v2`, respectivamente. |
| `OPERATING_LIMITS` | Política inmutable existente; no constituye una invariante económica. |
| `solveBounded(problem)` | Solucionador existente; acepta datos planos exactos, conserva perfiles, estados y desempates. |
| `verifyFeasibility(problem, solution)` | Reutiliza el verificador independiente con preadmisión de tamaños; `Feasible` y `total` o estado de error. No verifica el corte. |
| `verifyOptimality(problem, solution)` | Verifica factibilidad y corte; `Optimal`, `total`, `cutCapacity` o estado de error. No vuelve a resolver. |
| `diagnoseOptimality(problem, solution)` | Sólo devuelve indicadores de un óptimo verificado; si falla devuelve el mismo estado de error sin indicadores parciales. |
| `exchangeV1`, `exchangeV2` | Módulos históricos completos de intercambio con sus versiones, seis funciones y límite de mensaje. Sin traducción ni fallback entre perfiles. |
| `ContractError` | Tipo de error de contrato existente (codec); no absorbe errores internos inesperados. |

`problem` y `solution` conservan los esquemas exactos de los perfiles documentados; cantidades en `bigint`, identidades de datos planos. No se incluyen proyecto, unidad, autoridad, moneda, vigencia ni escenario en una instancia matemática. La aplicación vincula dichos datos por separado. Se conserva el orden de exploración de la entrada en memoria; para reproducción canónica usar `codec.decodeProblem(codec.encodeProblem(problem))` antes de resolver. El intercambio exige Unicode bien formado, incluidas identidades v1; la API en memoria conserva la validación histórica (v1 no exige Unicode bien formado). No tratar objetos activos, getters o proxies hostiles como datos planos. La frontera HTTP futura debe limitar bytes antes de parsear, autenticar y limitar concurrencia.

Ejemplo independiente, con dos compromisos del mismo acuerdo:

```js
import { SHARED_PROFILE, solveBounded, diagnoseOptimality } from './off-chain/allocation-engine/index.mjs';
const p = {
  profile: SHARED_PROFILE,
  sources: [{id:'A1', agreementId:'G', capacity:5n}, {id:'A2', agreementId:'G', capacity:5n}],
  demands: [{id:'N', categoryId:'E', amount:9n}],
  agreements: [{id:'G', capacity:6n, categories:[{id:'E',capacity:8n}]}],
  eligibility: [{agreementId:'G', demandId:'N', capacity:9n}],
};
const solution = solveBounded(p);
if (solution.status === 'Optimal') console.log(diagnoseOptimality(p, solution));
// {status:'Optimal', total:6n, cutCapacity:6n, sourceCapacity:10n,
//  demandAmount:9n, unused:4n, uncovered:3n}
```

La capacidad de corte acredita el máximo matemático, no una causa contractual única ni una reforma óptima. `sourceCapacity` y `demandAmount` se refieren a la instancia proyectada, no necesariamente a todos los saldos o necesidades económicas de origen. `unused` no acredita capital recuperable. GM y SP deberán conservar y verificar los residuos económicos no representados, conversiones, indivisibilidad, autorizaciones y custodia según ECON-002. No se agregan funciones objetivo.

## Admisión y costos

Se conservan 512 fuentes/demandas/acuerdos, 8192 relaciones/categorías, 128 unidades UTF-16 por identidad de problema, 256 bits por cantidad individual y 2 millones de unidades de trabajo residual para resolver. Los verificadores públicos añaden preadmisión del problema con la política existente y límites de longitud de los arreglos de solución: 8192 asignaciones v1, 8704 v2, 512 saldos por lado, 512 vértices de origen y demanda del corte y 8192 categorías del corte v2. Se reutilizan las cotas del intercambio; una solución factible más densa queda fuera de este perfil público (`Unknown`), aunque el verificador histórico interno pueda admitirla. No se confunde un límite operativo con inviabilidad matemática. No se limita el total a 256 bits. No se promete memoria acotada para objetos arbitrarios ya materializados; la entrada textual usa el codec existente y 16 MiB de mensaje. El presupuesto de búsqueda residual no es un timeout de pared ni una cuota de verificación.

La preadmisión relee las estructuras del problema antes de la verificación (dos recorridos lineales en registros, no una segunda optimización). El diagnóstico realiza una verificación seguida de una suma lineal de residuos; no se exige llamar a los tres verificadores para una misma solicitud. No agrega dependencias de infraestructura, SQL, locks, consultas, ni accesos por entidad. No se garantiza p95/p99 ni protección frente a carga concurrente de un servicio todavía inexistente. Conservar Unknown, InvalidInput, Unsupported y demás estados de los contratos; no promover Unknown a Optimal, ni Feasible a autorización. El codec lanza ContractError por incumplimientos; los errores de programación inesperados se propagan.

## Aceptación del incremento

`node --test --test-reporter=tap off-chain/tests/gf-core02-ae-public.test.mjs`

14 pruebas de frontera: API versionada, ambos perfiles, diagnóstico, factibilidad distinta de optimalidad, corte falso, perfil desconocido, límites de problema/solución/corte, precisión, intercambio, inmutabilidad, ejecución aislada, agotamiento sin solución parcial y vectores normativos de huellas. La prueba de aislamiento copia únicamente módulos AE a un directorio temporal y arranca Node sin variables de entorno; elimina el directorio al terminar. Se contrasta también estáticamente la dependencia externa única `node:crypto` de las fuentes actuales; no es un sandbox de seguridad general.

Esta entrega acredita una API matemática; no acredita GM, SP-Reference, integración efectiva, simulación completa, rendimiento de servicio ni producción. El caso vertical de GF-CORE-01 sigue con proyecciones explícitas. Siguiente: consolidar GM con restricciones, versiones y facultades independientes y sin importar el motor AE. No se modifican fuentes históricas.
