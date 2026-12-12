# GF-AE-001 — Motor de asignación exacto y certificado de optimalidad

## Alcance

Primera implementación del perfil `max-flow/v1`, según `spec/allocation-engine.md` (v0.2), secciones 5 y 7–10. Módulos nuevos en `off-chain/allocation-engine/`: `model.mjs` (contrato), `solve.mjs` (Edmonds-Karp), `verify.mjs` (verificación sin invocar al solucionador). No se importan GM, SP ni adaptadores. No hay dependencias externas, I/O ni modificaciones del estado financiero.

La entrada contiene `profile`, `sources`, `demands`, `eligibility`; los importes se expresan como `bigint` no negativos, no `number` ni cadenas. Se conserva la semántica de identificadores opacos, separados por tipo. El resultado disperso contiene `allocations`, `total`, `remainingSources`, `uncoveredDemands` y `certificate` con `sourceIds` y `demandIds` del lado de la fuente artificial. El orden de entrada fija el desempate algorítmico de esta versión; no implica equidad. Una permutación puede cambiar la asignación concreta pero no su valor óptimo.

`solve()` retorna `Optimal` sólo después de comprobar su propio resultado con el verificador independiente; si ese control falla, `Unknown`. `verifyFeasibility()` retorna `Feasible` para una solución válida aunque sea subóptima. `verifyOptimality()` devuelve `Optimal` y la capacidad del corte si ésta coincide con el total factible. Entrada/solución inválida: `InvalidInput`. Perfil o campo no soportado en el problema: `Unsupported`. No se retorna `Infeasible` por cobertura insuficiente: la asignación nula siempre es factible en este perfil.

## Algoritmo y certificado

Sea m la cantidad de fuentes, n la cantidad de demandas, k la cantidad de relaciones. La red tiene V=m+n+2 vértices y E=m+n+k aristas directas (más sus inversas residuales). Las aristas artificiales limitan cada fuente y demanda; las internas limitan el par a min(capacidad, demanda). BFS encuentra caminos aumentantes, usando una cola con índice (sin desplazamiento de arreglos). Se aumenta por el cuello de botella entero. La última búsqueda identifica el lado alcanzable del corte. El verificador calcula la capacidad de ese corte desde el problema original, no desde el grafo residual. Una asignación factible de igual valor al corte es óptima por dualidad flujo máximo/corte mínimo.

La verificación usa el mismo contrato de entrada, pero no comparte el algoritmo ni su grafo. El oráculo de pruebas enumera asignaciones enteras directamente, sin recurrir al teorema de corte. Esta combinación aporta dos controles distintos; no constituye verificación formal exhaustiva del programa.

## Pruebas ejecutadas

Node.js v22.16.0, sin dependencias npm. Comando desde raíz:

```bash
node --test --test-reporter=spec off-chain/experiments/tests/allocation-engine.test.mjs
```

46/46 casos, sin omisiones. Los dos casos de oráculo abarcan 1296 instancias 2×2 exhaustivas (capacidades y demandas 0..2; las 16 topologías posibles) y 256 instancias 3×3 con semilla fija (1552 comparaciones en total; no necesariamente 1552 instancias distintas). Casos AE-T01–T15 cubiertos: vacíos, excedentes y faltantes, reconsideración residual, componentes desconectados, cofinanciación, ausencia de elegibilidad, óptimos alternativos, contraejemplo de proporcionalidad local (130), entradas inválidas, certificados adulterados, solución subóptima, inmutabilidad, permutaciones, monotonía y cantidades superiores a 2^53. AE-T16 y posteriores son extensiones, no implementadas. Cuatro archivos JavaScript pasan `node --check`.

## Auditoría técnica

- Arquitectura: módulos independientes y contrato explícito; el verificador no importa al solucionador.
- Seguridad: validación estricta de campos, referencias, duplicados, cantidades y certificado. No se ejecutan reglas arbitrarias ni se interpreta un resultado como autorización financiera. La frontera presupone datos ordinarios en memoria, no objetos hostiles con getters o proxies; la serialización y límites de entrada externos son trabajo de integración.
- Fan-out: cero consultas externas; cada BFS recorre a lo sumo la red residual.
- SQL: no aplica; obtención de instantáneas corresponde a la aplicación.
- Latencia: sin presupuesto productivo ni p95/p99 todavía. La duración de los tests no mide el rendimiento bajo carga.
- Concurrencia: estado mutable local a cada invocación; ejecución sincrónica, sin locks compartidos. No garantiza que un estado financiero siga vigente ni que el cálculo no bloquee el event loop con entradas grandes.
- Complejidad: espacio O(V+E); Edmonds-Karp O(V·E²) bajo aritmética unitaria. Verificación O(m+n+k+a) esperada, con a líneas positivas, más costo de cantidades grandes y procesamiento de identificadores. Sin matriz cartesiana densa; sin límite artificial de aumentos. El solucionador vuelve a validar la entrada al comprobar el certificado, un recorrido lineal adicional deliberado.
- Reproducibilidad: CI existente descubre el archivo de pruebas; se amplía el recorrido sintáctico a `allocation-engine/`. La receta raíz `just test-allocation` se incorpora como prerrequisito de `test-off-chain`. No se pudo ejecutar `just` en el entorno de preparación: verificar la receta en WSL. No se modifica el lockfile.

## Pendientes y decisiones

No se implementa un selector de algoritmos, equidad, optimización temporal, cotas adicionales, formato JSON, límites de tamaño, tiempos máximos, integración GM/SP ni frontend. El próximo trabajo comprende mediciones representativas y contrato de intercambio. No se efectuaron llamadas de red, builds Aiken, transacciones ni cambios de blueprint durante esta entrega. El README principal reemplaza al scaffold, en español, y distingue evidencia Preprod histórica de la implementación actual. No se afirma cumplimiento integral de la competición.
