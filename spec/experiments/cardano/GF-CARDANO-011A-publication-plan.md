# GF-CARDANO-011A — Publicación de referencia auxiliar

Continuidad: 010C-R2 y 011A-P0. Sin cambios de contratos, dependencias ni parámetros. Solo devnet local magic 42.

## Decisiones experimentales

Una billetera D distinta de los tres financiadores, con una solicitud de 100 ADA de prueba al faucet si es nueva. Dirección base de D, salida de 49.383.980 lovelaces con el mismo script V3 aplicado, sin datum ni tokens. D firma y paga desde fondos externos. No se ejecuta Plutus, no se acuña ni se necesita colateral. Tope experimental de comisión: menos de 2 ADA. El UTxO de referencia debe excluirse de futuras selecciones de fondos.

La billetera se guarda fuera del repositorio con modo 0600; no se registra la frase privada en evidencia. Si existe la billetera no se repite el faucet. Antes de enviar se registra un marcador persistente exclusivo; si existe, no se permite otro envío hasta conciliación manual. Ejecutar una sola instancia. No reiniciar el devnet.

## Ejecución

Desde off-chain: `node experiments/reference-script-publication.mjs --publish-devnet`.

## Verificación

Se requiere P0 exacto, fingerprints de proyecto y A/B/C, parámetros y script idénticos. Se mide mínimo para D, tamaño, comisión, tiempo y llamadas de alto nivel; se conserva el CBOR firmado solo después de observar la transacción. Comprobar entrada y salidas exclusivamente D, conservación, depósito, referencia viva, ausencia de colateral, identidad reportada si disponible, y estado financiero intacto. El estado `publication_observed_pending_reference_audit` exige verificar el script embebido en CBOR y la capacidad del proveedor de recuperarlo antes de 011B. Si el proveedor no expone hash o bytes, no inferir que la referencia no existe.

La dependencia de disponibilidad del UTxO de D es deliberada; no es una decisión de producción. La aceptación efectiva, recuperabilidad y costo recurrente quedan pendientes. Prueba local realizada en este entorno: sintaxis JS e integridad ZIP; no ejecución MeshJS/Yaci.
