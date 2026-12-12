# GF-AE-004 — Auditoría y cierre del perfil inicial de asignación

## Alcance y procedencia

Base reconstruida a partir de `grantflow-main(3).zip` y las entregas AE-001, AE-002 y AE-003 aplicadas en ese orden. No se inspeccionó el HEAD remoto. Revisión del código de los cuatro módulos AE, la especificación 0.2, el contrato de intercambio v1, las pruebas y la receta de ejecución. No se alteraron los módulos matemáticos, dependencias, validadores ni blueprint. No hubo operaciones de red ni financieras.

## Trazabilidad

| Propiedad | Implementación revisada | Evidencia |
|---|---|---|
| AE-I01 | `model.quantity`, `verify.checkFeasibility` | Cantidades enteras no negativas, líneas positivas; pruebas de tipos y cantidades grandes |
| AE-I02, I03 | `verify.checkFeasibility` y `checkBalances` | Capacidad y demanda residuales, enumeración de matrices |
| AE-I04, I05 | `model.readProblem`, `verify.checkFeasibility`, `checkBalances` | Relaciones elegibles, unicidad, referencias, balances y totales |
| AE-I06 | `verify.checkFeasibility` | Comprobación sin invocar al solucionador; sólo restricciones del perfil base |
| AE-I07 | `verify.checkCut`, `exchange` | Flujo factible y capacidad del corte igual; enumeración de cortes, huellas de problema y solución |
| AE-I08 | Grafo y balances locales, SHA-256 local | Inspección de imports y pruebas de inmutabilidad; sin autoridad de gasto |
| AE-I09 | `model.record`, perfil cerrado, `exchange` | Rechazo explícito de restricciones desconocidas; no se traducen a un modelo más débil |

AE-T01–15: cubiertos por los casos de AE-001–003 y esta revisión. AE-T16–24: extensiones futuras; no se afirman implementadas. La asignación nula siempre es factible en el perfil base: cobertura incompleta no significa `Infeasible`.

## Resultados ejecutados

Node v22.16.0, Linux. Los cuatro archivos de pruebas se ejecutaron por separado, con `node --test --test-reporter=spec`. AE-001: 46/46, AE-002: 15/15, AE-003: 29/29, AE-004: 3/3. Total 93/93; nueve archivos JS con sintaxis comprobada (cuatro módulos, cuatro archivos de pruebas y benchmark). `just` no disponible en este entorno; se incorpora la prueba nueva a la receta existente `test-allocation`, y CI descubre automáticamente su archivo.

La nueva prueba enumera las 1296 instancias 2×2 con capacidades y demandas 0..2 y las 16 máscaras de elegibilidad. Se prueban las 81 matrices de asignación 0..2 por instancia, con balances derivados directamente de las sumas por fila y columna. Se comparan los resultados con desigualdades directas, no con el solucionador. La segunda prueba enumera todos los 16 cortes por instancia, calcula su capacidad de forma directa y exige coincidencia de aceptación con el valor óptimo; también compara el mínimo de esos cortes con el resultado del solucionador. La tercera prueba verifica codificación, permutación, resolución acotada, decodificación de resultados y huellas sobre las 1296 instancias.

| Comprobación | Total | Aceptadas | Rechazadas |
|---|---:|---:|---:|
| Factibilidad de matrices | 104976 | 3161 | 101815 |
| Certificados de corte de soluciones óptimas | 20736 | 6218 | 14518 |
| Intercambio canónico por instancia | 1296 | 1296 | 0 |

Todos los resultados coincidieron con la expectativa. Las 1552 comparaciones con el oráculo de asignaciones de AE-001 se ejecutaron nuevamente dentro de sus 46 pruebas. No sumar estas comprobaciones como si fueran instancias independientes ni como cantidad de tests del runner. Son dominios pequeños y finitos, no una prueba formal para todas las entradas.

## Auditoría de costos y riesgos

- Arquitectura: `model` define el contrato; `solve` usa Edmonds-Karp, `verify` sólo comparte el modelo y no importa al solucionador; `exchange` verifica y codifica con `node:crypto`. No hay imports de GM, SP, Mesh o persistencia. La aplicación coordinará los componentes.
- Fan-out: cero consultas externas en AE. El verificador recorre modelo, asignaciones y corte; la serialización ordena relaciones y resultados. No se materializa el producto cartesiano en el núcleo.
- SQL: no aplica; la obtención de instantáneas tendrá su propia auditoría.
- Complejidad: O(V·E²) operaciones de Edmonds-Karp bajo costo aritmético unitario, O(V+E) espacio del grafo; la verificación es O(V+E+a) esperada para índices hash, siendo a las líneas. Intercambio añade ordenamientos y costo de bytes. Las cantidades `bigint` y las longitudes de identificadores afectan el costo real.
- Latencia: evidencia histórica AE-002, ocho topologías, 30 mediciones cada una; no repetir como benchmark nuevo. Las ocho se resolvieron con `solve` sin límites. **Sólo cinco de ocho obtuvieron `Optimal` con `solveBounded`; tres devolvieron `Unknown`**: 512×512 grado 4 y grado 16 por presupuesto residual, 128×128 densa por cantidad de relaciones. No elevar límites por defecto. No hay p95/p99 de servicio concurrente ni SLA.
- Concurrencia: no hay locks ni estado mutable compartido entre llamadas, pero el cálculo es síncrono. La frontera pública requiere control de bytes antes de decodificar, cuotas/admisión y aislamiento o medición del event loop. El presupuesto determinista no es un timeout. `solve` sin límites y los verificadores directos no son APIs para datos hostiles sin cotas previas. Los registros activos (getters/proxies) quedan fuera del contrato.
- Seguridad: el certificado garantiza optimalidad para el problema indicado, no autenticidad de la instantánea, unidad monetaria, consentimiento ni ejecución. El máximo flujo no impone equidad, prioridades, mínimos, paquetes o ventanas temporales. La representación canónica fija el orden de exploración sólo al resolver la entrada canonicalizada, no garantiza un óptimo único.
- Riesgo de integración: GM debe rechazar obligaciones no representables y no convertir preferencias en permisos. Una solución `Unknown`, `InvalidInput` o `Unsupported` no habilita una orden. SP debe revalidar la disponibilidad vigente y la autoridad exacta. No reutilizar la huella matemática como identidad económica ni firma.

## Huellas de la base revisada

SHA-256 de los archivos exactos:

```
9e8b9bf8e62d6b27279fb8f742c8e9c729495075e747892ba775ba2c28279c0c  off-chain/allocation-engine/exchange.mjs
48b6bf31abaa66867584916bd691b69e1ac1c829835b5c747d364a5ec15a285e  off-chain/allocation-engine/model.mjs
9742a3709106499a5a849e76736bb7575271c9b47be21b8f7678d03c62717f9d  off-chain/allocation-engine/solve.mjs
ec491af5ed6fba5adbc4cb8f8267c6a842df22c5d3653d9bfc4243a036cbe7c0  off-chain/allocation-engine/verify.mjs
5f61a00a3da4321a828041bb4e1ac6c0e825e478c987055dab6c8ffb619de420  spec/experiments/allocation/runs/GF-AE-002-benchmark.jsonl
```

## Decisión de cierre

Cerrar el alcance de implementación inicial `max-flow/v1` con estas limitaciones. No se encontraron discrepancias entre el comportamiento probado y las propiedades matemáticas revisadas. No sustituir Edmonds-Karp ni añadir un framework de restricciones por anticipado. La exposición pública, la integración, el E2E Devnet, ContractsLibrary, frontend y validación final en Preprod siguen pendientes. Siguiente etapa: GM, con acuerdos, elegibilidad y autoridad explícitas, independiente del solucionador y del ledger.
