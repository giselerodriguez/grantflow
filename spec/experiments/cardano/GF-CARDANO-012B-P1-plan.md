# GF-CARDANO-012B-P1 — Registro de cuatro compromisos

## Objetivo y límites

Registrar E, F, G y H con principal de 40 ADA y depósito de 5 ADA cada uno, categoría EQUIPMENT. Se reutiliza la política y el reference script de 011A. No se crea una política, no se modifica Aiken, no se solicita faucet ni se liquida. Solo Yaci local magic 42. A autoriza cada registro, el financiador correspondiente firma y paga. D y T no firman ni aportan fondos. Se conserva la barrera de 16 líneas para experimentos posteriores.

El contrato exige consumir la raíz y acuñar el compromiso cuya identidad deriva de la referencia de esa raíz. Por ello las cuatro operaciones son secuenciales, no un lote atómico de registros. La raíz se incrementa de 3 a 7 compromisos. Se deriva Blake2b-256 de la representación CBOR canónica del CommitmentSeed; se comprueba el vector conocido de 010A antes de construir. Se utiliza @noble/hashes/blake2b presente en el lockfile (1.8.2), sin cambios de dependencias; su resolución en el entorno del usuario debe confirmarse al ejecutar.

## Precondiciones y observabilidad

Hashes exactos de P0, 011D, 011A y 009A; parámetros iguales, blueprint igual; referencia viva; fingerprints de proyecto y nueve billeteras. Cada paso captura candidato y CBOR firmado, fees, presupuestos, tiempos, inputs/outputs indexados y redeemers. Verifica la continuidad de la raíz, datos sucesores, conservación, colateral, cambio, estados preservados y billeteras ajenas. Los snapshots completos antes de firmar y antes de enviar son deliberadamente redundantes: constituyen instrumentación de laboratorio, no un diseño de fan-out para producción. No se mide SQL ni finalidad.

## Estado esperado

| Concepto | Inicial | P1 final |
|---|---:|---:|
| Compromisos | 3 | 7 |
| Compromisos con saldo | 1 | 5 |
| Necesidades | 6 | 6 |
| Estados | 22 | 26 |
| Aportes ADA | 50 | 210 |
| Desembolsos ADA | 36 | 36 |
| Saldo ADA | 14 | 174 |
| Depósitos ADA | 110 | 130 |
| Custodia ADA | 124 | 304 |

Cada financiador conserva su UTxO de colateral de 10 ADA y recibe cambio de 55 ADA menos su comisión. T conserva 200 ADA, D permanece igual. P2 agregará 20 estados y 100 ADA técnicos, alcanzando 46 estados y 404 ADA de custodia.

## Ejecución

Desde off-chain: `node experiments/saturation-commitments.mjs --register-devnet`.

No repetir automáticamente ante fallo: la barrera persistente global y las barreras por envío permiten conciliar la evidencia y la raíz viva. Si una operación fue observada pero un control falla, no se continúa. Un resultado parcial no se revierte automáticamente.

Validación previa: sintaxis Node, contraste con registro 010A y referencias 011D, vector CBOR confirmado mediante hashlib independiente. Ejecución MeshJS y aceptación del ledger pendientes en devnet del usuario. No se ha simulado ni certificado el éxito de las cuatro transacciones.
