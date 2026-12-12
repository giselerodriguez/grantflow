# GF-FIX-003F4A — Representación canónica de datos duales

**Estado:** CANONICAL_DATA_CONTRACT_VALIDATED. No desplegar.

Base declarada: ef94393b4b9b0dc38094e11bfbb3baab0e53114b (C5H).
Perfil computacional seleccionado: dual-budget-paired (C5E).

## Alcance

`off-chain/coordination/dual-ledger-data.mjs` representa los datos del
contrato en el formato Data normalizado de Mesh: constructores
`{alternative, fields}`, listas densas, bytes hexadecimales y bigint.
No es un parser CBOR, ni un autenticador de UTxOs, ni un constructor de
transacciones. Se conservan los modelos económicos y temporales existentes.
No acepta datos ejecutables/Proxy: el futuro adaptador de entrada deberá
normalizar los datos no confiables antes de usar estos codecs.

| Tipo Aiken | Representación |
|---|---|
| DualProjectContext | 19 campos; Q, moneda en hex, fase, cuatro ventanas |
| DualCommitment | Identidad, principal, acumulados y depósito |
| AgreementPosition | Identidad, términos, presupuesto y depósito |
| DualNeed / AuthorizedNeed | Valoración, histórico, autorización individual |
| DualFinancialDatum | Alternativas 0, 1, 2; semilla en compromiso |
| DualOrderNode | Claves opcionales, recibo y titular del depósito |
| DualLine | Ocho campos; nominal y reconocido separados |

Los codecs validan el dominio off-chain: cantidades bigint, hex canónico,
ventanas finitas, consistencia nominal y presupuestaria; no acreditan
procedencia ni vigencia efectiva. Índice de UTxO limitado a uint16, como
el adaptador nominal existente; moneda de tres letras ASCII mayúsculas,
como F1; suma saldo más depósito dentro de uint64. Estas restricciones
son del perfil de representación, no nuevas reglas del ledger Aiken.
La línea no deriva su reconocimiento ni acredita cobertura o autorización.
El límite individual revisado puede quedar por debajo del histórico pagado;
no se reinicia ni se pierde el reconocimiento acumulado.

## Reutilización y evidencia

El fixture vertical reutiliza estos codecs sin modificar su salida.
83 huellas SHA-256 de JSON determinista con doble de hash, capturadas
antes del cambio sobre la fuente reconstruida, prueban la compatibilidad
con sus fixtures C4A/C4B. No son hashes de CBOR ni de transacciones reales.
Se añaden 11 pruebas de contrato y 83 de compatibilidad con roundtrip.
Las suites afectadas son dual-ledger-data (94), dual-vertical-fixture (15)
y dual-vertical-saturation (85). Se incorpora la nueva suite a test-allocation.
No se altera Aiken, blueprint, perfiles activos, dependencias ni logs históricos.

## Referencias, vigencia y concurrencia (F4B / FIX-007)

La raíz contiene el contexto del proyecto, tasa, autoridad y reglas.
El snapshot F1 actual presupone referencias distintas para proyecto,
tasa y contexto de autorización; el adaptador real deberá distinguir
identidades lógicas de referencias físicas, sin inventar UTxOs ni relajar
la unicidad de los inputs consumidos. La autorización individual reside
en el estado de cada necesidad y debe validarse junto con el contexto común.

Compartir una referencia de lectura a la raíz no serializa por sí mismo
las liquidaciones. Consumir esa raíz al actualizar la tasa u otra condición
puede invalidar físicamente las transacciones pendientes que la referencian.
Una referencia obsoleta no demuestra por sí sola que todas las autorizaciones
sean económicamente inválidas. Deben distinguirse obsolescencia física,
validez económica y autorización de la nueva orden. Releer, revalidar y
reconstruir según corresponda; no reenviar automáticamente una orden vieja
ni reutilizar firmas ligadas a otro cuerpo. No se reorganiza la arquitectura
ni se presupone que GM debe reautorizar indiscriminadamente toda necesidad.
Los conflictos por estados consumidos (incluido el predecesor del registro)
se evaluarán en integración y concurrencia.

## Riesgos pendientes preservados

C5H acredita construcción, evaluación local y auditoría estructural de
registro por referencia, sin firma, envío ni fase 1. Publicación del
especialista: margen 186 bytes; depósito técnico de referencia 69567710
lovelace, distinto de comisión y principal. Titularidad, recuperación y
ciclo de vida pendientes. F4A no resuelve esos riesgos.
Las variantes experimentales se mantienen hasta consolidación definitiva;
no deben convertirse en rutas activas del producto.

## Siguiente incremento

F4B: autenticación de estados y adaptación del snapshot físico al lógico,
construcción de datos de orden y sucesores; F4C: admisión por presupuesto;
F4D: integración transaccional. No se usa dualPreimage del laboratorio
como codec general de quanta de hasta 256 bits.


## Resultado local

194/194 pruebas aprobadas:

- Codecs y compatibilidad: 94/94.
- Fixture vertical: 15/15.
- Saturación: 85/85.

Identidad de los seis archivos del delta verificada.
Compatibilidad de los 83 fixtures históricos preservada
según su representación JSON determinista.

Blueprint inalterado. Sin modificaciones on-chain.
Sin consultas externas, firma, envío ni evaluación de ledger.

F4A acredita el contrato de representación normalizada,
no la autenticidad, existencia ni vigencia de los UTxOs.

La autenticación de estados, adaptación entre referencias
físicas y lógicas y construcción de sucesores corresponden
a F4B. Se conserva la distinción entre obsolescencia física
y pérdida de validez económica de una autorización.

Evidencia: runs/GF-FIX-003F4A-local-summary.json.
