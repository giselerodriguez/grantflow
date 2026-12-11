# GF-PREPROD-P7-C-A — Segunda necesidad: evaluación y auditoría

Fecha: 2026-12-11 UTC. Red preprod (magic 1), instancia `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.

**Resultado:** candidato construido, evaluación registrada satisfactoria y auditoría estructural independiente satisfactoria. No firmado ni enviado. No implica inclusión en ledger.

## Evidencia

- `preprod-second-need-evaluation-2026-12-11T16-32-41-744Z.json`
- SHA-256: `e1860d4d6db867182dd4d7cddd4be66b23094c48ad32e9aa352ba0c4715f4aaf`
- Hash transaccional: `06c3e542128ba93a359b56fe6b5ad3cff1c8fb220a9c8bdb7982354ac212b736`
- SHA-256 CBOR sin firmar: `a728927bb980a342ac4c5131e6aad9a3646a72c256423ea9e7477bfbd7146b2e`
- Pruebas unitarias ejecutadas por la operadora: 10/10 (72,375142 ms). Dos respuestas del evaluador registradas con idénticos presupuestos. Nueve serializaciones verificadas mediante Python. Las dos entradas al evaluador coinciden con serializaciones registradas.

## Transición

EQUIPMENT-002, 12 ADA aprobados, 0 desembolsados, mismo beneficiario que EQUIPMENT-001. La clave `670219392709076eac7b3d6954f12841ae45c3ce5e4c21d1185d61b7f5fa5ea8` precede lexicográficamente a `ab21c18b938771128466c77ebf1630615eafb559bc6104c37a26d268a01bef9b`.

Centinela → 001 → None se transforma en Centinela → 002 → 001 → None. Se verificaron tres identidades mediante Blake2b-256 sobre CBOR de dominio reconstruido, los nuevos datums y el mint exacto de dos NFT. Se consume el centinela P5-B #0 y el cambio operativo de A P6-B #5. PROJECT P7-B-B #0 y el script P3 #0 son referencias. Colateral A P1 #2, 10 ADA. No se incluye script inline. El candidato contiene una autoridad requerida: el opener. B y el beneficiario no firman esta aprobación.

Las cuatro instantáneas (wallet A, proyecto, wallet B, receptor) coinciden antes y después de la evaluación y con P7-B-B. Se verificaron hashes de evidencias vinculadas y blueprint. Ocho estados contractuales previos, 68 ADA de custodia. Después del envío válido se esperan diez estados y 78 ADA de custodia (28 financieros + 50 técnicos).

## Costo y métricas

| Métrica | Valor |
|---|---:|
| CBOR sin firmar | 1390 B |
| CBOR firmado estimado | 1496 B |
| SPEND:1 memoria / CPU | 171753 / 72033529 |
| MINT:0 memoria / CPU | 844242 / 327971172 |
| Memoria total | 1015995 |
| CPU total | 400004701 |
| Comisión base | 221205 lovelace |
| Ejecución | 87464 lovelace |
| Reference script | 168375 lovelace |
| Comisión prevista | 477044 lovelace |
| Colateral total declarado | 715566 lovelace |
| Retorno condicional del colateral | 9284434 lovelace |
| Cambio operativo previsto | 32268005 lovelace |
| Construcción | 1754,663 ms |
| Evaluación 1 / 2 | 356,607 / 19,941 ms |
| Duración total | 5065 ms |
| Lecturas instrumentadas | 10 (8 por dirección, 1 genesis, 1 epoch) |

Conservación normal: 42745049 + 5000000 = 15000000 + 32268005 + 477044. El retorno condicional del colateral no se suma a las salidas normales. Límites: memoria 17500000, CPU 10000000000, tamaño 16384 B. La comisión se recalculó con los precios de ejecución registrados.

## Auditoría y alcance

- Arquitectura: intervalo local del registro, preservación de su sucesor; PROJECT no se consume.
- Seguridad: autoridad prevista y NFT exactos, no hay firmas todavía; evaluación no sustituye validación de ledger.
- Fan-out: 10 lecturas explícitas, no incluye toda la actividad interna del SDK. SQL no aplica.
- Latencia: una ejecución, no estima p95/p99 ni impacto bajo carga.
- Concurrencia: contención potencial sobre centinela y fondos de A; la lectura de PROJECT depende de que siga vigente.
- Complejidad: validación local del intervalo; no demuestra complejidad constante de la búsqueda off-chain.
- Mantenibilidad: auditor reutilizable y pruebas separadas; duplicación de transporte REST pendiente de refactorización posterior al hito P0–P9.

La comparación histórica con P5-A da +35 B firmados estimados, +1808 lovelace, +2432 memoria y +1765042 CPU. No aísla causalmente la posición en el registro, ya que cambian otros campos y el contexto.
