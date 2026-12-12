# GF-FIX-004A — Auditoría estática de recuperación y titularidad

**Estado:** RECOVERY_STATIC_AUDIT_VALIDATED. No desplegar.

Base inspeccionada: snapshot `692a1370ea8351d3071868dc1482c67404b6f3df` (F4D1) y tres fuentes del delta F4D2. La consolidación Git de F4D2 debe verificarse localmente. No se cambia código, ABI, blueprint, evidencia histórica ni dependencias. El inventario de fuentes y huellas está en `../allocation/runs/GF-FIX-004A-source-inventory.json`.

## 1. Contrato vinculante

GF-ECON-001 §§8–10, ECON-I02/I04/I06/I07/I08/I12/I13/I14/I15 y GF-CLOSE-001 son la base. La regla posterior de ECON-001 prevalece sobre el diseño nominal de cierre: recuperación independiente por vencimiento; proyecto abierto no es impedimento; cierre por vencimiento sin firma discrecional. No se exige una nueva orden, cotización, valoración, autorización de pago ni resolución AE para devolver saldo legítimo. Un pago ejecutado no se revierte. Cierre financiero no equivale a desmantelamiento.

El roadmap contractual distingue FIX-004 (recuperación, mínimos ADA, suplementos, titularidad) y FIX-005 (retiro combinado, desmantelamiento e irreversibilidad). El alcance de este documento conserva esa separación. No se redefine FIX-006/007 aquí.

## 2. Hallazgos y evidencia directa

| ID | Severidad para fondos reales | Evidencia | Consecuencia |
|---|---|---|---|
| R01 | Bloqueante | `project_dual_paired_probe.ak`, `dual_forwarding.ak`, `dual_split_forwarding.ak`: sólo ExecuteDualOrder/FollowDualOrder/RecordDualOrder | No existe transición de recuperación dual; la vía nominal no es compatible con esos datums/política. |
| R02 | Bloqueante | `dual_settlement.ak`: DualCommitment y AgreementPosition; `dual_authorization.ak`: AuthorizedNeed; `dual_order_io.ak`: DualProjectContext | Cuatro tipos tienen depósito pero carecen de titular técnico explícito. Funder, autoridad y recipient no son sustitutos. |
| R03 | Bloqueante | `dual_order_io.ak`: emisión única pendiente; `dual_custody.ak`: representación exacta no certifica procedencia; `dual_receipt.ak`: emisión de centinela pendiente | Autenticidad y contador requieren alta única y conservación de transiciones. No confiar en un contador o NFT sintético para certificar cierre. |
| R04 | Alta | `dual_time.ak`: ledger_expiry_time_reached; `dual-time.mjs`: ledgerExpiryTimeReached; `linked_lifecycle.ak`: retiro exige Closing | Existe predicado temporal, no derecho ejecutable. No reutilizar valid_commitment de liquidación para recuperar: exige vigencia vigente, justo lo contrario del camino vencido. |
| R05 | Alta operativa | `modular-publication-check.mjs`: salida de clave enterprise, ADA + código; C5G y C5H | El titular de clave puede gastar su copia; referencia obsoleta no revoca autorización. Reponer/replicar por hash, no confiar en una dirección de proveedor como prueba de disponibilidad. |
| R06 | Bloqueante para devolución de depósito de registro | `settlement_dual_paired_probe.ak`: publish acepta RegisterCredential Script y rechaza el resto | No hay desregistro autorizado. Credencial compartible por hash; cerrar un proyecto no demuestra ausencia de otros usuarios. |
| R07 | Alta | `dual_order_io.ak`: pagos exactos; `dual_custody.ak`: depósitos fijos; F4D2 comprueba min-ADA | Gate puede rechazar, no reparar. No descontar fee del principal; suplementos y top-ups explícitos, sin reconocerlos como financiación. Saldo cero puede dejar un estado por debajo de min-ADA. |
| R08 | Bloqueante para desmantelamiento | `dual_receipt.ak`: nodo con deposit_owner, registro ordenado; `closure.ak`: nominal conserva raíz Closed | Destruir registros mientras permitan replay o recreación es inadmisible. Preservar historial; marcador terminal si no se demuestra irreversibilidad. |
| R09 | Bloqueante | `dual_split_forwarding.ak`: toda rama Spend actual requiere Withdraw cero del especialista | Añadir camino de recuperación en Core sin depender de firma/registro/disponibilidad del especialista. No relajar las ramas de liquidación. Medir Core antes de aceptar. |

## 3. Inventario y derechos

Principal residual S en lovelace: funder autenticado. Contribuido C, desembolsado D, devuelto R y saldo S satisfacen C=D+R+S. No convertir devolución a moneda presupuestaria ni reducir consumo acumulado del acuerdo, paid de necesidad o recibos previos. Ningún pago retrospectivo.

Depósitos de raíz, compromiso, acuerdo y necesidad: falta titular independiente. No asignar por heurística. Propuesta de perfil versionado: un titular técnico explícito autenticado por estado, consentimiento de aportante/destinatario técnico al alta y top-up, sin cambio unilateral. No añadir campos silenciosamente a los datums C5E; renovar ABI, codecs, identidad y medir publicación. La política concreta de consentimiento inicial debe aprobarse antes de habilitar altas.

Registro/recibo: ya contiene deposit_owner y exige firma del nuevo propietario al insertar; su consentimiento no implica permiso unilateral de retiro. Conservación de claves y cadena de inserción mientras sea necesaria. Su devolución corresponde a desmantelamiento seguro.

Referencias: salida de clave de infraestructura, no depósito de staking. El laboratorio utiliza clave ficticia. C5G: Core 41.427720 ADA; especialista 69.567710 ADA; total 110.995430 ADA, excluye comisión. Registro separado: 2 ADA (epoch 331), total técnico inmovilizado 112.995430 ADA bajo hipótesis sintética de ambas publicaciones y registro. No saldos reales. C5H acredita construcción sintética de registro mediante referencia, no publicación efectiva, disponibilidad o fase 1. Margen de publicación especialista 186 B; margen tarifario de referencia distinto. Retirar referencia elimina esa copia, no el código ni el derecho económico. Desregistro global no puede depender del cierre de un proyecto individual. No introducir un tercero con capacidad de veto. Si no hay prueba de retiro terminal seguro, registrar depósito de staking no recuperable en la versión actual; permanencia requiere decisión expresa, no se declara aceptada.

Colateral: garantía técnica, no principal ni comisión de éxito; la pérdida eventual por ejecución inválida no es devolución financiera. Fondos y comisiones ordinarios no se deducen de derechos protegidos.

## 4. Contrato objetivo de recuperación (propuesta para FIX-004B)

- Separar predicado de autenticidad estructural y conservación de compromiso de la elegibilidad para liquidar. Reutilizar `ledger_expiry_time_reached`, no ejecutar AE/GM ni exigir ocho vigencias ordinarias. Vencimiento propio y rango real del ledger; rechazar extremos infinitos/no canónicos y vencimientos no alcanzables (uint64 máximo ya conocido; verificar conversión slot/POSIX del perfil).
- Camino unitario de devolución de principal mientras proyecto Open y compromiso vencido, y después de Closing legítimo. No depende de firma del opener, funder, autoridad de orden o especialista; sí de financiación/testigos ordinarios para ejecutar. No confundir ejecución abierta con libertad de elegir destino. Cierre anticipado exige facultad pactada distinta de autoridad de orden salvo pacto explícito. Proyecto vencido habilita inicio legítimo sin firma discrecional, en FIX-005; no confundir con vencimiento del compromiso.
- Para devolución sin retiro, autenticar compromiso exacto (dirección completa, token/semilla, inline datum, valor S+T, política, procedencia), raíz auténtica por referencia y fases admitidas. Consumir compromiso, conservar su NFT y depósito, producir sucesor único C'=C, D'=D, R'=R+S, S'=0; no cambiar acuerdo, necesidad, contador ni registro. S>0; segundo refund falla. Si min-ADA del sucesor no cabe, no quitar principal ni crear estado inválido; definir top-up explícito y/o camino combinado de FIX-005 antes de admitir capital. No presentar refund solo como solución completa de liveness.
- Pago etiquetado por dominio, política, referencia consumida, identificador y principal. Dirección completa enterprise del funder según perfil; ADA puro sin script de referencia; cantidad S+suplemento externo explícito. Comprobar unicidad y ausencia de obligaciones extras; no aceptar otros propósitos, mint, certificados, retiros, votos o scripts como efectos implícitos. La autorización no depende de un datum presentado por el cliente. No usar la cotización para calcular la devolución.
- Min-ADA variable: para suplemento de pago calcular mínimo a punto fijo sobre CBOR real, sólo incremento técnico; top-up de estado modifica T, no C/D/R/S, con titular y consentimiento explícitos; no se puede disminuir T mediante esa rama. Comisión y colateral externos. Gate de liquidación F4C/F4D2 tiene forma de transacción restringida (Spend/Mint/Withdraw); reutilizar primitivas métricas, no forzar una recuperación a producir recibo o Withdraw ficticio. Adaptar contrato de admisión específico.
- Retiro combinado FIX-005: quema exacta del NFT de compromiso, raíz consumida con contador -1, derechos de principal y depósito separados y salida al titular de cada uno (si coinciden, etiqueta/contabilidad explícitas). Verificar todos los propósitos vinculados. No se decrementa el contador durante un refund no terminal. La emisión inicial y prueba de no recreación son requisitos bloqueantes antes de declarar perfil utilizable.

## 5. Matriz de aceptación para implementación posterior (no ejecutada)

| Caso | Esperado |
|---|---|
| Open, compromiso vencido, saldo positivo | Refund al funder, sin firma discrecional ni especialista |
| Inicio de rango exactamente igual al vencimiento | Admitir si resto del contrato es válido |
| Rango cruza vencimiento, infinito o no canónico | Rechazar |
| Cotización/valoración/autorización vencidas | No bloquear refund legítimo |
| Proyecto Open, compromiso no vencido | Rechazar refund por vencimiento |
| Closing legítimo, saldo positivo | Admitir refund según contrato, sin nueva autorización |
| Root falso, política cruzada, NFT/semilla falsa o valor alterado | Rechazar |
| C≠D+R+S, saldo cero, refund repetido | Rechazar |
| Pago a destinatario diferente, etiqueta duplicada, fee descontado | Rechazar |
| Suplemento y top-up externo legítimos | Preservar contabilidad económica |
| Cambio de propietario técnico no consentido | Rechazar |
| Cambio de acuerdo, need, recibo o contador durante refund | Rechazar |
| Propósitos adicionales, quema inesperada, seguidor de liquidación | Rechazar |
| Liquidación y refund compiten por compromiso | Sólo un consumo confirmado; observar/reconciliar antes de reconstruir |
| Registro de especialista ausente o referencia retirada | Refund no depende de ese especialista; acceso a código Core sigue siendo precondición |
| Retiro con titulares diferentes, saldo cero, contador falso, recreación | FIX-005: comprobar pago de derechos, quema, contador, irreversibilidad |

## 6. Rendimiento y plan de incrementos

FIX-004B: predicados y transición de principal independiente, contrato versionado de titularidad necesario para el perfil nuevo, pruebas adversariales. Preferir función de recuperación en Core, no ampliar especialista cerca del límite. Medir tamaño/publicación antes de consolidar un nuevo hash; cualquier cambio del Core cambia política/dirección y requiere nueva evidencia. No reutilizar hashes de C5E como si fueran del nuevo Core.

FIX-004C: mínimos ADA, suplementos/top-up, ciclo de referencia y propuesta explícita de tratamiento de depósito de registro. No prometer desregistro seguro global sin condición demostrable. FIX-004D: integración off-chain y pruebas diferenciales, sin activar custodia hasta cubrir los pre-requisitos de emisión y FIX-005. FIX-005: retiro combinado/cierre terminal/desmantelamiento según ECON-001.

Fan-out objetivo refund: compromiso y raíz autenticados, más recursos técnicos y fondeo explícitos, sin recorrido de acuerdos/necesidades/recibos ni consultas por línea. Sin SQL en la transición pura; si se indexa, usar referencias únicas y lecturas agrupadas. Concurrencia: refund consume compromiso; raíz de lectura compartida no serializa por sí misma. Cambiar raíz invalida transacciones pendientes; no equivale a revocación económica. Retiro combinado consume raíz y serializa por proyecto; medir antes de cambiar diseño. No prometer latencia p95/p99, no medir sobre tres observaciones anteriores. Complejidad objetivo lineal en inputs/outputs de la transacción, sin historial global. Preservar independencia AE/GM/SP.

## 7. Alcance del dictamen

Auditoría estática, no campaña de pruebas. No se ejecutó Aiken, Mesh, ledger ni red. El inventario fija 34 archivos fuente/evidencia; se verifica su identidad en WSL y que F4D2 esté consolidado. No se resuelven titularidad, alta única, refund, retiro, publicación o registro mediante este documento. No desplegar ni inmovilizar capital. No se eliminan variantes experimentales ni se cambian validadores.
