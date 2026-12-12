# GF-FIX-002D3 — Alta y retiro terminal de compromisos vinculados

## Alcance

Incremento nominal en lovelace sobre FIX-002D2. El código incorpora ramas de emisión y retiro del compromiso cooperativo; no es una autorización de despliegue. Los contratos de contabilidad dual, vencimientos independientes, depósitos ampliables y desmantelamiento siguen pendientes. La autoridad del opener todavía es necesaria para iniciar Closing. No se considera satisfecha la garantía ECON-I13.

## Alta

`RegisterLinkedCommitment(LinkedCommitmentTerms)` (mint índice 6) y `RegisterLinkedCommitmentState` (spend índice 11). Se consume una raíz Open auténtica y se referencia un acuerdo auténtico de la misma política. El financiador derivado del acuerdo y el opener firman. El capital y el depósito son estrictamente positivos, el valor de la salida es exactamente su suma más el NFT unitario. Se deriva el nombre del NFT de la referencia consumida de PROJECT en dominio propio. La emisión global es exacta y el sucesor de PROJECT preserva todos los campos excepto el incremento unitario del contador. La única entrada protegida consumida es PROJECT; el acuerdo no se gasta ni se modifica. Depositar capital no consume presupuesto de desembolsos: incluso un acuerdo agotado conserva su consumo y no adquiere nuevos límites por recibir otro aporte. La validación de raíz delega en el mint exacto y éste exige la rama de raíz correspondiente.

## Retiro terminal

`RetireLinkedCommitment(target, supplement)` (spend 12), `FollowLinkedRetirement(anchor)` (spend 13) y `BurnLinkedCommitment(anchor)` (mint 7). Una raíz Closing auténtica con contador positivo actúa como ancla. Se consume exactamente un compromiso vinculado autenticado. Se quema su NFT y sólo se recrea PROJECT, con contador decrementado en una unidad. El seguidor y el mint exigen un ancla Closing consumida y el redeemer terminal exacto. No se requiere firma del financiador ni del opener en esta transición.

La salida etiquetada `GRANTFLOW/LINKED-RETIREMENT/V1` vincula proyecto, referencia consumida, identidad de compromiso, principal residual y depósito. La dirección es la clave de pago del financiador. El valor es exactamente saldo + depósito + suplemento externo no negativo, sin otros activos ni script de referencia. El titular del depósito es el financiador, de acuerdo con el perfil experimental de alta. El pago es único para la referencia y política. Si el saldo es cero se recupera únicamente el depósito más el suplemento, si existe. El historial económico no se reescribe: el recibo de la transición registra el saldo efectivamente devuelto; el acuerdo no se consume y sus contadores no se reducen. La ecuación terminal interpretada es C = D + R_terminal, donde R_terminal = R_anterior + S_anterior; el estado del compromiso se extingue, no se crea un sucesor con saldo cero. El registro antirreplay permanece intacto.

## Criterios y costos

Alta: una raíz consumida, un acuerdo referenciado, dos salidas de protocolo, dos redeemers. Retiro: raíz y compromiso consumidos, una salida de estado y una salida de pago, tres redeemers. Fondeo externo posible. No se admiten otros inputs protegidos, emisión adicional ni composición con certificados, retiros de recompensas, votos o propuestas. El contador incluye compromisos históricos y vinculados; el objetivo teórico de cierre de N compromisos vinculados es N+2 transacciones exitosas, sin incluir desmantelamiento, reintentos o fondeo. No es una medición de ledger. La raíz serializa altas y retiros; no se introduce un nuevo estado global. Las búsquedas son lineales en entradas/salidas de la transacción, más el costo de validar el presupuesto autenticado en el alta (O(K·N+K+N)). No se consulta el historial. Fan-out externo y SQL no aplican a los predicados. ExUnits, latencia p95/p99, mínimo ADA y contención efectiva aún no medidos.

## Verificación disponible

Se prepararon 28 declaraciones de prueba Aiken en `project_linked_lifecycle_test.ak`: altas, segundo depósito con consumo previo, ausencia de firmas, raíz incorrecta, acuerdo falsificado, principal insuficiente, emisión adicional, confusión de perfiles, retiro parcial/agotado, suplemento, desvío de destinatario, quema y contador incorrectos, duplicación de pago, gasto indebido del acuerdo, ausencia de ancla y composición sintética con FinishClosing. Los contextos no constituyen transacciones aceptadas por el ledger. La prueba de segundo depósito verifica que se referencia el acuerdo con consumo histórico; no constituye por sí sola una campaña de liquidación-retirada-recreación.

Comando focalizado: `aiken check --deny -m 'project_linked_lifecycle_test.{}'`. Aiken no está instalado en el entorno de preparación: compilación y ejecución de las 28 pruebas pendientes. Regresiones JavaScript ejecutadas con Node 22.16.0 en cinco invocaciones separadas: allocation-engine 46/46, allocation-limits 15/15, allocation-exchange 29/29, allocation-audit 3/3, allocation-shared 42/42 (135/135). El núcleo matemático no se modifica. No se generó blueprint ni se firmaron o transmitieron transacciones.

## Pendientes y restricciones

No desplegar esta versión ni depositar fondos. El alta y retiro se integran con los handlers, pero faltan constructores off-chain del perfil, prueba vertical completa, medición del presupuesto, recuperación por vencimiento sin depender del opener, contabilidad dual y garantías de min ADA. El retiro combinado se introduce ahora para completar la ruta de salida nominal antes de avanzar. No sustituye el desmantelamiento técnico ni modifica las rutas históricas. Los acuerdos siguen teniendo límites inmutables de momento. Las nuevas ramas agregan constructores al final del ABI histórico; el script cambia de hash al recompilar. Ninguna evidencia histórica se altera.
