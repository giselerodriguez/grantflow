# GF-FIX-003F2A — Composición financiera dual preparatoria

## Base y frontera

Base reconstruida exclusivamente con el ZIP entregado `grantflow-main(4).zip` (SHA-256 `19f3d0afe182589c970f12014076be31d65e4b2f3ec1797ba8c4488a6993f4f2`, comentario de commit `4356d1c44a3a2033099b5169a513df281c089a66`) y el delta F1 (SHA-256 `96b28d228b3be612eee6c033fa325bf5c72ae98b77b6a8c8585a87c759375680`). La operadora reportó F1 verde; no se recibió su checkout actualizado ni la salida cruda. F2 se divide en F2A (composición de referencia JS) y F2B (composición pura Aiken y vectores equivalentes), antes de autenticar datums y conectar handlers en F3. No hay cambios on-chain en F2A, tampoco en AE, ABI o dependencias. **No desplegar.**

## Contrato

`composeDualSettlement(snapshot, proposal)` recibe el perfil `dual-snapshot/v1` y la propuesta de `prepareDualLines` de F1. Reconstruye una vez el contexto de planificación con `projectDual` (no llama al solucionador ni a su verificador). Verifica referencias, tasa derivada, versiones, ventana candidata, proyecto, acuerdo, compromiso, necesidad, destinatario y unidades; sólo admite las etiquetas `Optimal` y `Feasible` como forma del intercambio, sin confiar en ellas ni propagarlas al plan. No exige optimalidad para preservar la seguridad económica. La propuesta es una entrada no autenticada: revalidar sus efectos no verifica procedencia ni consentimiento.

Lote de 1..16 líneas, cota provisional de composición, no límite de ledger; cada línea positiva uint64, par (compromiso, necesidad) único y estrictamente ordenado. Una propuesta vacía es inadmisible; un lote que supera la cota produce `Unknown` operativo, nunca un plan parcial. Cada línea reconoce `k*l` cuantos y los dos totales declarados deben coincidir con los derivados. Una necesidad íntegra debe pertenecer a la selección explícita; todas las seleccionadas deben estar presentes y cubrir su residual económico completo. La selección no se optimiza ni se modifica en este módulo.

`dual-settlement-plan/v1` contiene:

- `commitments`: un sucesor económico por compromiso tocado, con `inputRef`, `state` sin referencia de salida inventada y `debitedLovelace`.
- `agreements`: un sucesor por acuerdo tocado, con `inputRef`, `state`, `technicalDeposit`, `recognized`.
- `needs`: un sucesor por necesidad tocada, con `inputRef`, `state`, `technicalDeposit`, `recognized` y `authorizationResidualAfter` como residual esperado en cuantos (no estado de autorización autenticado).
- `payments`: obligación nominal agregada por destinatario; no es un output de transacción ni incluye suplemento técnico, comisiones o min ADA. El total agregado puede superar uint64 en el modelo; no prueba ejecutabilidad.
- `requiredFunderSigners`: conjunto ordenado de financiadores de compromisos debitados. No acredita ninguna firma y no pretende representar todos los permisos, autoridades o testigos de una transacción.
- `receiptDraft`: política y referencia de proyecto, moneda, Q, tasa racional con referencia, versión, evidencia, ventana, k derivado, autorización y versión, rango candidato, líneas exactas y totales. Vinculado al `contextHash` externo del plan. No define identidad de orden, recibo NFT, firma, dominio de red ni hash canónico on-chain.

`validDualSettlementPlan(snapshot, proposal, candidate)` deriva y compara la totalidad del plan por estructura exacta, sin omitir campos invisibles ni leer getters; rechaza `ContractError`, no oculta defectos inesperados de ejecución. No equivale a certificación independiente: reutiliza el constructor de referencia. Se espera datos planos normalizados, no objetos Proxy hostiles o ejecución arbitraria de código. El futuro SP deberá verificar independientemente estados y efectos de ledger.

## Invariantes de composición

Sea L el conjunto de líneas, con l positiva en lovelace y k común. Derivar, no aceptar como cantidades independientes:

- D_i = suma l de líneas del compromiso i; D_i <= saldo_i. Siguiente saldo = saldo - D_i, desembolso = desembolso + D_i, aporte, devolución, depósito e identidad invariantes. Se conserva C = D + R + S.
- Por acuerdo, todos los cargos derivan de L y de la categoría de la necesidad normalizada. `debitDualAgreement` aplica máximos total, categoría y relación acumulativamente; no reinicia historia.
- Por necesidad, N_j = suma l sobre **todos** los acuerdos y compromisos. `creditDualNeed` se invoca una vez con N_j, no por línea; comprueba demanda, autorización residual y modalidad. Para FULL_REQUIRED, k*N_j = demanda completa. Nuevo residual autorizado esperado = residual anterior - k*N_j.
- Para cada destinatario, pago nominal = suma l de sus necesidades. La agregación no sustituye futuras etiquetas o pruebas de outputs.

En el modelo puro, sum(D_i) = sum(pagos) = sum(l); sum(incrementos de acuerdo) = sum(incrementos de necesidad) = sum(k*l) = k*sum(l). No se compara histórico nominal con histórico presupuestario. Se preserva la información histórica de la conversión en el borrador de recibo. Sólo se devuelven sucesores de estados tocados. No se muta ningún estado previo, aunque la última validación falle; esto no es una prueba de atomicidad en ledger. Repetir exactamente la misma entrada produce el mismo plan, no consume un UTxO. Cambiar referencias de la instantánea invalida el contexto; no se confunde esta propiedad con prevención de replay de órdenes autenticadas.

## Hallazgo de integración

Los validadores de datos de 003C/D/E admitían algunos campos no enumerables. La copia mediante spread podía omitirlos. Se exige descriptor de dato enumerable en registros y en índices de arrays de D y F1, manteniendo longitud de array normal. No se cambia la semántica de entradas normalizadas ni el esquema de Aiken. Se comprueba el rechazo y se ejecutan las regresiones de los módulos afectados.

## Presupuesto técnico

Fan-out externo 0, SQL no aplica, no locks, no historial. La validación inicial reconstruye el contexto F1 completo (coste sobre snapshot observado y relaciones más ordenación/serialización). Después se recorren líneas y se agrupan mediante mapas; por acuerdo tocado se recorre su presupuesto y sus cargos, por necesidad y compromiso tocado trabajo acotado; salida ordenada por identidad, O(L log L) para L <= 16, aparte de la reconstrucción del contexto y copia de presupuestos. No se repite mcd ni solver por línea; no se multiplica un presupuesto uint256 por un entero arbitrario. Total de reconocimiento <=16*(2^64-1)^3 < 2^196. p95/p99, costo de Aiken y contención real pendientes. No se añade servicio o estado global. No se usa el gate de publicación porque no se toca código on-chain en F2A; se exigirá al incorporar Aiken.

## Evidencia y siguientes pasos

Node 22.16.0: 83 pruebas nuevas, 507 regresiones de ocho archivos ejecutados individualmente (590 total). Oráculos de desigualdades directas: 1024 lotes de dos fuentes con acuerdo compartido, 1536 de dos acuerdos con una necesidad (2560 lotes). Se verifica integración real F1→F2A, casos íntegros multifuente, agrupación de pagos, cotización posterior, historia, referencias, límites, cotas de 16 líneas y máximo aritmético, datos invisibles, sucesores adulterados y ausencia de mutación en rechazo tardío. Sin Aiken, Mesh, `just`, lecturas de red, firma o envío.

F2B: implementar composición pura Aiken y contrastar vectores; F3: autenticar estados, ámbitos de autorización (incluido consumo persistente del residual global), versiones, facultades, identidades, firma y replay, conservar valores completos y depósitos, definir ABI y recibo; F4: constructor y evaluación vertical con presupuesto de publicación/ejecución. FIX-004: recuperación real; FIX-006: ejecutabilidad y atomicidad, límites por topología, min ADA, colateral y comisiones. Los límites de publicación del Core y disponibilidad de infraestructura permanecen abiertos. Ninguna evidencia de F2A autoriza fondos reales.
