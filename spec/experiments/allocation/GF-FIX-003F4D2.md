# GF-FIX-003F4D2 — Evidencia efectiva y preadmisión SP

**Estado:** CANONICAL_SP_SYNTHETIC_ADMISSION_VALIDATED. No desplegar.

Base: `692a1370ea8351d3071868dc1482c67404b6f3df` (F4D1).
Perfil computacional seleccionado: `dual-budget-paired`. Sin cambios on-chain,
dependencias, asignaciones, autorizaciones, importes ni perfiles experimentales.

## Contrato y fronteras de confianza

`dual-cbor-metrics.mjs` mide spans originales de salidas, valores, retorno de
colateral y redeemers. El lector es restringido, acotado por tamaño, profundidad
y número de nodos; no pretende sustituir un decodificador general de ledger.
Min-ADA: (160 + bytes originales de TxOut) * coinsPerUTxOByte.
El hash de integridad usa los bytes originales de redeemers, sin datums witness,
y la vista de lenguaje V3 (mapa con clave 2 y vector posicional de enteros).
Se comprueba el hash del cuerpo y el script data hash de forma separada.

`dual-ledger-admission.mjs` compone el auditor semántico F4D1 y el gate F4C.
El auditor conserva sus controles históricos por defecto; sólo en F4D2 delega
los límites técnicos al gate. Se indexan los redeemers de Spend por referencia.
La evaluación final recibe el CBOR exacto y los UTxOs ya resueltos; cada
resultado debe corresponder a un redeemer y no exceder su presupuesto declarado.
No hay segunda construcción. Si falta un resultado o el evaluador falla, no se
emite preadmisión. Los DTOs, los scripts, la configuración y el evaluador son
internos y de confianza; no constituyen una interfaz de evidencia HTTP.

El runner sintético utiliza OfflineEvaluatorScalus con OfflineFetcher, sin
provider remoto en esa evaluación, y versión protocolaria explícita (9–11).
Compara el vector V3 posicional REST con el vector Mesh, además de las huellas
históricas del entorno. No se asume que el orden de claves del objeto nombrado
REST sea el orden de parámetros Plutus. SDK real pendiente de ejecución WSL.

## Tamaño y comisión

Conservamos la cota previa VKEY_ONLY para compatibilidad. Para el modo
VKEY_ONLY_CANONICAL, sólo acreditado por el auditor de este perfil, el witness
map original tiene cabecera a1 y exclusivamente redeemers; añadir una clave
vkey y un conjunto CBOR definido/tag 258 de hasta 64 testigos cuesta a lo sumo
6 + 101*N bytes. N es el número de claves únicas, incluido pagador y colateral.
No se generan firmas ficticias ni se modifica el cuerpo. La firma posterior
exige respetar esta forma, cantidad, identidades y cuerpo o repetir auditoría.
La versión protocolaria queda vinculada al digest del entorno canónico.

La comisión verifica base, ejecución agregada con redondeo racional exacto y
scripts de referencia. Sólo se acepta el primer escalón de Conway (<=25600
bytes), con dos scripts V3 autenticados por F4D1 y sin otros scripts en entradas
consumidas o de lectura. El tamaño se obtiene del payload ledger del script,
no de su envoltorio Mesh. No se implementan los escalones superiores porque
no pertenecen al perfil elegido; un tamaño mayor es evidencia fuera de perfil.
El mínimo se calcula sobre la cota firmada completa, incluyendo IsValid por
conservadurismo; el ledger excluye ese byte en el cálculo de tamaño para fee.
Es una cota suficiente del mínimo, no el mínimo exacto de una futura firma.

Predicción aritmética con datos históricos, no nuevas mediciones:

| Escenario | Cota firmada | Fee mínimo conservador | Fee histórico | Diferencia |
|---|---:|---:|---:|---:|
| distributed-6 | 11824 | 2541253 | 2541359 | 106 |
| full-4 | 9950 | 2281458 | 2281564 | 106 |
| recipients-5 | 11151 | 2392905 | 2393011 | 106 |

El laboratorio exige dictamen TECHNICAL_PRE_ADMITTED con reservas cero
explícitas (no política de producto) y TECHNICAL_REJECTED / EX_MEM_RESERVE
con una reserva superior al margen en una unidad, sin cambiar el CBOR ni
la intención. Los rechazos previos de construcción/evaluación del SDK se
mantienen como fallos de esa etapa, no se inventa evidencia para el gate.

## Pruebas y auditoría

26 pruebas nuevas de autoría con CBOR de prueba, doble SHA-256 y evaluación
simulada; 79 de regresión F4C y 43 del auditor modular. 148 en total.
Las tres ejecuciones Mesh/Scalus reales pendientes deben contrastar con C5G,
recomputar el hash de integridad real, verificar salidas, comisión y colateral,
y acreditar los dos dictámenes. No se requiere recompilar Aiken.

Fan-out: dos lecturas REST y una llamada Mesh chain por ejecución de laboratorio;
segunda evaluación local sin red ni reconstrucción. Sin SQL ni locks. Coste
local lineal en bytes de CBOR, más índices y ordenación del auditor. No se
acreditan percentiles ni concurrencia. La evaluación final añade coste CPU
que se medirá separadamente. El ledger real, firmas, publicación, depósito,
recuperación, registro/desregistro y cierre financiero permanecen pendientes.

Referencias técnicas:
- https://github.com/IntersectMBO/cardano-ledger/blob/master/eras/conway/impl/cddl/data/conway.cddl
- https://cardano-ledger.cardano.intersectmbo.org/cardano-ledger-babbage/src/Cardano.Ledger.Babbage.TxOut.html
- https://cardano-ledger.cardano.intersectmbo.org/cardano-ledger-alonzo/src/Cardano.Ledger.Alonzo.Tx.html
- https://cardano-scaling.github.io/cardano-blueprint/ledger/transaction-fee.html


## Resultado local

148/148 pruebas aprobadas:
26 de evidencia efectiva, 79 del gate y 43 del auditor.

Tres integraciones Mesh/Scalus aprobadas.
Tres preadmisiones y tres rechazos esperados por reserva.

| Escenario | Cota firmada | Fee | Minimo calculado | Build ms | Auditoria ms |
|---|---:|---:|---:|---:|---:|
| Distributed-6 | 11824 | 2541359 | 2541253 | 4111 | 207 |
| Full-4 | 9950 | 2281564 | 2281458 | 3128 | 155 |
| Recipients-5 | 11151 | 2393011 | 2392905 | 3835 | 202 |

Identidad de intenciones, cuerpos transaccionales y los
33 presupuestos individuales respecto de F4D1.

40 salidas ordinarias y tres retornos de colateral
verificados segun las metricas del auditor.

Comision integral verificada para el perfil restringido
de testigos vkey y primer escalon de tarifas de referencia.
Margen calculado: 106 lovelace por escenario.

Recomputacion efectiva de script data hash y evaluacion
local del CBOR definitivo acreditadas por la ejecucion.

La reserva de memoria superior al margen disponible
produce rechazo sin cambiar intencion ni transaccion.

Sin incremento de lecturas externas por escenario.
Sobrecosto observado de auditoria y evaluacion cercano
al 5 por ciento del tiempo de construccion.
No constituye una medicion de p95 ni p99.

Sin firma, envio, fase 1 ni despliegue.
Sin politica operativa de reservas seleccionada.

Se acredita la integracion sintetica del gate SP.
Permanecen pendientes la disponibilidad real de UTxOs,
publicacion, titularidad de depositos, recuperacion,
cierre financiero, consolidacion y concurrencia.

Evidencia: runs/GF-FIX-003F4D2-local-summary.json.
