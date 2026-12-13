# GF-FIX-005B2B — Publicación, registro y genesis delegado

Estado: laboratorio pendiente de acreditación Mesh/Scalus. No desplegar.

## Alcance y base

B2R cerrado: `DELEGATED_GENESIS_FUNCTIONAL_VALIDATED_RAW_SIZE_FEASIBLE`.
Blueprint aplicado 3b643f36e52c146cafb4244996c506f8eccdd46791daa1e0dadd9a842be14e16. Core 15107 bytes, Settlement 15535, Lifecycle 12826. No cambios Aiken ni al ABI; se preservan los experimentos previos.

Se construyen dos publicaciones sintéticas y un registro de Lifecycle. Settlement conserva identidad y no se repite su publicación/registro. Se reutilizan los auditores de publicación y registro C2R. El nombre de rol `maintenance` en el runner identifica Lifecycle B2R, no el script C2R.

Genesis usa la semilla y manifest de B2R, cuatro testigos previstos (sin firmas reales), fondeo de 500 ADA, colateral de 100 ADA y cuatro depósitos de 10 ADA. Son importes de laboratorio, no mínimos seleccionados ni capital comprometido real. Se miden también los mínimos de los cuatro outputs y los depósitos de referencia. El cambio corresponde al pagador. La tarifa escalonada prevista de 27933 bytes es 425994 lovelace con los parámetros históricos; la comisión efectiva se calcula sobre CBOR y ExUnits.

## Contraste

El auditor experimental deriva el fixture independientemente de Mesh y verifica el CBOR efectivo, incluyendo cuatro NFTs exactos, cuatro outputs con datums completos, semilla, signers, dos holders, intervalo, Mint y Withdraw cero, balance, colateral, min-ADA, límites y fee. El hash de integridad se calcula sobre los spans reales y el cost model V3. Se verifica el resultado final de Scalus por propósito e índice. No se acepta el resultado del SDK como sustituto de auditoría. Se restringe el orden de outputs a la construcción de laboratorio; Aiken admite permutaciones.

Regresiones: ocho operaciones de mantenimiento y tres liquidaciones bajo los nuevos hashes. Se reutilizan D2/D3, con cap sintético explícito de 10 ADA por operación (no una reserva operativa). Se contrastan partes y efectos, no igualdad de cuerpos ni presupuestos anteriores. Se calculan deltas de fee/mem/CPU. Cada rechazo de reserva debe anteceder a la evaluación adicional. Los fixtures de regresión no son descendientes de genesis: B3/B4 deben acreditar las altas. Se conserva la independencia de refund y la ausencia de Lifecycle en liquidación. Distributed-6 puede exceder el presupuesto; se preserva cualquier fallo como evidencia y se detiene la campaña.

## Reproducibilidad y límites

26 pruebas JS de autoría (dobles de Mesh/hash para CBOR, Blake2b real para manifest mediante Python). Aiken/Mesh/Scalus no ejecutados en autoría. La comparación requiere parámetros y modelos idénticos a C2R; cambio de contexto implica detener comparación. Dos consultas REST y una Mesh chain por ejecución, no consulta de UTxOs reales. Una evaluación final por transacción Plutus válida, además de la evaluación interna del constructor. Las publicaciones no ejecutan scripts. No firma, envío, fase 1 ni disponibilidad de holders/credenciales acreditada. La publicación y el registro son construcciones independientes, no una secuencia de transacciones aceptadas por ledger. No se habilita custodia. Genesis no tiene todavía salida terminal y los dos nuevos centinelas carecen de mantenimiento acreditado. B2B no prueba inducción completa ni compatibilidad de wallets; H01 deberá revalidarse para las nuevas rutas al consolidar.
