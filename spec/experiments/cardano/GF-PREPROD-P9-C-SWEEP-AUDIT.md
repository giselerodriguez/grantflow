# GF-PREPROD-P9-C — Auditoría independiente del barrido

Fecha: 2026-12-11. Red: Cardano preprod, magic 1, epoch 330.

**Dictamen: PASS de integridad y clasificación experimental; 37/37 escenarios auditados.** No implica aceptación de transacciones por el ledger ni auditoría integral P0–P9.

## Evidencias y trazabilidad

- Evidencia: `preprod-saturation-sweep-2026-12-11T21-18-27-652Z.json`; SHA-256 `420cbfec75eee92f5cdee44e400cedde8f8662eb37455042b270cedd6d7940c4`; 9891283 bytes.
- plan: `preprod-saturation-plan-2026-12-11T20-56-05-308Z.json`; SHA-256 `6fc8e2d755f0f678b5c1a7abae89e2ab1c6bdaf4b7183f0f2e2a390f5b9c87d5` recalculado.
- pilot: `preprod-saturation-pilot-2026-12-11T21-05-19-616Z.json`; SHA-256 `b992d47e8907d9e22727112f2cd4d9e25324e4d70a2f41800828a8b483cacac6` recalculado.
- baseline: `preprod-saturation-need-10-submit-2026-12-11T20-42-59-289Z.json`; SHA-256 `ec9007b6b8988612f7ee1b647a17897dbe1c5cade09ce4ba7e2ace596c61ed75` recalculado.
- Blueprint SHA-256 `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4` y modelo de costos `2e919e35162c0d1f135101815dfe6f04a72bce0f102485005de3dd1e09324ccb` recalculados.
- Devnet 012D-R2: `saturation-boundary-r2-2026-12-11T13-48-09-911Z.json`; SHA-256 `6089e88ae1b1698e093f2299fa6106a074c36dc578b5a0881b8f48e5f0c29472`; 29 matrices idénticas al plan.
- Salida de terminal: resumen de 37 casos contrastado con JSON y CBOR; regresión reportada 204/204, 789,425 ms.

## Controles ejecutados

- Python independiente: 324 hashes de serialización y decodificaciones CBOR, 74 evaluaciones registradas concordantes, 356 líneas reconstruidas desde matrices, 37 hashes de cuerpo y contenido económico, identidad común de orden y recibo, datums, entradas, referencias, colateral, firmantes requeridos, mint, salidas, redeemers y conservación exacta del valor.
- JavaScript: reconstrucción de 37 definiciones desde la base congelada y el plan, auditorías auditBuilt/auditGuard, verificación del piloto, snapshots y parámetros. 37/37. Entorno local con sustituto Blake2b basado en Python, no SDK Mesh completo.
- 39 snapshots del barrido (inicial, 37 posteriores a cada caso, final), nueve conjuntos, 58 UTxOs únicos y 38 estados contractuales preservados; se incluyen los hashes de bloque. Comparados contra 10-B.
- Reproducción byte a byte del CBOR del piloto. Sin firmas reales, envíos o gasto de ADA.
- 37 candidatos distintos, 28 construidos y 9 intermedios detenidos por EXUNITS_EXCEEDED; 8 sólo memoria, 1 memoria y CPU. Ningún caso supera tamaño estimado de 16.384 B. Ningún error sin atribución.

## Resultados por escenario

| Caso | Estado | Memoria | CPU | Bytes firmados estimados |
|---|---|---:|---:|---:|
| C1-N1-L1 | Construido | 2400059 | 997306466 | 2423 |
| C4-N4-L16 | Construido | 15141045 | 6437890168 | 6957 |
| C5-N5-L10 | Construido | 16280696 | 6802722396 | 7510 |
| C5-N5-L11 | Construido | 16714087 | 6994008088 | 7597 |
| C5-N5-L12 | Construido | 17242454 | 7235564410 | 7684 |
| C1-N6-L6 | Construido | 9668016 | 4027479260 | 5723 |
| C1-N7-L7 | Construido | 11644015 | 4847086400 | 6383 |
| C1-N8-L8 | Construido | 13792840 | 5737333154 | 7047 |
| C1-N9-L9 | Construido | 16115719 | 6698743627 | 7707 |
| C1-N10-L10 | Guard ExUnits | 18613880 | 7731808500 | 8368 |
| C4-N5-L5 | Construido | 12242175 | 5058548301 | 6569 |
| C4-N5-L8 | Construido | 13615126 | 5681358348 | 6834 |
| C4-N5-L10 | Construido | 14517492 | 6089577575 | 7008 |
| C4-N5-L12 | Construido | 15405682 | 6490429332 | 7182 |
| C4-N5-L14 | Construido | 16343488 | 6917067234 | 7356 |
| C4-N5-L16 | Construido | 17210414 | 7306867786 | 7530 |
| C5-N6-L6 | Construido | 16130486 | 6646948198 | 7735 |
| C5-N6-L7 | Construido | 16667019 | 6889692233 | 7822 |
| C5-N6-L8 | Construido | 17171836 | 7115140878 | 7909 |
| C5-N6-L10 | Guard ExUnits | 18270422 | 7612965101 | 8083 |
| C3-N6-L6 | Construido | 13087190 | 5497314724 | 6727 |
| C3-N6-L9 | Construido | 14441537 | 6109890237 | 6992 |
| C3-N6-L12 | Construido | 15774620 | 6711406189 | 7253 |
| C5-N5-L10-row | Construido | 16187848 | 6753090062 | 7510 |
| C5-N5-L11-row | Construido | 16716215 | 6994654740 | 7597 |
| C5-N5-L12-row | Construido | 17258758 | 7243578532 | 7684 |
| C5-N5-L10-column | Construido | 16209816 | 6765885046 | 7510 |
| C5-N5-L11-column | Construido | 16684671 | 6978949822 | 7597 |
| C5-N5-L12-column | Construido | 17185750 | 7206094530 | 7684 |
| C1-N11-L11 | Guard ExUnits | 21286095 | 8836037092 | 9028 |
| C4-N5-L15 | Construido | 16760029 | 7103004845 | 7443 |
| C5-N6-L9 | Guard ExUnits | 17717053 | 7362053637 | 7996 |
| C5-N6-L11 | Guard ExUnits | 18733775 | 7816643018 | 8170 |
| C6-N6-L6 | Guard ExUnits | 17818175 | 7298286856 | 8237 |
| C6-N7-L7 | Guard ExUnits | 20409659 | 8364649125 | 8897 |
| C7-N7-L7 | Guard ExUnits | 22273637 | 9081538645 | 9269 |
| C7-N11-L11 | Guard ExUnits | 35125517 | 14406296190 | 11909 |

## Fronteras observadas

- C1: N9/L9 16.115.719 pasa; N10/L10 18.613.880 excede. N11/L11 21.286.095 excede.
- C5/N6: L8 17.171.836 pasa; L9 17.717.053 excede; L10 y L11 también exceden.
- C4/N5: L16 17.210.414 pasa. No se investigó L17.
- C5/N5: L12 pasa en los tres patrones (máximo 17.258.758, row); no se investigó L13.
- C6/N6/L6 excede (17.818.175) pese a tener sólo seis aristas; C4/N4/L16 pasa (15.141.045). El conteo L por sí solo no predice viabilidad.
- C7/N11/L11: 35.125.517 memoria, 14.406.296.190 CPU, 11.909 B estimados; 200,72%, 144,06% y 72,69% de los límites respectivos.
- Anchor: entre 71,34% y 82,15% de memoria; entre 74,99% y 84,11% de CPU. Es objetivo potencial de optimización, no prueba causal.

## Comparación y topología

Devnet: 17 construidos / 12 detenidos (atribución por auditoría histórica). Preprod, mismas 29 matrices: 27 construidos / 2 detenidos. Los 8 casos adicionales aportan un construido y siete detenidos. Los límites de memoria difieren (16,5 M y 17,5 M), así como identidades, orden de contexto y parámetros: no atribuir la diferencia exclusivamente a la red o a un aumento de límite.

| L, C5/N5 | Balanceada | Filas | Columnas |
|---|---:|---:|---:|
| 10 | 16280696 | 16187848 | 16209816 |
| 11 | 16714087 | 16716215 | 16684671 |
| 12 | 17242454 | 17258758 | 17185750 |

No hay patrón universalmente más barato en las tres observaciones. La topología y orden de contexto no están completamente aislados; diferencias no prueban causalidad.

## Rendimiento y criterios técnicos

- Duración 164,250 s; 345 lecturas REST explícitas (342 direcciones, 1 genesis, 2 epochs); 1.677.123 bytes de cuerpos de respuesta contabilizados, no tráfico real de red ni llamadas internas del SDK. 74 evaluaciones adicionales registradas.
- Construcción: mínimo 1.515,032 ms, mediana 1.767,840 ms, p95 descriptivo 2.039,639 ms, p99 descriptivo 2.561,544 ms (nearest rank; 37 escenarios heterogéneos, no distribución de servicio ni SLO).
- Evaluación inicial mediana 150,541 ms, final 78,719 ms. El tiempo no equivale a CPU Plutus.
- Arquitectura, contratos: no cambios en blueprint ni reglas; plan, definición económica, driver y auditor diferenciados. Seguridad: comprobaciones de integridad y conservación; no se demuestra autorización criptográfica nueva sin firma. Fan-out: 9 lecturas por snapshot, 38 rondas de dirección; coste proporcional al volumen de estados devuelto. SQL: no aplica. Concurrencia: ejecución secuencial con base compartida; no se mide contención. Complejidad: evidencia favorable a estudiar C/N/L; pendiente análisis formal y de reserialización de evidencias.

## Limitaciones y siguientes pasos

No se reevaluó Plutus ni se consultó directamente el ledger en esta auditoría; los presupuestos son evidencia archivada. No se recalculó script-data hash ni se certificó tamaño firmado real o fase 1. Los casos detenidos son guard del constructor, no rechazo on-chain. No generalizar las fronteras a otras topologías, identidades o parámetros. H-08-B-01, pruebas de concurrencia y métricas de servicio siguen pendientes. No modificar contratos ni evidencia histórica antes de cerrar auditoría integral y commit P0–P9.

CSV derivado: `GF-PREPROD-P9-C-results.csv`; SHA-256 `a18db9900c40614e934b9cc3c2a32382fbae919cca688052a882c7ce3fb4a0bf`. Incluye fee calculada del candidato intermedio para los casos guard (no comisión pagada).
