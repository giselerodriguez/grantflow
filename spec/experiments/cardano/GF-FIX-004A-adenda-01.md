# GF-FIX-004A — Adenda 01: precisiones de revisión

**Estado:** condiciones de aceptación acordadas; implementación y acreditación pendientes según su etapa. No desplegar.

Esta adenda complementa `GF-FIX-004A.md` y su inventario de fuentes. No sustituye la auditoría ni modifica sus huellas originales. La revisión de F4D2 y FIX-004A del 12-12-2026 establece las siguientes condiciones. La aprobación conceptual no equivale a ejecución de pruebas, firma ni admisión en ledger.

## 1. Hallazgos de integración F4D2

| ID | Condición vinculante | Etapa |
|---|---|---|
| H01 | Auditar CBOR firmado: mismo cuerpo, identidad, número, formato y validez de testigos; tamaño efectivo, fee, vigencia de referencias y contexto. Ante cuerpo alterado: reconstruir, reevaluar, verificar autorización y obtener nuevas firmas. No transmitir automáticamente. | Integración SP |
| H02 | Medir por separado bytes ledger combinados de scripts, publicación individual (cota firmada) y presupuesto de ejecución. Rechazar fuera del perfil tarifario implementado; extender escalones sólo cuando la medición lo requiera. | FIX-004B en adelante |
| H03 | Cliente propone; servicio de confianza observa estados, obtiene parámetros, comprueba cost models posicionales V3 REST/Mesh, construye, evalúa, audita y admite. Digests vinculan; no autentican una afirmación de origen arbitrario. No aceptar evidencia de admisión de clientes. | Integración AE/GM/SP |
| H04 | Consolidar API pública, package metadata, entradas y dependencias: el producto no depende de experiments ni del GiftCard inicial. Preservar variantes y evidencia histórica mediante documentación/Git, no mediante rutas de producto paralelas. | FIX-006 / integración |

F4D2 observó un margen de fee de 106 lovelace en cada uno de tres escenarios; con 44 lovelace/byte, tres bytes adicionales sobre la cota superan el margen. No es reserva operativa aprobada. C5E: 25.333 bytes ledger combinados, límite implementado 25.600, margen 267. La publicación individual del especialista conserva una cota histórica de 16.198/16.384 bytes, margen 186. Estos límites no son equivalentes. Todo cambio de código obliga a medir identidad y presupuestos de nuevo. No heredar el PASS de otra política.

## 2. Recuperación y titularidad

R07 se eleva a **crítico** para disponibilidad. Recuperación ejecuta un derecho preexistente, sin AE, GM, cotización, autorización discrecional ni especialista. Un tercero puede ejecutar el refund, pero no determinar su destino. Principal, históricos reconocidos, depósitos, fee y colateral son conceptos distintos. El principal se devuelve íntegro; no restaura consumos del acuerdo.

La titularidad técnica deberá quedar explícitamente autenticada al alta en el ABI versionado. No inferirla de funder, destinatario, opener o autoridad. Incrementar un depósito sin cambiar propietario podrá estar preautorizado desde el alta. El aportante del suplemento consiente expresamente que el derecho de devolución adicional pertenece al titular existente; no adquiere un crédito contra el protocolo. Reducir depósito sólo por transición autorizada; cambiar titular requiere autorización expresa. No exigir una nueva firma discrecional del propietario para aportar un suplemento preautorizado ni para pagarle el depósito durante un retiro legítimo. En caso de pérdida de su clave, pagar al destino autenticado no demuestra capacidad posterior de gastarlo. No se crea recuperación de claves.

Min-ADA variable: suplemento de pago y top-up de estado se contabilizan fuera del principal y del consumo reconocido; medir con CBOR real. La existencia de una ruta de top-up no garantiza que haya recursos externos disponibles. Antes de habilitar custodia real demostrar al menos una ruta terminal ejecutable sin consentimiento discrecional de terceros, incluyendo el retiro combinado de FIX-005. La raíz debe sobrevivir mientras autentique recuperaciones pendientes. Un cambio de referencia física obliga a observar/reconstruir; no extingue derechos económicos.

Alta única, conservación de transiciones y extinción irreversible son tres garantías acumulativas. NFT/semilla/valor/datum exactos no demuestran emisión legítima por sí solos. No se admite custodia por el PASS sintético de refund.

Registro compartido: no se aprueba por ahora inmovilización permanente de 2 ADA. No crear un contador global exclusivamente para ese depósito ni habilitar desregistro unilateral que perjudique otros proyectos. FIX-004C deberá decidir explícitamente, con aceptación del financiador si se opta por permanencia. Referencias de código sustituibles por hash; no confundir retirada de una copia con revocación de derechos.

## 3. Casos adicionales de aceptación

La matriz de 16 filas de FIX-004A permanece como línea base. Se añaden las siguientes condiciones (pendientes de ejecución; algunas refinan casos previos):

| ID | Caso | Resultado esperado | Etapa |
|---|---|---|---|
| AC-17 | Pérdida de clave del titular técnico | Retiro legítimo sin nueva firma; destino autenticado | FIX-004C/005 |
| AC-18 | Aumento de min-ADA posterior al alta | Suplemento autorizado o retiro combinado; principal íntegro | FIX-004C/005 |
| AC-19 | Cierre anticipado sin facultad contractual | Rechazo | FIX-005 |
| AC-20 | Reutilización de identidad retirada | Rechazo | Alta/FIX-005 |
| AC-21 | Desmantelar raíz con compromisos pendientes | Rechazo | FIX-005 |
| AC-22 | Refund que reduce consumo presupuestario | Rechazo; ningún estado de acuerdo/need/recibo consumido o mutado | FIX-004B/D |
| AC-23 | Especialista no registrado | Refund independiente con Core y recursos técnicos disponibles | FIX-004B/D |
| AC-24 | Top-up modifica titular sin consentimiento | Rechazo | FIX-004C |
| AC-25 | Veto técnico discrecional | Ninguna firma técnica futura discrecional puede impedir una recuperación terminal legítima | FIX-004C/005 |
| AC-26 | Cambio de scripts | Medir publicación, ejecución y presupuesto tarifario combinado | Desde FIX-004B |
| AC-27 | Raíz necesaria para derechos pendientes | No puede desaparecer | FIX-005 |
| AC-28 | Referencia obsoleta sin cambio económico | Reobservación y reconstrucción, no extinción del derecho | FIX-004D/007 |

## 4. Criterios y alcance

Fan-out acotado a compromiso, raíz y recursos técnicos; sin recorrer historial o consultar por línea. SQL sin nuevas consultas para la transición pura. Latencia p95/p99 y concurrencia requieren campaña específica; no deducir percentiles de tres mediciones. Consumo de compromiso aislado, raíz compartida de lectura; el retiro terminal puede serializar por proyecto. Complejidad lineal en inputs/outputs, sin estructuras globales por depósito. Independencia de AE/GM/SP y recuperación, sin relajar liquidación.

FIX-004B puede subdividirse en una prueba sintética de transición sobre ABI histórico con depósito inalterado y posterior integración del ABI de titularidad explícita. El primero no acredita la segunda ni la procedencia real del estado. No se promueve un nuevo Core sin medición; no se cambian datums existentes silenciosamente. FIX-004C, FIX-004D y FIX-005 conservan sus responsabilidades. Seguridad, disponibilidad y autonomía deben acreditarse conjuntamente antes de custodia.
