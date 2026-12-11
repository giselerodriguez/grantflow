# GF-PREPROD-P8-C-B — Auditoría de invariantes financieras e identidad

Fecha: 2026-12-11. Red: preprod, magic 1. Modalidad: evaluación con reference script, sin firma ni envío.

## Dictamen

Resultado favorable de los seis escenarios (dos controles positivos y cuatro rechazos de ejecución Plutus). Atribución diferencial, no prueba formal ni auditoría exhaustiva. Los errores no contienen traza de la expresión Aiken específica.

## Evidencia

- `preprod-security-financial-2026-12-11T17-27-17-421Z.json`
- SHA-256: `e0194efec5c63234b55ddbe0bcc90efb74592424efd5250a62b69bbf424ad5cd`
- Terminal: 19/19 pruebas locales, 119,541029 ms (informado por ejecución del usuario).
- Auditoría independiente Python: 34 serializaciones deserializadas y hashes SHA-256 verificados; 18 reconstrucciones de vectores CBOR y Blake2b-256 (tres por escenario, no 18 identidades distintas).
- Verificación de continuidad con P8-C-A y siete evidencias previas más P1; snapshots antes/después y posterior P8-B idénticos en los cuatro conjuntos.
- Control positivo: cuerpo `74b45fd72698f8d08aa2233474ef38ec7fc7d2a9d82061905a478e4341a2ddac`; CBOR final y nueve hashes intermedios idénticos al control final y al control inicial de P8-C-A.

## Resultados

Todos los importes de la tabla son ADA de prueba; memoria/CPU negativas corresponden al anchor hasta el fallo, no a la transacción completa.

| Escenario | A | B | Pago | Resultado | Memoria anchor | CPU anchor |
|---|---:|---:|---:|---|---:|---:|
| Control inicial | 2 | 4 | 6 | Aceptado | 2769995 | 1170278427 |
| Exceso compromiso | 5 | 1 | 6 | SCRIPT_FAILURE Spend[2] | 2275327 | 977303148 |
| Exceso necesidad | 2 | 5 | 7 | SCRIPT_FAILURE Spend[2] | 1901939 | 830306084 |
| Pago insuficiente | 2 | 4 | 5 | SCRIPT_FAILURE Spend[2] | 1997234 | 879655912 |
| Orden repetida | 2 | 4 | 6 | SCRIPT_FAILURE Spend[2] | 1287992 | 584599895 |
| Control final | 2 | 4 | 6 | Aceptado | 2769995 | 1170278427 |

Los CBOR enviados al evaluador se contrastaron con cada hipótesis: entradas, referencias, colateral, dos autoridades declaradas, datums de salida, activos, cinco redeemers, identidad económica, dirección de pago y conservación de 52041812 lovelace de entradas consumibles. No se requiere firma para esta evaluación de fase 2; no demuestra verificación de testigos de fase 1.

- Exceso compromiso: A desembolsado 21, disponible -1; B desembolsado 9, disponible 11. El depósito permite representar una salida positiva de 4 ADA para A, pero no valida el saldo negativo.
- Exceso necesidad: aprobado 6, desembolsado propuesto 7, saldos A=2 y B=7; ambos compromisos suficientes.
- Pago insuficiente: mismos datums, asignación e identidad económica del control; 1 ADA adicional aparece en el cambio, no se destruye. El importe es incorrecto pese a conservar valor.
- Replay: ORDER-001 coincide con el recibo histórico vivo; el intervalo es inválido y dos salidas contienen el mismo NFT. El rechazo es evidencia de defensa del escenario compuesto, no atribución aislada a una de esas dos condiciones.

## Presupuestos y medición

Control: memoria total 3480800, CPU total 1445409128; CBOR sin firmar 2670 bytes, firmado estimado 2877; comisión prevista 755401 lovelace = 281969 base + 305057 ejecución + 168375 referencia. Colateral previsto 1133102. Ningún costo efectivo por liquidación de esta campaña.

Los candidatos iniciales de evaluación negativos usan comisión provisional 2181094 lovelace y retorno de cambio de 8860718 (9860718 para pago insuficiente); conservan valor. No comparar estas comisiones provisionales con la comisión final del control. Los presupuestos iniciales de redeemers coinciden entre candidatos; los errores reportan consumo hasta el fallo.

8 llamadas al evaluador (4 retornos, 4 fallos); 34 lecturas REST instrumentadas (1 genesis, 1 epochs, 32 addresses); duración de campaña 16,966 s. No se midieron p95/p99 ni concurrencia. SQL no aplica a este ejecutable; comportamiento interno del proveedor no medido. El anchor concentra 79,58% de memoria y 80,96% de CPU del control positivo.

## Estado preservado

13 estados contractuales, 81 ADA en custodia (16 principal + 65 depósitos), 24 ADA en dos pagos históricos, 9805,034205 ADA en fondos externos de A incluida referencia, 84,573993 ADA de B. Total vivo 9994,608198 ADA; más 5,391802 ADA de comisiones históricas = 10000 ADA. La tercera necesidad permanece impaga. No se observaron modificaciones de los cuatro conjuntos registrados.

## Alcance

Auditoría offline de evidencias aportadas; no consulta independiente al ledger ni repetición del evaluador en este entorno. No prueba universal de seguridad, finalidad ni resistencia a todas las variantes. La campaña P8 cubre siete variantes negativas observadas con los resultados previstos. Pendientes: saturación P9, concurrencia, refund/close, consolidación REST y regresión integral. La siguiente campaña requiere nuevos estados válidos si se busca medir topologías amplias; no contar falta de fondos como saturación computacional.
