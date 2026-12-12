# GF-FIX-003F3C4A — Evaluación vertical sintética de liquidación dual

**Estado:** evaluación vertical sintética 3/3 PASS. Saturación, fase 1 y ciclo de vida pendientes. No desplegar.

## Base y evidencia preservada

Archivo de entrada `grantflow-main(5).zip`, comentario de Git `c616d1fb1f3eb56546c44d90581814fedeb179b4`, SHA-256 `a788b4f93970105d7c8881a3a09c3c172ab567d1295e335099739bc8b5852024`. Se conserva C3D y sus resultados versionados en `runs/GF-FIX-003F3C3D-local-summary.json`. El blueprint generado no está versionado. La medición previa C3D es de publicación/registro, no de liquidación.

## Hipótesis y alcance

Conservar la arquitectura `dual-lean` y medir el primer lote vertical con sus scripts reales aplicados desde CIP-57. El costo debe contabilizar todos los propósitos, no sumar mediciones unitarias con fixtures. Si el SDK aborta, se registra la fase y el código/mensaje de error sin atribuir un presupuesto no observado. Si devuelve una transacción, auditar el CBOR, los presupuestos declarados por redeemer, el agregado y el margen de tamaño firmado estimado. El presupuesto declarado tras evaluación local puede incluir sobreasignación del SDK; no se identifica automáticamente con el consumo mínimo de CEK.

| Escenario | Compromisos | Acuerdos | Necesidades | Spends protegidos (incluye registro) | Mint | Withdraw | Principal lovelace | Reconocimiento cuantos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| single | 1 | 1 | 1 parcial | 4 | 1 | 1 | 10000000 | 70000000 |
| shared | 2 | 1 | 1 parcial | 5 | 1 | 1 | 20000000 | 140000000 |
| cooperative | 2 | 2 | 1 íntegra | 6 | 1 | 1 | 20000000 | 140000000 |

Todos usan Q=10, p=7, q=10, k=7, depósitos técnicos ficticios de 10 ADA, capital inicial 20 ADA por compromiso, una raíz por referencia, un centinela de registro, un único pago agregado y una emisión de recibo. Los sucesores se derivan mediante `composeAuthorizedSettlement` JS; no se ejecuta AE (se suministran líneas factibles de la fixture). El hash de orden usa CBOR de preimagen restringido y BLAKE2b-256, referencias financieras ordenadas por hash/índice y dominios duales. Los datums y redeemers se materializan según los tipos C3D, con roundtrip Mesh; la equivalencia efectiva de estas codificaciones con Aiken debe verificarse en la evaluación real, no se infiere del roundtrip.

La ventana sintética es histórica y fija: slots 130000000–130000060, convertidos a POSIX ms con el reloj Preprod del constructor offline, y comprobados contra los campos 8 y 3 del CBOR. No es una orden ejecutable en el tip. El laboratorio no consulta UTxOs, no usa wallets, no fabrica firmas y no transmite. Lee génesis y parámetros REST y una llamada Mesh `chain()` (no equivale a una sola petición HTTP interna); compara los 14 parámetros escalares, usa cost models Mesh, y crea otro builder sin provider para la evaluación. No valida independientemente los cost models ni fase 1.

## Auditoría y criterios

- CIP-57, SHA-256 y hashes de scripts del perfil `dual-lean` verificados por el laboratorio existente.
- Comprobación min ADA de outputs explícitos; correspondencia exacta de inputs/referencias/outputs/datums, mint, retiro cero, guardas, colateral, cambio, fee y hash de cuerpo; sin testigos de firma ni scripts inline.
- El auditor nominal admite campos de vigencia sólo si el plan los exige y los compara exactamente; conserva las cotas anteriores. Informe `PRESUPUESTO` tras comprobaciones estructurales, antes de rechazar exceso de ExUnits o tamaño.
- Suma de todos los redeemers, etiquetas Spend ancla/seguidor, Mint y Withdraw. El tamaño firmado es una cota conservadora estimada, no una transacción firmada. La comisión se comprueba contra cota lineal sin firmar, no se certifica fee final firmado.
- Fan-out de lectura explícita fijo por ejecución; CPU/memoria crecen según participantes y relaciones. SQL no aplica. Medir tiempo de build una vez, no p95/p99. No hay nuevos locks/UTxOs compartidos; contención por acuerdos, necesidades, compromisos y predecesor. No extrapolar a lotes de 16 líneas.
- PASS sintético no acredita procedencia de estados, credencial registrada, saldo de rewards, fase 1 ni recuperación. Min ADA de pagos pequeños y ciclo de vida siguen pendientes. No aumentar límites ni dividir automáticamente un lote.

## Reproducción

```sh
cd off-chain
node --test --test-reporter=spec experiments/tests/dual-vertical-fixture.test.mjs
node --test --test-reporter=spec experiments/tests/modular-settlement-check.test.mjs
BLUEPRINT_SHA=$(sha256sum ../blueprint/plutus.json | cut -d' ' -f1)
node experiments/dual-vertical-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" single
```

Sólo tras revisar `single`, ejecutar `shared`, luego `cooperative` de forma independiente, con el mismo blueprint y parámetros verificados. Preservar salida completa incluso si FAIL. No continuar con una operación real. No se modifica ningún archivo Aiken, por lo que no se exige recompilación si el blueprint C3D sigue disponible.

## Evidencia de autoría

15 pruebas de fixture (dobles SHA-256/SDK; no criptografía ni evaluación real), 42 pruebas de auditor (39 regresiones y 3 nuevas). Node 22.16.0. Aiken, Mesh y @noble/hashes no instalados en autoría. No se ejecutó el driver real ni se midieron ExUnits. El resultado de aceptación está pendiente de WSL. C4A es un laboratorio mínimo, no un constructor general, ni cierre de F3C3/F3C4. Si se obtiene PASS individual, ampliar medición a cooperativa y casos de saturación antes de adoptar la arquitectura.

Referencias técnicas consultadas: [Mesh TxBuilder Time and Validity](https://meshjs.dev/apis/txbuilder/time), [Cardano dev skills build-transaction](https://github.com/cardano-foundation/cardano-dev-skills/blob/main/skills/build-transaction/SKILL.md). Se usa el perfil Preprod existente, no mainnet; sin firma/envío.


## Resultados experimentales locales

Blueprint SHA-256:
`37236b00160a2f4de1acc9d23f4b53a01bee5cc4e6409a051d6f125b3067f3ff`.

| Escenario | Bytes estimados | Memoria | CPU | Fee lovelace |
|---|---:|---:|---:|---:|
| single | 5202 | 6531113 | 2700190229 | 1329776 |
| shared | 5986 | 7822008 | 3305234978 | 1482381 |
| cooperative | 6866 | 9178244 | 3924838052 | 1643633 |

Resultado: 3/3 PASS.

Se verifica la liquidación sintética de una necesidad íntegra
mediante dos financiadores y dos acuerdos independientes.
La memoria es el recurso proporcionalmente más restrictivo
en los tres escenarios observados.

Evidencia estructurada, incluyendo presupuestos por redeemer:
`runs/GF-FIX-003F3C4A-local-summary.json`.

No extrapolar capacidad máxima ni complejidad asintótica.
Las comisiones y tamaños firmados son estimaciones.
Las mediciones individuales no acreditan p95/p99.
El margen de registro de C3D sigue siendo crítico: 23 bytes.
Sin firma, envío, UTxOs reales ni validación de fase 1.
