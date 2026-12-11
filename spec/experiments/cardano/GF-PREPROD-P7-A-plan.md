# GF-PREPROD-P7-A — Fondeo de segundo financiador

Experimento exclusivo de preprod (magic 1); sin cambios Aiken, sin ejecución Plutus ni faucet. Baseline P6-B auditada. Generar o recuperar billetera `funder-b-p7.json` en `~/.local/state/grantflow/preprod` (0600; directorio privado). Autoridad distinta de opener y beneficiario. Origen económico común: faucet inicial; independencia de claves, no independencia del origen del capital ni de los operadores humanos.

Consumir exclusivamente reserva P1 #3 (9809825963 lovelaces). Crear dos salidas a B: 100000000 y 10000000 lovelaces (operativa y colateral); cambio a opener. Mantener todos los demás UTxOs de opener, siete estados contractuales y pago P6-B. Los roles son convenciones off-chain. La operación no crea un compromiso. El próximo compromiso deberá ser firmado por B; la futura liquidación conjunta exigirá las dos autoridades.

Verificar red, blueprint, hash P6-A/P6-B, estado completo, firma Ed25519, CBOR, fee exacta, conservación, entradas y salidas antes de POST. Un único POST, marcador persistente creado con wx; conciliación repetida, preservando intentos. No repetir si POST ambiguo; usar `--observe-preprod`. No consumir otros UTxOs durante el experimento. No publicar claves ni identificador Blockfrost.

Ejecutar desde off-chain: `node experiments/preprod-funder-funding.mjs --fund-preprod`. Consultar exclusivamente con `node experiments/preprod-funder-funding.mjs --observe-preprod`. Evidencia `preprod-funder-funding-*.json`.

Verificaciones locales: sintaxis, candidato sintético firmado y sin firmar, tres rechazos (fee alterada, identidad de destinatario inconsistente, firma alterada), conciliación simulada y rechazo de salida indexada incorrecta. No se ejecutó SDK ni Blockfrost reales desde el entorno de preparación. Fee real y tamaño pendientes. Las pruebas no demuestran independencia operativa humana ni seguridad de todas las transiciones. No hay cambios en Yaci.
