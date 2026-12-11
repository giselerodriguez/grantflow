# GF-PREPROD-P4-A — Evaluación del primer compromiso

Objetivo: construir y evaluar una transacción de registro sobre estados vivos preprod, usando únicamente el reference script P3. No firmar, enviar, solicitar faucet ni leer claves privadas. P4-B queda condicionado a auditoría del candidato.

## Definición experimental

- Opener y financiador A: misma autoridad de P2. No es una prueba multifinanciador ni de separación de autoridad.
- Principal 20 ADA, categoría EQUIPMENT, depósito técnico 5 ADA; hash de acuerdo SHA-256 de `GRANTFLOW/PREPROD/COMMITMENT/A/001`.
- Consumir PROJECT #0 y cambio #3 de P2-B (84,266333 ADA). Leer referencia P3 #0; colateral P1 #2 (10 ADA), independiente. No usar reserva ni cambio de infraestructura.
- Token de compromiso: Blake2b-256 de CBOR CommitmentSeed, dominio GRANTFLOW/COMMITMENT/V1 y referencia de la raíz consumida. Vector esperado `25f223aa53cefb9aa9270ed3fc3d36cb8165a1ea306f45910355fba63b07bac7`.
- Sucesor PROJECT con contador 1, 5 ADA; compromiso inicial 25 ADA con C=20, D=0, R=0, S=20. Cambio 59,266333 ADA menos fee. REGISTRY y ORDERS no consumidos.
- Si se ejecutara con éxito, custodia 40 ADA (20 principal y 20 técnicos), cuatro estados. P4-A no modifica estado.

## Controles

Continuidad hashes P1/P2-A/P2-B/P3, blueprint, parámetros y modelos de costo, snapshots exactos, roles de inputs y referencia, datums y mint, firmante requerido único, colateral separado y retorno, ausencia de script inline y testigos de firma, presupuestos por redeemer y fee (base, ejecución y referencia de 11225 B). Capturar serializaciones y respuestas del evaluador. La igualdad estricta de estado y parámetros puede detener el experimento por cambios externos; no relajar sin investigar.

## Ejecución

Desde `off-chain`, con `BLOCKFROST_PROJECT_ID` preprod ya configurado:

```bash
node experiments/preprod-commitment-evaluation.mjs --evaluate-preprod
```

Entregar JSON `preprod-commitment-evaluation-*.json` y terminal. Sintaxis validada y auditor estructural probado con fixture independiente (positivo y tres negativos). La integración MeshJS/Blockfrost no se ejecutó en el entorno de preparación. No afirmar equivalencia de ejecución con Yaci hasta obtener medición real.
