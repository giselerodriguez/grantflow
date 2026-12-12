# GF-CLOSE-006 — Construcción off-chain del cierre

Alcance: adaptador experimental de las cuatro transiciones, sin firma ni transmisión. Se consume el blueprint CIP-57 por bytes; el llamador debe fijar su SHA-256 confiable, parámetros de proyecto y red. La política se deriva del script parametrizado y se verifica contra cada estado. El blueprint histórico carece de BurnCommitment y se rechaza. El spend usa Data en CIP-57: los índices explícitos son parte del ABI documentado y deben contrastarse con CLOSE-002–005. No se importa código Aiken ni se altera el artefacto histórico.

| Operación | Spend | Mint | Entrada de lectura | Pago |
|---|---|---|---|---|
| beginClosing | PROJECT 4 | ninguno | ninguna | ninguno |
| refund | COMMITMENT 5(supplement) | ninguno | PROJECT | S + suplemento, tag REFUND |
| retireCommitment | PROJECT 6(ref, supplement), COMMITMENT 7(root) | 4(root), -1 STT | ninguna | depósito + suplemento, tag DEPOSIT |
| finishClosing | PROJECT 8 | ninguno | ninguna | ninguno |

`prepareClosure(input, mesh)` compone partes Mesh; `buildClosureUnsigned(input, builder, mesh)` construye una única vez y devuelve CBOR sin firmar, hash, fee y ExUnits reportados. El adaptador no expone el objeto built ni llama sign/submit. Ejemplo de importación: `import * as mesh from '@meshsdk/core';` y `import { buildClosureUnsigned } from './lib/closure-builder.mjs';`. El builder (TxBuilder configurado con proveedor y evaluación de la red correcta) es responsabilidad del llamador. No se debe pasar un wallet como payer: se declara una única entrada ordinaria de fondeo y otra de colateral, ADA puro, disjuntas de estados y referencia de script; no top-up de colateral.

Entrada: `operation`, `networkMagic` (1 o 42), `blueprintBytes` (Buffer), `expectedBlueprintSha256`, `seed` (txHash/outputIndex), `opener`, `agreementHash`, `root` (Mesh UTxO con inline datum CBOR), `commitment` (sólo devolución o retiro), `funding`, `collateral`, `changeAddress`, `supplement` opcional en lovelace entero no negativo y `referenceScript` opcional con `reference` y `scriptHash`. Las instantáneas deben proceder de un proveedor confiable, ser actuales y contener datums inline efectivos, no reconstruidos de información no autenticada. La magia de red declarada no sustituye preflight de genesis. El script de referencia debe comprobarse en la red; comparar el hash declarado localmente no prueba su disponibilidad. El suplemento y las comisiones se pagan externamente; se requiere verificar min-ADA, costo, tamaño, bytes y composición efectiva antes de cualquier firma. No se calcula un suplemento automático ni se modifica el principal para cubrir costos. Sin reintentos.

Se derivan datums desde la entrada, no se aceptan saldos arbitrarios ni destino configurable. Cantidades BigInt; se rechazan números inseguros del decodificador. Los pagos usan dirección enterprise derivada de la clave del funder. Sólo beginClosing solicita guard del opener. En todas las acciones la firma ordinaria del pagador sigue siendo necesaria en el ledger. No se reutilizan proyectos históricos.

## Pruebas y límites

38 pruebas de composición con doble de Mesh y builder, ejecutadas en Node 22.16.0: 38 PASS. Incluyen los cuatro constructores, quema, dominios de pago, conservación, estado/fase, contaminación de activos, identidad, referencias solapadas, fondeo y errores sin reintentos. Se comprobó sintaxis JS. No se dispone de Aiken ni de node_modules en el entorno de preparación: no se afirma compilación nueva, serialización efectiva del SDK, evaluación Plutus o ejecución sobre Cardano. La fase siguiente debe contrastar con blueprint real y MeshJS 2.0.1, auditar el cuerpo construido y validar experimentalmente. No firmar el CBOR producido por este helper sin esa auditoría. Sin cambios de contrato, lockfile, blueprint histórico o evidencias.

Arquitectura: módulo independiente y seam CIP-57; contratos: correspondencia con cuatro transiciones; seguridad: validación previa conservadora, ledger como autoridad, no envío; fan-out: cero consultas propias de preparación, las llamadas del builder no se midieron; SQL no aplica; latencia y ExUnits reales pendientes; concurrencia: no locks ni reconstrucción automática; complejidad: O(bytes de blueprint + activos de entradas) sin enumerar estados del proyecto. Dependencias nuevas: ninguna.

Referencias técnicas: https://github.com/cardano-foundation/cardano-dev-skills/tree/main/skills/build-transaction ; https://meshjs.dev/apis/txbuilder/cookbook/scripts ; https://meshjs.dev/apis/utilities/serializers .
