# GF-FIX-002D2 — Liquidación cooperativa nominal y débito autenticado

## Alcance

Incremento de FIX-002D1. Integra el presupuesto del acuerdo en un ancla de liquidación nominal en lovelace. No se habilita la emisión de `LinkedCommitmentState`: aún faltan alta, recuperación, temporalidad y validación integral. No desplegar esta versión intermedia.

## Contrato de transición

`ProjectSpendAction.LinkedBatchSettlement(OrderTerms, List<SettlementLine>)` se agrega al final (índice 10); no se renumeran constructores históricos. `RecordSettlement` y `FollowSettlement` delegan al ancla real de cualquiera de los dos perfiles. La ruta cooperativa no admite compromisos históricos ni la ruta histórica admite compromisos vinculados. Se conserva el límite provisional de 16 líneas, no una garantía de capacidad efectiva del ledger.

- Una referencia PROJECT auténtica en Open; no se consume la raíz.
- Se consume el predecesor auténtico del registro de órdenes.
- El resto de las entradas del script o con tokens de la política se clasifica por sus roles en las líneas: compromiso vinculado, necesidad o acuerdo consumido. Una entrada con ambos roles financieros se rechaza; los acuerdos sin cargos se rechazan. Cada línea debe encontrar sus dos participantes y exactamente un acuerdo auténtico consumido. No vale referenciar un acuerdo sin gastar su estado.
- Se comprueba elegibilidad y vínculo con el financiador. Se exigen sus firmas para los compromisos consumidos. No se interpreta el hash de términos como una autorización. El contenido económico se deriva de estados auténticos y se ordena estrictamente por compromiso y necesidad, rechazando duplicados.
- El sucesor de cada compromiso conserva campos protegidos y su NFT; delta positivo, saldo suficiente, disbursed aumenta y balance disminuye por igual. Cada necesidad recibe el total exacto de sus líneas mediante el predicado histórico de crédito y pago etiquetado. No se modifican los mínimos ADA en esta unidad.
- Los cargos del acuerdo se derivan de las líneas proyectadas, sin aceptar contadores ni cargos declarados por el constructor. El sucesor del acuerdo conserva identidad, condiciones, depósito y NFT; aplica exactamente todos los cargos a total, categoría y necesidad. No se permite consumir un acuerdo ajeno a la orden. El UTxO del acuerdo serializa las órdenes que realmente comparten su límite.
- Se utiliza el mismo espacio de identidades económicas `order_id` y registro antirreplay, incluso entre perfiles; la huella de contenido cooperativa usa `GRANTFLOW/ORDER-CONTENT/LINKED/V1`, incluye política, hash del acuerdo del proyecto, activo, id y líneas con identificador de acuerdo explícito y hash de términos. Se emite exactamente un recibo bajo la política. No se libera ni cambia el contenido del predecesor. El formato de intercambio off-chain queda pendiente de FIX-002E.

La transacción es indivisible en el ledger; si falla cualquier participante o mint, no hay consumo financiero parcial de la orden. El cumplimiento de acuerdos no soportados y la autorización institucional completa corresponden a unidades posteriores. La firma técnica del financiador no prueba por sí sola la validez de todos los documentos comerciales.

## Complejidad y límites

Sean B las líneas, P los participantes de estado, A los acuerdos, I/O/R las cantidades de entradas/salidas/referencias y K/N las categorías/relaciones de un acuerdo. Clasificación O(P·B), proyección O(B·P), búsqueda de sucesores O(P·O), agrupación de cargos O(A·B), validación presupuestaria por acuerdo O(K·N+B_a·(K+N)); también se inspeccionan entradas, referencias y redeemers de la transacción. No se consulta historial ni se incorpora estado global mutable. Los predicados de presupuesto se validan en autenticación y sucesor; su costo efectivo, incluidas repeticiones, se debe medir en Aiken. No se promete que todas las combinaciones dentro de las cotas sean ejecutables. No hay consultas SQL/REST en el código on-chain.

## Evidencia y aceptación

Preparación de 22 pruebas Aiken en `project_linked_settlement_test.ak`, mediante contextos sintéticos (no transacciones firmadas ni enviadas). Caso de referencia: dos compromisos 70 y 60, equipamiento 100 y software 30; un acuerdo compartido, y variante con dos acuerdos separados. Se comprueban ancla, seguidores, mint, ausencia de acuerdo consumido, límites total/categoría/necesidad, consumo histórico, reinicio de contador, alteración de términos, NFT, sucesor duplicado, firma, pago, fase, redeemer, ruta histórica y recibo. Casos adicionales de acuerdo sin cargos y cargo imputado a otro acuerdo.

En el entorno de preparación se ejecutaron separadamente las pruebas JS de AE con Node 22.16.0: 46 + 15 + 29 + 3 + 42 = 135 aprobadas, cero fallos. No se ejecutó Aiken (no disponible), ni `just`, ni Devnet. Las 22 pruebas son casos preparados, no aprobaciones observadas. No se generó blueprint ni se alteraron evidencias anteriores.

Comando focalizado desde on-chain:

```bash
aiken check --deny -m 'project_linked_settlement_test.{}'
```

Antes de habilitar custodia: alta auténtica y contador de raíz, recuperación de compromiso vinculado, protección frente a rutas cruzadas, regresiones históricas, mediciones de ExUnits y actualización de constructores. La contabilidad dual, vigencias y mínimos de ADA continúan pendientes; los presupuestos de este perfil son nominales, no equivalentes a obligaciones en moneda fiduciaria.
