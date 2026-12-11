# GF-PREPROD-P9 — Saturación computacional

## Objetivo y alcance

Estudiar la frontera operativa de la implementación de GrantFlow en Cardano preprod, sin confundir límites del ledger, límites del SDK, defectos contractuales y fallos de infraestructura. No modificar el contrato ni los experimentos históricos. Comparar con GF-CARDANO-012D; las identidades, referencias, orden de entradas y parámetros pueden diferir entre redes, por lo que la comparación no es causal ni una réplica byte a byte.

## Preparación

- P9-A1-A: candidato de fondeo, sin firma ni envío. Crear o reutilizar cinco billeteras de prueba C–G, independientes de A, B y beneficiario. Archivos privados fuera del repositorio `~/.local/state/grantflow/preprod/funder-{c,d,e,f,g}-p9.json`, modo 0600, directorio 0700. Nunca imprimir semillas. No se lee la clave de A.
- P9-A1-B: auditoría independiente, firma exacta por A, envío único, conciliación de los nueve conjuntos. Pendiente, no incluido en este ZIP.
- P9-A2: cinco compromisos de 40 ADA de principal y 5 ADA de depósito cada uno. Registrar y conciliar secuencialmente; cada registro consume PROJECT.
- P9-B: diez necesidades nuevas de 10 ADA, 5 ADA de depósito por nodo y 5 por necesidad. Identidades nuevas, categorías compatibles. Preservar las necesidades previas y los dos pagos.
- P9-C: sólo evaluación de liquidaciones alternativas sobre un mismo snapshot, con firmas declaradas, no testigos reales. Cada línea de la matriz comparable aporta 2 ADA. Control inicial/final idéntico. Medir C/N/L, topología, tamaño estimado, presupuestos por redeemer, comisión prevista, latencia y fan-out instrumentado.

## Fondeo

Entrada única: reserva P7-A#2, 9.699,654786 ADA. Cinco pares de salidas operativas/colateral (100/10 ADA cada par), 250 ADA de infraestructura de A, cambio a A = 8.899,654786 ADA menos comisión. 12 salidas normales; ningún script, NFT, datum, reference input ni colateral transaccional. Fondos trasladados desde el faucet histórico; no son compromisos ni fondos reales. No usar el UTxO operativo existente de A ni los colaterales existentes.

P9-A1-A fija evidencia P8-C-B por SHA-256, comprueba blueprint, parámetros y modelos de costo, los cuatro conjuntos históricos (13 estados) y cinco conjuntos nuevos vacíos antes y después de construir. Verifica destinos, importes, conservación, hash y fee estimado. No modifica el ledger.

## Matriz inicial P9-C (sujeta a disponibilidad real)

Controles 1/1/1, casos 4/4/16, 5/5/10–12, 1/8/8, 1/9/9, 1/10/10, 4/5/14–16, 5/6/6–8, 3/6/12. Para 5/5/10–12 comparar distribuciones por filas, columnas y balanceada conforme a 012D. Los candidatos son alternativas, no operaciones acumulativas. Diferenciar aceptación de evaluación, construcción dentro de límites y rechazo por guard del SDK. No atribuir una frontera a una sola variable sin controlar las demás. No enviar las transacciones de saturación.

## Criterios y limitaciones

Auditor puro reutiliza decodificador existente, valida Bech32 y usa índice por dirección/valor. Diez pruebas aisladas (incluye regresión CBOR real P7-A y candidato sintético de doce salidas). Blake2b local sustituido por Python durante las pruebas; MeshJS/Blockfrost no ejecutados localmente. Transporte REST sigue parcialmente duplicado; consolidación después del hito. Fan-out esperado del ejecutable: 2 lecturas de configuración y 18 consultas de direcciones si no hay paginación, excluye internas SDK. No se infieren p95/p99 de muestras pequeñas ni se mide SQL. No afirmar disponibilidad en preprod hasta observar transacciones y verificar evidencias. Mantener snapshots y hashes; no repetir envíos automáticamente.
