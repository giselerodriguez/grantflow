# GF-PREPROD-P6-B — Primera liquidación efectiva

Ejecutar desde off-chain con BLOCKFROST_PROJECT_ID preprod ya exportado:

```
node experiments/preprod-settlement-submit.mjs --settle-preprod
```

Sólo candidato P6-A auditado y fijado por SHA-256. Verifica continuidad, modelos de costo, blueprint, estado previo, identidad económica, firma Ed25519, cuerpo intacto y comisión. No reconstruye, no solicita faucet. Firma sólo con opener local en archivo privado, sin imprimir claves. Si cambia cualquier estado previsto, aborta. Marcador persistente exclusivo antes de POST: `~/.local/state/grantflow/preprod/p6-settlement.submission.json`. No reenviar si existe marcador. Conciliar mediante:

```
node experiments/preprod-settlement-submit.mjs --observe-preprod
```

Consulta transacción, clasificación de entradas, salidas, estados y UTxO de pago enterprise. Espera conciliación hasta cinco minutos por intento; si no se verifica, conserva evidencia y exige observación posterior. Las respuestas de endpoints pueden estar temporalmente desalineadas. No prueba finalidad irreversible. El destinatario de prueba no debe gastar el pago durante la conciliación. Preservar evidencia y marcador.

Salida esperada: observed_and_checked, 7 estados contractuales, pago #4 12 ADA, cambio #5 42.745049 ADA. Capital 20 aportado, 12 desembolsado, 0 reembolsado, 8 disponible; necesidad 12/12. Custodia 43 ADA. Referencia y colateral intactos.

Pruebas locales: sintaxis Node, auditoría Python del candidato, auditor JavaScript aislado sobre CBOR real, tres vectores, firma sintética Ed25519, rechazo de firma alterada/autoridad incorrecta/fee incorrecta, conciliación simulada de siete estados y pago, rechazo de clasificación de referencia y pago incorrectos. No se ejecutó MeshJS/Blockfrost desde el entorno de generación. Sin modificación Aiken. El escenario usa valores fijos experimentales y snapshots completos; no es una API de producción ni prueba de concurrencia. No se agrega plazo de validez al candidato auditado; si queda un intento incierto, no reconstruir ni reenviar automáticamente.
