# GF-FIX-003F3C5G — Consolidación computacional

**Estado:** COMPUTATIONAL_PROFILE_SELECTED. No desplegar.

Se selecciona dual-budget-paired (C5E).
Se conserva dual-budget-resolved (C5D) como alternativa de menor tamaño.

13 escenarios clasificados: 10 PASS sintéticos y 3 rechazos por memoria.
Diez ejecuciones nuevas y tres mediciones reutilizadas.

| Escenario | Memoria C4B | Memoria C5E | CPU C5E | Margen memoria | Resultado |
|---|---:|---:|---:|---:|---|
| shared-3 | 9217491 | 8986326 | 3903054647 | 8513674 | PASS_SYNTHETIC |
| shared-5 | 12129349 | 11800378 | 5294409679 | 5699622 | PASS_SYNTHETIC |
| shared-7 | 15338727 | 14890934 | 6871181441 | 2609066 | PASS_SYNTHETIC |
| shared-8 | 17016374 | 16501289 | 7704444709 | 998711 | PASS_SYNTHETIC |
| shared-9 | 18756181 | 18168550 | 8576566395 | -668550 | EXUNITS_EXCEEDED |
| independent-4 | 15037970 | 14331241 | 6592425007 | 3168759 | PASS_SYNTHETIC |
| independent-5 | 18320257 | 17388578 | 8204046721 | 111422 | PASS_SYNTHETIC |
| full-4 | 15110388 | 14403659 | 6618457668 | 3096341 | PASS_SYNTHETIC |
| full-5 | 18400553 | 17468874 | 8232705948 | 31126 | PASS_SYNTHETIC |
| distributed-7 | 19802693 | 18993988 | 8306109522 | -1493988 | EXUNITS_EXCEEDED |
| distributed-6 | 17363553 | 16697723 | 7242186021 | 802277 | PASS_SYNTHETIC |
| recipients-6 | 18579733 | 17913903 | 7813410866 | -413903 | EXUNITS_EXCEEDED |
| recipients-5 | 15920393 | 15383910 | 6646784831 | 2116090 | PASS_SYNTHETIC |

## Dictamen

Los trece escenarios reducen memoria y CPU respecto de C4B.
Independent-5 y Full-5 pasan de rechazo a PASS sintético.
Sus márgenes de memoria son 111422 y 31126 respectivamente.
No representan límites operativos garantizados.

## Fronteras observadas

| Familia | Mayor PASS | Menor rechazo observado |
|---|---:|---:|
| shared | 8 | 9 |
| independent | 5 | No observado |
| full | 5 | No observado |
| distributed | 6 | 7 |
| recipients | 5 | 6 |

## Limitaciones

Parámetros históricos coincidentes; fingerprints históricos C4B no disponibles.
Fingerprints C5E coincidentes por ejecución.
Sin extrapolación ni garantía de monotonía.
Publicación del especialista: margen de 186 bytes.
Registro inline: margen de 46 bytes.
Sin firma, envío, fase 1 ni despliegue.
Pendientes: registro por referencia, admisión por presupuesto efectivo,
concurrencia, latencia estadística, recuperación y cierre financiero.

Evidencia: runs/GF-FIX-003F3C5G-local-summary.json.
