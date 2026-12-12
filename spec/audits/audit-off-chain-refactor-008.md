# GF-REF-008 — Cierre de la refactorización off-chain prioritaria

Fecha: 2026-12-11 (Argentina). Estado: revisión transversal del adaptador experimental; no certificación de producción.

## Alcance y decisión

Se reconstruyó una copia de análisis a partir del ZIP de traspaso auditado y las entregas GF-CI-001 y GF-REF-001A a GF-REF-007, en orden. La operadora reportó CI satisfactorio durante la serie. No se consultó el árbol WSL ni se verificó el HEAD remoto. Los ajustes locales de formato, atributos y los dos documentos P9-C incorporados después del traspaso no forman parte de esta reconstrucción.

La extracción cubre infraestructura repetida de los drivers Preprod; no convierte estos drivers en una biblioteca productiva de SP. Se da por concluida la refactorización prioritaria y se difiere la generalización de constructores e interfaces hasta contar con casos concretos de concurrencia y cierre. No se añade una fachada, contenedor de dependencias ni otra capa por anticipación.

## Módulos extraídos y dependencias

| Módulo | Responsabilidad | Imports locales directos | Importadores estáticos dentro de experiments |
|---|---|---|---:|
| preprod-reader.mjs | Lecturas REST y paginación | Ninguno | 32 |
| preprod-context.mjs | Contexto Preprod y redacción | Ninguno | 33 |
| experiment-serialization.mjs | JSON, UTF-8 y SHA-256 | Ninguno | 36 |
| preprod-utxo.mjs | Referencias físicas y adaptación | Ninguno | 26 |
| preprod-builder-trace.mjs | Instrumentación del constructor | experiment-serialization.mjs | 16 |
| preprod-observation.mjs | Observación de una transacción conocida | Ninguno | 14 |
| experiment-evidence.mjs | Persistencia y lectura verificada | experiment-serialization.mjs | 32 |

Los conteos incluyen tests y módulos compartidos. Los drivers conservan la coordinación, auditoría específica y decisiones financieras. Las variantes históricas de serialización, normalización y observación no se unifican a costa de cambiar sus contratos. SHA-256 de archivos no sustituye Blake2b del protocolo. Los módulos de auditoría independiente no se migraron a los auxiliares que auditan.

## Controles ejecutados en la copia consolidada

- 115 archivos `.mjs` bajo `off-chain/experiments/`: 59 drivers, 28 módulos de biblioteca y 28 archivos de pruebas. `node --check`: 115/115.
- Análisis estático textual de imports relativos: 333 aristas locales; ninguna ruta inexistente ni ciclo detectado. No es análisis exhaustivo de imports dinámicos ni prueba de seguridad.
- Pruebas de los siete módulos extraídos, por archivo, Node v22.16.0: 14 + 9 + 8 + 9 + 10 + 9 + 9 = 68/68 PASS. Sin consultas a redes Cardano ni ejecución de drivers de envío. No se reejecutó Aiken ni la regresión completa en esta copia.
- Comparación de bytes con el ZIP de traspaso: 32 drivers existentes modificados; 235 archivos de `spec/` y 35 de `on-chain/` del ZIP permanecen idénticos en la reconstrucción. El blueprint archivado conserva SHA-256 `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`. Esto no afirma igualdad con los cambios locales posteriores al ZIP.

## Auditoría técnica y límites

| Criterio | Resultado y límite |
|---|---|
| Arquitectura | Siete auxiliares de alcance concreto, dependencias acíclicas observadas; AE y GM no implementados ni importados. No existe todavía una API productiva SP. |
| Contratos | Se preservan las variantes experimentales; los tests aportan evidencia de regresión, no equivalencia formal de todos los drivers. |
| Seguridad | El lector rechaza redirecciones; la identidad de red no se acredita sólo por prefijo de credencial. Se conserva el control de red de los drivers. El marcador exclusivo no se sustituye por la escritura ordinaria de informes. |
| Sintaxis | Todos los archivos experimentales pasan el parser de Node. Persiste código compacto en drivers históricos; mejorar al intervenir sobre responsabilidades concretas. |
| Fan-out | La extracción no añade llamadas deliberadamente. El lector común permite hasta diez páginas por dirección y el polling puede repetir snapshots amplios. No se ha medido el fan-out interno del SDK ni el costo productivo. |
| SQL | No aplica a los módulos revisados; costo interno del indexador desconocido. |
| Latencia | Timeout REST de 15 s por llamada y polling de 5 s; plazo de observación blando. Sin p95/p99 de servicio ni benchmark nuevo. |
| Concurrencia | No se añade estado global de coordinación. Los informes ordinarios siguen siendo de escritor único; `.tmp` fijo y renombrado no garantizan exclusión ni durabilidad ante caída. |
| Complejidad | Menor duplicación estructural. La detección de referencias duplicadas usa un conjunto; el ordenamiento de snapshots mantiene costo de ordenamiento. No se atribuye mejora de throughput ni ExUnits. |

## Hallazgos que orientan GF-CON-001

1. **Predecesor compartido del registro de órdenes.** `settlement.ak:validate_batch` consume el predecesor; `order_registry.ak:validate_receipt` preserva su identidad y cambia el enlace. Dos liquidaciones económicamente disjuntas pueden competir por el mismo UTxO de registro. El ancla financiera no es global. No asumir que `ORDERS` es el único nodo consumido en todos los casos.
2. **Raíz compartida.** `commitment.ak:validate_registration` consume y recrea PROJECT. `need.ak:validate_need_registration` y `settlement.ak:validate_batch` leen PROJECT como referencia. Evaluar conflicto escritura/lectura por referencias obsoletas, distinguiéndolo de dos lecturas concurrentes. El futuro cierre deberá revalidar la fase.
3. **Recursos de infraestructura.** Un pagador compartido puede seleccionar el mismo UTxO de fondeo aun con estados económicos disjuntos. El colateral debe analizarse por separado: referenciarlo no implica consumirlo en una transacción válida.
4. **Idempotencia y recuperación operativa.** Los scripts de envío Preprod usan marcadores exclusivos por experimento y revalidan candidatos; no son un coordinador multiinstancia ni un lock distribuido por UTxO. Una observación ausente o un timeout no demuestran que el envío no ocurrió. No reenviar ni reconstruir automáticamente; preservar el hash conocido, consentimiento y evidencia.
5. **H-08-B-01.** La reobservación P9-B08 resolvió la discrepancia en la evidencia, no en la implementación general del conciliador. Separar igualdad financiera de coherencia de inclusión; conservar ambas observaciones sin atribuir retrospectivamente una causa no demostrada. Usar los dos JSON originales como regresión.
6. **Cierre financiero bloqueante para producción.** `project.ak` no expone `beginClosing`, `refund` ni `finishClosing` y `types.ak` no declara sus acciones. No confundir tipos de fase ni aritmética de estados con transiciones implementadas. Preservar SP-I07, SP-I09 y separación principal/depósito/comisión.

## Matriz inicial de concurrencia (hipótesis, no resultados)

| Caso | Variable aislada | Expectativa que se debe comprobar |
|---|---|---|
| CON-01 | Compromisos, necesidades, predecesores y fondeo disjuntos; referencias comunes | Sin conflicto por consumo entre ambos candidatos, si la línea base permanece vigente. |
| CON-02 | Mismo compromiso, necesidades distintas | Sólo uno de los candidatos que consume esa versión puede prosperar. |
| CON-03 | Misma necesidad, compromisos distintos | Igual exclusión por versión; revalidar cobertura restante. |
| CON-04 | Mismo predecesor de orden, finanzas disjuntas | Contención no financiera por registro. |
| CON-05 | Mismo UTxO de fondeo, resto disjunto | Contención de infraestructura. |
| CON-06 | PROJECT consumido por registro y leído por liquidación | Analizar ambos órdenes de ejecución y referencia obsoleta. |
| CON-07 | Envío incierto, misma identidad económica | Conciliar el hash conocido; cero reenvíos automáticos. |
| CON-08 | Igualdad de contenido pero metadatos de inclusión incompatibles | Resultado pendiente de coherencia; no marcar finalidad. |

Primero análisis offline de conjuntos de entradas, referencias y colateral; después diseño de pruebas controladas y decisión explícita antes de cualquier envío. Registrar conflictos, relecturas, reconstrucciones, nuevas firmas, latencia por etapa, resultados negativos y alcance de observación. No usar un lock global como solución predeterminada. Las pruebas sintéticas no sustituyen la observación del ledger. Los casos de cierre concurrente quedan ligados a la implementación de cierre.

## Puerta de salida

Refactorización prioritaria concluida en alcance experimental; auditoría integral de seguridad y producción no concluida. No se cambian código, contratos, blueprint, lockfiles ni evidencias en GF-REF-008. Próximo trabajo: GF-CON-001, concurrencia y contención. No se autoriza uso de fondos reales ni transacciones nuevas por este informe.
