# GF-PREPROD-P9-B-01-B — Registro efectivo de EQUIPMENT-004

**Fecha:** 2026-12-11 (UTC). **Resultado:** auditoría independiente offline satisfactoria. **Red:** Cardano preprod (magic 1). **Modo:** reference script.

## Evidencias

- Candidato: `preprod-saturation-need-01-evaluation-2026-12-11T18-58-42-747Z.json`, SHA-256 `f06ac71aee941ca940f1ca78c65f0dc4300ca84bbcca421b8e1fb626131cd5fd`.
- Registro: `preprod-saturation-need-01-submit-2026-12-11T19-05-17-387Z.json`, SHA-256 `648f0d8d7440bf7894c43f8d34ec3f3d6cc7870d9fb00d76501d3a98bff47c9c`.
- Predecesor G-B: SHA-256 `21fd64aef9f4c026c72254a7dcb5526b9c8279af8d032e2147f6064e25a6e6d7`.
- Policy ID `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Tx `3dfa92eb02b54625ee1f5e709a6416f00877b47cf41c4fa2b4a789b57e8057bd`.
- Bloque 5517607, hash `115c62aa8e44037ec0a7b112d0140826cd2df652f29850128fb9a4578f40d901`, slot 141332823, índice 2.
- CBOR unsigned SHA-256 `1f9adde0547b68a694a7162dcbb698a0607033d9639667c0c5d874ecd03d7bae`.
- CBOR signed SHA-256 `8af1f064665278a5021331a563bfbef1e1f460cbd7768cc75bdb863392d106d7`.

## Verificaciones

46/46 pruebas unitarias según terminal del usuario; 8/8 controles registrados. Auditoría Python ejecutada: nueve serializaciones, tres vectores Blake2b-256, hashes de antecedentes, continuidad exacta del snapshot, cuerpo firmado byte a byte idéntico, redeemers idénticos, firma Ed25519 de A sobre hash del cuerpo y derivación de key hash, entradas indexadas con sus banderas y datos, salidas indexadas y datums, conciliación de nueve conjuntos sin duplicados, conservación de valor, referencia y colateral preservados. Se comprobó también la reconciliación real con los módulos JS existentes y la definición del paso 02 (sin red).

## Transición

Consume nodo 002 (5 ADA) y fondeo dedicado (250 ADA). Referencias PROJECT de G y script de P3; colateral de A de 10 ADA. Registro antes: centinela→003→002→001; después: centinela→003→002→004→001. No consume otros nodos ni compromisos.

| Salida | Rol | Lovelace |
|---|---|---:|
| 0 | REGISTRY_PREDECESSOR | 5000000 |
| 1 | REGISTRY_NODE | 5000000 |
| 2 | NEED | 5000000 |
| 3 | change | 239517542 |
| 4 | Retorno colateral condicional, no efectivo | 9276313 |

Obligación `8f606d9950fcc284d277392042ec02778a1e259a6a70f5292bb63b34b39b48fd`; nodo `af6d257621e0d6e60fb3ffeb675b7e0a20a2026840a7e1dde081387cfe4a0e7b`; necesidad `03c6353918ab4f4f6cda25bd3e00512a4e47aa33fc57837a56ca5f5a3a19cac8`. Aprobado 10 ADA, pagado cero.

## Recursos

- Unsigned 1450 B, signed 1556 B, tamaño indexado 1555 B (diferencia de un byte registrada, causa no determinada).
- Fee 482458 lovelaces = 223845 base + 90238 ejecución + 168375 referencia.
- SPEND:0 memoria 172290, CPU 76505516; MINT:0 memoria 859276, CPU 349509947. Total memoria 1031566 (5,89% del límite), CPU 426015463 (4,26%).
- Firma 21,598 ms; envío 982,008 ms; HTTP 200. Aceptación 19:05:24.885Z, primera observación 19:07:12.420Z, conciliación 19:07:14.922Z. Aceptación→observación 107,535 s, aceptación→conciliación 110,037 s; total 117,535 s. 20 polls y 51 lecturas REST instrumentadas (27 direcciones, 22 txs, 2 configuración).
- La espera externa no es tiempo de ejecución Plutus. No se atribuye causalmente a Cardano, Blockfrost o arquitectura sin mediciones adicionales. El polling aumenta el fan-out observado.

## Conciliación

7 financiadores, 4 necesidades (2 pagadas), demanda pendiente 16 ADA. Capital comprometido 240 = desembolsado 24 + reintegrado 0 + disponible 216. Custodia 316 = 216 capital + 100 depósitos. 20 estados vivos. Fondos externos A 9244,354830 ADA; B 84,573993; C–G 64,573993 cada uno; pagos 24; comisiones acumuladas inferidas 8,201212. Total 10000 ADA. Diferencia transaccional exacta: 482458 lovelaces (fee); diferencia contable global cero.

## Siguiente paso

P9-B-02-A: EQUIPMENT-005, 10 ADA, clave `6c9d2afce24618a0c42b671d535588e8ae53d1d85a57decafd7a5ff3f82c0ded`, intervalo interior 002→004. Predecesor 01-B#0, fondeo 01-B#3 (239517542 lovelaces). Definición comprobada con snapshot efectivo y módulo existente. Sin cambiar código.

## Alcance y pendientes

Auditoría sobre evidencia local, no nueva consulta al ledger ni repetición de evaluación Plutus. No se recalculó script-data hash. JS local con sustituto Blake2b basado en Python; no repetición de las 46 pruebas en el entorno del auditor. No se modifica Aiken ni se firma/envía ninguna transacción aquí. Pendientes P9-B-02..10, P9-C, concurrencia, p95/p99 y fan-out interno SDK. SQL no aplica al adaptador actual. La búsqueda off-chain examina el registro y no se ha demostrado complejidad constante de extremo a extremo.
