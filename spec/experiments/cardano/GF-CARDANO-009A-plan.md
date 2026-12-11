# GF-CARDANO-009A — Registro de un segundo compromiso independiente

Implementación incremental sobre 04-F, exclusivamente devnet magic 42. Ejecutar desde off-chain: `node experiments/cofunding-commitment.mjs --register-devnet`.

Verifica evidencia 008, cadena de evidencias y snapshots antes de actuar. B es una wallet de laboratorio persistida fuera del repo; faucet explícito 100 + 10 ADA solamente al crearla. No reintenta un faucet parcial ni un envío incierto. El archivo local de barrera de envío se conserva; conciliar su txHash antes de cualquier repetición. No compartir archivos de claves.

B paga capital 10 ADA, depósito 5 ADA y fee; A únicamente autoriza junto con B. El NFT del compromiso se deriva de la raíz vigente mediante Blake2b-256 (vector fijo recalculado independientemente). La raíz cambia su contador 1 → 2. Se esperan 11 estados y 70 ADA custodiados (55 técnicos + 15 financieros). No se liquida ninguna necesidad.

Firma parcial de ambas wallets sobre el mismo CBOR y combinación con BuiltTx.addWitnesses. Se comprueba tamaño firmado y se conserva la evidencia pública. La aceptación del nodo y las comprobaciones del indexador son necesarias para cerrar 009A. La API de firma se ha contrastado con las declaraciones entregadas; ejecución de MeshJS/Yaci y validación independiente de testigos pendientes. Si falla antes del envío, no borrar los archivos locales ni repetir el faucet. Si falla tras comenzar el envío, no reejecutar sin conciliar.

Sin cambios al contrato ni dependencias. Los montos y el origen de fondos son decisiones de laboratorio; no prueban reglas económicas generales.
