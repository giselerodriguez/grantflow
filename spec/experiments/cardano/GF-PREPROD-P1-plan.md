# GF-PREPROD-P1 — División de fondos y prueba transaccional

Precondiciones: P0 auditado, mismo blueprint, mismos parámetros públicos, billetera privada original, UTxO único del faucet vivo. No cargar .env de devnet. No se requiere faucet adicional.

Transacción ordinaria, sin scripts, con única entrada de 10.000 ADA y cuatro salidas ADA puro a la misma dirección de preprod: 100 semilla de apertura, 80 infraestructura futura, 10 colateral futuro, cambio/reserva = 9810 ADA menos comisión. Los roles son convenciones off-chain, no locks del ledger. Se registrarán referencias concretas tras observación. No usar el colateral como entrada ordinaria en etapas posteriores; la reserva debe excluirse explícitamente de la selección automática.

`cd off-chain && node experiments/preprod-split.mjs --split-preprod`

El ejecutable revalida ambas evidencias P0, red y fondos vivos; construye, inspecciona CBOR, verifica hash Blake2b-256 y firma Ed25519, comprueba conservación, comisión exacta y ausencia de campos Plutus. Persiste CBOR firmado y marcador exclusivo en `~/.local/state/grantflow/preprod/p1-split.submission.json` antes de un único POST. Luego consulta la transacción, UTxOs históricos y vivos. Bloque/indexador no equivale a finalidad. Si hay envío incierto, no eliminar marcador ni reenviar: `node experiments/preprod-split.mjs --observe-preprod` sólo consulta y concilia. Si el error ocurre antes de crear marcador, revisar evidencia antes de intentar nuevamente.

Pruebas realizadas en entorno de generación: sintaxis JS, continuidad P0, prueba sintética de decodificación CBOR, conservación, firma válida, firma alterada y comisión discordante (hashes Blake2b calculados con Python para esa prueba aislada, no en el ejecutable). Pendiente ejecución real MeshJS/Blockfrost y resolución de @noble/hashes, dependencia transitiva ya utilizada en 012B. No se abre proyecto ni se publica script en P1. Fan-out REST propio y tiempos instrumentados; no incluye lecturas internas de Mesh; SQL y percentiles bajo carga no medidos.
