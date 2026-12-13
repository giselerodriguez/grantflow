# GF-FIX-004C1 — Mantenimiento unitario de compromiso y refund con suplementos

**Estado:** COMMITMENT_MAINTENANCE_SYNTHETIC_VALIDATED. No desplegar.

## Base y precisiones de revisión

Cierre local B2R confirmado por la usuaria: `12cde5ec16a56e1bace913c0232b8a6d85fc0ae8`, main sincronizada. Autoría sobre snapshot `969c32a5f2e6ffd7b73e29a54627ffdbbcf9d57a` y delta B2R, no checkout de ese HEAD final. El laboratorio exige el resumen B2R consolidado y los hashes aplicados de C5E, B1, B2 y B2R. El blueprint histórico `blueprint/plutus.json` permanece intocado; el candidato usa `on-chain/plutus.json`.

- R-C1: adaptador y gate comparten el auxiliar tarifario B2R. La recomputación no equivale a dos algoritmos independientes de producción. Las pruebas diferenciales y la recomputación racional de cierre acreditan el perfil soportado; no cualquier regla futura del ledger.
- R-C2: margen B2R de publicación Core 3404 B, Specialist 582 B. No se fija dos validadores físicos como invariante. Si las mediciones de ciclo de vida lo requieren, evaluar una separación adicional con identidad/autorización, referencias, fees, exunits, disponibilidad y contención; no introducirla preventivamente. AE/GM/SP independientes conceptualmente.
- R-C3: B2R acreditó liquidaciones, no transacciones completas de refund. C1 adelanta el laboratorio de refund y top-up sin sustituir el constructor canónico de FIX-004D. No habilita alta auténtica ni retiro terminal.
- R-C4: consentimiento del aportante y conservación de titularidad son propiedades distintas de la disponibilidad de saldo. La firma del titular no se vuelve obligatoria para recibir incremento. La preautorización es una cláusula de la nueva política, que el futuro alta autenticada deberá presentar y exigir aceptar explícitamente; no se infiere retroactivamente para B2R ni se declara ya acreditada.
- R-C5: infraestructura B2R 125559080 lovelace estimados (sin fees). El especialista sin parámetros es reutilizable por hash; el Core aplicado depende de seed, agreement_hash y settlement_hash, por lo que no se presume reutilizable entre proyectos distintos. Evaluar costo marginal por proyecto, disponibilidad y amortización en análisis operativo futuro, sin implementar mutualización nueva. Registro compartido: no se autoriza desregistro unilateral ni se declara permanente el depósito sin aceptación del financiador. Decisión explícita pendiente en C2.

## Alcance

Nuevo candidato `project_dual_maintenance_probe`, con especialista compacto B2R sin modificar. ABI OwnedRoot/OwnedFinancial sin cambios de representación. No hay migración ni selección de producto. La lista de redeemers mantiene índices 0/1 (OwnedOrder y OutputReference) compatibles con Mint y Withdraw B2R. Índice 2: refund sin suplemento únicamente (`MaintenanceRefund(0)`); no se admite la antigua variante de suplemento sin aportante explícito. Índice 3: `SponsoredTopup {sponsor,increase}`. Índice 4: `SponsoredRefund {sponsor,increase,payment_supplement}`. Esta restricción se aplica sólo a la nueva política candidata.

| Operación | C | D | R | S | T | Pago al financiador |
|---|---|---|---|---|---|---|
| Top-up | C | D | R | S | T+I | 0 |
| Refund | C | D | R+S | 0 | T | S |
| Refund con suplemento | C | D | R+S | 0 | T+I | S+P |

I: incremento técnico; P: suplemento de pago, ambos externos al principal y al reconocimiento presupuestario. En top-up I>0 y P=0; en refund patrocinado I>=0, P>=0, al menos uno positivo. Todas las cantidades y sumas de valor se acotan a u64. El mismo titular técnico, NFT, semilla, ventana, acuerdo y financiador se preservan; no se crea crédito para el aportante. Pago etiquetado por política, compromiso consumido y principal original, nunca por S+P. No cambia la contabilidad de acuerdo/necesidad, raíz, recibo ni registro.

El candidato exige raíz de sólo lectura estructuralmente auténtica (sin garantía de emisión), fase Open/Closing, intervalo finito. Refund sólo compromiso vencido o Closing legítimo (este último pendiente de handler de cierre). Top-up puede ejecutarse antes o después de vencimiento, incluso con saldo cero. No depende de ventanas ordinarias de precio/autorización ni del especialista. Una entrada protegida, un Spend exacto, un sucesor protegido, sin mint/burn, certificados, withdrawals, gobernanza ni tesorería. No puede mezclarse con liquidación.

Consentimiento del aportante: hash de clave explícito en redeemer y `extra_signatories` del cuerpo. El ledger debe comprobar la firma; una evaluación sintética no la demuestra. Se exige que todos los inputs ordinarios sean ADA puro, dirección enterprise del aportante, sin datum ni script de referencia; se acota a un único aportante por transacción. Cambio único exacto a la misma dirección, o ninguno si cero. El costo neto es I+P+fee. Ninguna salida adicional fuera del sucesor, pago exacto y cambio. No basta con fondeo total suficiente ni con firma del titular. El firmante consiente cuerpo y redeemer, incluido titular técnico persistente; la presentación explícita en la wallet y verificación después de firmar siguen pendientes de integración. El refund simple no requiere firmante discrecional; el fondeo ordinario y colateral siguen siendo recursos externos.

## Min-ADA y evidencia transaccional

`dual-maintenance-data.mjs`: cálculo y codec puro, sin afirmar autenticidad. `dual-maintenance-fixture.mjs`: constructor/auditor experimental, sin gate de liquidación que exige Mint/Withdraw. Un compromiso y raíz sintéticos, fondeo y colateral ficticios, holder del Core solamente. Se construyen tres transacciones independientes: refund de compromiso expirado, top-up standalone y refund-topup con saldo 500000 y depósito 1000000 lovelace que fuerzan ambos mínimos de salida bajo parámetros observados. Esta última es una hipótesis de estado histórico insuficiente, no prueba de que fue creado lícitamente bajo parámetros actuales. El constructor ajusta I y P por separado hasta satisfacer min-ADA de Mesh (máximo ocho pasos), sin reducir principal. Auditor comprueba cuerpo, referencias, redeemer, firmas requeridas, outputs completos, conservación, cambio y colateral. Verifica min-ADA y value size efectivos mediante spans CBOR; evalúa bytes finales con Scalus; calcula fee y cota de un vkey (+107), sólo script Core por referencia. No adjunta firma ni envía. No acredita fase 1 ni constructor canónico general. El uso del mismo auxiliar de fee sigue la precisión R-C1.

## Campaña y aceptación

31 pruebas JavaScript aprobadas en Node 22.16.0: aritmética/codec, casos inválidos, constructor con doble de Mesh, auditor de forma con datos sintéticos. 32 casos Aiken preparados (sin ejecución de autoría). El laboratorio requiere parámetros y modelos iguales a la línea base para comparar y controla los vectores posicionales V3. Primero medir identidades y publicación Core; si no entra, detener y estudiar redistribución o compactación. Especialista idéntico a B2R, no repetir publicación histórica. Después refund, topup y refund-topup completos; exigir un Spend, ningún Mint/Withdraw, conservación y min-ADA/fee suficientes. Finalmente repetir únicamente las tres liquidaciones comparables B2R del nuevo Core (Distributed-6, Full-4, Recipients-5). Revisar cambios de presupuesto, no declarar reservas ni frontera universal. No repetir pruebas Aiken históricas manualmente; CI las descubre.

Fan-out: un compromiso, una raíz, un holder, fondeo y colateral; dos REST y una Mesh chain por medición, evaluación final offline; sin AE/GM en ruta on-chain de mantenimiento (el fixture reutiliza utilidades históricas para generar estados sintéticos, no el futuro constructor de producto). SQL cero. Latencia: medición de build y evaluación final; p95/p99 pendientes. Concurrencia: compromisos independientes, raíz sólo lectura, un mismo compromiso serializa por UTxO; sin contador nuevo. Complejidad lineal en inputs/outputs de mantenimiento, salvo operaciones internas de Value/datum; acotada por tamaño transaccional. No se afirma linealidad de liquidación.

C2: otros estados técnicos, disponibilidad de referencias y decisión de registro. D: constructor/gate canónico, pruebas adversariales transaccionales y control de firma/entorno. FIX-005: alta/cierre legítimos, retiro combinado, contadores autenticados, irreversibilidad y desmantelamiento según contratos. No se considera resuelta la disponibilidad financiera integral ni se cambia el roadmap acordado. Sin custodia, firma, envío o despliegue.


## Resultado local

63/63 pruebas: 31 JavaScript y 32 Aiken.
Compilacion sin errores ni warnings.

Core: 13812 bytes ledger, cota de publicacion 14079,
margen 2305 bytes. Especialista B2R inalterado.
Deposito Core: 60434820 lovelace.

Tres operaciones de mantenimiento y tres liquidaciones
sinteticas aprobadas, con evaluacion del CBOR final.

| Operacion | Memoria | CPU | Fee lovelace |
|---|---:|---:|---:|
| Refund | 856095 | 361466247 | 482535 |
| Top-up | 841525 | 361319169 | 476624 |
| Refund patrocinado | 996801 | 428857327 | 498945 |

Refund patrocinado: principal 500000, top-up 1267060,
suplemento de pago 982640, deposito sucesor 2267060,
pago 1482640 lovelace.
Titular tecnico preservado. Aportante distinto.

Liquidaciones: incrementos de memoria respecto de B2R
de 5500, 6100 y 4900 unidades respectivamente.
Presupuestos Withdraw identicos.
Principal y reconocimiento presupuestario preservados.
Comision escalonada contrastada: 451446 lovelace por
referencias combinadas de 29347 bytes.

## Precisiones de auditoria

C1-H01: margen de fee de mantenimiento de 31 lovelace.
No cubre un byte adicional sobre la cota firmada.
Control posterior a firma obligatorio.

C1-H02: ambos outputs del refund patrocinado satisfacen
exactamente sus minimos ADA. Revalidar parametros y bytes.

C1-H03: alta autenticada y aceptacion inicial de top-ups
pendientes. La evaluacion sintetica no valida firmas reales.

C1-H04: el fixture de insuficiencia historica no acredita
que el estado hubiera sido emitido legitimamente.

No se impone un limite de dos validadores fisicos.
Core conserva 2305 bytes de margen de publicacion.
No se acreditan percentiles ni nuevas fronteras de saturacion.

Sin firma, envio, fase 1 ni despliegue.
No se promueve el candidato a producto.

Evidencia: ../allocation/runs/GF-FIX-004C1-local-summary.json.
