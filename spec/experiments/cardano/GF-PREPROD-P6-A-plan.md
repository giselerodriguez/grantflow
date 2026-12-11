# GF-PREPROD-P6-A — Evaluación de primera liquidación

## Objetivo y alcance

Construir y evaluar, sin firmar ni enviar, la liquidación atómica de EQUIPMENT-001 por 12 ADA del compromiso A. Se conserva el blueprint auditado y el reference script P3. ORDER-001 bajo namespace GRANTFLOW-PREPROD. No se leen claves privadas ni se solicita faucet. P6-B queda condicionado a auditoría del candidato.

## Transición prevista

Consumir COMMITMENT A (25 ADA), NEED (5), ORDERS (5) y cambio P5-B (48,371099). PROJECT y script publicado son referencias; REGISTRY y REGISTRY_NODE no participan. Colateral P1 #2 de 10 ADA separado. Firma requerida (en futura P6-B): financiador A, que coincide con opener y pagador en este escenario. El beneficiario no necesita firmar para recibir.

| Salida prevista | ADA |
|---|---:|
| COMMITMENT sucesor | 13 |
| NEED sucesora | 5 |
| ORDERS sucesor | 5 |
| RECEIPT nuevo | 5 |
| PAYMENT | 12 |
| Cambio | 43,371099 menos comisión |

El pago lleva datum de identificación (dominio, policy, anchor, order ID, obligation key) y va a la dirección enterprise de la credencial receptora aprobada. No es la dirección base de la billetera; corresponde a la misma credencial de pago. El recibo contiene el hash del contenido económico. Se emite un único NFT de recibo. Cuatro redeemers: tres spend y un mint. Capital posterior 20 = 12 + 0 + 8; necesidad 12/12. Custodia posterior 43 ADA (8 financieros, 35 depósitos), siete estados.

## Ejecución

```bash
cd ~/proyectos/grantflow/off-chain
node experiments/preprod-settlement-evaluation.mjs --evaluate-preprod
```

Requiere BLOCKFROST_PROJECT_ID de preprod ya configurado y evidencias originales P1–P5. El ejecutable verifica hashes, parámetros, modelos de costo, continuidad del estado, roles, datums, identidades, entradas/salidas, comisión, colateral, redeemers y límites. Compara dos evaluaciones y snapshots del proyecto, pagador y dirección enterprise antes/después. El receptor debe estar vacío en la línea base elegida. Evidencia `preprod-settlement-evaluation-*.json`.

## Verificación previa y límites

Sintaxis Node comprobada; auditor CBOR probado contra muestra sintética independiente (no evaluada por Plutus), seis negativos estructurales, tres vectores de identidad y dos direcciones enterprise (actual e histórica). No se ejecutó MeshJS ni Blockfrost en el entorno de preparación. No hay resultados reales de P6-A todavía. Se mide fan-out REST explícito, no todas las llamadas internas del SDK; costo SQL del proveedor no observable. p95/p99 y contención bajo carga pendientes. Los importes y el orden de negocio son decisiones del escenario, no modificaciones del contrato.
