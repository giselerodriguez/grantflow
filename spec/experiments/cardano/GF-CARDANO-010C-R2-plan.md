# GF-CARDANO-010C — Instrumentación R2 (abierto)

Objetivo: conservar el prototipo serializado por MeshJS antes del control de tamaño. En la ejecución R1 se reportaron 16917 bytes frente a 16384 (TX_TOO_LARGE, cause: parts), sin evaluación Plutus observada.

La salida local de `sed` aportada por Gisele muestra que `balance` calcula `ctx.serialize(sized.prototype).length / 2` tras `assembleTxPrototype` con `placeholderWitnesses`. `buildList` asigna `placeholderUnits` y llama a `balanceRound` antes de `evaluate`. Por ello el tamaño R1 corresponde a un prototipo serializado, no a una mera suma estimada ni al CBOR firmado final. No se ha inspeccionado todavía la función `causeOfSize` ni la política exacta de testigos y unidades provisionales.

R2 conserva el escenario ORDER-006, la matriz de nueve líneas, el contrato aplicado, la red magic 42 y sus parámetros, incluyendo max_tx_size. Es un archivo nuevo, no reemplaza R1. Envuelve únicamente el método `serialize` de la instancia para registrar CBOR, longitud y SHA-256 sobre bytes. El resultado se devuelve intacto al constructor. Se mantiene la observación de `evaluate`, la deshabilitación de envío/faucet y la comparación de snapshots. No hay firma ni envío. No se modifica node_modules.

Ejecutar desde off-chain: `node experiments/multi-party-evaluation-r2.mjs --evaluate-devnet`. Enviar terminal y JSON `multi-party-evaluation-r2-*.json`. Se espera identificar al menos una serialización con tamaño igual al error reportado; si no ocurre, no atribuir automáticamente el tamaño a un candidato capturado. El tamaño puede variar entre rondas. Medir el CBOR y descomponer cuerpo, testigos y redeemers sin confundir unidades provisionales con consumo real. No se prueba el contrato ni se mide finalidad, p95/p99 o SQL. La instrumentación agrega overhead y sus tiempos no son directamente comparables con R1.

Validación local del paquete: sintaxis JavaScript e integridad ZIP; ejecución con MeshJS pendiente. Commit y cierre 010 pendientes de la evidencia R2. No se modifica el límite ni se divide la orden.
