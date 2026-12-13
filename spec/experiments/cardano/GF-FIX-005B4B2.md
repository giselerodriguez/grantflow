# GF-FIX-005B4B2 — Capital independiente, composición original

Estado: sonda experimental, no desplegable. Base Git local B4B1 `134ed64c571e76a468a42157aefda0c16d88cf06`; control factorial B4A. B4B1 no se incorpora a la composición L04. El código anterior, logs, contratos, AE, GM y blueprint de referencia permanecen intactos.

## Distribución y grafo

I vuelve a `issuance_dual_split_probe` (L01–03, acreditado en OPT-03). K=`capital_dual_split_probe`, sin parámetros, acepta exclusivamente `SplitCapitalForward` dentro del ABI existente `CapitalForward`; los otros constructores se rechazan. Usa exactamente `validate_capital_issue` y `capital_link` de B4A. E/S Settlement y M Maintenance se reutilizan. Primero se aplican I,K,E,M; luego C(I,K,E,M,seed,agreement_hash,manifest_hash); finalmente P(C,I,K,E,M,seed,agreement_hash,manifest_hash). La identidad de proyecto cambia; no es migración. P verifica la familia original y cinco relaciones adicionales de identidad distintas de K. No hay registro mutable ni ciclo de aplicación. La ABI de parámetros de P/C añade `capital_hash` después de `issuance_hash`; las codificaciones de redeemers y datums se conservan.

## Matriz de invariantes

| Control | Responsable | Garantía |
|---|---|---|
| Familia de seis identidades válidas y distintas | P | Mint efectivo, parámetros inmutables |
| Input propio, dirección, NFT P | C | Spend efectivo, `own_input` y `actual_policy` |
| Plan, raíz y composición exacta de L04 | P,C,K | `capital_link` completo en los tres; K fijo en P/C; tres redeemers y único Withdraw cero |
| Conservación y firmas, vigencias, versión, acuerdo | K | `validate_capital_issue` sin cambios |
| L01–03 | P,C,I según ruta | Mismos predicados y formatos que B4A; I original |
| Liquidación, mantenimiento, terminales acreditados | P,C,E,M según ruta | Ramas B4A sin cambios salvo comprobación de familia en P |
| Recuperación independiente | P/C | No se agrega Withdraw, registro activo, holder K ni firma discrecional a rutas terminales |

L04 exige exactamente los tres propósitos originales, ahora Mint(P), Spend(C), Withdraw(K). I no forma parte de los holders permitidos de L04. No se elimina ninguna condición económica ni se reduce el conjunto de controles de composición. La comparación semántica es condicional a la ejecución efectiva de los propósitos y fase 1. La familia no promete procedencia de tokens de otra política. Los especialistas genéricos no custodian capital. Registro permitido con la misma rama publish histórica; desregistro no habilitado. La sonda no cambia L05–19 ni acredita recuperación poblada.

## Diseño factorial y medidas

B4A (integrado/original), B4B1 (integrado/optimizado), B4B2 (independiente/original), B4B3 (independiente/optimizado). El runner recompone OPT-03, B4A y B4B1 y comprueba sus hashes/tamaños. Mide los seis scripts aplicados, delta individual y agregado, costo marginal respecto de OPT-03 y bytes referenciables por L04 (no tarifa real). Overhead de 267 bytes es estimación histórica; reserva 10% (14.505 B) sólo referencia experimental. Exit 0 sin bloqueo de tamaño estimado, 2 con bloqueo, 1 error. Ninguno acredita publicación completa. P/C cambian; I recupera identidad OPT-03; E/M idénticos. K añade infraestructura de referencia y registro; no implica un cuarto propósito de L04. No se miden ExUnits agregadas, p95/p99, fees reales, capital técnico ni fase 1 en este incremento. Fan-out on-chain previsto 3 propósitos L04, no se añaden consultas externas, SQL sin cambios; contención por raíz y referencia de acuerdo intactas. B4B4 debe medir publicación completa, costos marginales/total, ejecución, regresión, sondas L13/L15/L16 suficientemente representativas, seguridad y recuperación; no seleccionar arquitectura por tamaño bruto.

52 pruebas sintéticas preparadas (8 positivas, 44 adversariales), 40 adaptadas del control B4A y 12 específicas de separación (holders, sustitución I/K, alias de familia, dispatch, Withdraw extra). Las negativas de dispatch invocan K con constructor incorrecto sobre un contexto L04, no acreditan transacciones completas L01–03. No se reejecutan suites de candidatos históricos; regresión completa de P/C nuevos pendiente. No se ejecutó Aiken ni Mesh en autoría; pendiente verificación local. Si alguna prueba o integridad falla, detener. Si el runner mide bloqueo, documentar como resultado experimental. No promocionar candidato. Commits locales únicamente.
