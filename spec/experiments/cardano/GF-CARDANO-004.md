# GF-CARDANO-004 — Registro de compromiso financiero

## Resultado

- Estado: `observed_and_checked`; 9 comprobaciones positivas.
- Inicio: 2026-12-11T02:14:52.218Z (UTC).
- Red: Yaci devnet local, magic 42; slot de 1 s; época de 600 slots.
- Modo: script incluido en el witness, misma billetera para autoridad y financiador.
- Bloque: 1797; slot: 3588.
- Transacción: `7ec25b44c790977cf73d5a33f171b54a992112cf52790a20b539aa81f0b09663`.
- Política: `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`.
- Blueprint SHA-256: `81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4`.
- Parámetros de referencia SHA-256: `bd543207ceaaba5a772e685354cea7feacd115a72d3656b3a113f90192cc15be`.
- Diferencias en los parámetros comparados: ninguna. Persiste la discrepancia entre la versión de protocolo de parámetros (11.0) y la informada por el bloque (12.0); no resuelta.

## Evidencia y trazabilidad

- `runs/project-commitment-2026-12-11T02-14-52-208Z.json`
- SHA-256 del JSON recibido: `d379baa66d0fdaf82a1bcb9f1173b4c34e0b1ffbf6d0411510bec0cec26a303d`.
- Apertura precedente SHA-256: `a8666168f7f94d374ff6a4c166a611cd988a6f4ff36e62878733b0463457059a`. Coincide con el archivo recibido de GF-CARDANO-003.
- CBOR firmado SHA-256 informado por el experimento: `93b8585eff53b7fffba84b7895bd30b93cdddc1ed18309e7b7949a75444e4fb6`. No se dispone del CBOR firmado completo para recalcularlo.
- La salida de terminal y el JSON adjunto contienen el mismo identificador de transacción.

## Transición financiera

Se consume PROJECT de la apertura (índice 0) y el cambio de la billetera (índice 3). Se crean PROJECT con contador 1, COMMITMENT y cambio. REGISTRY y ORDERS no figuran entre las entradas consumidas.

| Concepto | Lovelace |
|---|---:|
| Entrada PROJECT | 5.000.000 |
| Entrada de financiación | 84.266.333 |
| Total entradas | 89.266.333 |
| PROJECT sucesor | 5.000.000 |
| COMMITMENT | 25.000.000 |
| Cambio | 58.522.482 |
| Total salidas | 88.522.482 |
| Comisión | 743.851 |
| Diferencia | 0 |

El datum de COMMITMENT registra 20.000.000 de principal, cero desembolsado, cero reembolsado, 20.000.000 de saldo y 5.000.000 de depósito técnico. Se cumple C = D + R + S. La categoría es EQUIPMENT.

El vector de identidad del compromiso se comprobó independientemente con Blake2b-256 (digest de 32 bytes) aplicado al CBOR registrado:
`d8799f574752414e54464c4f572f434f4d4d49544d454e542f5631d8799f5820d7e6ec068b80536221a73bbebe0ec08531e35a4d2cc543360910796ff61131c700ffff`

Resultado: `591304bfc2ddfc503923cf8e12f4df7645af5624163e82a85a612d62f9a4a112`, coincidente con el identificador del datum y el NFT.

Estado acumulado inferido de las dos transacciones: 20 ADA de capital financiero y 20 ADA de depósitos técnicos (4 estados); total 40 ADA. Los registros no consumidos se verificaron en el preflight del experimento; no se ha realizado aquí una nueva consulta independiente del conjunto UTxO vigente.

## Métricas

| Métrica | GF-CARDANO-002 | GF-CARDANO-003 | GF-CARDANO-004 |
|---|---:|---:|---:|
| Bytes firmados | 290 | 12.129 | 12.276 |
| Comisión (lovelace) | 168.141 | 733.667 | 743.851 |
| CPU declarada | 0 | 180.556.989 | 215.784.324 |
| Memoria declarada | 0 | 547.506 | 567.886 |
| Construcción (ms) | 41,545 | 469,942 | 445,616 |
| Firma (ms) | 9,065 | 11,844 | 15,858 |
| Envío (ms) | 88,638 | 29,314 | 16,473 |
| Envío a observación (ms) | 1.102,704 | 1.038,624 | 1.034,385 |

Parametrización: 80,171 ms. Lectura del proyecto: 18,266 ms. Observación posterior al envío: 1.017,578 ms. Son muestras individuales; no permiten inferencia de p95/p99 ni finalidad de consenso.

### Presupuestos registrados

| Redeemer | CPU | Memoria |
|---|---:|---:|
| spend | 60.039.749 | 145.849 |
| mint | 155.744.575 | 422.037 |
| Total | 215.784.324 | 567.886 |

La suma coincide con MeshJS. Son presupuestos declarados, no necesariamente consumo exacto.
Utilización: tamaño 74,93 % (4.108 bytes restantes), CPU 2,16 %, memoria 3,44 % de los límites reportados. El script parametrizado mide 11.223 bytes; es el mismo de la apertura, no se duplica por tener dos propósitos de ejecución.

### Comisión

- Base: 155.381 + 44 × 12.276 = 695.525 lovelace.
- Ejecución: techo(567.886 × 0,0577 + 215.784.324 × 0,0000721) = 48.326 lovelace.
- Total: 743.851 lovelace, coincide con builder y ledger.
- Colateral declarado: 1.115.777 lovelace (150 % redondeado hacia arriba); entrada de 10 ADA no consumida en la operación válida.
- Comisión acumulada de apertura y compromiso: 1.477.518 lovelace.

## Comprobaciones del experimento

- [x] `valid`
- [x] `rootConsumed`
- [x] `twoSuccessorStates`
- [x] `rootSuccessorExact`
- [x] `commitmentExact`
- [x] `otherRegistriesNotConsumed`
- [x] `conservation`
- [x] `feeMatchesBuilder`
- [x] `onlyExpectedAddresses`

## Hallazgos y pendientes

1. Tamaño domina el presupuesto en estas operaciones pequeñas; comparar scripts de referencia incluyendo comisión de referencia, depósito, publicación y disponibilidad.
2. La raíz PROJECT se consume al registrar un compromiso. Dos altas construidas sobre la misma raíz compiten por esa UTxO, independientemente de la identidad del financiador. Medir conflictos, reintentos, latencia y throughput; no confundir hipótesis de contención con benchmark ejecutado.
3. Depósitos de 5 ADA por estado elegidos experimentalmente; no representan mínimos del ledger. Medir mínimos reales y crecimiento de datums. Separar principal, depósitos, comisiones y colateral.
4. Misma billetera para autoridad y financiador: queda pendiente probar actores independientes, firmas múltiples y casos adversariales reales.
5. Instrumentar fan-out de consultas al proveedor, latencias por etapa y distribución p95/p99 con muestras suficientes. Costo SQL interno del indexador no medido; no atribuirlo al protocolo financiero sin evidencia.
6. Probar registro de necesidad, liquidación simple, multifinanciador, saturación y concurrencia con la misma línea base. No dividir automáticamente una liquidación atómica para satisfacer límites tecnológicos.
7. No hay recuperación de capital implementada; uso exclusivamente experimental. No operar con fondos reales.
8. Incorporar pruebas de serialización y vectores de identidad reproducibles entre Aiken y off-chain.

## Alcance de la verificación

Se inspeccionaron los archivos recibidos y se recalcularon identidad, conservación, sumas de presupuestos, comisión y porcentajes. No se consultó el nodo local directamente desde esta auditoría. Los resultados se limitan a una operación exitosa en el devnet, no a capacidad de red pública ni a seguridad integral del protocolo.
