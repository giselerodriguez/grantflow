# GF-CORE-11A — Entrada ejecutable y correspondencia de capital

Estado: trabajo inicial de 11A, NO cierre ni selección de arquitectura. No constituye un incremento adicional. Base real exigida: CORE-10C commit `de3286598fb8da77498a60100c813725adc5994e`. La regresión complementaria se conserva sin modificar su log. Los pendientes y el criterio de comparación se registran en `spec/decisions/GF-DEC-20261215-oraculos-confianza-autonomia.md`.

## Correspondencia de fuentes históricas

| Propiedad | Fuente histórica inspeccionada | Decisión |
|---|---|---|
| Identidad de compromiso | `dual_split_capital.ak`, `dual_split_capital_link.ak`: seed, token derivado, mint unitario, root/issue link | Reutilizar los controles de emisión y procedencia; una ampliación no emite otro NFT ni modifica el contador de compromisos vivos. |
| Titular de devolución | `dual_settlement.ak`: `DualCommitment.funder`, sin campo separado; `dual_split_retirement.ak`: pagos a `before.funder` | No representa en forma directa el `refundOwnerId` distinto de `funderId` del vector. Resolver con ABI versionada, identidad y destino autenticados, no alterar variantes históricas. |
| Capital y técnica | `dual_custody.ak`: valor físico = balance + technical_deposit; `dual_split_capital.ak`: funding sólo del funder | Reutilizar separación contable y correspondencia exacta. Para el nuevo fixture se propone acreditar por separado quién financia principal, depósito y fee; no imponer en el contrato general un sponsor distinto del aportante. |
| Retiro objetivo | `dual_split_retirement.ak`: burn y Spend de raíz/compromiso, sin especialista terminal; vencimiento sobre intervalo real del ledger | Preservar propiedad. No introducir nuevo Withdraw de retiro obligatorio ni depender de nueva firma discrecional del financiador. |
| Publicación | GF-FIX-005B4B4C: Policy 23032 y Custody 16661 bytes aplicados; máximo histórico 16384 | Resultado negativo. No publicar ese candidato. 7459 B de exceso agregado frente al presupuesto proyectado; 10683 B frente al objetivo diagnóstico de reserva. No inferir tamaños nuevos de estas diferencias. |
| Cotización y ventanas | `dual_time.ak`, GF-ECON-001/002 | Conservar versión y factor históricos; la ventana debe provenir del ledger. El vector lógico de 0–100 ms no se envía literalmente a una red: definir correspondencia temporal que preserve fronteras y orden, registrar transformación y verificar factibilidad en slots antes de reclamar conformidad física. |

La inspección corresponde a fuentes recuperadas del repositorio y resultados históricos, no a una compilación nueva. El blueprint local recuperado no tiene el SHA-256 del candidato histórico aplicado; por eso no se usa como prueba de identidad de ese candidato ni se sustituye la medición histórica por tamaños de código sin aplicar parámetros.

## Verificador independiente del prefijo

`off-chain/conformance/cardano-capital-check.mjs` recibe una proyección NORMALIZADA del prefijo 0/10/20 del corpus `dual-vector.mjs`. Verifica conservación C=D+R+S, ingresos únicos, continuidad del NFT y referencia, identidad de devolución, ventana, versiones y separación de la financiación por titular. Verifica también el valor físico del compromiso y el balance de la pata de capital declarada; no sustituye el balance completo de una transacción con raíz, otros activos o efectos de ledger.

La fixture contiene referencias y valores técnicos ficticios; no son UTxO observadas ni mínimos ADA calculados. El caso permite un sponsor de recursos técnicos distinto del aportante como hipótesis de diseño del candidato; no es una restricción universal. No se crea otro AE, GM o SP, ni se usa Reference como generador de expectativas. El resultado del verificador declara `ledgerAuthenticated:false` por construcción. La futura extracción debe vincular los campos con CBOR, UTxO auténticas, credenciales y tokens reales, firmas, parámetros, confirmación y política aplicable. No aceptar datos auto-declarados como prueba de autenticidad.

Siete tests dirigidos: trayectoria de capital, identidad/continuidad de NFT, separación de principal y técnica, procedencia y no replay, financiación por actor, rechazo de destino/cambio indebido y cantidades exactas. Acreditan sólo el verificador sintético. No contar aún como cierre de 11A.

## Puerta de entrada y siguiente trabajo dentro de 11A

1. Verificar commit CORE-10, resumen, log de regresión y huellas de contratos y fuentes históricas con `infra/conformance/check-11a-entry.py`.
2. Ejecutar las siete pruebas dirigidas. No repetir campañas cerradas.
3. Diseñar e implementar candidato con ABI explícita (refund separado y expansión del mismo NFT), distribuir predicados sin dependencia terminal nueva, compilar Aiken y medir scripts aplicados; las operaciones no implementadas deben fallar cerradas. Comparar redistribución interna y custodia por clase sin fijar cantidad arbitraria de scripts. Si el tamaño bloquea, conservar evidencia y ajustar dentro de 11A.
4. Demostrar autenticidad inductiva y construcción/admisión de capital con importes originales, depósitos, comisiones, min-ADA, identidad, firmas, inputs/outputs y no reemisión. Concluir 11A sólo con evidencia real de los controles definidos. No autorizar despliegue ni envío por este documento.

Fan-out: el verificador trabaja sobre dos observaciones y mapas por titular; no llamadas de red, SQL ni nuevos locks. No inferir complejidad on-chain, ExUnits, costo o p95/p99 a partir de este ensayo. La comparación de concurrencia, costo y disponibilidad de infraestructura pertenece a las pruebas posteriores de la misma hoja de ruta.
