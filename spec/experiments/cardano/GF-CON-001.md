# GF-CON-001 — Huella física y contención de candidatos

Estado: análisis offline y pruebas del modelo; no ensayo de concurrencia sobre el ledger.

## Contrato y alcance

SP-I02, SP-I03, SP-I06, SP-I08 y la sección 6 de `spec/settlement-protocol.md` exigen conservación, cobertura acotada, protección contra replay y revalidación atómica. Este módulo analiza únicamente referencias físicas de entradas de dos candidatos sobre la misma red y línea base; no sustituye los validadores, ni demuestra factibilidad financiera, autorización, disponibilidad actual de entradas o admisión por mempool.

Una transacción exitosa consume sus entradas de gasto. Una entrada de referencia permanece disponible mientras no se consuma su UTxO. El colateral se analiza aparte: puede consumirse en la rama de fallo de fase 2 incluida en el ledger, no por un rechazo de fase 1 ni por una consulta/evaluación offline. Fuentes: [CIP-31](https://cips.cardano.org/cip/CIP-31), [CIP-40](https://cips.cardano.org/cip/CIP-40), [Cardano Blueprint — validity](https://cardano-scaling.github.io/cardano-blueprint/ledger/state-transition/validity.html).

`transaction-contention.mjs` recibe tres conjuntos explícitos (`spending`, `references`, `collateral`) por candidato. Indexa por hash de transacción e índice de salida, valida representación y duplicados por conjunto, conserva roles múltiples y devuelve recursos compartidos e impedimentos direccionales. No valida toda la sintaxis del ledger ni el contexto de red: ambos candidatos deben pertenecer al mismo contexto por precondición. Una dirección sin impedimentos no implica ejecución válida. No es un scheduler ni introduce locks, reservas o reintentos. El resultado no es autorización para firmar o enviar.

## Matriz de pruebas sintéticas

| Caso | Único recurso de conflicto normal | A antes de B | B antes de A |
|---|---|---|---|
| CON-01 | Ninguno; PROJECT y script compartidos en lectura | Sin impedimento físico | Sin impedimento físico |
| CON-02 | Compromiso | B obsoleto | A obsoleto |
| CON-03 | Necesidad | B obsoleto | A obsoleto |
| CON-04 | Predecesor del registro | B obsoleto | A obsoleto |
| CON-05 | Fondeo | B obsoleto | A obsoleto |
| CON-06 | PROJECT; A registra, B liquida | B obsoleto | Sin impedimento físico |

Se prueba además colateral compartido, gasto de colateral ajeno, dependencias cruzadas, identidad física, entradas malformadas, roles múltiples e inmutabilidad de las huellas. No se construyeron ni evaluaron nuevos candidatos Cardano para estos casos. CON-07 (envío incierto) y CON-08 (coherencia de inclusión) requieren controles específicos adicionales, no están aprobados por este módulo.

## Contraste con evidencia P9-C

Archivo: `runs/preprod-saturation-sweep-2026-12-11T21-18-27-652Z.json`; SHA-256 `420cbfec75eee92f5cdee44e400cedde8f8662eb37455042b270cedd6d7940c4` verificado. Se usó la evidencia original sin cambiarla.

- 37 definiciones sobre la misma base congelada; 28 candidatos construidos y 9 intermedios detenidos por guard de ExUnits. Todos sin firma ni envío según el informe archivado.
- 37 hashes de contenido económico distintos y un único nombre de NFT de recibo. No representan 37 órdenes independientes.
- 666 pares no ordenados de definiciones (378 pares entre candidatos construidos). Todos comparten predecesor y fondeo; se detectan impedimentos físicos en ambos sentidos. El colateral compartido también se detecta como riesgo condicional, no como conflicto normal por sí solo.
- Todas las referencias declaradas pertenecen al snapshot inicial archivado. Tres referencias de participantes son comunes a las 37 definiciones.
- Contraste adicional ejecutado en la copia de análisis: se reutilizó exclusivamente la función `decode` del auditor `preprod-cofunding-audit.mjs` con su aserción `check`, en un script temporal externo al repositorio. Se verificaron 37/37 SHA-256 de CBOR y 111/111 conjuntos del cuerpo (claves 0, 13 y 18) contra las definiciones, incluyendo los candidatos intermedios. No se recalcularon los hashes Blake2b del protocolo ni los presupuestos Plutus en este control.

Estos son resultados derivados de artefactos históricos, no 666 transacciones, mediciones de contención real o observaciones nuevas de red. La matriz P9-C no aísla el efecto del registro, del fondeo ni de la identidad económica: el aislamiento sólo se ensaya en el modelo sintético de este hito.

## Auditoría técnica

- Arquitectura y sintaxis: función pura, sin imports externos, dependencias de red ni conocimiento de AE o GM; separada de los constructores y validadores.
- Contratos y seguridad: sólo identifica obsolescencia física bajo el modelo declarado. No infiere que una orden nueva sea económicamente distinta por tener otro txHash. No modifica autorizaciones, evidencias, contratos ni blueprint.
- Fan-out: cero consultas externas y escrituras del módulo. El test de archivo lee una evidencia una sola vez; no es un patrón para la ruta de ejecución productiva.
- SQL: no aplica. Latencia: sin benchmark ni percentiles de servicio. Complejidad: O(n+m) esperada en tiempo y espacio por par con mapas y conjuntos, siendo n y m cantidades de entradas por rol. El barrido de k candidatos tiene k(k-1)/2 comparaciones por diseño experimental; no se propone como coordinador productivo.
- Concurrencia: no hay locks ni estado mutable compartido. La coordinación de múltiples procesos, la recuperación tras caída, la renovación de referencias y la validez económica posterior siguen pendientes. No se introducen reintentos automáticos.

## Reproducción

Desde `off-chain`: `node --test --test-reporter=spec experiments/tests/transaction-contention.test.mjs`.

Resultado ejecutado en la copia reconstruida, Node 22.16.0: 14/14 pruebas, 2/2 archivos con sintaxis válida. No se ejecutaron drivers de envío, Aiken, campañas de red ni regresión completa. CI verificará el entorno objetivo Node 24.

## Siguiente decisión

Resolver CON-07/08 con pruebas de reobservación y recuperación de hash conocido, incluyendo H-08-B-01 y conservación de las dos evidencias de P9-B08. Después diseñar un ensayo controlado que distinga recursos compartidos de órdenes realmente independientes, con identidades distintas, fondos separados y predecesores distintos cuando corresponda. No firmar ni enviar sin autorización expresa. No usar un lock global por defecto; no prometer paralelismo a partir de ausencia de intersección física.
