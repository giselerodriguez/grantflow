# GF-PREPROD-P2-A — Apertura: evaluación sin firma

Objetivo: construir y evaluar sobre preprod la apertura auditada en 003 sin enviar una transacción. Mismo blueprint 04-F; nueva identidad parametrizada por la semilla P1 #0, autoridad P0 y SHA-256 de `GRANTFLOW/PREPROD/OPENING/04-F`. La semilla se codifica como Constr(0,[hash,index]) según stdlib Aiken v4.

Tres estados iniciales PROJECT, REGISTRY, ORDERS, cada uno con NFT unitario y 5 ADA de depósito. Capital financiero inicial cero. Se consume exclusivamente la semilla de 100 ADA. Colateral explícito #2 de 10 ADA; infraestructura #1 y reserva #3 excluidas de selección. El cambio esperado es 85 ADA menos comisión. Se usa testigo inline V3, ya que aún no hay reference script. No se leen secretos de billetera, no se firma, no se envía, no se solicita faucet. El Project ID sólo se toma del entorno.

Se comprueban continuidad P1, hash del blueprint, magic, parámetros, snapshots, identidad contractual, CBOR, entradas, colateral, mint, datums, firmantes requeridos, comisión positiva, cambio y presupuestos. Se conservan rondas de serialización y evaluación. Estado esperado `built_pending_independent_audit`. La revisión independiente del candidato precederá a una fase P2-B distinta de firma y envío. Si falla, conservar JSON y terminal; ninguna transacción habrá sido enviada.

Decisión: separar evaluación de envío para auditar el primer candidato Plutus en una red pública de pruebas y controlar el riesgo operacional. Los depósitos de 5 ADA reproducen el laboratorio original, no se afirma que sean mínimos. No se mide finalidad, SQL, concurrencia o percentiles de latencia. El SDK instalado no está disponible en el entorno de autoría; se verificó sintaxis y decodificación de datums históricos, no ejecución contra Blockfrost. La selección explícita de colateral y payer acotado se apoya en documentación Mesh TxBuilder (https://meshjs.dev/apis/txbuilder/utxos y https://meshjs.dev/apis/txbuilder/options).

```bash
cd ~/proyectos/grantflow/off-chain
node experiments/preprod-opening-evaluation.mjs --evaluate-preprod
```
