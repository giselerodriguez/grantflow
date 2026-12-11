# GF-PREPROD-P4-B — Registro efectivo del primer compromiso

Objetivo: firmar exactamente el candidato P4-A auditado y observar inclusión y conciliación, sin reconstruirlo. Sólo preprod. No faucet ni alteración contractual.

## Ejecución

Desde off-chain con BLOCKFROST_PROJECT_ID de preprod ya exportado:

```sh
node experiments/preprod-commitment-submit.mjs --register-preprod
```

Si existe un intento previo, no reenviar. Usar exclusivamente:

```sh
node experiments/preprod-commitment-submit.mjs --observe-preprod
```

El marcador privado `p4-commitment-a.submission.json` se crea de manera exclusiva antes de POST. Conservar el marcador y JSON aun ante timeout. No publicar la billetera ni la credencial Blockfrost. El archivo histórico P1 reconciliado debe conservar su nombre original local.

Controles: evidencia histórica fijada por SHA, blueprint, dos evaluaciones, nueve serializaciones, estado inicial y parámetros vigentes, identidad de commitment y auditoría CBOR. Firma Ed25519 de la autoridad opener; cuerpo y redeemers intactos, tamaño y comisión exactos. Releer estado antes de enviar. Conciliar entradas normales, colateral, referencia, tres salidas normales, cuatro estados vivos y UTxOs externos conservados. No confundir inclusión con finalidad irreversible. Capturar intentos de observación por separado.

Resultado previsto: raíz #0 5 ADA, compromiso #1 25 ADA, cambio #2 58.846335 ADA. El colateral de 10 ADA permanece vivo si se acepta como válida. La raíz inicial se consume; se conservan los dos sentinelas. Comisión 419998 lovelaces, tamaño firmado 1089 B.

Pruebas locales: sintaxis Node, auditoría del candidato real, firma Ed25519 sintética de prueba y rechazo de autoridad distinta, firma alterada y comisión alterada. No se ejecutó MeshJS ni Blockfrost en este entorno. Se normalizan explícitamente los valores enteros monetarios de los datums JSON, que aparecen como strings tras serializar BigInt. No se modifica el contrato. El script de observación requiere que Blockfrost informe las referencias y colateral en el endpoint UTxOs; si no lo hace, se detiene para conciliación sin reenviar.
