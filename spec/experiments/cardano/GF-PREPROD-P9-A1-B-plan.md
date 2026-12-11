# GF-PREPROD-P9-A1-B — Fondeo efectivo

Firmar únicamente el candidato auditado P9-A1-A con A; no reconstruirlo. Comprobar hashes de evidencias, blueprint y parámetros actuales, nueve conjuntos UTxO, firma Ed25519, cuerpo intacto, tamaño 944 B y comisión 196917. Guardar marcador exclusivo antes del único POST preprod. Ante resultado incierto usar sólo --observe-preprod. Conciliar una entrada, doce salidas, trece estados, B y beneficiario intactos y C–G con 110 ADA cada uno. No leer claves C–G, solicitar faucet ni ejecutar scripts. Resultado esperado observed_and_checked; no afirmar inclusión antes de observarla.

```bash
cd ~/proyectos/grantflow/off-chain
node --test experiments/tests/preprod-saturation-funding-audit.test.mjs experiments/tests/preprod-saturation-funding-confirmation.test.mjs
node experiments/preprod-saturation-funding-submit.mjs --fund-preprod
# Sólo si la observación queda pendiente:
node experiments/preprod-saturation-funding-submit.mjs --observe-preprod
```

11 pruebas nuevas y 10 regresiones pasaron localmente; sustituto Blake2b Python para Noble, firmas históricas reales P7-A verificadas mediante node:crypto. Conciliación e indexación simuladas; integración MeshWallet/Blockfrost pendiente. No cambios Aiken ni módulos históricos. Comparación indexada reutilizada; lecturas secuenciales y acotadas. El transporte REST sigue duplicado. La preparación no registra compromisos financieros.
