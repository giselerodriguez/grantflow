# GF-FIX-002F4B — Presupuesto de publicación e infraestructura modular

Estado: laboratorio preparado; auditoría unitaria ejecutada; construcción real Mesh pendiente de ejecución local. **No desplegar ni registrar credenciales.**

## Evidencia aportada por Gisele: FIX-002F4A

- `aiken check --deny -m 'project_linked_settlement_test.{}'`: 49/49, 0 errores, 0 warnings; `aiken build`: 0 errores, 0 warnings. Resultados locales informados, no reproducidos en el entorno de preparación.
- Después de corregir el envoltorio CBOR del especialista, coincidieron CIP-57, BLAKE2b-224 y Mesh. Blueprint SHA-256 `3492bbdb75ccef9deb04b3251c1a9aab18f7e40576178ab08189c691428727f1`.
- Original: 27.274 B, hash `9c924632a832c58deff7a5398fdbbfee58041b9736c8a3bad7cfea6c`. Core: 14.495 B, hash `760ce6240837bfb8b28db437f0230bda5f860481072f58b6c9d16164`. Especialista: 11.094 B, hash `e91475002e35a8378c800736f9b3e083dcc67a9227c47b1745fdfad4`.
- Margen bruto respecto de 16.384 B: 1.889 y 5.290 B. No son tamaños de publicación; tampoco son prueba de registro ni inclusión.

## Laboratorio

`modular-size-check.mjs` expone el mismo cargador `modularScripts` para reutilizar la verificación criptográfica y parametrización sin divergencias. Conserva su CLI. `modular-publication-check.mjs` lee el blueprint y SHA suministrados, verifica network magic 1, lee parámetros de Preprod (dos GET REST explícitos, más una llamada `chain()` de Mesh; ésta puede hacer varias lecturas internas). Contrasta maxTxSize, minFeeA/B, coinsPerUtxoSize y keyDeposit con REST. Sin provider en el constructor offline, sin wallets, sin secretos de firma, sin nuevos endpoints de envío. Usa direcciones enterprise sintéticas de clave, UTxOs inventados, 500 ADA de fondeo simulado por transacción y 20 ADA de colateral simulado para registro. No son balances disponibles ni fondos que deba aportar Gisele.

Construye y audita por separado:

1. Publicación del Core como referencia Plutus V3 en salida de infraestructura, con cambio al mismo titular ficticio.
2. Publicación del especialista con iguales condiciones.
3. Registro Conway `reg_cert` (tipo 7) de la credencial de script del especialista, con testigo Plutus inline y redeemer de certificado constructor 0 vacío. Se usa inline para medir el registro independientemente de las publicaciones simuladas; no se pretende que dichas referencias existan. El handler `publish` de la sonda acepta registro de script, rechaza los demás certificados. El registro se mide bajo hipótesis de credencial no registrada; no se consulta su estado ni se intenta registrarla.

La auditoría decodifica CBOR y verifica el hash del cuerpo, inputs, salidas, conservación de lovelace, script exacto de referencia o testigo V3, depósito, ausencia de firmas y de propósitos inesperados. En registro comprueba tipo/credencial/importe del certificado, colateral y retorno, redeemer de propósito certificado 2:0, ExUnits positivos dentro de límites. Las salidas de publicación sólo contienen ADA y el código (sin datum ni NFT). El mínimo de referencia se obtiene por punto fijo del cálculo Mesh; se compara con salida ordinaria. La comisión viene del constructor; se exige una cota inferior lineal para el CBOR sin firma, no se pretende recalcular de forma independiente la totalidad de la comisión de ejecución. La cota conservadora de tamaño firmado suma 126 B para un único testigo de clave; no fabrica ni agrega una firma. Es una estimación, no una transacción firmada. Los resultados parciales se imprimen aun si falla la construcción posterior; no se escribe evidencia histórica automáticamente.

Comandos desde `off-chain`:

```sh
node --test --test-reporter=spec experiments/tests/modular-publication-audit.test.mjs
BLUEPRINT_SHA=$(sha256sum ../on-chain/plutus.json | cut -d' ' -f1)
node experiments/modular-publication-check.mjs ../on-chain/plutus.json "$BLUEPRINT_SHA"
```

El SHA calculado en la misma máquina es huella del build, no prueba externa de confianza. Si cambia el blueprint o los parámetros, comparar como nueva medición, no sobrescribir las anteriores. Los parámetros vienen del epoch consultado, no se fijan a 331. No imprimir credenciales ni exportar secretos. No regenerar Aiken si conserva el mismo blueprint.

## Política económica de infraestructura (propuesta, no aprobada)

Separar tres magnitudes: depósitos mínimos UTxO de código, depósito de registro de credencial y comisiones. Ninguna forma parte de capital aportado ni de los límites del acuerdo. El colateral es una garantía de ejecución y no una comisión de éxito; se contabiliza aparte.

Las referencias a código se ubican en UTxOs de una clave de infraestructura en esta medición. Bajo esa hipótesis su titular puede recuperar el ADA gastando el UTxO, pero elimina esa copia del código. La identidad del script no cambia y cualquiera puede republicar los bytes correctos; un solo proveedor de referencias puede introducir un veto operativo temporal. Para producción se requiere disponibilidad replicable, identificación por hash y reemplazo verificado antes de retirar copias, sin dependencia de una autoridad económica adicional. No se define todavía quién paga, ni se autoriza un retiro real.

El depósito del registro es distinto: la sonda no permite desregistro; por tanto **no es recuperable mediante el código actual**. El especialista es compartible entre proyectos que fijan exactamente su hash; podría amortizarse un costo de infraestructura por versión de especialista, no por compromiso. Mantener un depósito permanente requiere decisión explícita; no se lo presenta como recuperable ni se promete que el ledger futuro mantendrá las reglas. Habilitar desregistro libre o controlado por un tercero permitiría interrumpir la liquidación. Antes de selección definitiva comparar depósito permanente financiado explícitamente vs otra técnica de delegación sin credencial de staking o un retiro terminal con condiciones demostrables. Una credencial registrada con certificado antiguo no equivale a autorización de desregistro; se mide el tipo Conway 7, no se depende del legacy 0. La sonda tampoco permite delegar ni retirar recompensas positivas. Falta verificar requisitos de ledger de withdraw-zero en condiciones reales, incluida disponibilidad del saldo cero. No introducir dependencia de staking en vías de recuperación independiente.

## Criterios de aceptación y pendientes

- Publicaciones individuales con margen real de tamaño estimado; si Core queda demasiado cerca del límite, separar admisión/recuperación antes de agregar funciones. Los límites operativos por versión y por orden se miden de nuevo.
- Registro sintético: ejecución del propósito certificado, depósito explícito, colateral y costo; no acredita estado registrado ni autorización de despliegue.
- Fan-out: tres construcciones offline independientes, dos GET explícitos y llamada de contexto Mesh; cero consultas a estados financieros. SQL no aplica. No se agrega un lock global; publicar/reemplazar infraestructura es separado de liquidación. Latencia p95/p99, composición integral y límites de escala siguen pendientes.
- Sin cambios a validadores, blueprint ni evidencias previas. FIX-002F4C debe medir la liquidación modular completa con 8 redeemers y dos referencias de código, y revisar la infraestructura sin publicar fondos; FIX-003 todavía bloqueado por estas verificaciones.
- 30 pruebas del auditor ejecutadas con estructuras CBOR decodificadas sintéticas (no Mesh real); comprueban mínimos, balance, tamaño, hash mediante doble, certificado, testigo, colateral y ExUnits. Sintaxis JS comprobada. No se ejecutó el laboratorio con Mesh real ni se generaron transacciones. No Aiken ni Mesh instalados en el entorno de preparación.

Referencias: [Mesh TxBuilder: certificados](https://meshjs.dev/apis/txbuilder/certificates), [migración de staking](https://meshjs.dev/apis/txbuilder/migration/staking), [Cardano: transaction-level validation](https://developers.cardano.org/docs/developers/onboarding/lectures/advanced/design-patterns/transaction-level-validation/), [Cardano dev skills: build-transaction](https://github.com/cardano-foundation/cardano-dev-skills/tree/main/skills/build-transaction).
