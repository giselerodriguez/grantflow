# GF-PREPROD-P9-A2 — Compromisos para saturación

Objetivo: incorporar C–G, cinco compromisos independientes de 40 ADA más 5 ADA de depósito cada uno, sin tocar A/B ni los pagos existentes. Registrar de forma secuencial: cada alta consume PROJECT y crea un nuevo PROJECT; la identidad de compromiso depende de la referencia de la raíz consumida. No se pueden construir cinco candidatos independientes con la misma raíz y luego enviarlos todos.

Primera etapa P9-A2-C-A: evaluar únicamente C, usando estado auditado P9-A1-B. Entradas PROJECT y C_operating; referencia script P3; colateral C_collateral; autorizaciones A y C. PROJECT contador 2→3. Salidas PROJECT 5 ADA, COMMITMENT 45 ADA, cambio C 55 ADA menos comisión. Categoría EQUIPMENT; acuerdo sintético SHA-256 de GRANTFLOW/PREPROD/COMMITMENT/C/001. Identidad esperada `9618a81f2ee1465ccc3f76d1b89aa25242b812fdbb7c07a13a87c54e83ffc8e0`. No firma, envío, faucet ni lectura de claves privadas. Tras auditoría independiente, registrar C con el candidato exacto. Las siguientes etapas requieren raíces nuevas conciliadas.

Estado previsto tras C: 14 estados, 80 ADA comprometidos históricos, 24 desembolsados, 56 disponibles, 70 depósitos técnicos, 126 custodia. Tras cinco altas: 18 estados, 240 comprometidos, 24 desembolsados, 216 disponibles, 90 depósitos técnicos, 306 custodia. Los diez registros de necesidades de 10 ADA se harán posteriormente.

## Ejecución

Desde `off-chain`:

```bash
node --test experiments/tests/preprod-saturation-commitment-audit.test.mjs
node experiments/preprod-saturation-commitment-c-evaluation.mjs --evaluate-preprod
```

Sólo ejecutar el segundo comando si las pruebas pasan. Entregar JSON `preprod-saturation-commitment-c-evaluation-*.json` incluso si falla. No firmar ni enviar.

## Verificación local y límites

10 pruebas aisladas ejecutadas con sustitución local de Noble por Blake2b de Python; fixture sintético C, regresión CBOR real B. El auditor reutiliza decoder, identidad, Bech32 y comparación indexada. La lógica específica de auditoría de compromiso deriva de P7-B-A y permanece duplicada respecto del histórico; no se altera el histórico. El driver mantiene transporte REST duplicado. No se ha ejecutado integración MeshJS/Blockfrost. No se modifican contratos ni archivos existentes. Se opta por validar primero C antes de generalizar los registros restantes. Las mediciones no permiten inferir p95/p99. SQL no aplica.
