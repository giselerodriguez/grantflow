# GF-CARDANO-012B-P0 — Fondeo separado para saturación

Precondición: 011D auditada (22 estados, custodia 124 ADA, 14 ADA disponibles en C, A/B agotados, seis necesidades satisfechas) y 012A 76 checks. Se conserva el proyecto existente, referencia de D, parámetros y blueprint. No se firma ni envía una transacción desde el ejecutable; el faucet local sí produce sus propias transacciones.

## Decisiones experimentales

Crear E, F, G y H, independientes, con 100 ADA de prueba y otro UTxO de 10 ADA de colateral cada uno. Después, registrar 40 ADA de principal por compromiso (160 total) más 5 ADA de depósito por compromiso. Crear T, pagador técnico ajeno a la financiación, con UTxOs de 100, 90 y 10 ADA: 190 de capital operativo, 10 de colateral. El futuro registro de diez necesidades requiere 100 ADA de depósitos (dos estados de 5 por necesidad), más comisiones. No consumir la referencia D. Total faucet P0: 640 ADA de prueba; principal y depósitos todavía no cambian.

En una etapa posterior, registrar diez necesidades de 32 ADA aprobados cada una (320 total, autorización superior al capital disponible: intencional para medir asignaciones parciales sin exigir cobertura total). Usar 2 ADA por línea, sujeto a comprobar minCoin de los pagos; C tiene 14 ADA, limitar su grado a siete. Los cuatro nuevos compromisos de 40 ADA permiten las familias de 1–5 compromisos, hasta 10 necesidades y 16 líneas. No pretender 10/10 en este pool. Evaluar sin firma ni envío; no reservar una orden ni consumir estados. Los 24 estados nuevos previstos tras registro (4 compromisos + 20 estados de necesidad; raíz y predecesores se reemplazan sin aumentar cantidad) llevan el total de 22 a 46; custodia prevista 404 ADA (124 + 160 + 20 + 100). La incorporación de las necesidades y compromisos es una fase separada, no implementada en P0.

## Ejecución

Desde `off-chain`: `node experiments/saturation-funding.mjs --fund-devnet`. Fondeo serial, máximo 11 llamadas planificadas. Antes del primer faucet se escribe una barrera persistente fuera del repositorio; cualquier interrupción bloquea un nuevo intento automático. No borrar la barrera ni repetir sin conciliación. Se registran UTxOs y tiempos después de cada solicitud, sin frases semilla ni claves privadas en evidencias. Las identidades se guardan localmente con modo 0600. Se verifica magic 42, parámetros, blueprint, log 012A, hashes de 011D y referencia publicada antes del fondeo; se vuelven a verificar los cinco fingerprints y nuevos UTxOs al cerrar. Una observación no demuestra finalidad de consenso. No se reinicia Yaci.

Limitaciones: sintaxis JS verificada, no ejecución con MeshJS/Yaci en el entorno de preparación. La elección de 40 ADA, necesidades de 32 ADA y fondeo de 640 ADA es experimental. No se presume que el faucet entregue todos los importes, y un resultado incierto requiere auditoría de la evidencia. No se modifica el validador ni las dependencias.
