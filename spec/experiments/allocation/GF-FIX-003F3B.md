# GF-FIX-003F3B — Correspondencia de custodia dual (sonda Aiken)

Estado: implementado, **compilación y ejecución Aiken pendientes**. No es un handler de gasto ni una política de emisión. No desplegar.

## Contrato experimental

Se introduce `DualFinancialDatum`, una suma discriminada con tres variantes: compromiso (semilla de registro y `DualCommitment`), acuerdo (`AgreementPosition`) y necesidad (`AuthorizedNeed`, con autorización acumulada incluida). Los dominios de nombre de NFT son `GRANTFLOW/DUAL/COMMITMENT/V1`, `GRANTFLOW/DUAL/AGREEMENT/V1` y `GRANTFLOW/DUAL/NEED/V1`: serialización CBOR de los registros de semilla ya definidos en `identity.ak` y Blake2b-256. El compromiso vincula su ID a la referencia de semilla; las otras dos variantes mantienen su clave económica como entrada al hash, no incorporan versión o importe. Los dominios son distintos del perfil nominal. La política del proyecto es externa y debe ser la identidad fijada por el handler, no una política elegida por el redeemer. No se altera el ABI CIP-57 vigente; la futura política debe demostrar emisión única y alta auténtica, incluyendo unicidad permanente de acuerdos y necesidades y consumo irrepetible de la semilla de compromiso. No se presume migración nominal→dual.

| Estado | Valor exacto | Contenido persistido |
|---|---|---|
| Compromiso | saldo + depósito técnico, 1 NFT propio | semilla, identidad, contabilidad nominal, vigencia |
| Acuerdo | depósito técnico, 1 NFT propio | identidad, términos, presupuesto acumulado |
| Necesidad | depósito técnico, 1 NFT propio | identidad, valoración, reconocimiento, autorización acumulada |

La dirección es exactamente `address.from_script(policy)` (sin credencial de staking), datum inline igual al registro tipado y ningún script de referencia. No se admiten otros activos dentro de la salida. El constructor `dual_financial_output` sólo representa una forma, no autentica ni valida por sí mismo.

## Comprobación de correspondencia

`valid_dual_financial_io(policy, b, common, ns, seeds, tx)` compara la política y el intervalo efectivo `ledger_window(tx.validity_range)` con el lote. Invoca una sola vez `compose_authorized_effects` para derivar los sucesores. Las semillas corresponden al orden canónico de compromisos y se conservan en ambos extremos; se comprueba la longitud del hash y dominio del índice. Se examinan todos los inputs consumidos y outputs de la transacción: protegidos si su credencial de pago es el script del proyecto o contienen cualquier activo de esa política. Se exige igualdad de cardinalidad, nombres de tokens distintos, referencias de inputs protegidos únicas y exactamente una salida coincidente por NFT, con igualdad de todo `Output`. No hay dependencia del índice de salida ni del orden de inputs. No acepta un estado presentado sólo como referencia. No se permite acuñar ni quemar activos de la política en esta sonda; no se filtran excepciones elegidas por el constructor. Fondos ordinarios ajenos pueden existir fuera de este ámbito.

Esta forma cerrada **no es una liquidación completa**, pues todavía no contempla raíz de proyecto, registro y recibo, pagos a destinatarios, signatarios, redeemers, autenticación de cotización/autoridades/reglas, referencias de orden, min ADA, procedencia o política de emisión. F3C debe clasificar explícitamente los estados auxiliares autenticados, fijar orden/ancla y propósito de especialista, verificar pagos y firmas, y distinguir la emisión única de recibo de toda modificación de NFT financieros. El intervalo efectivo no autentica las otras ventanas suministradas. Tampoco se demuestra que un NFT sintético exista en el ledger. No se admite usar este predicado solo como autorización de gasto. La validez de un lote no implica que todas las transacciones de 16 líneas entren en Cardano.

## Costos y pruebas

Sean I/O los inputs/outputs de la transacción, P los estados financieros tocados (hasta 48 por cota de 16 en cada lista). Clasificación O(I+O) en número de salidas, más acceso a sus activos; coincidencia y unicidad O(P²), además de composición económica F2B/F3A. No hay consulta histórica, nuevo lock ni estado global. Se derivan las formas anterior y posterior; hay hashes y comparaciones repetidos por estado que se medirán antes de optimizar. Sin nueva dependencia, cambio de ABI, validador activo ni cambios off-chain.

35 pruebas Aiken preparadas, con fixtures sintéticos: forma exacta, permutación, IO ajeno, dominios, omisiones, duplicados, semilla, política, rango real, mint/burn, NFT fuera del script, staking, activos extra, datum hash, reference script, valor, sucesor y autorización adulterados, estado sólo referenciado. El fixture positivo no contiene pagos ni firmas: demuestra deliberadamente el alcance limitado del predicado. Sus cantidades pequeñas no son prueba de min ADA ni validez de fase 1.

Regresiones ejecutadas en autoría (Node 22.16.0), archivos separados: allocation-shared 42, allocation-projection 60, dual-accounting-model 15, dual-arithmetic 97, dual-valuation 69, dual-agreement 77, dual-time 79, dual-projection 68, dual-settlement-plan 83, dual-settlement-vectors 47, dual-authorization 40. Total 677/677. Estas regresiones no ejecutan el código Aiken nuevo. No se ejecutó Aiken, Mesh o just en autoría. No se consultó Preprod ni se construyeron, firmaron o enviaron transacciones.

## Aceptación local

```sh
cd on-chain
aiken check --deny -m 'grantflow/tests/dual_custody_test.{}'
cd ..
just check-modular-publication
```

El control de publicación debe conservar los hashes previos, dado que la sonda no se invoca desde un validador activo. Esta comprobación no mide el futuro especialista dual. Registrar ExUnits de la sonda y cualquier fallo antes de integrar F3C. Referencias de implementación: stdlib Aiken v4.0.0 (`cardano/address`, `cardano/transaction`) y cardano-dev-skills `write-validator` (identidad única, dirección completa, conservación de valor y búsqueda sin depender de índice).
