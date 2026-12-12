# GF-FIX-003F3C1 — Raíz, consentimiento y pagos de una orden dual (sonda cerrada)

## Alcance y condición de aceptación

Base: repositorio completo recibido en FIX-003F1 (`4356d1c44a3a2033099b5169a513df281c089a66`) más los deltas F1, F2A, F2B, F3A y F3B. Este incremento prepara una biblioteca Aiken, no un handler activo. No cambia AE, GM, ABI vigente ni la política nominal. No desplegar ni enviar transacciones. El cierre de F3C se divide en contexto/pagos (C1) y recibo/registro/delegación (pendiente); el alta y revisión autenticadas de estados también son pendientes.

## Raíz de referencia

`DualProjectContext` es una representación experimental separada de `ProjectState`. Para el futuro perfil dual conserva fase, hash de acuerdo, contador de compromisos y depósito de raíz; añade versión de raíz, moneda (identificador de tres bytes, sin afirmar validación ISO), cuanto Q, razón p/q, versión/evidencia de tasa, autoridad puntual de clave y evidencias y ventanas de reglas/autoridad. La sonda exige `Open`, versiones positivas uint64, contador no negativo uint64, hash de acuerdo y evidencias de 32 bytes, clave de 28 bytes, depósito positivo uint64. El contador no se modifica en una liquidación y su actualización en el ciclo de vida queda pendiente. El caller futuro debe vincular la raíz a los parámetros inmutables del proyecto, acreditar emisión única de PROJECT, revisiones autorizadas, inmutabilidad de moneda/Q y procedencia del resto de los NFT. No se presume que la política nominal ya pueda crear estos datums.

Sólo se acepta una referencia con PROJECT de la política esperada. Su dirección completa, valor exacto (depósito + un PROJECT), datum inline y ausencia de script de referencia deben coincidir. No puede ser un input consumido. Las ventanas de proyecto, tasa, autoridad y reglas y los operandos Q,p,q del lote deben coincidir exactamente con la raíz. La ventana efectiva del ledger se comprueba en custodia y composición. La autorización por necesidad continúa vinculada a sus propios datums mediante F3A; no se sustituye por una ventana libre de raíz. Una revisión de raíz puede invalidar órdenes construidas antes de ella. No se introduce escritura global para liquidar.

## Consentimiento puntual y vinculación

La política experimental exige presencia de la clave de autoridad de orden almacenada en la raíz y de todos los financiadores derivados de los compromisos afectados en `tx.extra_signatories`. El ledger valida las firmas sobre el cuerpo de transacción; el predicado de prueba sólo observa las claves declaradas en un contexto sintético. La autoridad no tiene aquí facultad de gastar sin los financiadores ni una nueva facultad de custodia. No se introduce una firma de esta autoridad para la futura recuperación independiente; GM deberá especificar las facultades reales y el modelo de consentimiento. No se afirma que los hashes documentales acrediten por sí mismos el contenido de las reglas ni que se resuelva la gobernanza.

`dual_order_hash` deriva Blake2b-256 sobre CBOR de `DualOrderBinding`, dominio `GRANTFLOW/DUAL/ORDER/V1`, política, referencia de raíz, referencias de inputs financieros (orden de `tx.inputs`, canónico en ledger), contexto del lote, contexto común de autorización, selección íntegra y líneas canónicas. Las referencias vinculan los estados anteriores bajo las garantías del ledger. No se confunde con el hash JSON de planificación ni con la futura identidad estable de orden/recibo. Cambiar referencias, contexto o líneas altera la preimagen; una reconstrucción sobre estados nuevos no equivale automáticamente a una nueva autorización institucional. Debe existir un registro de órdenes autenticado y una regla explícita de replay. La sonda no resuelve esos puntos.

## Pagos y reutilización de custodia

`checked_dual_financial_io` conserva las condiciones cerradas F3B, pero retorna `Option<AuthorizedEffects>`; `valid_dual_financial_io` queda como wrapper compatible. C1 consume los efectos comprobados: no ejecuta dos veces la composición, ni deriva nuevamente mcd/tasa. Por cada destinatario agregado exige exactamente una salida con datum inline `DualPaymentTag` (dominio `GRANTFLOW/DUAL/PAYMENT/V1`, política, hash de orden, destinatario). Dirección enterprise de clave exacta, exclusivamente los lovelace derivados y sin script de referencia. Un pago sin etiqueta, de otra orden/proyecto, duplicado, con valor o dirección incorrectos no satisface la obligación. Salidas ordinarias ajenas no están prohibidas. No se permite usar un pago etiquetado de otro proyecto para satisfacer éste. Esto no certifica toda posible composición con contratos ajenos.

El pago de referencia de dos lovelace en pruebas no es una salida admisible por min ADA real. La regla exacta rechaza también suplementos; FIX-004/F4 deberá definir y medir un mecanismo de suplemento técnico explícito o rechazar el lote no ejecutable, sin reconocer ese suplemento como principal. No se fragmenta ni redondea el pago para pasar la fase 1.

## Evidencia y límites

* 677 regresiones JavaScript ejecutadas por archivo (11 archivos, sin fallos). No ejercitan la nueva biblioteca Aiken.
* 48 pruebas Aiken nuevas preparadas: raíz, fase, identidad, vigencias, firmas, pagos, tags, referencias, hash y condiciones de custodia. No ejecutadas en autoría por ausencia del compilador. Repetir también las 35 pruebas F3B, porque cambia la función interna de custodia.
* Sin Mesh, `just`, transacciones reales, firma ni envío. No hay medición de tamaño o ExUnits de la biblioteca integrada. Los tamaños de validadores activos deberían permanecer iguales por no importarla.
* Coste: un filtro de referencias de raíz, un recorrido de inputs para las referencias del hash, una composición/custodia (incluye sus búsquedas acotadas), comprobación de firmas por financiador y búsqueda de cada etiqueta en outputs (O(R + I + F*S + D*O) adicional, más serialización/hash; R referencias, I inputs, F financiadores, S firmantes, D destinatarios, O outputs). Cero consultas externas, sin SQL ni nuevos locks. No se conoce p95/p99 ni frontera de ejecución. No introducir optimización no medida.
* C1 sigue rechazando toda emisión de activos de su política y cualquier input/output protegido ajeno al lote. Todavía no admite recibo legítimo, predecesor de registro ni delegación. C2 debe integrar las excepciones explícitas y fijar los hashes de scripts; no se habilitan desembolsos hasta verificar procedencia, unicidad, sucesión, replay, propósitos y pagos en conjunto. No se autoriza despliegue.

## Aceptación local (por módulo)

```bash
cd on-chain
aiken check --deny -m 'grantflow/tests/dual_custody_test.{}'
aiken check --deny -m 'grantflow/tests/dual_order_io_test.{}'
cd ..
just check-modular-publication
```

Registrar resultados reales y cualquier advertencia. No contar los casos preparados como ejecutados.
