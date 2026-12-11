# GF-PREPROD-P9-B-01-A — Evaluación de la cuarta necesidad

Fecha: 2026-12-11. Red: preprod, network magic 1. Estado: candidato evaluado y auditado offline, no firmado ni enviado.

## Evidencia

- Archivo: `preprod-saturation-need-01-evaluation-2026-12-11T18-58-42-747Z.json`.
- SHA-256: `f06ac71aee941ca940f1ca78c65f0dc4300ca84bbcca421b8e1fb626131cd5fd`.
- Transacción: `3dfa92eb02b54625ee1f5e709a6416f00877b47cf41c4fa2b4a789b57e8057bd`.
- Política: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Antecedente G-B: `21fd64aef9f4c026c72254a7dcb5526b9c8279af8d032e2147f6064e25a6e6d7`.
- Pruebas de usuaria: 30/30; 181,750 ms.

## Auditoría independiente

Python: nueve serializaciones, tres vectores reconstruidos con CBOR y Blake2b-256, cuatro hashes de antecedentes (G, fondeo, publicación y apertura), hash del cuerpo, continuidad exacta de los nueve conjuntos de UTxOs, 18 estados intactos, dos entradas, dos referencias, un colateral, firmante A, dos NFT acuñados, tres datums de salida y dos redeemers. Las dos evaluaciones registradas coinciden con los presupuestos finales. No se repitió la evaluación Plutus ni se recalculó el script-data hash. No se consultó el ledger nuevamente.

EQUIPMENT-004: aprobado 10 ADA, pagado 0; evidencia sintética SHA-256 del texto de dominio acordado. Identidades:

- Obligación: `8f606d9950fcc284d277392042ec02778a1e259a6a70f5292bb63b34b39b48fd`.
- Nodo: `af6d257621e0d6e60fb3ffeb675b7e0a20a2026840a7e1dde081387cfe4a0e7b`.
- NEED: `03c6353918ab4f4f6cda25bd3e00512a4e47aa33fc57837a56ca5f5a3a19cac8`.

Registro: centinela → 003 → 002 → 004 → 001. Se consume 002 (`06c3e542…#1`) y el fondeo dedicado de 250 ADA (`e55f2c83…#10`). PROJECT G y reference script se leen sin consumir. Se preserva colateral de A.

| Salida | Lovelaces |
|---|---:|
| 0 predecesor 002 | 5000000 |
| 1 nodo 004 | 5000000 |
| 2 NEED 004 | 5000000 |
| 3 cambio | 239517542 |
| Comisión | 482458 |

Conservación: 255000000 = 15000000 + 239517542 + 482458. Colateral total condicional 723687; retorno condicional 9276313. No hay pago efectivo.

## Recursos y rendimiento

Memoria 1031566; CPU 426015463. SPEND:0 172290/76505516; MINT:0 859276/349509947. CBOR unsigned 1450 B; firmado previsto 1556 B. Comisión base 223845, ejecución 90238, referencia 168375. Límites: memoria 17500000, CPU 10000000000, tamaño 16384. Construcción 1981,042 ms; evaluaciones 416,612 y 61,666 ms; total 8,227 s; 20 lecturas REST instrumentadas.

Comparación P8-A: +1,82 % memoria, +7,10 % CPU. No atribuir causalidad a posición exclusivamente: varían claves y contexto. Búsqueda off-chain del intervalo usa snapshot; el costo local on-chain no implica costo total constante. Concurrencia sobre el mismo predecesor/fondeo, p95/p99, fan-out interno y costo de infraestructura pendientes; SQL no aplica a este adaptador.

## Próximo control

Registro exacto del candidato, no reconstrucción, verificación Ed25519, marker exclusivo por paso, observación sin reenvío. Estado previsto: 20 UTxOs contractuales, 4 necesidades (2 pendientes, 16 ADA), 216 ADA disponibles, 100 ADA de depósitos técnicos, 316 ADA en custodia, 24 ADA desembolsados. Mantener reserva y siete financiadores.
