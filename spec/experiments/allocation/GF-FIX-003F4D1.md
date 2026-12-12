# GF-FIX-003F4D1 — Construcción canónica y evaluación local Mesh

**Estado:** CANONICAL_TRANSACTION_SYNTHETIC_VALIDATED. No desplegar.

Base: snapshot F4C y migración GF-CI-001. No cambia Aiken, blueprint,
contratos económicos, dependencias ni perfiles históricos. F4D se divide
para acreditar primero la traducción de intención y después la extracción
de métricas y conexión del gate F4C (F4D2).

## Contrato

`coordination/dual-ledger-transaction.mjs` proyecta y construye desde la
observación normalizada F4B, con la misma preimagen restringida Aiken que
utiliza el control histórico. Recibe SDK y BLAKE2b-256 como dependencias de
confianza; el laboratorio conecta las implementaciones reales. No admite
un perfil financiero alternativo. No consulta provider, reserva UTxO,
firma ni transmite. Sólo testnet enterprise en esta primera integración.
La instancia y pareja de scripts aplicados deben provenir de configuración
confiable; el laboratorio exige los hashes de C5G. La validación de la
pareja parametrizada general y de la procedencia de UTxOs queda pendiente.

Deriva partes Mesh, entradas conocidas y conjunto de testigos únicos.
Comprueba referencias auxiliares, script hash, scriptRef, dirección del
pagador, colateral ADA y correspondencia slot/POSIX. No construye salidas
para estados no participantes. No hay cambios en la autorización ni AE.

## Evidencia y pruebas

- 95 pruebas de autoría con doble de SDK y hash SHA-256: 83 comparaciones
  de partes/UTxOs contra fixtures históricos y 12 controles adicionales.
- 4 vectores BLAKE2b-256 independientes calculados con Python hashlib;
  su contraste con Noble y roundtrip Mesh se ejecuta en WSL/CI.
- El runner `experiments/dual-ledger-transaction-check.mjs` fija C5E,
  verifica identidad, parámetros y fingerprints C5G, deriva la intención
  por F4B usando BLAKE2b real, y construye una sola transacción local.
  Contrasta Data real y mínimos ADA de salidas explícitas y reutiliza
  la auditoría CBOR histórica. Exige los mismos ExUnits, comisión y
  tamaño estimado que C5G para escenarios de control aprobados.
  Si el diferencial no coincide, se preserva el log y se investiga.

## Límites

No acredita admisión F4C: faltan extracción de métricas de todas las
salidas y colateral, mínimo integral de comisión, correspondencia del
script data hash con parámetros y redeemers, y enlace del dictamen con
el CBOR. El auditor existente conserva su cota histórica de testigos;
F4D2 usará el conjunto real de claves requeridas sin duplicar pagador.
La presencia del script data hash no equivale a recomputación.
No hay fase 1, firma, envío, despliegue, disponibilidad ni finalidad real.
El depósito técnico y publicación del especialista siguen pendientes.

No hay SQL ni consultas por estado. El laboratorio usa la lectura de
parámetros y cost models existente; construye partes del control sólo
para comparación, no evalúa otra transacción. Sin percentiles ni prueba
de concurrencia. No se retiran variantes en este incremento.


## Resultado local

99/99 pruebas aprobadas:
95 del constructor y 4 de identidad criptografica real.

Tres construcciones y evaluaciones Mesh aprobadas.

| Escenario | Memoria | CPU | Bytes estimados | Comision lovelace |
|---|---:|---:|---:|---:|
| Distributed-6 | 16697723 | 7242186021 | 11971 | 2541359 |
| Full-4 | 14403659 | 6618457668 | 10124 | 2281564 |
| Recipients-5 | 15383910 | 6646784831 | 11298 | 2393011 |

Identidad exacta con C5G de contenido financiero, hash
transaccional, presupuestos por redeemer, comision y tamano.

La diferencia de blueprint historico en Distributed-6
corresponde a la incorporacion posterior del perfil C5F.
Los scripts seleccionados permanecen identicos.

Parametros y fingerprints coincidentes por ejecucion.
Dos lecturas REST y una llamada Mesh chain por escenario.
Sin consultas individuales por estado.

No se acredita identidad byte por byte de la totalidad del
CBOR historico: se acredita identidad del hash del cuerpo
transaccional y correspondencia estructural y semantica
segun el auditor.

F4D2 debe completar las metricas de salidas y colateral,
la recomputacion del script data hash, la comision integral
y la integracion del gate F4C.

Sin firma, envio, fase 1 ni despliegue.

Evidencia: runs/GF-FIX-003F4D1-local-summary.json.
