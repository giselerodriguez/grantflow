# GF-CLOSE-005 — Finalización del cierre financiero

Estado: implementación y revisión estática, pruebas Aiken pendientes de ejecución. Sin compilación de blueprint ni envío al ledger.

## Contrato

`FinishClosing` implementa `finishClosing` del SP: una raíz auténtica en Closing, con N=0, se consume y se reemplaza por la misma raíz en Closed. No exige firma del opener ni de los financiadores. La financiación ordinaria y las firmas que el ledger exige para sus entradas permanecen necesarias. No se admite otro spend protegido, otro redeemer, emisión, quema, certificado, retiro de recompensas, voto ni propuesta. Se conserva el NFT, dirección exacta, valor, acuerdo, versión, contador y depósito de PROJECT; no se libera ningún otro depósito. No modifica datums ni índices anteriores del ABI: el nuevo constructor de spend se agrega al final (índice 8). No se modifica la política mint.

## Revisión inductiva del contador

Para estados legítimamente alcanzables de una única política de proyecto (semilla one-shot, dominios de token separados, resistencia a colisiones de Blake2b-256 y validación efectiva de todos los propósitos del ledger), sea N el contador y K el número de compromisos auténticos vivos. Se inspeccionaron `project_state.ak`, `commitment.ak`, `need.ak`, `settlement.ak`, `settlement_participants.ak`, `settlement_outputs.ak`, `closure.ak`, `retirement.ak` y el despacho `project.ak`.

| Operación | Condición y control | Variación N | Variación K |
|---|---|---:|---:|
| OpenProject | Semilla consumida y raíz exacta Open, contador cero; mint raíz y centinelas | inicial 0 | inicial 0 |
| RegisterCommitment | Raíz Open consumida, emisión exacta del nombre derivado de su referencia, sucesor N+1 y nuevo compromiso con valor exacto | +1 | +1 |
| RegisterNeed | Raíz Open por referencia, emisión de tokens de necesidad y registro; una sola entrada de la política, predecesor autenticado | 0 | 0 |
| BatchSettlement | Raíz Open por referencia; ancla valida participantes, sucesores y receipt; seguidores delegan al ancla | 0 | 0 |
| BeginClosing | Raíz Open consumida, autorización opener, sucesor Closing exacto | 0 | 0 |
| Refund | Raíz Closing por referencia, compromiso auténtico, saldo íntegramente devuelto y token conservado | 0 | 0 |
| RetireCommitment | Raíz Closing consumida, compromiso auténtico con saldo cero; quema exacta, sucesor N-1, follower y mint vinculados | -1 | -1 |
| FinishClosing | Raíz Closing consumida, N=0; sucesor Closed exacto | 0 | 0 |

La base y cada paso preservan N=K bajo las hipótesis anteriores. Los seguidores no autorizan transiciones independientes: las ramas de liquidación y retiro obligan a ejecutar el ancla de la misma política; registro de compromiso y de necesidad dependen de la emisión validada. Las ramas que registran y liquidan exigen Open; no existe una transición de salida desde Closed. Por tanto N=0 implica K=0 y, por la conservación y la exigencia de saldo cero antes de retirar, ausencia de principal registrado pendiente. Un contador aislado no prueba esta propiedad si se parte de un datum fabricado. Esta es una revisión argumentada de las ramas, no una verificación formal exhaustiva ni una prueba de aceptación del ledger. No cubre ADA accidental ni depósitos técnicos residuales de raíz, necesidades, registros o receipts.

## Pruebas incorporadas

31 casos en `project_finish_closing_test.ak` (4 positivos y 27 adversariales), y un positivo adicional en `project_retirement_test.ak` (39 casos totales en ese módulo). Se comprueban fase, contador positivo/negativo, acuerdo, versión, autenticidad, composición, mint, sucesores duplicados, depósito, dirección/stake y ausencia de firma discrecional. Dos secuencias usan las salidas de transacciones sintéticas anteriores: BeginClosing seguido de FinishClosing y retiro del último compromiso seguido de FinishClosing. La segunda ejecuta los tres handlers del retiro antes de consumir el sucesor. No son nuevas transacciones on-chain. Ejecutar por módulo; CI ejecuta la regresión restante y las pruebas de BeginClosing afectadas por el helper compartido.

## Criterios técnicos

Arquitectura: reutilización de `validate_phase_successor` dentro de closure, sin nuevos módulos productivos. Contratos: SP-I09 e I10; SP-T12 y T13. Seguridad: raíz auténtica y contador cero, composición aislada, conservación exacta y estado terminal. Fan-out: una entrada y una salida de protocolo; no consulta externa. SQL: no aplica. Latencia: ExUnits no medidos. Concurrencia: consumo de PROJECT serializa la finalización; no lock global. Complejidad: recorridos lineales en entradas/salidas del contexto (y activos inspeccionados), independiente del número histórico de compromisos; sin dependencias nuevas. Sintaxis revisada estáticamente; no se dispone de Aiken en el entorno de preparación.

## Límites

No se ha regenerado el blueprint ni desplegado el script. El nuevo hash del validador no permite utilizar automáticamente los estados de los proyectos históricos. El ciclo financiero del principal y los depósitos de compromisos tiene ahora las transiciones on-chain previstas, pendiente de pruebas y de construcción off-chain. No se pretende liberar otros depósitos ni certificar producción. Quedan pendientes la validación efectiva sobre Cardano y las pruebas de concurrencia de ledger acordadas en CON-005.
