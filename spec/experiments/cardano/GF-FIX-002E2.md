# GF-FIX-002E2 — Constructor nominal y laboratorio de liquidación cooperativa

**Estado:** composición con dobles verificada; evaluación real local pendiente. No desplegable. Sin firma, envío ni capital real.

## Contrato

`off-chain/coordination/linked-settlement-builder.mjs` recibe blueprint CIP-57 con SHA-256 esperado, parámetros del proyecto, UTxO Mesh suministrados (raíz, acuerdos, compromisos, necesidades, predecesor ORDERS, fondeo, colateral y referencia de script), contexto de proyección y solución v2. El codec se inyecta: debe decodificar Data exactamente y calcular BLAKE2b-256. El laboratorio conecta Mesh 2.0.1, el decodificador histórico y la dependencia de hash ya utilizada por los experimentos. No se agrega dependencia ni se importa código Aiken.

- `linkedContext`: comprueba hash, entradas de blueprint y constructores mint, deriva script/política/dirección. Spend está publicado como Data; sus constructores se comprueban funcionalmente en la evaluación, no sólo mediante CIP-57.
- `readLinkedSnapshot`: valida direcciones, NFT, valor, identidad derivable, forma de datums y referencias disjuntas; delega consistencia financiera y proyección a `projectNominal`. No acredita existencia, procedencia o actualidad, ni que el snapshot sea completo. Las identidades de necesidades se autentican estructuralmente por su NFT derivado; el datum no contiene la preimagen de su obligación.
- `prepareLinkedSettlement`: verifica solución y contexto, ordena las líneas por identidad económica, deriva cargos y sucesores; construye un ancla 10 y seguidores 3, mint 3, pago agregado por necesidad y recibo. Verifica intervalo local del registro. Sólo consume participantes utilizados. No firma, no reserva y no transmite. Rechaza orden vacía o de más de 16 líneas: no divide. Requiere script de referencia suministrado y verifica hash y bytes declarados.

### Restricciones deliberadas

El adaptador experimental usa cantidades uint64 y referencias económicas de hasta 64 bytes (subconjunto de las cotas on-chain). El codec de preimágenes no pretende ser CBOR general; usa constructores de índice 0 no vacíos, listas no vacías, bytes hasta 64 y enteros no negativos uint64. El decoder histórico no admite todos los posibles CBOR de Plutus. Los casos fuera del subconjunto se rechazan. Aún no se verificó el presupuesto efectivo del script. El perfil es nominal en lovelace: sin contabilidad dual, versiones económicas, suplementos de pago ni recuperación independiente. No modifica los validadores, blueprint histórico o evidencia de red.

## Caso sintético

Dos compromisos (70 y 60 ADA), dos necesidades (100 y 30 ADA), un acuerdo con límites correspondientes, depósito 5 ADA por estado y recibo. Raíz en referencia, un predecesor ORDERS consumido. 130 ADA de principal transferidos; seis inputs de script, siete redeemers (incluye mint), nueve salidas explícitas, más cambio del pagador. Se requiere firmante financiador, y testigo de pagador para fondeo/colateral en una transacción real. Principal y depósitos se conservan; el recibo nuevo requiere fondeo adicional de 5 ADA. No se presupone suficiencia de fees o mínimos ADA fuera del caso.

## Validación

33 pruebas Node con dobles explícitos de Mesh, decoder y hash (SHA-256 sólo para el doble, no para Cardano). Incluyen dos acuerdos/firmantes, predecesor histórico, 17 líneas rechazadas, conservación, identidad, alteraciones de snapshot y contexto. El vector CBOR fijo de orden se contrasta en el laboratorio con BLAKE2b-256 generado por Python hashlib. Las regresiones AE se ejecutan por archivo. La evaluación real no fue ejecutada en el entorno de preparación: Aiken, blueprint nuevo y Mesh no disponibles.

```bash
cd ~/proyectos/grantflow/off-chain
node --test --test-reporter=spec experiments/tests/linked-settlement-builder.test.mjs
```

Después, desde la raíz (sin firmar/enviar):

```bash
cd ~/proyectos/grantflow/on-chain
aiken build
cd ../off-chain
BLUEPRINT_SHA=$(sha256sum ../on-chain/plutus.json | cut -d' ' -f1)
node experiments/linked-blueprint-check.mjs ../on-chain/plutus.json "$BLUEPRINT_SHA" --evaluate
```

El laboratorio lee parámetros públicos de preprod utilizando la configuración local existente, verifica network magic y crea un TxBuilder sin proveedor para evaluar UTxO inventados. Sin `--evaluate` comprueba composición y round-trip sin lectura de red. Con la opción, comprueba CBOR (inputs, referencias, colateral, signers requeridos, mint, salidas, datums, cambio, redeemers, hash del cuerpo y ExUnits agregados), y reporta tamaño sin firmar, estimación con firmas y comisión. No verifica firma real, inclusión, completitud del snapshot, cálculo independiente del script-data hash ni todas las reglas del ledger. No publica ningún UTxO.

## Auditoría técnica

- Arquitectura: adaptación en la aplicación; AE no conoce Cardano.
- Fan-out: preparación 0 consultas; laboratorio sólo parámetros de red, sin consultar estados reales.
- SQL: no aplica. Latencia p95/p99 pendiente de medición, ExUnits pendientes.
- Concurrencia: ninguna mutación compartida off-chain; en ledger se consumen acuerdos y necesidades utilizados, y el predecesor. Revalidar al cambiar referencias; no reintentar a ciegas.
- Complejidad: mapas para identificar estados y agrupar cargos; canonicalización y proyección sujetas a cotas AE; ordenamiento de B líneas O(B log B), sucesores recorren categorías/relaciones de acuerdos utilizados, sin historial de recibos. El decoder y la composición de SDK tienen costo adicional.
- Seguridad: comprobaciones estructurales no equivalen a autenticidad de ledger ni consentimiento. Cierre de FIX-002 requiere resultados reales de evaluación y revisión de cualquier exceso de tamaño/presupuesto. No se autoriza despliegue.
