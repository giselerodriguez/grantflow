# GF-PREPROD-P9-A1-A — Evaluación del fondeo

**Fecha:** 2026-12-11. **Resultado:** candidato auditado, sin firma ni envío.

## Evidencia

- `runs/preprod-saturation-funding-evaluation-2026-12-11T17-44-49-187Z.json`
- SHA-256: `1f2a5258cb32d7d256e3e0a886dfee62d693e980a855d08d4c48e541656a040e`
- SHA-256 CBOR: `54606faa265188995de9ff85f4e27bc34c0be1ab4b206f59d9db2a16113091b9`
- Blake2b-256 del cuerpo: `e55f2c83e8e67b9dbdb4b189c9bd5820c19c3959fbb5474e5b09cdb63e23de66`
- Evidencia previa P8-C-B: `e0194efec5c63234b55ddbe0bcc90efb74592424efd5250a62b69bbf424ad5cd`.

## Auditoría independiente

Decodificación Python: cuerpo con campos 0,1,2; conjunto de testigos vacío; envoltorio válido; una entrada `34c4f674af8fc548106d1130636288f38a5bc9da6dc70c261ce5fee7aa09de5a#2`. Verificados checksum Bech32, red de prueba, tipo de dirección base de clave y correspondencia con cinco hashes de pago diferentes entre sí y de A, B y beneficiario. Las doce salidas coinciden con las direcciones e importes del plan. Sin scripts, mint ni colateral transaccional. Los fondos reservados como colateral son salidas ordinarias en esta etapa.

| Destino | Lovelaces |
|---|---:|
| Entrada | 9699654786 |
| C–G, operación (5 x 100000000) | 500000000 |
| C–G, colateral (5 x 10000000) | 50000000 |
| Infraestructura A | 250000000 |
| Reserva A | 8899457869 |
| Comisión prevista | 196917 |

Suma exacta; CBOR 838 bytes, estimación firmada 944 bytes. Comisión: 155381 + 44 x 944 = 196917. Los nueve conjuntos antes/después coinciden y los cuatro conjuntos históricos coinciden con P8-C-B. Trece estados, custodia 81000000, pagos 24000000, A externo 9805034205, B externo 84573993. Cinco direcciones nuevas vacías. Total observado 9994608198 lovelaces más comisiones acumuladas 5391802 = 10000000000.

## Rendimiento

10/10 pruebas unitarias en entorno del usuario (85,712836 ms). Construcción 776,688 ms; total 7251 ms; 20 lecturas REST instrumentadas (18 direcciones, 1 genesis, 1 parámetros). Sin evaluación Plutus. No se caracterizan p95/p99 ni contención mediante una observación. Costo SQL no aplica. Comparaciones indexadas con memoria auxiliar lineal. Transporte REST aún duplicado. La auditoría es offline sobre evidencia aportada: no verifica por sí sola disponibilidad actual ni posesión efectiva de claves privadas nuevas.
