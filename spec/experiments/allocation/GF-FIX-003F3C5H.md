# GF-FIX-003F3C5H — Registro mediante referencia

**Estado:** REFERENCE_REGISTRATION_SYNTHETIC_PASS.
No desplegar.

Perfil computacional seleccionado: dual-budget-paired (C5E).

Mesh core y transaction 2.0.1 admiten el registro Conway
tipo 7 mediante witness Plutus por referencia.

No se modifican contratos Aiken ni dependencias.
Se conserva el redeemer Certifying 2:0.
El CBOR no contiene el script inline ni firmas.

## Resultados

| Indicador | Inline | Referencia |
|---|---:|---:|
| Bytes sin firma | 16212 | 314 |
| Bytes estimados con firma | 16338 | 440 |
| Margen bytes | 46 | 15944 |
| Comisión lovelace | 874663 | 414191 |
| Colateral lovelace | 1311995 | 621287 |
| Memoria | 16313 | 16313 |
| CPU | 4833499 | 4833499 |

Ahorro de 15898 bytes y 460472 lovelace.
ExUnits idénticos. Depósito de registro inalterado.

## Reproducción

Desde off-chain:

    node experiments/modular-reference-registration-check.mjs

La prueba original se ejecutó mediante heredoc.
El archivo preservado sólo adapta seis imports relativos.
Se verificó su sintaxis sin repetir la evaluación.

## Limitaciones

- Publicación inicial del especialista: margen de 186 bytes.
- UTxOs y fondos ficticios.
- Sin firma, envío ni fase 1.
- Comisión contrastada contra una cota inferior.
- Ciclo de vida de referencia y desregistro pendientes.
- Integración en producto pendiente.

## Mantenibilidad

Los perfiles descartados permanecen disponibles durante
la investigación diferencial.

Durante la consolidación definitiva se eliminarán las
rutas experimentales del producto, preservando Git,
documentación, fixtures y evidencias reproducibles.

No se eliminan variantes en C5H.

Evidencia: runs/GF-FIX-003F3C5H-local-summary.json.
