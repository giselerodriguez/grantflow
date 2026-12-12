# GF-CON-002 — Exclusión local e incertidumbre de envío

## Objetivo y alcance

Implementar una protección reutilizable para futuros drivers de liquidación frente a dos intentos locales sobre una identidad económica y frente a un resultado de transporte desconocido. No reemplaza SP-I06, la autenticidad del recibo ni la validación del ledger. Referencias normativas: `spec/settlement-protocol.md` (SP-I05, SP-I06) y `spec/integration-contracts.md` (§10, §11, INT-T17). La identidad económica no se deriva del hash físico de una transacción nueva.

En los drivers experimentales, por ejemplo `preprod-settlement-submit.mjs` (P6), se guarda evidencia firmada, se crea un marcador exclusivo por experimento (`wx`) y luego se intenta el POST. El modo de observación lee ese marcador y verifica la evidencia. El mecanismo es conservador, pero un nombre de experimento no es una clave de exclusión económica entre drivers. No se alteran esos scripts, marcadores ni evidencias; no se habilita la repetición de una campaña.

## Contrato experimental

`off-chain/experiments/lib/submission-journal.mjs` utiliza el ámbito `(networkMagic, policyId, orderId)` como clave. Admite sólo magic 1 y 42 en el entorno actual. La identidad `orderId` y `contentHash` se reciben del protocolo; `txHash` identifica el candidato físico, `signedSha256` permite vincular los bytes firmados con la evidencia persistida. SHA-256 no sustituye los hashes del protocolo. Todos son identificadores públicos, codificados en hexadecimal minúsculo de longitud fija. No se almacenan firmas, CBOR ni credenciales en este registro.

Precondiciones externas: directorio único por entorno, privado, preexistente y persistente, en filesystem local Linux con semántica de exclusión y fsync (por ejemplo, debajo de `~/.local/state/grantflow/`, no en el repositorio). Sus ancestros deben ser confiables y el directorio debe haberse creado durablemente antes de usarlo. Todos los escritores de una operación deben usar el mismo registro. Antes de reclamar, el driver debe validar red, autoridad, contenido, estado vigente, recibo previo y CBOR firmado; preservar evidencia verificable que permita recuperar los bytes correspondientes. No se infiere autorización por ausencia del marcador. No conectar este mecanismo a operaciones históricas sin migración y conciliación explícitas de sus marcadores y recibos.

- `claimSubmission(directory, intent)` crea un archivo exclusivo por orden, permisos restrictivos, sincroniza archivo y directorio antes de devolver `acquired: true`. Un único llamador puede intentar una transmisión y sólo si sus otras precondiciones siguen satisfechas. `acquired: false` o una excepción no habilitan transmisión. No hay expiración, sobrescritura ni borrado automático. Un error después de crear el archivo puede dejar un marcador incompleto: fallo cerrado.
- `inspectSubmission(directory, intent)` es de sólo lectura. `unrecorded` no concede permiso; `observe_existing` vincula el candidato previo; `identity_conflict` identifica contenido económico distinto para la misma orden; `different_candidate` indica otros bytes firmados o hash físico para el mismo contenido. Los últimos tres conservan el intento previo. Marcadores corruptos, incompatibles o inseguros producen error y requieren intervención. La inspección puede coincidir con la escritura inicial; un error de lectura en ese momento no autoriza nada.

## Recuperación

Una respuesta HTTP, timeout, error de transporte o muerte del proceso no demuestra ejecución ni rechazo. Después de obtener un marcador, si el resultado es desconocido, consultar la transacción por su hash original y buscar el recibo autenticado de la orden. Confirmar inclusión, identidad, contenido y efectos financieros por controles independientes antes de declarar conciliación. Un recibo ausente o un 404 no habilitan una nueva orden; tampoco se autoriza reenvío por reconstrucción del candidato. Si la operación nunca salió del proceso, este perfil conservador puede bloquearla: resolver mediante un procedimiento explícito de reconciliación y revisión de evidencia, aún pendiente. No implementa liberación automática, reintentos ni finalización de pagos. Una orden distinta no queda bloqueada por este marcador, aunque todavía puede competir por UTxOs (GF-CON-001).

## Pruebas y auditoría

Pruebas ejecutadas offline con Node 22.16.0, en directorios temporales de Linux: 14/14. Incluyen permisos, redes, identidades y campos inválidos, archivos truncados, versión incompatible, ámbitos distintos, candidato reconstruido, enlaces simbólicos, ocho procesos reales compitiendo por una orden (un ganador), muerte por SIGKILL después del registro y antes de enviar, y timeout simulado (una única llamada). Validación sintáctica: 2/2. Sin Mesh, wallet, red ni transmisión. No se han probado apagones, filesystem de WSL del usuario, fallos de almacenamiento físico ni múltiples hosts. No se mide latencia de servicio.

| Criterio | Evaluación |
|---|---|
| Arquitectura | Journal local sin dependencia de Mesh, AE, GM ni drivers. |
| Contratos | No altera especificaciones ni semántica económica. Implementa exclusión previa, no autorización o conciliación. |
| Seguridad | Claves de ruta de longitud fija, directorio y marcador privados, exclusión atómica, no sigue enlace final. No protege de un actor con el mismo UID capaz de sustituir el directorio/ancestros. |
| Fan-out | Cero consultas de red; un archivo por orden, dos fsync en el camino exitoso. |
| SQL | No aplica. |
| Latencia | fsync introduce I/O síncrona deliberada en el driver local; no hay mediciones p95/p99 ni recomendación para el event loop de una API. |
| Concurrencia | Exclusión por orden sobre un único filesystem compartido local; no es un lock global ni un coordinador distribuido. |
| Complejidad | O(1) respecto al número de órdenes para construir la clave y acceder a un registro individual (sin enumeración; costo del filesystem no modelado). Almacenamiento O(n) intentos. |

Pendientes: CON-003 (coherencia de inclusión y conciliación, H-08-B-01), CON-004 (pruebas controladas de concurrencia), integración en nuevos drivers con recuperación de la evidencia firmada y criterio de operación terminal. No certificar disponibilidad, exactly-once distribuido ni finalidad del ledger a partir de estas pruebas.
