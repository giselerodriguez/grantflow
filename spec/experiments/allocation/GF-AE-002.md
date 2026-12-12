# GF-AE-002 — Rendimiento y límites operativos

## Alcance y decisión

Se conserva Edmonds-Karp, el contrato `max-flow/v1`, la representación dispersa y el verificador independiente. No se añade un selector de algoritmos. Se incorpora `solveBounded(problem)` como frontera operativa en memoria, sin cambiar `solve(problem)` ni su precisión arbitraria. No hay dependencias nuevas, persistencia, consultas externas, integración con GM/SP ni transacciones.

Los límites son provisionales para el MVP, no restricciones de financiación: 512 fuentes, 512 demandas, 8192 relaciones, identificadores de hasta 128 unidades UTF-16, cantidades individuales no negativas de hasta 256 bits y 2 000 000 unidades de búsqueda residual. Las longitudes de arreglos se comprueban antes de recorrerlos; las magnitudes e identidades se validan al leer el modelo, antes de construir el grafo. Cada BFS carga una unidad por vértice inicializado y una por arista residual examinada. El presupuesto también comprende la búsqueda final necesaria para el certificado. El aumento recorre dos veces el camino encontrado, cuyo tamaño está acotado por el recorrido de búsqueda. La construcción, validación y verificación tienen costos adicionales. No equivale a un timeout, límite de CPU o SLA. Un exceso retorna `Unknown` con motivo y sin resultados parciales. Una instancia puede ser válida y aun así superar el presupuesto. No se interpreta como `Infeasible`. No hay reintentos automáticos. El motor sin límites conserva su contrato, sólo para entradas internas de confianza.

## Metodología y evidencia

Ejecutado en Linux x64, Node v22.16.0, CPU reportada AMD EPYC 9V74 80-Core Processor, entorno compartido. Ocho redes bipartitas deterministas; capacidades 10+i%7, demandas 10+(3i)%7, relaciones circulares de grado fijo. Tres calentamientos y 30 muestras por operación y topología. Se excluye generación de instancia, se incluye validación y construcción del grafo en el tiempo del solucionador; este tiempo también incluye su verificación interna. Se mide separadamente el verificador independiente sobre el resultado completo. Percentiles de rango más próximo; p99 es el máximo de 30 muestras y no estima robustamente una cola poblacional. No se extrapola a producción. La RSS máxima es acumulada del proceso, no memoria aislada por instancia ni heap máximo exacto. No hay pruebas de carga concurrente ni de peor caso adversarial. Evidencia de resúmenes por caso: `runs/GF-AE-002-benchmark.jsonl` (no contiene muestras individuales). Reproducción desde raíz:

```bash
node off-chain/experiments/allocation-benchmark.mjs
```

| Fuentes × demandas | Relaciones | p50 sin límite (ms) | p95 sin límite (ms) | p99 sin límite (ms) | p95 verificación (ms) | Estado acotado | p95 acotado (ms) |
|---|---:|---:|---:|---:|---:|---|---:|
| 32×32 | 128 | 0,603 | 1,292 | 1,793 | 0,285 | Optimal | 1,160 |
| 128×128 | 512 | 2,705 | 4,095 | 11,953 | 0,710 | Optimal | 15,594 |
| 512×512 | 2048 | 25,856 | 29,592 | 40,220 | 1,950 | Unknown | 25,147 |
| 32×32 | 1024 | 0,999 | 1,527 | 1,595 | 0,611 | Optimal | 1,682 |
| 64×64 | 4096 | 5,234 | 6,566 | 6,848 | 1,716 | Optimal | 5,968 |
| 90×90 | 8100 | 12,733 | 16,501 | 18,184 | 2,774 | Optimal | 17,976 |
| 128×128 | 16384 | 30,086 | 35,523 | 36,509 | 6,153 | Unknown | 0,010 |
| 512×512 | 8192 | 49,477 | 53,869 | 54,151 | 3,781 | Unknown | 29,924 |

Los ocho casos sin límite terminaron con certificado válido; cinco casos acotados alcanzaron `Optimal`, dos agotaron búsqueda y uno excedió las relaciones permitidas. El benchmark compara el último resultado de cada serie y no pretende constituir un oráculo independiente; para eso se mantienen las pruebas de AE-001. RSS máxima acumulada: 115548 KiB (112,84 MiB). La densidad y topología afectan el trabajo; la cantidad de relaciones por sí sola no predice el costo. La prueba de 512×512 dispersa agota el presupuesto aun con menos relaciones que 90×90 densa. No se infiere que el perfil acotado resuelva todas las instancias dentro de los límites estructurales.

## Pruebas y auditoría

15/15 casos nuevos y 46/46 regresiones de AE-001, ejecutados por separado con Node v22.16.0. Las regresiones incluyen las 1552 comparaciones previas con oráculo. Se verifica igualdad exacta de ambos modos cuando el acotado termina, fronteras inclusivas, exceso de recursos, precisión de 256 bits, determinismo, ausencia de resultado parcial y ausencia de contaminación entre invocaciones. `just test-allocation` agrega el nuevo archivo por separado; CI ya descubre automáticamente `*.test.mjs`. No se ejecutó `just` ni CI en el entorno de preparación.

- Arquitectura/contratos: misma lógica de resolución, política de recursos separada de la semántica económica.
- Seguridad: fallo cerrado al agotar trabajo, sin truncamiento de la entrada ni pérdida de precisión. Se presupone datos ordinarios en memoria; no protege por sí solo ante getters, proxies, objetos enormes antes de deserializar ni solicitudes concurrentes.
- Fan-out: cero consultas externas. SQL: no aplica.
- Latencia: p50/p95/p99 descriptivos en la tabla, no latencia de servicio público. La ejecución sigue siendo sincrónica.
- Concurrencia: sin estado compartido ni locks; cada invocación mantiene su presupuesto local. No hay aislamiento de CPU entre solicitudes. Para exposición pública, limitar bytes antes de parsear, controlar admisión y considerar workers con timeout externo y cola acotada.
- Complejidad: O(V+E) espacio; O(V·E²) sin presupuesto bajo aritmética unitaria. La cota de búsqueda acotada se añade a recorridos lineales de entrada y verificación y al costo de los aumentos. El verificador no se invoca al agotar la búsqueda.
- Reproducibilidad: benchmark explícito, sin umbrales temporales frágiles en CI; evidencia histórica no modificada.

## Pendientes

Contrato JSON canónico y reproducibilidad de resultados (AE-003); límites de bytes antes de parsear, validación acotada de resultados externos, integración y pruebas de carga. No se declara listo para exposición pública. No se modifica Aiken, blueprint, lockfile ni evidencias Cardano.
