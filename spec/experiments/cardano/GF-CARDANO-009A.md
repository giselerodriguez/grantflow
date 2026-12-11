# GF-CARDANO-009A — Registro del segundo financiador independiente

Fecha: 2026-12-11. Entorno: Yaci DevKit local, magic 42, ADA ficticios, Plutus V3, inline witness. Línea base 04-F sin modificaciones.

## Dictamen
Registro observado y comprobado por el harness (14/14). Auditoría documental independiente favorable para el alcance funcional, no certificación de seguridad ni finalidad de cadena. No ejecutar nuevamente 009A.

## Evidencia y trazabilidad

| Archivo | SHA-256 recalculado |
|---|---|
| cofunding-commitment-2026-12-11T11-23-14-927Z.json | 055571945a17a9cc10a779fed68edea810621176473f38048c103fc495b747d7 |
| cofunding-commitment-2026-12-11T11-31-13-363Z.json | 8bcb825e3809c500dc4b637853fd366bb613dd34735a65b1a7a37337c9fc0763 |
| authorization-evaluation-2026-12-11T11-04-13-861Z.json | d10b571e590dcf9dce68fdb2da7479513afc9c59f4204ea7c3392ef27d12bb5c |
| plutus.json | 81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4 |

Se recalculó Blake2b-256 del cuerpo CBOR sin firma: `b86d5245bde69d8852c02a0bf42819988a4fd429dac9d65a8f2e4cde22186f04`. Coincide con ambas vistas del indexador. Se recalculó Blake2b-256 de commitmentSeedCbor: `13d9e3bb5e36608f2229fab66f97531d801682f413057aa9128bccc193424179`. El cuerpo CBOR contiene ambos hashes de firmantes requeridos (clave 14). El CBOR firmado completo no está adjunto: no es posible verificar independientemente cada firma ni su SHA-256 reportado.

## Intentos
- 11:23:14–11:26:18 UTC: ambas llamadas al faucet retornaron; 180972,860 ms de observación, timeout. No se firmó ni envió el compromiso. Las llamadas al faucet sí pudieron modificar el saldo externo al protocolo. No existe snapshot final de ese intento.
- Consulta posterior: dos UTxOs de 10 y 100 ADA. No se determina cuándo se hicieron visibles ni por qué expiró la observación.
- 11:31:13–11:31:15 UTC: misma identidad B y mismo snapshot inicial del proyecto/A; no se volvió a solicitar faucet (`[]`). Observación de fondos 4,214 ms. Registro observado en bloque 16523, slot 36970.

## Transición y contabilidad
Inputs normales: raíz anterior 5 ADA y wallet B 100 ADA. Outputs: raíz nueva 5, compromiso B 15 (10 principal + 5 depósito), cambio B 84,250140. Total 105 = 104,250140 + 0,749860. Colateral de 10 ADA separado, total declarado 1,124790 y devolución condicional 8,875210; no constituye gasto en la operación válida. A no aporta fondos a esta operación según entradas/salidas y control de wallet. Raíz sucesora `b86d5245…#0`, compromiso B `b86d5245…#1`. Contador raíz 1→2; resto de estados preservado según el harness. Comparación de ambas vistas indexadas de inputs/outputs exacta.

| Estado | Antes | Después |
|---|---:|---:|
| Aportado | 20 | 30 |
| Desembolsado | 15 | 15 |
| Reembolsado | 0 | 0 |
| Disponible | 5 | 15 |
| Depósitos técnicos | 50 | 55 |
| Custodia | 55 | 70 |
| UTxOs del proyecto | 10 | 11 |

ADA ficticios. Segundo compromiso C=10, D=0, R=0, S=10. Comisión acumulada de operaciones del protocolo: 5,736800 ADA (excluye faucet y transferencia basal). No afirmar recuperabilidad de depósitos.

## Tamaño y costo
12200 bytes sin firma; 12407 firmados reportados (75,726% de 16384; margen 3977). Memoria 571016 (3,461% de 16500000), CPU 216687377 (2,167% de 10000000000). Sumatoria de redeemers indexados coincide con el builder.

| Propósito | Mem | CPU |
|---|---:|---:|
| Spend:0 | 145849 | 60039749 |
| Mint:0 | 425167 | 156647628 |

Comisión por tamaño: 155381 + 44×12407 = 701289 lovelace. Ejecución: ceil(571016×0,0577 + 216687377×0,0000721) = 48571. Total 749860; coincide con builder y ambas vistas indexadas.

## Tiempos (ms)
- parameterize: 89.563
- readProject: 17.785
- faucetObservation: 4.214
- build: 500.816
- signOpener: 8.718
- signFunder: 7.639
- mergeWitnesses: 2.051
- submit: 34.113
- indexerObservationAfterSubmit: 1011.767
- submitToIndexerObservation: 1046.219

Tiempo de pared del segundo intento: 1815 ms según timestamps. No extrapolar a p95/p99 ni a finalidad. La infraestructura sigue reportando parámetros 11.0 y bloque inicial 12.0. Adicionalmente el indexador devuelve `required_signers: null` aunque el CBOR contiene dos firmantes requeridos: no interpretar null como ausencia de autorización. Investigar divergencia de interfaz, no atribuir automáticamente al ledger.

## Auditoría pendiente
- Arquitectura: raíz PROJECT consumida en cada alta; potencial contención entre registros concurrentes. La liquidación usa raíz como referencia.
- Fan-out: polling hasta 180 s sin contador de consultas ni respuesta intermedia en R1; medir llamadas reales, no estimarlas como resultado observado.
- SQL: no se accedió a planes, índices ni cardinalidades del indexador; no se midieron filas examinadas ni N+1.
- Latencia: una observación exitosa y una espera fallida de fondeo; separar faucet, builder, firmas, envío, indexación y finalidad.
- Complejidad: la lectura de todos los UTxOs es apropiada para conciliación experimental pequeña, pero debe medirse y contrastarse con consultas dirigidas y paginación al escalar.
- Concurrencia y garantías: dos claves distintas en un laboratorio operado por una persona no prueban independencia institucional ni latencia de coordinación real. No se verificó directamente el nodo ni la firma de cada testigo. No usar fondos reales.

## Continuidad
009B: raíz nueva como referencia, A y B, una necesidad con saldo pendiente 3 ADA; reparto 1+2. B será el ancla por el orden canónico de commitment_id. A pagará la comisión y el depósito del nuevo recibo. El plan conserva las pruebas de autorización por separado; el ejecutable de la primera fase 009B solo construye, firma y envía la liquidación conjunta válida, con barrera persistente de envío. Los controles negativos multifinanciador siguen pendientes y deben diseñarse sobre una línea base adecuada. No se cambia el contrato ni la dependencia. No se ejecutó 009B fuera del entorno local del usuario.
