# GF-CON-003 — Coherencia de inclusión y reobservación (H-08-B-01)

## Alcance y antecedentes

En P9-B08, la igualdad financiera y de contenido no detectó una discrepancia entre `indexedTransaction.block` y el bloque informado por los cuatro UTxOs nuevos. La reobservación corrigió la discrepancia sin nuevo envío. No se demostró si el origen fue un rollback, un retraso o un error del indexador. Véase `GF-PREPROD-P9-B-08-B-reobservacion.md`.

Se agrega una comprobación independiente de inclusión en `preprod-inclusion.mjs` y se integra en `preprod-saturation-need-submit.mjs`, donde ocurrió el incidente. No modifica el constructor, la identidad de la orden, el contrato Aiken, las firmas, los marcadores de envío, el journal CON-002 ni los archivos de evidencia histórica. No se extiende todavía a otros conciliadores.

## Contrato de observación

1. Mantener las comprobaciones financieras y de contenido existentes, incluyendo `verifyIndexed` y `reconcile`.
2. Identificar todas las salidas normales de la transacción indexada. Excluir el retorno condicional de colateral del conjunto esperado en una transacción válida; su aparición viva se considera inconsistente.
3. Comprobar que cada salida esperada aparezca exactamente una vez en los snapshots consultados, sin salidas adicionales de esa transacción, y que su bloque coincida con el de la transacción indexada. No inferir la posición de una transacción a partir de `tx_index` de las respuestas de dirección.
4. Sólo si las comprobaciones financieras y de inclusión pasan, volver a consultar la misma transacción. La segunda respuesta debe conservar hash, bloque, altura, slot, índice y `valid_contract=true`. Si desaparece o cambia, continuar observando sin reenviar. Los errores de transporte y los metadatos iniciales malformados se propagan; no se interpretan como confirmación.
5. Autorizar `observed_and_checked` únicamente con todas las comprobaciones anteriores. Registrar `inclusionCoherent` e `inclusionStable` por separado y conservar las observaciones compactas por intento (bloques, índices, discrepancias y segunda lectura). En una nueva observación, invalidar el cierre anterior como resultado vigente, preservar su resumen de inclusión y no conservar roles de una conciliación anterior. Las evidencias archivadas no se modifican durante este desarrollo.

La política experimental es coherencia de inclusión, no profundidad de confirmación ni finalidad. Se registra `confirmationDepth: null`. No se afirma que dos respuestas del mismo indexador sean una lectura atómica o independiente. La política de profundidad y tratamiento de reorganizaciones después del cierre requiere definición para el uso productivo; la especificación SP deja abierta la semántica de confirmación.

## Regresión y resultados

Las pruebas leen las dos evidencias históricas de P9-B08 y comprueban sus SHA-256 antes de interpretarlas:

- Original: `fc8276f8b8187c3d7717d374010bca58cf649cba254f476f1855a70a073020d6`. Controles históricos financieros positivos; cuatro discrepancias de bloque; la nueva comprobación no aprueba.
- Reobservada: `ab5b3d1a65581f528d87718a8c6a19507e41f88eb5cd1a92129f35959660e85b`. Cuatro salidas normales coherentes; mismos snapshots e indexedUtxos; la comprobación inicial aprueba. No existe una segunda lectura histórica bajo este nuevo mecanismo: se simula en las pruebas.

Node 22.16.0: 12/12 tests focalizados, tres archivos con sintaxis válida. Cuatro controles adicionales de integración local ejecutaron la función `observe` extraída del driver con dependencias simuladas: discrepancia seguida de coherencia, cambio durante segunda lectura, discrepancia persistente, fallo de conciliación financiera. 4/4. El harness de integración fue temporal; los 12 tests forman parte del repositorio. No se ejecutó el driver completo, MeshJS, Plutus, ni se consultó el ledger; cero transacciones nuevas.

## Auditoría técnica

- Arquitectura y contratos: comprobación pura separada de reconciliación financiera y transporte; se integra únicamente en P9-B. No importa AE/GM, no altera SP-I01–SP-I10.
- Seguridad: fallo cerrado ante incoherencia, duplicados, ausencia de salidas o segunda lectura inestable. No se introduce una ruta de firma ni envío, ni se cambia la exclusión existente. No certifica veracidad del proveedor ni finalidad.
- Fan-out: una lectura REST adicional por ronda que haya superado conciliación financiera e inclusión inicial; cero lecturas adicionales en las rondas con discrepancia inicial. En comparación con el driver anterior pueden existir rondas adicionales necesarias para no declarar un éxito falso. Se conserva la instrumentación. SQL no aplica.
- Latencia: se conserva el intervalo de cinco segundos y la ventana blanda de 300 segundos del driver; no es un deadline duro que interrumpa una ronda en curso. Sin mediciones reales ni percentiles nuevos.
- Concurrencia: no se añaden locks ni estado compartido. No se pretende que un snapshot secuencial sea consistente ante todas las intercalaciones; una salida consumida legítimamente por otro actor puede impedir esta conciliación experimental estricta.
- Complejidad: recorrido lineal de las salidas indexadas y los UTxOs de los conjuntos observados, espacio proporcional a las salidas relevantes y sus incidencias. El historial crece con las rondas de observación, no con el historial del ledger. No se introducen dependencias.

## Pendientes

H-08-B-01 queda cubierto en el conciliador P9-B y su regresión offline, no demostrado mediante una nueva ejecución real ni corregido transversalmente en todos los drivers. Generalizar esta garantía a nuevos flujos de liquidación cuando se diseñe su ejecución; acordar profundidad, presupuesto de espera y reconciliación con estados que hayan avanzado. CON-004 debe definir sus escenarios y autorización de ejecución separadamente.
