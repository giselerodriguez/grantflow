# GF-DEC-20261215 — Medición aplicada y prefijo transaccional de capital

Estado: hipótesis experimental de CORE-11A. No selección arquitectónica ni autorización de despliegue. Base CORE-10C `de3286598fb8da77498a60100c813725adc5994e` y regresión final 12/12 preservada.

## Evidencia nueva

Los cuatro logs adjuntos se comprobaron byte a byte por SHA-256. El candidato anterior compiló sin warnings, pasó 25/25 tests Aiken (25 unitarios, cero property) y el diagnóstico de tamaño pasó. El verificador independiente previo pasó 7/7. Blueprint `dcf41f1931e060314dbda8dcc1b3f1de357fac73b4d9b6ff5074519fe502f084`. Manifiesto del candidato `9d05572c867dbc5e18155c89e9879c8e5e066310c2569891b013bdbed73625e0`.

| Rol | Bytes aplicados | Margen proyectado (histórico, 267 B overhead) | Margen con reserva diagnóstica histórica |
|---|---:|---:|---:|
| Policy | 3659 | 12458 | 10846 |
| Custody | 5280 | 10837 | 9225 |
| Issuance | 14184 | 1933 | 321 |
| Capital | 12555 | 3562 | 1950 |

No comparar directamente con B4B4C como si ambos tuvieran las mismas capacidades. El test `accept_create_expand_prefix` suma 12.804.142 unidades de memoria y 5.488.912.516 de CPU de varias llamadas a handlers (génesis, emisión de acuerdo, constitución y ampliación). No es la suma de redeemers de una transacción. Tampoco las unidades de los tests con fallo esperado demuestran cobertura de todas las ramas adversariales.

## Decisión de ensayo

Mantener los cuatro scripts y blueprint exactos como candidato de prefijo; no recompilar ni modificar las fuentes validadas. Separar tres campañas: publicación sintética de cada script (4), registro por referencia de las dos credenciales (2) y cuerpos CBOR de cinco operaciones encadenadas (génesis, alta de acuerdo, alta de necesidad, constitución, ampliación). Reutilizar los auditores históricos de publicación/registro, cálculo exacto de fees, CBOR y evaluación final Scalus. No publicar, firmar, enviar, reservar UTxOs ni usar wallets. La única red consultada son parámetros y cost models Preprod, comprobados entre REST y Mesh; se informan sin sustituir por valores históricos. Los holders y los inputs externos se simulan. El prefijo deriva las referencias de estados a partir de hashes y outputs CBOR auditados; no acredita que existan en una cadena ni fase 1 ni autenticación inductiva sobre ledger real. Publicación y registro son ensayos independientes, no un despliegue encadenado.

## Correspondencia y restricciones

Se usan ARS, Q=10, p=3, q=5; acuerdo, categoría, necesidad y autorización con 100 cuantos, necesidad PARTIAL_ALLOWED; principal 0/10/20 lovelace y NFT único; el aportante, titular de devolución, sponsor y pagador son claves diferenciadas. El depósito técnico del compromiso es 5.000.000 lovelace, no principal. Cada aportación consume un input diferente. La ampliación conserva el NFT, semilla, titularidad, vigencia y contador de raíz; no requiere firma adicional del sponsor si no aumenta el depósito. El test independiente de CORE-09C verifica las magnitudes del prefijo y no se utiliza Reference para calcularlas.

Mapeo explícito para un ensayo histórico reproducible: tiempo lógico t se representa por `timeAt(130000000)+1000*t` ms. Las operaciones de preparación (génesis, altas y constitución) usan la ventana del primer slot; ampliación usa el siguiente. No representa equivalencia temporal literal en milisegundos ni una transacción actual válida para el tip. El origen económico y las cantidades no se reescalan. La ABI de emisión histórica todavía no expresa todas las identidades, evidencias, fórmulas, delegaciones y autoridades diferenciadas del contrato común. Usar sólo el prefijo de capital como alcance; los IDs simbólicos se ligan a claves y hashes del fixture, no a identidades reales. La financiación de recursos técnicos de génesis y altas conserva el perfil histórico, sin atribuirle la misma conciliación por titular que a constitución/ampliación.

## Límites y criterios

Cada cuerpo CBOR debe contener exactamente inputs, referencias, mint, redeemers, signers declarados, outputs y cambio del fixture. Los presupuestos se suman por propósito; auditar tamaño firmado estimado, min-ADA, max_val_size, colateral, script data hash, fee base+ejecución+referencias y evaluar bytes finales. Registrar negativos sin modificar el vector. El tamaño bruto agregado de referencias no es el tamaño de la transacción que las usa; su costo y límites deben evaluarse. Los testigos no se generan ni se adjuntan. No garantizar el paso de fase 1 ni el costo de una transacción firmada real. El presupuesto de fees de laboratorio de 10 ADA es una cota diagnóstica, no recomendación de gasto. No se mide latencia de red ni concurrencia real.

Los tres tests nuevos del fixture (hash de prueba SHA-256, datos simulados) pasaron en el entorno de preparación; no acreditan hashing Cardano ni ejecución Mesh. No se dispone de Aiken, Mesh o Scalus en ese entorno y no se posee el blueprint nuevo: la verificación y ejecución real de las tres campañas se realizará localmente en WSL. Se conserva `deployable=false`, no se acredita aún ninguna prueba nueva en el contador formal. Antes de recibir capital real debe existir una ruta de recuperación y una arquitectura completa verificada. Ningún archivo anterior se modifica.
