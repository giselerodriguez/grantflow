# GF-PREPROD-P5-A — Evaluación de primera necesidad

Objetivo: evaluar RegisterNeed en preprod con el contrato existente y reference script P3. No firmar, enviar, solicitar faucet ni consumir estados. No se abre la billetera del opener; se crea o reutiliza una billetera receptora exclusiva para preprod en `~/.local/state/grantflow/preprod/recipient-p5.json` (0600, directorio privado). Solo se incluye dirección pública y hash de clave en la evidencia. Nunca subir el archivo privado. La dirección de pago contractual posterior será enterprise derivada del hash receptor, no necesariamente la dirección base de cambio.

## Definición experimental

- Namespace `GRANTFLOW-PREPROD`, referencia `EQUIPMENT-001`, categoría `EQUIPMENT`.
- Límite aprobado 12 ADA, pagado 0. Evidencia sintética SHA-256 de `GRANTFLOW/PREPROD/EQUIPMENT-001/EVIDENCE` (no certifica un gasto real).
- Autoridad de aprobación opener, receptor distinto. El compromiso A permanece intacto.
- Entradas: REGISTRY P2-B #1 (5 ADA), cambio P4-B #2 (58.846335 ADA).
- Referencias de lectura: PROJECT P4-B #0, script P3 #0. Colateral explícito P1 #2 (10 ADA).
- Salidas: REGISTRY actualizado 5 ADA, nuevo nodo 5 ADA, NEED 5 ADA, cambio 48.846335 ADA menos comisión. Mint de dos NFT. Capital financiero 20 ADA sin modificación; custodia hipotética 50 ADA, 30 ADA técnicos, seis estados.

## Controles

Continuidad de evidencias mediante SHA-256, blueprint, red, parámetros y modelos de costo; snapshots inicial/final; identidad de script; tres vectores de identidad canónicos; auditoría de cuerpo, entradas, referencias, autoridad, datums, mint, cambio, colateral, redeemers y comisión. Preservar todos los candidatos y rondas de evaluación. La evaluación no prueba por sí sola aceptación por el ledger ni firma. P5-B se prepara después de auditoría independiente.

## Ejecución

`cd ~/proyectos/grantflow/off-chain`

`node experiments/preprod-need-evaluation.mjs --evaluate-preprod`

Requiere `BLOCKFROST_PROJECT_ID` de preprod y evidencias P1-P4-B en runs. Resultado `built_pending_independent_audit`; compartir JSON `preprod-need-evaluation-*.json`. No compartir credenciales. Si cambia el estado o parámetros, se detiene sin enviar.

## Verificaciones locales

Sintaxis JavaScript, tres vectores comparados con codificación Python independiente y auditor sintético positivo/negativos (raíz de referencia incorrecta, token de necesidad incorrecto, datum modificado). No se ejecutó el SDK conectado a Blockfrost en el entorno de preparación. No hay modificación Aiken. Los importes e identidad de la necesidad son decisiones experimentales.
