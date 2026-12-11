# GF-CARDANO-002 — Transferencia basal de ADA

## Estado

Observada y comprobada en el devnet local. Una muestra, sin scripts. Fecha: 2026-12-10, 22:54 (UTC−03:00); registro UTC: 2026-12-11.

## Evidencia y reproducibilidad

- Registro: `runs/baseline-transfer-2026-12-11T01-54-47-603Z.json`.
- SHA-256 del registro recibido: `9ae680b5f6260e730758adca6ce49346fc9c4e2c7ac26fa6010b36443337b90e`.
- SHA-256 de los parámetros guardados (reportado por el experimento): `bd543207ceaaba5a772e685354cea7feacd115a72d3656b3a113f90192cc15be`.
- SHA-256 del CBOR firmado (reportado, no recalculado sin el CBOR): `e83c94f959004e95c0b34847300661448e1c4bb285b3f8f27380b1236e820b61`.
- Hash de transacción: `e896218e95653a760b70101c01de24bbc3d5f774eef5d197eed4fcb4cba6851e`.
- Endpoint: `http://localhost:8080/api/v1/`; magic 42; slot de 1000 ms; época de 600 slots.
- Bloque de inclusión: 594; slot 2385. Parámetros reportan protocolo 11.0; bloque inicial reporta 12.0. Discrepancia pendiente de caracterizar.
- No se detectaron cambios en los campos de parámetros comparados por el script (no implica igualdad de todos los modelos de costos).

## Resultados

| Métrica | Valor |
|---|---:|
| Saldo inicial | 100.000.000 lovelace |
| Pago | 5.000.000 lovelace |
| Cambio | 94.831.859 lovelace |
| Comisión | 168.141 lovelace |
| CBOR sin firmar | 184 bytes |
| CBOR firmado | 290 bytes |
| Construcción | 41,545 ms |
| Firma | 9,065 ms |
| Envío | 88,638 ms |
| Observación posterior al envío | 1.013,525 ms |
| Envío a observación (medición directa) | 1.102,704 ms |
| Observación del faucet (fuera de la transferencia) | 51,001 ms |

La comisión coincide exactamente con `44 × 290 + 155381 = 168141`. El componente fijo representa 92,41 % de esta comisión. Una entrada consumida, dos salidas; no hay colateral ni script_data_hash. El indexador informa `invalid: false`.

## Comprobaciones

Cinco comprobaciones del experimento: importe exacto, conservación, comisión igual a la del constructor, tamaño dentro del límite y destinos esperados. Todas verdaderas. Se recalcularon además la conservación y la fórmula de comisión a partir del JSON recibido.

## Interpretación y límites

- Línea base económica para comparar operaciones del protocolo, no medición de una liquidación.
- No se midió ejecución Plutus. No se infiere capacidad de lotes, costo de depósitos ni colateral de contratos.
- Inclusión observada a través del indexador, con sondeo de aproximadamente un segundo; no equivale a finalidad ni a latencia de una red pública.
- No existen p95/p99 representativos con una muestra. Repetir con escenarios controlados y registrar fallos, reintentos y condiciones de carga.
- El costo fijo incentiva agrupar pagos, pero la hipótesis debe contrastarse con presupuestos, tamaño, comisiones y atomicidad de lotes reales.
- Falta contrastar con PostgreSQL bajo invariantes equivalentes; no hay evidencia SQL todavía.

## Siguiente experimento

GF-CARDANO-003: apertura autenticada de proyecto. Compilar 04-F y registrar hash del blueprint; parametrizar el multivalidador con una semilla consumida, firmante y hash de acuerdo; emitir PROJECT, REGISTRY y ORDERS en tres salidas independientes. Medir tamaño, comisión, exUnits por propósito y totales, colateral, depósitos y latencia. Verificar tokens, datums y conservación contra el indexador. Solo fondos de prueba: cierre y devolución siguen pendientes.
