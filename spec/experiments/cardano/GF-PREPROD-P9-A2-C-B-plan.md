# GF-PREPROD-P9-A2-C-B — Registro efectivo de C

Firmar sólo el candidato P9-A2-C-A fijado por SHA-256. Verificar dos firmas Ed25519, preservación exacta de cuerpo/redeemers, parámetros, blueprint y nueve conjuntos vigentes antes y después de firmar. Un solo POST a preprod con marcador exclusivo previo; ante incertidumbre sólo observar. Nunca reconstruir ni reenviar. Conciliar 14 estados contractuales, preservar los fondos de A, B, D–G y los dos pagos, y verificar el colateral de C. C paga comisión y depósito. La raíz debe avanzar de 2 a 3.

Estado previsto: 80 ADA comprometidos históricos, 56 disponibles, 24 pagados, 70 depósitos técnicos, 126 custodia. C externo 64,573993 ADA; comisión acumulada 6,014726 ADA. Total 10000 ADA de prueba.

Ejecutar desde off-chain:

```
node --test experiments/tests/preprod-saturation-commitment-audit.test.mjs experiments/tests/preprod-saturation-commitment-confirmation.test.mjs
node experiments/preprod-saturation-commitment-c-submit.mjs --register-preprod
```

Si hay intento de envío incierto con marcador existente: `--observe-preprod`. No borrar el marcador. Pruebas offline 21/21, Node con sustituto Blake2b Python; fixture candidato real C y firma real histórica B, conciliación simulada. MeshWallet y Blockfrost pendientes de ejecución. No modificar Aiken. Registrar D–G secuencialmente tras conciliar y auditar C.
