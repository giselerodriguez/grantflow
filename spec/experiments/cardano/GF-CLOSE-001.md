# GF-CLOSE-001 — Diseño de recuperación y cierre financiero

**Estado:** propuesta de diseño para el adaptador experimental ADA; no implementada ni desplegada. 11 de diciembre de 2026.

## 1. Base contractual y alcance

Fuentes del repositorio: `spec/settlement-protocol.md` v0.2, §§2–5 y SP-T10–13; `spec/governance-model.md` v0.2, §§7, 9 (autoridad y titularidad); `spec/integration-contracts.md` v0.1, §§ de ejecución y cierre, INT-T18–19; `spec/cardano-architecture.md` v0.1, §§4–5, 7, 9. La arquitectura de referencia ya propone el contador autenticado y el retiro terminal. Se conserva SP-I01–I10 y la independencia de AE, GM y SP. Ninguna propuesta de AE ni nueva autorización discrecional es necesaria para devolver un saldo legítimo después del cierre autorizado.

El código base inspeccionado (`types.ak`, `project_state.ak`, `project.ak`, `commitment.ak`, `settlement_state.ak`, `settlement_outputs.ak`, `settlement.ak`, `order_registry.ak`, `identity.ak`) ya define las fases, el contador `live_commitments`, el titular `funder`, la custodia exacta y la autenticación de la raíz abierta. La creación incrementa el contador exactamente en uno. No hay ramas de cierre, devolución ni quema terminal. `valid_root` exige `Open`; no se relajará ese contrato para los consumidores existentes.

Sólo se especifica el perfil experimental de ADA y acuerdos inmutables. No se introducen reservas, devoluciones de pagos ya ejecutados, disputas ni recuperación de envíos accidentales. No hay cambio de script desplegado, blueprint histórico o evidencia de P0–P9 en esta unidad.

## 2. Decisiones de perfil propuestas

- **Autoridad de inicio:** para proyectos nuevos de este perfil experimental, la clave `opener` será también autoridad de inicio de cierre si esa facultad queda expresamente acordada desde la apertura. No es una regla universal del GM ni una facultad implícita del operador. El hash del acuerdo no demuestra por sí mismo sus cláusulas. La futura integración deberá autenticar la selección de autoridades. No se puede atribuir retrospectivamente esta facultad a los proyectos históricos.
- **Devolución:** cualquiera puede construir y financiar la transacción después del inicio legítimo del cierre. No se exige firma del opener ni del funder como condición adicional del derecho. El destino completo es `address.from_verification_key(funder)` (sin credencial de stake), consistente con el modelo de claves de pago del prototipo.
- **Depósito de compromiso:** para el perfil nuevo, se propone pactar al registrar que el depósito se entregará al funder al retirar el estado, aunque otro actor financie la transacción. El aportante técnico debe aceptar ese destino; no se deduce propiedad a partir de las entradas. No se afirma que tal pacto exista en campañas anteriores. Si se requiere un titular distinto por compromiso, el esquema debe representarlo y autenticarlo; no se resolverá con una heurística off-chain.
- **Otros depósitos:** raíz, necesidades, registros, recibos y reference scripts quedan fuera de la operación de retiro de compromiso. No se confunden con principal. Su recuperación requiere un destino acordado y un diseño independiente que conserve autenticidad e historial. Closed no significa que todos los UTxOs técnicos hayan desaparecido.
- **Composición inicial:** una operación de cierre de un proyecto por transacción; un compromiso por devolución o retiro terminal. Es una restricción del primer adaptador, no del SP abstracto. El retiro unitario permite progreso incremental sin introducir validación global de lotes todavía. El retiro por lotes se estudiará si costo/contención justifican ampliarlo.
- **Versionado:** nuevas acciones al final de los tipos de redeemer existentes; no reordenar constructores históricos. Conservar el significado de los campos actuales y los dominios de identidad. No afirmar compatibilidad binaria sin contrastar blueprint y CBOR. Cambiar el código modifica el hash de script y las políticas derivadas. No abrir un proyecto ni migrar fondos sin decisión expresa. El blueprint nuevo se compilará por separado y se identificará por hash antes de usarlo.

## 3. Transiciones y transacciones

| Acción | Entradas consumidas de protocolo | Referencias | Autoridad | Cambio de contador | Emisión/quema |
|---|---|---|---|---:|---|
| beginClosing | PROJECT Open | ninguna necesaria | opener acordado | 0 | ninguna |
| refund | COMMITMENT con S > 0 | PROJECT Closing | sin firma discrecional adicional | 0 | ninguna |
| retireCommitment | PROJECT Closing y un COMMITMENT con S = 0 | ninguna necesaria | abierta | -1 | exactamente -1 STT de ese compromiso |
| finishClosing | PROJECT Closing, N = 0 | ninguna necesaria | abierta | 0 | ninguna |

Cada acción autentica los estados por dirección completa de script, política, valor, token único, datum inline y campos exactos. El validador de fase abierta sigue rechazando Closing y Closed. Para las nuevas acciones se propone extraer un predicado de autenticidad de raíz independiente de fase, manteniendo `valid_root` como envoltorio que exige Open. Las ramas nuevas exigen explícitamente la fase correspondiente.

Las transacciones de cierre excluyen otros inputs de script o portadores de tokens de la política, además de los enumerados para su operación. Para el perfil inicial se restringe la composición: comprobar que los propósitos de redeemer coinciden exactamente con los spends y, si corresponde, mint propio previstos; no autorizar retiros, certificados ni otros scripts mediante una delegación implícita. Sin mint de ningún activo salvo la quema exacta del retiro. No usar el número de firmas como sustituto de autorización. Las entradas y salidas ordinarias de fondeo/cambio se permiten si no satisfacen obligaciones de protocolo mediante doble conteo. El ledger impone conservación global y las condiciones de fase 1; las pruebas sintéticas de handlers no las sustituyen.

### 3.1. Inicio

Una raíz auténtica Open consumida, con firma del opener acordado. Exactamente un sucesor auténtico con el mismo valor y el mismo dato, salvo `phase = Closing`. Preservar contador, depósito, acuerdo y versión. No consumir otros estados oficiales ni emitir/quemar STT. No liquidar ni devolver principal en esta operación. El consumo vuelve obsoletas las referencias a la raíz anterior; el indexador no constituye autorización.

### 3.2. Devolución

Autenticar una raíz Closing por referencia y un compromiso por consumo. Exigir `S > 0`, estado conservado y `R' = R + S`, `S' = 0`, `D' = D`, `C' = C`. Mantener todos los demás campos y STT, con valor del sucesor exactamente igual al depósito técnico más el STT. No se toca el contador. Un compromiso ya agotado no admite devolución cero; procede al retiro.

Una única salida de pago con destino completo del funder, valor ADA puro, sin script de referencia y datum de pago inline tipado. Propuesta de etiqueta `ClosurePayment { domain, project_policy, commitment_ref, commitment_id, amount }`, con dominio distinto para devolución y depósito; `commitment_ref` es la referencia consumida, no una referencia arbitraria del constructor. El importe etiquetado es el derecho exacto (S o depósito). La cantidad de lovelace de esa salida es `amount + supplement`, con suplemento explícito no negativo en el redeemer y financiado por fuera del principal/deposito protegido. El constructor calcula el mínimo ADA con parámetros de red y tamaño real; el validador no fija una constante de mínimo ni descuenta fees de S. El ledger verifica que la salida satisface el mínimo. Registrar el suplemento como gasto técnico, no como R. Verificar cardinalidad uno para la etiqueta exacta y rechazar otras etiquetas de cierre de la misma operación que no correspondan a la obligación. No aceptar un pago reutilizado por otra entrada, política o tipo de operación.

### 3.3. Retiro terminal

Consumir raíz Closing y exactamente un compromiso auténtico con S=0, N>0. El mint exige la quema exacta del STT de ese compromiso y nada más. Los dos spends y el mint deben enlazarse al mismo conjunto de entradas y acción esperados, sin aceptar seguidores que deleguen en una rama no validadora. Propuesta: validación global única en el spend de PROJECT; compromiso y mint autentican el ancla, su política, el redeemer exacto y la pertenencia de la entrada/token a la acción. No repetir validación global sin razón.

El único sucesor de raíz conserva valor y campos excepto `live_commitments = N-1`. No hay sucesor del compromiso ni salida con su STT. Pagar su depósito íntegro al destino pactado (sección 2), con etiqueta y suplemento técnico separado. No pagar principal al retirar, no descontar comisiones del depósito, no borrar necesidades ni recibos. El historial de la transacción y los datums previos conservan evidencia del compromiso retirado; no se presume un archivo de indexación completo.

### 3.4. Finalización

Consumir raíz auténtica Closing con N=0. Sucesor único, mismo valor y campos salvo `phase = Closed`. Sin emisión/quema, sin nuevos movimientos financieros y sin firma discrecional adicional. Closed es terminal para las operaciones de principal. No requiere enumerar necesidades, recibos ni compromisos en un indexador. No se permite reabrir.

## 4. Obligaciones de demostración

Invariante del contador: N es la cardinalidad de estados COMMITMENT auténticos vivos de esa política, no el número de saldos positivos. Base: apertura N=0 sin compromiso; paso de registro: +1 y un nuevo STT auténtico; liquidación y devolución: mismo conjunto de STT; retiro terminal: -1 y exactamente una quema de compromiso con S=0; cambio de fase: mismo conjunto. Deben comprobarse todas las ramas mint y spend, las rutas alternativas y la composición real de handlers. Si se cumple esa inducción, N=0 implica ausencia de principal registrado, no ausencia de UTxOs accidentales. Esta es una obligación de prueba, no un resultado ya demostrado.

La ecuación C=D+R+S se preserva antes de retirar. El retiro sólo elimina un estado con S=0; conservar su contabilidad histórica. La autenticidad de la raíz y la continuidad de los STT son condiciones esenciales: un datum de aspecto correcto no prueba la titularidad. La autenticación de compromiso existente debe auditarse también frente a tokens y datums de otros roles. No se añade ningún camino genérico de actualización/borrado.

## 5. Matriz de aceptación (pendiente de ejecución)

| Unidad | Positivos | Negativos/adversariales |
|---|---|---|
| CLOSE-002 | N=0 y N>0; firma correcta; sólo fase cambia | firma ausente/ajena, raíz falsa, fase incorrecta, cambio de contador/acuerdo/depósito, STT extra/ausente, successor duplicado, quema/emisión o entrada de script extra |
| CLOSE-003 | saldo total/parcial previamente desembolsado, devolución por tercero sin veto, saldo diminuto con suplemento | proyecto Open/Closed/falso/ajeno, saldo cero, destino o stake distintos, underpayment, doble satisfacción, etiqueta incorrecta/duplicada, cambio de D/C/R/STT, comisión deducida, intento de repetir desde sucesor agotado |
| CLOSE-004 | agotado por liquidación o devolución, mantenimiento por tercero, N=1 y N>1 | S>0, N=0, contador incorrecto, quema faltante/extra/ajena, token de necesidad o registro, pago de depósito incorrecto, ancla o redeemer alternativo, dos retiros por el mismo estado |
| CLOSE-005 | N=0 tras retiro; proyecto vacío; sin firma discrecional | N>0 incluso si saldos son cero, Open/Closed, reapertura, mutación de raíz, mint o input extra |
| Integración | apertura, registro, liquidación, inicio, devolución, retiro, finalización; conservación y evidencia | liquidación/registro con raíz obsoleta o Closing/Closed, carrera inicio/liquidación, devoluciones disjuntas, dos retiros con misma raíz, reintento/replay y fallo de una rama sin efectos financieros parciales |

Probar handlers individualmente y en composición. Usar casos negativos que muten una condición por vez, y adversariales combinados. No contar resultados esperados como pruebas ejecutadas. Los escenarios R1/R2 de CON-005 sobre ledger siguen pendientes; aprovechar la próxima infraestructura sólo si las operaciones y condiciones son comparables y existe autorización expresa.

## 6. Criterios técnicos y límites

- Arquitectura: predicados puros separados de autenticación y de efectos del constructor; usar infraestructura off-chain existente. No crear un AE/GM dentro de SP ni un framework de transición genérico.
- Contratos: conservar SP-I01–I10; `retireCommitment` es mantenimiento del adaptador, no una octava operación financiera abstracta. Sintaxis legible, nombres en inglés, comentarios en español; sin cambios de estilo masivos.
- Seguridad: autenticar cada estado, enlazar mint/spend, comprobar valor, etiquetas y direcciones completas, evitar mint alternativo y doble satisfacción. No equiparar pruebas unitarias con seguridad demostrada.
- Fan-out: cada devolución usa una raíz y un compromiso; retiro usa raíz y compromiso; finalización sólo raíz. Son conjuntos lógicos de estados, no conteos medidos de REST. No enumerar todo el proyecto para probar ausencia. Las búsquedas de outputs se acotan al contenido de la transacción.
- SQL: no aplica a este adaptador. Latencia y ExUnits: pendientes de medición; no inventar p95/p99. Medir comisiones, depósitos, suplementos y costos de mantenimiento por separado.
- Concurrencia: refunds de compromisos distintos pueden compartir lectura de raíz; retiro serializa la raíz y puede invalidar devoluciones construidas con referencia anterior. Reconstruir y revalidar tras conflicto, nunca reenviar a ciegas. No locks globales de aplicación. No garantía de progreso sin un actor que financie las comisiones y una red operativa.
- Complejidad: contador O(1) en tamaño de estado respecto a N (excepto representación entera); el costo de mantenimiento unitario total crece con N. Los recorridos de inputs/outputs y el costo real Plutus se medirán. No ampliar a lotes sin beneficio justificado.

## 7. Próximos cambios

CLOSE-002: inicio autorizado, autenticación de raíz por fase y pruebas focalizadas. CLOSE-003: transición pura de devolución y handler, pago etiquetado. CLOSE-004: retiro terminal con delegación exacta; CLOSE-005: finalización y composición. CLOSE-006: construcción off-chain offline. CLOSE-007: experimentación y auditoría. Cada unidad tiene commit propio, pruebas focalizadas visibles y CI; no se ejecutan campañas históricas de nuevo.

**Resultado de CLOSE-001:** revisión documental y estática del diseño; no cambios a código ni mediciones nuevas. Pendiente acuerdo sobre autoridad y depósito del perfil nuevo. La custodia histórica sigue bajo su script original sin camino de recuperación incorporado; un nuevo script no puede liberar automáticamente estados antiguos.

Referencias de diseño externas consultadas: [Aiken common design patterns](https://aiken-lang.org/fundamentals/common-design-patterns), [Cardano protocol parameters](https://docs.cardano.org/about-cardano/explore-more/parameter-guide), [cardano-dev-skills/write-validator](https://github.com/cardano-foundation/cardano-dev-skills/tree/main/skills/write-validator).
