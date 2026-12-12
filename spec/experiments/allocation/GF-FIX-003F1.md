# GF-FIX-003F1 — Proyección dual hacia AE

## Base y alcance

Base: ZIP `grantflow-main(4).zip`, SHA-256 `19f3d0afe182589c970f12014076be31d65e4b2f3ec1797ba8c4488a6993f4f2`, comentario de archivo `4356d1c44a3a2033099b5169a513df281c089a66`. El comentario identifica el commit declarado; no se comprobó contra un checkout Git independiente. No se modifica AE, SP activo, ABI, blueprint ni dependencias. F1 es la frontera de aplicación para entradas normalizadas; **no autentica UTxO, firmas, reglas, permisos, moneda, red, cotización o vigencia del ledger**. No construye una transacción ni autoriza un desembolso. F2 integrará sucesores financieros; F3 y siguientes deben resolver autenticación, ABI y evaluación vertical Aiken/Mesh con control de publicación. No desplegar.

## Contrato preparatorio `dual-snapshot/v1`

Campos estrictos (objetos planos, arrays densos, cantidades bigint):

- `project`: `policy`, `ref`, `phase` (Open), `currency` (tres letras mayúsculas, etiqueta de perfil, no certificación ISO), `Q`, `window`.
- `rate`: `ref`, `version`, `p`, `q`, `evidenceHash`, `window`. Se deriva `k` una vez; no se acepta una tasa aportada arbitrariamente.
- `authorization`: `ref`, `version`, `evidenceHash`, `window`, `authorityWindow`, `rulesWindow`. Estas dos últimas son intersecciones completas suministradas por el futuro autenticador. Perfil restringido a un contexto común de autorización y cotización. El residual global de cada necesidad y los límites por acuerdo deben estar autenticados y ser aplicables a todos los compromisos activos del acuerdo; no admite restricciones particulares por compromiso ni ventanas heterogéneas de autorización por arista. La referencia es un identificador de observación, no prueba de un UTxO real ni diseño definitivo del almacenamiento de autorizaciones.
- `txWindow`: rango candidato POSIX ms semiabierto, no reloj ni rango autenticado del ledger.
- `agreements`: `{ref,state,technicalDeposit}`, con estado puro 003D.
- `needs`: `{ref,state,technicalDeposit,authorizedResidual}`, con estado puro 003C y residual autorizado global en cuantos, no importe original. El residual no sustituye las restricciones por acuerdo.
- `commitments`: `{id,ref,projectPolicy,agreementId,funder,contributed,disbursed,refunded,balance,technicalDeposit,window}`. Cantidades nominales uint64; aporte y depósito positivos; `C=D+R+S`. Sólo candidatos normalizados por el futuro autenticador; este perfil no define alta, devolución parcial ni estado de custodia real. Se excluyen depósitos del capital asignable.
- `selectedFull`: identidades de necesidades íntegras seleccionadas explícitamente, sin duplicados.

Referencias distintas y canónicas, vínculos de proyecto y financiador, unicidad de identidades por tipo, categorías coherentes y consumos presupuestarios observados no superiores al reconocimiento histórico de cada necesidad observada. No se compara desembolso nominal con consumo presupuestario. Validación de snapshot incompleto no prueba completitud de estados. Cotas AE existentes y límites de ámbitos de 003D. Se rechaza estructura desconocida; no se interpreta ninguna regla no soportada.

## Transformación y prueba de cobertura

Exigir contención íntegra de `txWindow` en ventanas comunes; excluir acuerdos, compromisos y valoraciones fuera del rango. Rechazar selección íntegra vencida, satisfecha, no representable o con autorización insuficiente. No incorporar necesidades íntegras no seleccionadas. Para cada máximo residual presupuestario B, usar floor(B/k) una sola vez por ámbito (acuerdo, categoría, relación). Demanda AE = floor(min(demanda económica, autorización residual global)/k). Saldos nominales se conservan. Por k positivo común, las desigualdades son equivalentes; la demanda íntegra seleccionada debe además satisfacer divisibilidad exacta y cobertura total. Se devuelve diagnóstico del residual económico no representable `demand mod k`, distinto de demanda no cubierta por falta de autorización o capital.

`projectDual` produce el problema mixto y `fullProblem`, con demandas parciales fijadas a cero. Ambos son canónicos `max-flow/v2`. `prepareDualLines(snapshot,contextHash,fullSolution,solution)` reconstruye la proyección y verifica independientemente las soluciones mediante el codec/verificador existente. Si hay selección, exige primero cobertura total en `fullProblem` y después cobertura total en la solución mixta. Si no hay selección, `fullSolution=null` evita una segunda ejecución de AE. Se admite reasignar líneas siempre que no se reduzca cobertura de la selección. Si el óptimo mixto no la conserva, se rechaza; el caller puede proporcionar una extensión factible, incluso sólo las líneas de la selección con residuos mixtos correctos. No se implementa búsqueda de selección óptima ni algoritmo de extensión con cotas inferiores; no se promete optimalidad global de necesidades indivisibles. Usar `solveBounded` para entradas operativas, no `solve` sin presupuesto.

El resultado vincula referencias, versiones, destinatario, tasa y líneas exactas (lovelace, cuantos). `mathematicalStatus` califica exclusivamente la instancia proyectada. El total global reconocido es diagnóstico agregado, no contador de un estado uint256. Una propuesta vacía no es una orden. No se garantiza cabida en una transacción, ni límites de líneas ni ejecución atómica; F2/FIX-006 deben rechazar lotes fuera de perfil, no partirlos silenciosamente.

## Reproducibilidad y complejidad

Hash local SHA-256 sobre snapshot completo canónico con bigint decimal y esquema fijo, listas ordenadas por identidad, claves ordenadas, referencias y versiones incluidas, además de hashes de ambos problemas canónicos. Cambios de contexto incluso sin alterar capacidades requieren reproyección. Esta invalidación conservadora de una *instantánea de planificación* no constituye invalidación de una orden independiente autorizada por cambios ajenos; no es un hash de orden, firma, representación CBOR ni prueba de autenticidad. La futura orden tendrá dominio, red, contenido y alcance propios.

Validación y proyección lineales respecto de estados, categorías y relaciones observadas (mapas), más ordenación canónica O(n log n) y serialización/verificación del contrato existente; no recorre historia ni hace consultas. No se repite mcd por línea. Dos instancias AE como máximo en el flujo normal con selección; una sin selección; no se incluye tiempo del solver en el costo de proyección. p95/p99, SQL y contención real pendientes. No se introducen locks o UTxO globales.

## Evidencia

Node 22.16.0, 68 pruebas nuevas de `dual-projection.test.mjs`, más 439 regresiones en siete archivos individuales (507 total). Enumeraciones independientes: 6000 instancias de un acuerdo con dos fuentes/demandas y 1875 de dos acuerdos con una necesidad (7875 total). Se comprueban sucesores económicos puros mediante 003C/D en un escenario vertical; no se acredita composición de handlers ni identidad de implementaciones Aiken. Caso adversarial: un óptimo mixto puede sacrificar una necesidad íntegra seleccionada y debe rechazarse aunque la selección sola resulte factible. No Aiken/Mesh ejecutados; no se requiere modificación on-chain para F1. Ninguna firma, envío ni consulta de red.
