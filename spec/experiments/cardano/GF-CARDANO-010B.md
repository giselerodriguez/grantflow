# GF-CARDANO-010B — Registro de cuatro necesidades

Fecha: 2026-12-11. Dictamen: aprobado funcionalmente en el devnet local, dentro del alcance observado. No certificación de seguridad ni finalidad de consenso.

## Evidencia

- `runs/multiple-needs-2026-12-11T11-50-52-584Z.json`
- SHA-256 `499065785c317997932296a5cf2e685cf20abb3c6f8bf98eb0dc31bb25c91086`.
- 010A SHA-256 `d55023e6a1113638100cbb87f16b23f34812b900a2bf6fc5575dd7f95625ff70`, coincidencia comprobada.
- Política `7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42`. Script aplicado inline, 11223 bytes. Parámetros informados 11.0; bloque inicial 12.0 (discrepancia pendiente).

## Resultados

| Necesidad | ADA aprobados | Bloque | Bytes firmados | Fee lovelace | CPU | Memoria | Build ms | Envío a observación ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| EQUIPMENT-009 | 3 | 17702 | 12818 | 805799 | 396161841 | 1002810 | 497.101 | 1040.872 |
| EQUIPMENT-010 | 4 | 17703 | 12843 | 809732 | 422640534 | 1018819 | 191.852 | 1029.683 |
| EQUIPMENT-011 | 5 | 17705 | 12878 | 811213 | 422172603 | 1018381 | 211.654 | 1034.704 |
| EQUIPMENT-012 | 6 | 17706 | 12843 | 809300 | 420015057 | 1014625 | 120.266 | 1026.050 |

Hashes en orden:

- `2c05bf1c05d38a3a90fa0e40ed18e8e7e99079aa976698cbee922c108a103fcc`
- `38eed7467619d43dd777d80b00e7686fb4b7aa841e0341ee2116f1bd6e235e6d`
- `ca4e3997a7cfd3da04de780f5f13e5e4ebd98d9b626216608862cb4dbeb1e9ca`
- `60c92fef73474fa8e3357714340a637b428cca32cdb1a2ae3d04331116561acb`

60/60 controles reportados. Recalculados independientemente: cuatro hashes Blake2b-256 del cuerpo CBOR original; doce vectores de identidad; política del testigo V3; conjunto de firmantes requeridos A y C; referencia PROJECT; comisión por tamaño y presupuesto de ejecución; sumas de redeemers en CBOR y en indexador; conservación por transacción; igualdad de entradas y salidas de los dos registros indexados; colateral total al 150% redondeado hacia arriba; siete nodos del registro ordenados y alcanzables; 21 UTxOs finales y su custodia total. No se dispone de CBOR firmado completo para verificar las firmas individuales. El indexador continúa reportando required_signers null pese al campo 14 del cuerpo CBOR. No se realizó consulta independiente al nodo.

Conservación (lovelace, entradas = salidas + fee):

- 79249708 = 78443909 + 805799
- 68443909 = 67634177 + 809732
- 57634177 = 56822964 + 811213
- 46822964 = 46013664 + 809300

## Estado

50 ADA aportados, 18 desembolsados, 0 reembolsados, 32 disponibles, 105 depósitos técnicos, 137 custodia total. Cuatro necesidades nuevas suman 18 ADA aprobados, aún no pagados. Fees de esta etapa 3.236044 ADA; acumulado del protocolo 10.808413 ADA excluyendo auxiliares. Billetera externa C: 31.013664 ADA de cambio y 10 ADA de colateral separado. Las cuatro operaciones administrativas no son una única transacción. La raíz se referencia, no se consume. Cada alta agrega dos UTxOs.

## Observaciones

Duración total 5.771 s. Cuatro observaciones no sirven para estimar p95/p99. El descenso de build puede reflejar calentamiento, no una mejora algorítmica. La reutilización del cambio de C serializa las altas independientemente de la contención del predecesor. La lectura y verificación completa del proyecto implica trabajo dependiente del número de UTxOs; no se instrumentó fan-out total ni SQL del indexador. No hay medición de concurrencia. Separar depósitos recuperables en principio (recuperación aún no implementada) de fees gastados. No atribuir a Cardano las decisiones propias del adaptador.
