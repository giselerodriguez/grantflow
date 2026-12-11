# GF-CARDANO-012C — Saturación transaccional

**Estado:** auditoría offline del barrido completada. 19 candidatos construibles, 8 rechazados por presupuesto agregado en MeshJS. Sin firmas ni envíos; no implica aceptación o rechazo del ledger.

## Evidencia

- JSON: `saturation-evaluation-2026-12-11T13-34-45-352Z.json`
- SHA-256: `f58299121cbff7c462ecef4f8d66cae94093e5f6c8d7b0c6ff09cabfdea74a2d`
- Blueprint: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`.
- Fingerprint del proyecto inicial y final: `cef81f6aa54a68992a1ced6073d89b40f084d00e38849498cc02aabd30891f8a`.
- Parámetros: 16.384 B, 16.500.000 memoria, 10.000.000.000 pasos. Parámetros protocolo 11.0, bloque observado 12.0: discrepancia preexistente, no interpretada como equivalencia global.
- 27 escenarios, 54 respuestas idénticas por par, 235 serializaciones verificadas, 81 hashes de identidad, 19 hashes de cuerpo y comisiones verificados. Se contrastaron entradas, referencias, colateral, redeemers, datums, mint y conservación ADA con estados de P2. Se recalcularon sumas por redeemer y coincidencia de presupuestos con CBOR finales o prototipos fallidos. No se reejecutó Plutus en este entorno.

## Resultados

| Caso | Estado | Memoria | CPU | Memoria % | CPU % | Máx. B serializados | Ancla memoria % | Ancla CPU % |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| C1-N1-L1 | built | 2393699 | 984967477 | 14.51 | 9.85 | 2361 | 81.50 | 82.88 |
| C2-N4-L4 | built | 7564343 | 3146135398 | 45.84 | 31.46 | 4843 | 78.32 | 79.40 |
| C2-N4-L8 | built | 8938651 | 3777029802 | 54.17 | 37.77 | 5191 | 75.52 | 78.18 |
| C3-N4-L4 | built | 8849518 | 3657398856 | 53.63 | 36.57 | 5345 | 77.94 | 78.35 |
| C3-N4-L6 | built | 9576396 | 3986902629 | 58.04 | 39.87 | 5519 | 76.34 | 77.61 |
| C3-N4-L8 | built | 10372026 | 4352597100 | 62.86 | 43.53 | 5693 | 75.14 | 77.19 |
| C3-N4-L9 | built | 10722619 | 4510389852 | 64.99 | 45.10 | 5780 | 74.49 | 76.87 |
| C3-N4-L10 | built | 11092348 | 4678578801 | 67.23 | 46.79 | 5867 | 73.93 | 76.63 |
| C3-N4-L12 | built | 11861754 | 5030184984 | 71.89 | 50.30 | 6041 | 72.97 | 76.26 |
| C4-N4-L4 | built | 9859609 | 3964022110 | 59.76 | 39.64 | 5847 | 80.11 | 81.57 |
| C4-N4-L8 | built | 11516141 | 4716156724 | 69.79 | 47.16 | 6195 | 76.84 | 79.72 |
| C4-N4-L12 | built | 13172673 | 5468291338 | 79.83 | 54.68 | 6543 | 74.40 | 78.37 |
| C4-N4-L13 | built | 13621448 | 5674505350 | 82.55 | 56.75 | 6634 | 73.95 | 78.16 |
| C4-N4-L14 | built | 14016179 | 5852049441 | 84.95 | 58.52 | 6721 | 73.43 | 77.86 |
| C4-N4-L15 | built | 14409314 | 6029116899 | 87.33 | 60.29 | 6808 | 72.93 | 77.57 |
| C4-N4-L16 | built | 14829205 | 6220425952 | 89.87 | 62.20 | 6895 | 72.51 | 77.35 |
| C5-N5-L5 | built | 13793565 | 5663496958 | 83.60 | 56.63 | 7013 | 77.23 | 76.76 |
| C5-N5-L10 | built | 16217096 | 6756002368 | 98.29 | 67.56 | 7448 | 73.99 | 75.41 |
| C5-N5-L12 | memory | 17218722 | 7210138477 | 104.36 | 72.10 | 7622 | 73.00 | 75.04 |
| C5-N5-L14 | memory | 18126436 | 7614318926 | 109.86 | 76.14 | 7796 | 71.97 | 74.55 |
| C5-N5-L16 | memory | 19170058 | 8090395782 | 116.18 | 80.90 | 7970 | 71.25 | 74.34 |
| C5-N10-L10 | memory_and_cpu | 27517924 | 11418202972 | 166.78 | 114.18 | 10314 | 76.17 | 76.43 |
| C5-N10-L12 | memory_and_cpu | 28823598 | 11999136751 | 174.69 | 119.99 | 10488 | 75.07 | 75.90 |
| C5-N10-L14 | memory_and_cpu | 30150364 | 12589539619 | 182.73 | 125.90 | 10662 | 74.09 | 75.43 |
| C5-N10-L16 | memory_and_cpu | 31469150 | 13177517542 | 190.72 | 131.78 | 10836 | 73.18 | 75.00 |
| C1-N10-L10 | memory | 19631934 | 8352677048 | 118.98 | 83.53 | 8306 | 75.97 | 77.38 |
| C5-N1-L5 | built | 7417389 | 3027833984 | 44.95 | 30.28 | 4717 | 76.10 | 77.23 |

## Atribución

Los ocho fallos son `TxBuildError` / `EXUNITS_EXCEEDED` en `TxBuilder.finish`, posteriores a dos evaluaciones exitosas. Cuatro exceden únicamente memoria y cuatro exceden ambos recursos. El máximo prototipo capturado es 10.836 B; no se detecta saturación de tamaño en el barrido. No es un fallo lógico ni evidencia de un rechazo del nodo. Los candidatos fallidos no son transacciones finales.

- 4/4/16: 14.829.205 memoria, 6.220.425.952 CPU, 6.385 B sin firmar, 6.895 B con testigos provisionales, comisión calculada 1.931.274 lovelace. La estimación sintética de 012A (17.881.665 memoria) sobreestimó este caso; el harness y la topología no son idénticos.
- 5/5/10: 16.217.096 memoria, margen 282.904. 5/5/12: 17.218.722 memoria. Falta 11.
- 5/10/16: 31.469.150 memoria, 13.177.517.542 CPU, 190,72% y 131,78% de los límites. Ancla 23.030.521 memoria y 9.883.125.735 CPU.
- A 10 líneas, 1/10 usa más memoria que 5/5. El número de líneas no basta para admitir una orden. No se infiere complejidad asintótica de un solo barrido.

## Rendimiento, arquitectura y límites

25 lecturas de alto nivel (22 UTxOs y 3 de red), duración 20,300 s, mediana de construcción 652,585 ms (incluye instrumentación); 6.397,593 ms acumulados del evaluador. No se midió fan-out HTTP interno, costo SQL, latencia p95/p99 de una carga homogénea ni contención. El ancla concentra la mayor parte del presupuesto; el orden de entradas, topología y forma de datums son factores de confusión. Se conserva el conjunto de estados, autoridad, contrato, red, pagador y las referencias. No hubo comisiones efectivamente pagadas en 012C. No se cambiaron límites.

## Próximo paso

012D: repetir controles positivos y negativos, evaluar 5/5/11, variar necesidades en 1/N y extender a 4/5, 5/6 y 3/6; comparar matrices equilibradas y concentradas con C,N,L idénticos. No firmar ni enviar. Los resultados son específicos del estado y de la distribución, no máximos universales.
