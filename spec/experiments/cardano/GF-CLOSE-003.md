# GF-CLOSE-003 — Devolución íntegra de principal

Fecha: 2026-12-11. Implementación incremental del diseño CLOSE-001 sobre CLOSE-002. No desplegada.

## Contrato

- `Refund(Int)` se agrega al final de `ProjectSpendAction`; el entero representa suplemento técnico externo en lovelace. Se mantienen los índices de constructores anteriores. No se cambia `ProjectMintAction` ni los datums existentes.
- Se autentica el compromiso consumido por su dirección, STT, datum, política y valor exacto, reutilizando `valid_commitment_output`. La única raíz de esta política por referencia debe ser auténtica, Closing y con contador positivo. El predicado `valid_root` sigue exigiendo Open para las operaciones anteriores.
- S>0; R'=R+S; S'=0; C'=C y D'=D. Todos los demás campos se mantienen. El sucesor conserva depósito técnico íntegro y STT. No se retira el compromiso ni se reduce N.
- No se exige firma discrecional de opener ni funder. Fondeo ordinario externo permitido. Una única entrada protegida, un único propósito spend exacto, sin mint, certificados, votos, retiros ni propuestas.
- Pago ADA puro a `address.from_verification_key(funder)` (sin stake), sin script de referencia, con datum inline `ClosurePayment` de dominio `GRANTFLOW/REFUND/V1`, política, referencia consumida, identidad y cantidad S. Debe existir exactamente una etiqueta tipada para esta política y referencia, y coincidir íntegramente. Etiquetas ajenas no sustituyen la obligación; datums no correspondientes no se tratan como etiquetas. Suplemento >=0; valor exacto S+suplemento. El ledger verifica conservación global, mínimo ADA y comisiones.

## Implementación y revisión

`project_state.ak` comparte autenticación por fase; la interfaz Open existente se conserva. `settlement_state.ak` concentra la transición pura. `closure.ak` comparte la restricción de composición con BeginClosing y valida referencia, sucesor y pago. `project.ak` despacha Refund. Sin dependencias nuevas ni modificaciones de blueprint, lockfiles o evidencia histórica.

35 pruebas nuevas de handler: 4 positivas y 31 adversariales; incluyen devolución por tercero, totalidad sin desembolsos, saldo de un lovelace con suplemento, reordenamiento de salidas, fase incorrecta, raíz ausente/falsa/duplicada/consumida, contador cero, replay desde agotado, token faltante, saldo/pago/etiquetas/destino/depósito alterados, composición indebida y mint no autorizado. Las pruebas son contextos sintéticos; algunas mutaciones violan también fase 1. No constituyen una demostración formal de la inducción de N.

## Criterios técnicos

- Arquitectura: predicado puro separado de autenticación, pago y despacho; ningún AE o GM importado.
- Seguridad/contratos: conservación, pago etiquetado, autorización no discrecional después del cierre y continuidad del token; prohibición de composición con otros gastos de script. La autenticidad depende de la continuidad de la política y del ledger.
- Fan-out: una entrada de protocolo, una raíz referenciada, un sucesor y un pago; no hay enumeración global ni consultas externas desde el validador. Son conteos derivados, no mediciones REST.
- SQL: no aplica. Latencia, ExUnits y fee: pendientes. No hay p95/p99 medidos.
- Concurrencia: devoluciones de compromisos distintos pueden compartir la raíz; una actualización de raíz invalida candidatos antiguos. La política actual no agrupa devoluciones en un mismo tx.
- Complejidad: número constante de recorridos de listas de inputs, referencias, outputs y activos; el coste de decodificar datums/valores depende de su tamaño. No inferir presupuesto Plutus a partir de la complejidad.

## Estado de validación

Revisión estática del diff, estructura de constructores y casos de prueba. Compilación, ejecución de los 35 tests y regresión en CI pendientes en el momento de crear esta entrega. No hay compilador Aiken disponible en el entorno de preparación. No se firmaron ni enviaron transacciones. No regenerar ni desplegar blueprint antes de cerrar el ciclo y acordar la campaña.

Siguiente: CLOSE-004, retiro terminal con quema exacta, pago del depósito pactado y decremento autenticado. La titularidad de depósitos para proyectos nuevos debe quedar expresamente acordada; los históricos permanecen bajo el script original.
