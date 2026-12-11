# GF-CARDANO-011A — Publicación y costo de almacenamiento del script de referencia

## P0: medición previa sin mutación

Base: main posterior al commit 1b388fd, ZIP SHA-256 a9166733ac746fd3019c4ea9fb2e17abcd9a850a3a4faa4cf0e1ae77edd76839. Contrato V3 parametrizado idéntico al de 010C-R2. No recompilar ni reiniciar devnet.

Ejecutar desde `off-chain`: `node experiments/reference-script-preflight.mjs --measure-devnet`.

Se contrasta evidencia 010C-R2, parámetros actuales (REST y conversión Mesh), identidad del script y snapshots de proyecto/A/B/C. Se compara una salida base sin datum ni activos con una salida equivalente que almacena el script, usando `minCoin` y verificando punto fijo del importe. La dirección pública de A se usa exclusivamente como plantilla del formato de dirección base; no se carga su clave ni se gasta su saldo. La futura billetera D deberá utilizar el mismo formato, y se recalculará el mínimo con su dirección real. No se crea D, no se solicita faucet, no se firma ni se envía. El resultado es una medición del SDK, todavía no una validación de la salida por el ledger.

## Publicación posterior (no implementada en P0)

Crear identidad auxiliar D fuera del repositorio, exclusivamente devnet magic 42. Fondeo explícito y conciliable; no repetir faucet automáticamente. Publicar una salida controlada por D con el script aplicado completo y el mínimo recalculado; cambio externo de D. No introducir tokens de GrantFlow, datums financieros, redeemers, minting ni colateral. Registrar CBOR, hash, tamaño, fee, referencia, script leído del indexador y comprobación de identidad. Conservar checkpoint previo al envío, confirmar conservación y snapshots A/B/C/proyecto sin cambios. No contar el depósito auxiliar como capital comprometido. Excluir el UTxO de alojamiento de la selección ordinaria; su consumo haría indisponible la referencia. Recuperación de depósito y costos de retirada requieren experimento independiente; no gastar la referencia activa.

## Comparaciones posteriores

011B: control pequeño inline vs referencia, desde el mismo estado, misma orden y participantes; solo evaluación, sin envío. 011C: ORDER-006 intacta, nueve líneas, tres financiadores, cuatro necesidades, script idéntico. 011D: envío únicamente si las verificaciones previas resultan conformes. El contexto Plutus incorpora una referencia adicional; no asumir exUnits idénticas. Mantener los límites originales, sin particionar la orden ni modificar contratos para acomodar la plataforma.

Medir tamaño, comisión de publicación, comisión recurrente por referencia, capital inmovilizado, CPU/memoria, consultas visibles, latencia, dependencias y disponibilidad. SQL del indexador, p95/p99 y finalidad quedan pendientes. Los tiempos P0 son de lectura y cálculo local, no de ejecución Plutus.

Referencias técnicas: https://meshjs.dev/apis/txbuilder/offline ; https://meshjs.dev/apis/txbuilder/cookbook/scripts ; https://cips.cardano.org/cip/CIP-0033 .
