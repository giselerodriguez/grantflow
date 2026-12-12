# GF-FIX-003F3C3B — Contexto y hash en Mint obligatorio

**Estado:** candidato experimental, no compilado ni medido en autoría. No desplegar. F3C2 y C3A permanecen como referencias; no cambia el modelo económico, AE, GM, ABI nominal ni ciclo de vida. C3A reduce especialista en 1605 bytes (7,46%), pero aún excede en 3512 bytes el máximo completo de tx de 16384. El aumento neto de ambos scripts es 1535 bytes; no es una reducción global. Ver [C3A](GF-FIX-003F3C3A.md) y su evidencia local.

## Segunda hipótesis controlada

Se mueve autenticación de raíz, coincidencia de acuerdo inmutable, ventanas comunes, consentimiento de autoridad puntual y derivación del hash de orden hacia Mint, que ya verifica el recibo y el registro. No se mueve composición económica, comprobación de tiempo efectivo de ledger, custodia, consentimiento financiero ni pagos. Nuevas sondas `project_dual_context_probe` y `settlement_dual_context_probe` con los mismos tipos de datos y parámetros experimentales, pero identidades de script nuevas; no constituyen una migración. Se preservan las sondas originales y C3A y sus rutas, sin editar sus cuerpos.

| Propósito | Obligaciones |
|---|---|
| Spend | Ruta C3A intacta: dirección, datum propio y delegación fija al especialista; ancla común. |
| Mint | Retiro cero y redeemer exacto; mismo Spend ancla. Acuerdo inmutable; raíz PROJECT única, Open, dirección/valor/datum exactos; igualdad con contexto económico y ventanas; firma de autoridad; deriva hash con referencias reales; inserción y recibo exactos, emisión +1, propiedad y depósito, conservación histórica. |
| Withdraw | Retiro cero y redeemer exacto, Mint del mismo ancla, ancla compromiso de primera línea y seguidores exactos; emisión real exacta +1 de NFT de recibo; localiza exactamente tres excepciones por referencia y NFT como C3A; obtiene hash del recibo real y compara totales con lote. Deriva efectos, prueba totales del lote, rango real, conservación, límites, autorizaciones, custodia de todos los restantes estados, firmantes financieros y pagos exactos etiquetados por hash. |

`valid_context_split_mint_order` reutiliza `root_ref`, `dual_receipted_order_hash` y `checked_dual_receipt_io`. Al derivar el contenido directamente ya no necesita la búsqueda previa de recibo de C3A Mint. `checked_context_split_financial_io` reutiliza `locate_split_receipt_io` y `checked_financial_sets`, devuelve efectos y hash del recibo localizado; no repite búsqueda ni composición. `valid_context_split_withdraw_order` comprueba pagos y firmantes con esos efectos. El hash no se suministra como argumento libre al constructor. El contenido se conserva en el recibo exacto que Mint valida, y Withdraw excluye exclusivamente los mismos objetos identificados por el mismo contrato que C3A. Ambos propósitos leen `Spend(f.anchor)` real. Mint comprueba `RecordDualOrder(f.anchor)` y exige retiro real del especialista inmutable; Withdraw exige el mismo Mint y una emisión efectiva exacta bajo esa política. Las sondas no permiten otra rama Mint. Condiciones del ledger obligan ambos propósitos y los Spend. Los predicados parciales NO se deben reutilizar como autorizaciones independientes ni con políticas arbitrarias. Toda extensión futura de Mint/Spend requiere reauditar esta composición.

La autenticación de raíz y de hash se desplaza, no se elimina. Si se altera a la vez el hash de recibo y las etiquetas de pago, Withdraw puede aceptar aisladamente; Mint deriva el hash de la orden real y debe rechazar. Si se alteran conjuntamente totales de lote y recibo, Mint puede aceptar; Withdraw prueba que los totales derivan de líneas, tasa, débitos y créditos. Si falta autoridad de raíz o ésta no es válida, Mint rechaza; si falta financiador, Withdraw rechaza. El rango efectivo de ledger se verifica en custodia, no se traslada. La validez de una raíz y del registro requiere procedencia auténtica aún pendiente de handlers de alta/revisión. La equivalencia de la conjunción se prueba en casos finitos, no es demostración universal. Dependencia criptográfica: resistencia a colisiones y scripts inmutables de la política y especialista exactos.

## Medición

Selector `--dual-context` y gate `check-dual-context-publication`; los perfiles `--dual` y `--dual-split` quedan intactos. Se compara con el mismo blueprint y parámetros; no se modifica la cota de 16384 ni el presupuesto de ejecución. La meta no es sólo caber en tamaño bruto: publicación sintética completa (incluye registro de especialista), margen de evolución del Core y costo total por propósito medido en laboratorio vertical siguen siendo criterios independientes. Si C3B no basta, medir responsabilidades restantes o reducir duplicación demostrada antes de decidir un tercer script; no eliminar garantías. No se añaden consultas, locks, dependencias, contadores ni recorridos históricos. Se conservan contención por participantes/predecesor y búsquedas de seguidores O(I*R). Mint y Withdraw todavía decodifican el ancla por separado. SQL no aplica; p95/p99 y ExUnits totales pendientes.

```sh
cd off-chain
node --test --test-reporter=spec experiments/tests/modular-profile.test.mjs
cd ../on-chain
aiken check --deny -m 'grantflow/tests/dual_order_io_test.{context_split}'
cd ..
just build-on-chain
cd off-chain
BLUEPRINT_SHA=$(sha256sum ../blueprint/plutus.json | cut -d' ' -f1)
node experiments/modular-size-check.mjs ../blueprint/plutus.json "$BLUEPRINT_SHA" --dual-context
```

El filtro por nombre selecciona los nuevos casos C3B, sin repetir los 124 ya ejecutados en C3A (documentación Aiken, https://aiken-lang.org/language-tour/tests#running-specific-tests). Una vez que exista candidato publicable, comprobar regresión de los módulos modificados y hashes nominal/C3A/C2, gate nominal y gate del candidato, antes de cerrar. Los 34 casos C3B incluyen equivalencia positiva, asimetrías de raíz/firma/hash/totales, omisión de propósitos, mint ficticio y extra, intervalo real distinto, replay y ocultamiento de NFT. Preservadas las 124 pruebas locales corregidas. 158 casos totales en módulo. En autoría: 12 JS de perfiles, 30 publicación, 47 parámetros, 39 liquidación modular (128/128) y `node --check` de los CLI. No se ejecutó Aiken, Mesh real ni `just`; no se acredita compilación, publicabilidad o ExUnits del candidato. No firmar, enviar ni desplegar.
