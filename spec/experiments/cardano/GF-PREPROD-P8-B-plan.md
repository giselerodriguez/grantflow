# GF-PREPROD-P8-B — Registro efectivo de necesidad de control

Firma y envío exclusivamente del candidato P8-A auditado, sin reconstrucción ni cambios Aiken. Preflight comprueba hashes históricos, parámetros, cuatro conjuntos activos y transición de registro. Firma única del opener con billetera local preprod. Marcador exclusivo antes del envío; si existe, sólo observación. La conciliación verifica 13 estados, ambos pagos previos y fondos de B intactos. Custodia prevista 81 ADA =16 capital +65 depósitos; 24 ADA pagados; 6 ADA pendientes; fee acumulada 5.391802 ADA; fondos A 9805.034205 ADA y B 84.573993 ADA. Total 10000 ADA.

```bash
cd ~/proyectos/grantflow/off-chain
node --test experiments/tests/preprod-registry-interval.test.mjs experiments/tests/preprod-second-need-audit.test.mjs experiments/tests/preprod-security-need-confirmation.test.mjs
node experiments/preprod-security-need-submit.mjs --register-preprod
```

Sólo si las 29 pruebas pasan. Si observación pendiente, `node experiments/preprod-security-need-submit.mjs --observe-preprod`; no repetir envío. El ZIP incorpora exclusivamente archivos nuevos; requiere módulos previos instalados. Once pruebas nuevas pasaron localmente, incluida firma histórica real, candidato real y conciliación simulada. Se reutiliza auditor, selector de intervalos y verificador de firma. Comparación de conjuntos indexada por referencia, costo esperado lineal en número de UTxOs para activos de longitud acotada (excluye costo de ordenar activos individuales). No se ejecutó integración MeshJS/Blockfrost aquí; Blake2b local mediante sustituto Python. Transporte REST aún duplicado. No se ha realizado todavía prueba negativa Plutus.
