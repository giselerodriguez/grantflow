# GF-CARDANO-010 — Escalamiento funcional de cofinanciación

## Objetivo
Separar número de financiadores registrados de número de participantes y líneas de una liquidación atómica. Continuar la línea 04-F con ADA ficticios del mismo devnet, sin recompilar ni reiniciar.

## 010A — Tercer compromiso (implementado, pendiente de ejecución)

Registrar C independiente de A, B y el destinatario, con 20 ADA de principal en EQUIPMENT y 5 ADA de depósito. La autoridad de apertura y C firman el registro; C aporta fondos y paga la comisión. Verificar los doce estados de 009B y conservar los once no consumidos. La raíz cambia su contador de 2 a 3.

| Concepto (ADA) | Antes | Esperado |
|---|---:|---:|
| Aportado | 30 | 50 |
| Desembolsado | 18 | 18 |
| Disponible | 12 | 32 |
| Depósitos | 60 | 65 |
| Custodia | 72 | 97 |

13 UTxOs de protocolo esperados. A/B conservan sus billeteras externas. C usa una billetera local estable, no se exportan secretos. Faucet únicamente al crearla; en reintento se consultan fondos existentes. Se requieren UTxOs separados de capital (>=30 ADA) y colateral (>=10 ADA). Son umbrales experimentales conservadores, no requisitos del ledger. Se registran conteo de consultas y observaciones cada diez consultas, además de la inicial y final exitosa. El timeout de observación es 180 s, no garantiza límite de toda llamada SDK. Si hay un envío previo o incierto, conciliar antes de repetir.

Ejecutar desde off-chain: `node experiments/third-funder-commitment.mjs --register-devnet`.

## 010B — Preparación de necesidades (propuesta; todavía no implementada)

Las dos necesidades anteriores están satisfechas. Registrar cuatro necesidades nuevas por 3, 4, 5 y 6 ADA (18 ADA en total), todas en EQUIPMENT para aislar cardinalidad antes de variar categorías. Usar destinatarios de prueba documentados. Medir depósitos del registro y necesidad, y asegurar fondos externos para pagarlos sin tocar capital comprometido. Elegir pagador según fondos disponibles.

## 010C — Liquidación cruzada (propuesta; todavía no implementada)

Probar primero un candidato sin envío con tres financiadores, múltiples necesidades y líneas cruzadas. Presupuestar tamaños firmados, memoria y CPU. Comparar candidatos manteniendo el contenido económico cuando corresponda. Si excede límites, conservar evidencia y pasar a 011 (reference scripts) para comparar. No fraccionar una orden que requiera atomicidad global sólo para conseguir que una transacción entre. Una partición en órdenes independientes debe ser una decisión semántica explícita.

## Limitaciones

009B acredita el camino funcional pero no las pruebas negativas multifinanciador. No se cambia ningún contrato en 010A. El ejecutable se deriva de 009A, con verificaciones actualizadas para 009B y diagnóstico de fondeo; falta refactorizar la infraestructura compartida. Se verificó sintaxis con Node y consistencia de las referencias con JSON disponibles; no se ejecutó MeshJS/Yaci en el contenedor.
