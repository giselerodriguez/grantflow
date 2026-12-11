# GF-PREPROD-P7-D — Evaluación multifinanciador

Sólo construcción y evaluación, sin firma/envío/faucet ni lectura de claves privadas. Se fija el estado P7-C-B mediante SHA-256 de evidencias y comparación de cuatro conjuntos activos. Blueprint inalterado, reference script de P3, parámetros y modelos de costo comprobados. No se reconstruye el historial ni se altera el ledger.

## Escenario

ORDER-002, namespace GRANTFLOW-PREPROD. A aporta 4000000 lovelaces y B 8000000 a EQUIPMENT-002. Orden canónico de las líneas por commitment ID: A (25f2…) antes de B (db9b…). Anchor A. Dos firmantes requeridos; cinco redeemers (cuatro spending, uno mint). PROJECT y reference script sólo lectura. Se consume centinela ORDERS, no el recibo anterior: ORDER-002 (3bab…) precede ORDER-001 (916a…). Nuevo recibo conserva el sucesor histórico. Financia comisión y depósito de recibo la entrada operativa A de 32268005 lovelaces. Colateral A 10000000, colateral B intacto. Beneficiario recibe una salida agregada de 12000000, con datum de pago.

Estado previsto tras eventual P7-E: A C=20,D=16,R=0,S=4; B C=20,D=8,R=0,S=12. Ambas necesidades quedan con 12 ADA aprobados/pagados cada una. 11 estados, custodia 71 ADA = 16 financieros + 55 técnicos, pagos históricos totales 24 ADA. Sin cambios efectivos en P7-D.

## Ejecución

```bash
cd ~/proyectos/grantflow/off-chain
node --test experiments/tests/preprod-multi-settlement-audit.test.mjs
node experiments/preprod-multi-settlement-evaluation.mjs --evaluate-preprod
```

Primero exigir 8/8 pruebas, luego dos evaluaciones coincidentes y `stateUnchanged=true`, `built_pending_independent_audit`. Entregar evidencia `preprod-multi-settlement-evaluation-*.json`. No firmar hasta auditoría independiente del CBOR real. No cambiar el contrato.

## Verificación local y límites

Ocho pruebas ejecutadas con Node 22 y sustituto de Blake2b por hashlib de Python (no empaquetado); se reutilizó el decodificador existente, se separó auditor/definición y se amplió conversión de listas Plutus Data. Fixture reducido de evidencia real P7-C-B; candidato de auditoría sintético, no válido como prueba de ejecución Plutus. Se verificó sintaxis de los tres nuevos módulos. No se ejecutó MeshJS ni Blockfrost localmente. La definición está deliberadamente acotada a este escenario; no es un motor de asignación. Transporte REST repetido, estimación de dos firmas de 207 bytes adicional basada en P7-B-B, pendiente verificar firma efectiva en P7-E. Sin p95/p99 ni concurrencia medida. Cinco entradas consumibles, dos referencias, siete salidas normales; cuatro estados y entrada operativa compiten por consumo.
