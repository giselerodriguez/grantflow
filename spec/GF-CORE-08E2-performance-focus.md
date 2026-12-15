# GF-CORE-08E2 — Reducción de retención y comparación dirigida

Base: E1, commit `171709abbc18c67ab98beb1fcbff13409d719866`. El directorio de trabajo quedó limpio luego de preservar cinco archivos ajenos fuera del repositorio. No se reescriben los informes históricos.

## Cambio operativo único

`reader.mjs`: captura los resultados materializados de pg en la transacción autorizada, conserva cabecera, versión, cardinalidad y presupuesto SQL antes del COMMIT; libera el cliente antes de decodificar, verificar hashes, reconstruir el archivo o procesar los payloads de la página. `prepareWriterRead` ensambla su snapshot después del COMMIT de preparación; conserva la misma comprobación definitiva de autorización, CAS, locks e idempotencia del escritor. No exporta el cliente ni el snapshot crudo. La lectura que empezó autorizada puede concluir a partir de su instantánea; no se vuelve a consultar después de liberar. Un COMMIT fallido no expone datos. Los errores de contenido detectados después del COMMIT de lectura siguen siendo errores sin resultados; la transacción es de sólo lectura. En caso de vista corrupta, puede realizarse la consulta acotada de pasos antes de detectar dicha corrupción (no hay viajes adicionales en el camino válido).

No se modifica `SCENARIO_IDENTITY`, los 19 archivos de identidad, el codec, los contratos, RLS, migraciones, writer, límites, pools ni dependencias. La API y los niveles DigestOnly/Replay se conservan. No se elimina ninguna comprobación, incluido el re-export exacto. No se cambian ni los acuses ni los límites de páginas. No se promete mejora de CPU por liberar la conexión: el event loop sigue siendo compartido.

## Perfil local por etapas

Node 22.16.0, fixture real D3, tres observaciones por tamaño. `decodeCanonical`, digest de archivo, `importScenario` (incluye decodificación, verificaciones y replay) y exportación son operaciones separadas, no segmentos aditivos de una misma restauración. No se trata de un perfil de CPU ni de tiempos PostgreSQL. Ver evidencia `spec/acceptance/audit/GF-CORE-08E2-container.txt`. El import domina los tiempos observados; sin una demostración de redundancia contractual, no se modifica el núcleo ni su identidad histórica.

## Comparación reproducible

Dos instancias PostgreSQL efímeras sucesivas con las seis migraciones, 2 CPU, 2 GiB, roles SCRAM, RLS y pools de 8. El baseline ejecuta fuentes del commit E1 extraídas en un directorio temporal de Git con el mismo harness E2 y la misma instalación pg; el candidato usa los archivos actuales. No se cambian ramas ni se agregan variantes operativas. El experimento debe ejecutar ambos y preservar muestras y logs. Orden fijo baseline/candidato: no es una comparación aleatorizada, no elimina ruido térmico ni efectos de orden.

- Inspección, historial y restauración de 2.048 operaciones y frontera de 16 MiB. Para la restauración y página grande: 10 observaciones, sin p95/p99; resto de lecturas: 100. Se conserva presupuesto y se comprueba archivo exacto.
- Append sobre 32, 256, 1.024, 2.047 operaciones y rechazos sobre 2.048 y frontera de bytes: cinco escenarios independientes por caso, misma operación y longitud inicial. La importación previa no pertenece a la muestra. Se verifica cabeza, revisión y acuse exacto. No se publican colas percentiles con cinco muestras.
- Carga mixta: 100 llegadas programadas cada 10 ms; un trabajo pesado arranca a los 25 ms. Cuatro pares control/carga (head con restore 2.048; catálogo con restore cerca de 16 MiB; inspección con import grande; acuse con append 2.047). Se registran tanto latencia desde despacho como desde llegada programada y atraso del timer, además de hold, adquisición, SQL, consultas y demora del event loop. El trabajo pesado puede prolongarse más allá de la ventana de llegadas; no se simula HTTP ni se garantiza un SLA. Una sola carga pesada por par: exploratorio, no estimación estable de distribución de trabajos pesados.
- 20 casos por variante, 1.160 muestras livianas/de repositorio por variante (más cuatro mediciones de trabajos pesados por variante, no sumadas a las 1.160). Mismos controles, nombres, tamaños y operaciones; cero deadlocks exigidos, no demuestra ausencia general.

## Aceptación y pendientes

Cinco pruebas nuevas unitarias sobre liberación, datos corruptos, COMMIT fallido, límites y versión. Regresiones dirigidas del lector, escritor, catálogo, autorización y límites. Los 501 tests y 25 grupos SQL de E1 son históricos: no se vuelven a ejecutar todos ni se incrementan hasta acreditar los cinco nuevos localmente. La medición SQL real queda pendiente de ejecución WSL. No se agregan workers, caché, índices, snapshots ni límites de página nuevos sin evidencia. La página grande mantiene su contrato de payload completo. La carga mixta permite decidir aislamiento y paginación liviana para E3/08F; el riesgo de event loop permanece explícito. E3 deberá comparar resultados, decidir aceptación y separar el estado consolidado de las evidencias históricas; no confundir persistencia institucional con SP-PostgreSQL financiero ni SP-Cardano.
