# GF-FIX-005B1 — Identidades y facultades fundacionales V1

**Estado:** candidato de representación e identidad; 58 pruebas JS de autoría aprobadas. Contraste Aiken y build locales pendientes. No habilita emisión ni custodia.

## 1. Alcance

Desarrolla §3–4 y LA01–03 de FIX-005A, preservando su modelo económico. Se implementan primitivas tipadas de identidad, nombres de activos y compromiso de facultades. No se cambia ningún validador, datum vigente, parámetro de Core, constructor histórico ni ruta de admisión. B2 deberá incorporar el compromiso a la política, validar la apertura y acreditar la base inductiva; B3/B4 completarán las altas. No es prueba de procedencia de ningún NFT. No se altera la arquitectura física C2R ni se añade un especialista. Base de autoría reconstruida a partir de C2R, D1–D4 y 005A; verificar hashes contra HEAD del cierre 005A.

## 2. Representación de identidad

Todos los dominios son bytes ASCII, no texto normalizado implícitamente. Los campos económicos son secuencias binarias canónicas del emisor. El adaptador recibe hex minúsculo de longitud par, no cadenas de usuario que pueda normalizar unilateralmente. Se conservan los dominios existentes y sus límites nominales (`identity.ak`, `agreement.ak`, `need.ak`, `dual_custody.ak`). Los índices de seed se acotan a 0..65535, igual que el codec SP existente, no todo uint64. La longitud del transaction_id es 32 bytes.

| Elemento | Preimagen Plutus Data (Constr 0) | Límite |
|---|---|---|
| AgreementId | (GRANTFLOW/AGREEMENT/IDENTITY/V1, funder, reference) | funder 28 B; reference 1..128 B |
| ObligationKey | (GRANTFLOW/OBLIGATION/V1, namespace, reference) | namespace 1..64 B; reference 1..128 B |
| Compromiso | (GRANTFLOW/DUAL/COMMITMENT/V1, Constr 0(txid,index)) | referencia válida del perfil |
| Estado acuerdo | (GRANTFLOW/DUAL/AGREEMENT/V1, AgreementId) | clave 32 B |
| Estado necesidad | (GRANTFLOW/DUAL/NEED/V1, ObligationKey) | clave 32 B |
| Nodo acuerdo | (GRANTFLOW/DUAL/AGREEMENT-REGISTRY/V1, AgreementId) | clave 32 B |
| Nodo necesidad | (GRANTFLOW/DUAL/NEED-REGISTRY/V1, ObligationKey) | clave 32 B |

Hash de todas las preimágenes: Blake2b-256 (digest_size=32, no truncamiento de Blake2b-512). `PROJECT` y `DUAL_ORDERS` se mantienen; se reservan `DUAL_AGREEMENTS` y `DUAL_NEEDS` para centinelas de los nuevos registros. Sus nombres no tienen 32 bytes; no se antepone un prefijo a un hash de 32 B. El tipo de registro es explícito: AgreementRegistry / NeedRegistry. Una clave de 32 bytes no certifica la existencia del nodo. No se introduce un segundo mecanismo de identidad económica, ni se incorpora la versión, importe, evidencia o policy a AgreementId/ObligationKey. La unicidad de custodia será por policy autenticada.

Se detectó que `hashPreimage` histórico admite bytes de hasta 64, mientras referencias económicas admiten 128. La nueva ruta reutiliza su codificación escalar y añade únicamente constructores restringidos y el frame de bytes largos (0x5f, bloques definidos de hasta 64 B, 0xff), conforme a la codificación Plutus Data; no cambia el encoder histórico. Referencias: CIP-0042 https://cips.cardano.org/cips/cip42 y PlutusCore.Data https://plutus.cardano.intersectmbo.org/haddock/latest/plutus-core/src/PlutusCore.Data.html. No se expone un encoder general de Data arbitrario. Los vectores incluyen 64, 65 y 128 bytes, límites de índices, pares AB/C frente A/BC y las dos alternativas de cierre anticipado.

## 3. Manifest de facultades

`LifecycleManifest` es Constr 0 con exactamente diez campos ordenados:

| Posición | Campo | Representación |
|---:|---|---|
| 0 | version | Int = 1 |
| 1 | seed | Constr 0(txid,index) |
| 2 | agreement_hash | bytes 32 |
| 3 | opener | bytes 28 |
| 4 | agreement_issuer | bytes 28 |
| 5 | need_issuer | bytes 28 |
| 6 | agreement_reviser | bytes 28 |
| 7 | authorization_authority | bytes 28 |
| 8 | rate_authority | bytes 28 |
| 9 | early_closer | Some(key 28 B) = Constr 0(key); None = Constr 1() |

Preimagen del compromiso: Constr 0(bytes ASCII `GRANTFLOW/DUAL/LIFECYCLE-MANIFEST/V1`, LifecycleManifest). Digest Blake2b-256. No se incluye policy en la preimagen porque ésta dependerá de manifest_hash. Sí se liga semilla y hash del acuerdo fundador. B2 debe parametrizar el Core candidato por ese compromiso y contrastar seed y agreement_hash; la raíz y sus sucesores deben quedar autenticados bajo esa política. La apertura debe exigir firma del opener, dueño de seed, titulares técnicos y pagadores pertinentes; la preimagen no los sustituye. Al comprobar datos provenientes de un redeemer, exigir decodificación completa y forma exacta, no seleccionar un subconjunto de campos. La interfaz Aiken B1 recibe tipos, no realiza por sí sola esa admisión de Data hostil.

Las seis facultades de clave obligatorias pueden coincidir sólo cuando el manifest fundador lo declara expresamente. No hay `admin` implícito, ni herencia de facultades desde order_authority, ni fallback a opener. `None` significa ausencia de facultad anticipada; `Some` identifica una autoridad candidata, no sustituye la cláusula contractual ni la condición de transición. La valoración se liga a la identidad de cada necesidad: need_issuer debe aceptar la identidad completa y la autoridad de valoración inicial debe consentir el valor de alta. Las altas, revisiones y ampliaciones deben exigir los consentimientos adicionales del financiador, titular y pagador previstos por 005A. No se implementa rotación, revisión general de facultades/reglas/ventanas ni un administrador universal. Esos cambios permanecen bloqueados hasta especificar su delegación y consentimiento. La firma efectiva, vigencia, límites y conservación son obligaciones de las futuras ramas.

## 4. Evidencia e interoperabilidad

`dual-lifecycle-identity-vectors.json` contiene 18 vectores, 38 preimágenes diferentes y sus hashes esperados. Se genera con `lifecycle-identity-vectors.py` (stdlib hashlib y encoder Python independiente). JS contrasta cada preimagen realmente utilizada contra la lista calculada con Python en lote, verifica el digest real y reproduce el fixture. Las demás pruebas estructurales usan un doble SHA-256 explícito, no se presentan como una implementación criptográfica alternativa. 58 pruebas aprobadas en autoría. Los 28 tests Aiken contrastan los mismos 18 vectores y diez casos adicionales: dominios, centinelas, entradas fuera de perfil y manifest. Deben ejecutarse localmente; no se dispone de Aiken en autoría. No se solicita Mesh/Scalus, ni se repiten pruebas de rutas inalteradas. `aiken build` debe preservar el blueprint candidato C2R. Si difiere, inspeccionar antes de cerrar; no reemplazar blueprint/plutus.json.

## 5. Auditoría y próxima etapa

Fan-out de red y SQL: cero para estas primitivas. Hashes de acuerdo/necesidad: tres (clave y dos nombres), seed: uno, manifest: uno. Cotas fijas, sin listas dependientes de cardinalidad ni estado mutable. Coste local O(bytes) acotado por el perfil; no se acredita latencia p95/p99 ni ExUnits de una transacción. No se introducen locks. Capital técnico, comisiones y publicabilidad de las nuevas ramas todavía no medidos. No se concluye que estas primitivas quepan en el margen del Core al integrarlas.

B2: utilizar L01 con seed real consumido, consentimiento completo, root Open versión y rate_version 1, contador 0, los tres centinelas vacíos, mint exacto y outputs propios exactos. Cualquier nueva rama queda fail-closed hasta integrar las pruebas. Medir compilación/tamaño/publicación de la sonda al incorporar B2 y preservar independencia de recuperación. La emisión y extinción reales siguen pendientes. No firmar, enviar ni promover candidato parcial.
