# GF-CARDANO-009 — Cofinanciación con financiadores independientes (plan propuesto)

## Hipótesis
Un pago de una sola necesidad puede liquidarse atómicamente con débitos de dos compromisos autenticados, con dos claves de financiador distintas. No es suficiente que las pruebas sintéticas lo permitan.

## Estado inicial verificado hasta 008
Proyecto activo magic 42, política 7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42. Compromiso A (opener): aportado 20, desembolsado 15, saldo 5 ADA. EQUIPMENT-008: aprobado 6, pagado 3, pendiente 3 ADA. 10 estados, depósitos 50, custodia 55 ADA. Conservar evidencia y no reiniciar.

## 009A — Segundo compromiso
Propuesta experimental: financiador B con una clave distinta de A y del destinatario. Crear/fondear una wallet de prueba separada, registrar un compromiso EQUIPMENT de 10 ADA más depósito técnico de 5 ADA, verificando que B aporte realmente el capital mediante sus inputs (no solo que B figure en el datum). Documentar origen de fondos de prueba, fees, colateral, cambio y cualquier transferencia basal. Las claves privadas se mantienen fuera del repositorio. A y B deben autorizar el mismo cuerpo; controlar la unión de testigos sin modificar el cuerpo después de firmar.

Según `commitment.ak:40–41` se exigen opener y funder; la identidad del compromiso se deriva de la raíz consumida. La raíz PROJECT cambia al registrarlo y su contador pasa de 1 a 2. El resto de estados se preserva. Resultado esperado: 11 estados, depósitos 55, capital 30, desembolsado 15, disponible 15, custodia 70 ADA.

No reenviar una transacción con resultado incierto: consultar tx hash y estados primero. Si el registro falla, detener el experimento; no avanzar sobre referencias antiguas.

## 009B — Liquidación 2×1
Tras verificar 009A, utilizar ORDER-005 (no se ha emitido en 007C/008), solo si el intervalo y ausencia de recibo se reconcilian nuevamente. Débitos propuestos: 1 ADA de A y 2 ADA de B para la misma necesidad, una salida de pago exacto de 3 ADA. Construir con raíz nueva como referencia, dos compromisos y una necesidad, más predecesor de orden. Evaluar control con A+B y negativos sin A y sin B, sin firmar ni enviar negativos. Guardar CBOR y resultados; solo enviar el control válido tras comprobar presupuestos y tamaño firmado con dos testigos. Si inline witness supera los límites, registrar la limitación sin reducir garantías ni cambiar el contrato a mitad de la comparación.

| Concepto | Después de 009A | Después de 009B |
|---|---:|---:|
| A: desembolsado / saldo | 15 / 5 | 16 / 4 |
| B: desembolsado / saldo | 0 / 10 | 2 / 8 |
| Segunda necesidad: pagada / pendiente | 3 / 3 | 6 / 0 |
| Capital total disponible | 15 | 12 |
| Depósitos técnicos | 55 | 60 |
| Custodia total | 70 | 72 |

Importes en ADA de prueba, excluyen comisiones. Aportado total 30; después de 009B, desembolsado total 18 y reembolsado 0. El aumento de custodia en 2 ADA durante 009B deriva de nuevo depósito de 5 menos pago de 3. No implica que ese depósito sea mínimo ni recuperable hoy.

## Criterios y tareas pendientes
- Verificar API instalada de MeshJS 2.0.1 para inputs explícitos, firma parcial y combinación de testigos, sin exponer claves.
- Confirmar identidad del cuerpo, presencia de ambos testigos de clave, firmas válidas y aceptación observada por el ledger; distinguir fee payer de funder.
- Medir CBOR, fee, exUnits por propósito, tiempos por fase, cardinalidad de estados y fan-out real del proveedor; registrar límites y fallos. SQL, percentiles y concurrencia quedan pendientes de experimentos específicos.
- Los montos y reparto se proponen para aislar cofinanciación, no son reglas económicas normativas. El rol de A sigue siendo doble; pruebas con opener distinto de ambos financiadores quedarán pendientes.

Este archivo es un plan, no evidencia de ejecución. No se modifica el contrato.
