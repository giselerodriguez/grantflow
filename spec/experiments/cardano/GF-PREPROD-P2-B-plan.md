# GF-PREPROD-P2-B — Apertura efectiva

## Objetivo
Firmar exactamente el candidato auditado de P2-A, sin reconstruir ni reparametrizar. Sólo preprod, sin faucet y sin tocar Yaci.

## Ejecución
Desde `off-chain` y con `BLOCKFROST_PROJECT_ID` de preprod ya exportado:

```bash
node experiments/preprod-opening-submit.mjs --open-preprod
```

Si existe un marcador o un envío incierto, exclusivamente:

```bash
node experiments/preprod-opening-submit.mjs --observe-preprod
```

## Barreras
SHA-256 exactos de P1, P2-A y blueprint; red magic 1; parámetros y modelos de costo compatibles con la evaluación; estado vivo inicial idéntico; verificación de firma, testigos, cuerpo, tamaño y comisión. Semilla única y colateral independiente. Marcador persistente exclusivo antes del único POST; no reenviar ante incertidumbre. Conciliación por hash, entradas/salidas y conjuntos vivos. Se conservan los tiempos y errores históricos de observación. Si hay discrepancias, detenerse. No eliminar marcadores sin investigación.

## Resultado esperado
PROJECT #0, REGISTRY #1 y ORDERS #2 con 5 ADA y NFT individual; cambio #3 de 84,266333 ADA; infraestructura, colateral y reserva de P1 intactos. Sin capital financiero comprometido. Aceptación y observación no equivalen a finalidad irreversible.

## Alcance de pruebas
Sintaxis Node; auditoría del candidato sobre la evidencia real; prueba aislada de la verificación de firma con clave efímera, rechazo de autoridad distinta y firma alterada, y comparación de salidas con datum alterado. La ejecución real con MeshJS/Blockfrost queda pendiente. El comparador de datums convierte explícitamente el depósito serializado como cadena decimal a entero. Si el proveedor omite data_hash para un datum inline, se exige igualmente la coincidencia exacta de los bytes del datum; si informa hash, debe coincidir.
