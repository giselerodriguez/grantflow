# GF-PREPROD-P7-C-B — Registro efectivo de EQUIPMENT-002

Firmar y enviar únicamente el candidato auditado P7-C-A. No reconstruir. Red exclusiva preprod, mismo blueprint. La evaluación anterior y las pruebas unitarias no prueban aceptación por el ledger.

## Ejecución

Desde `off-chain`:

```bash
node --test experiments/tests/preprod-second-need-audit.test.mjs experiments/tests/preprod-second-need-confirmation.test.mjs
node experiments/preprod-second-need-submit.mjs --register-preprod
```

Sólo si todas las pruebas pasan. Ante envío ambiguo, no reenviar ni borrar el marcador privado: usar `node experiments/preprod-second-need-submit.mjs --observe-preprod`.

## Controles

Continuidad de hashes, parámetros y modelos de costo, cuatro snapshots previos, auditor existente, identidad y firma Ed25519 del opener, cuerpo y redeemers byte a byte, tamaño 1496 B. Marcador exclusivo antes de POST; la observación no firma ni envía. Conciliación de entradas normales, referencias, colateral y cuatro salidas normales. Se esperan 10 estados activos, ambos compromisos, reference script, colaterales, wallet de B y pago anterior intactos. Nueva necesidad: 12 ADA aprobados, 0 desembolsados. Comisión prevista 477044 lovelace. Cambio 32268005 lovelace. Custodia prevista 78 ADA. Comisiones acumuladas previstas 4,165609 ADA.

## Modularización y pruebas locales

Se reutilizan `preprod-cofunding-audit.mjs` y `preprod-second-need-audit.mjs` sin reemplazarlos. Nuevo módulo puro `preprod-second-need-confirmation.mjs` para firma y conciliación, fixture con datos públicos de testnet y 9 pruebas: firma real histórica P5-B, tres mutaciones de firma/cuerpo/redeemer, auditoría de candidato real, conciliación simulada y tres modificaciones de estados. Pruebas locales con sustituto Blake2b basado en Python; no se incluye el sustituto en el ZIP. Se probó adicionalmente el preflight de evidencias aislado, sin red. Sintaxis comprobada. Integración MeshWallet/Blockfrost pendiente. Se conserva la lógica de transporte de P7-B-B; consolidación de infraestructura pendiente. No hay cambios Aiken, secretos, node_modules ni journals en el paquete.
