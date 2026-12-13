# GF-FIX-005B4B4A — Sonda L13 de retiro combinado

Estado: candidato experimental de medición de crecimiento, no desplegable. Control B4B3, commit 195a0faf646199760bfeac4da746858486286cb4, resumen SHA-256 4155b25963ebd65fe7ee8f1d636d9b191c8cd5c812a7855b8e142625adaceb01. Fuentes contractuales: GF-ECON-001 §§8–9; GF-FIX-005A §§3–7, especialmente §6; FIX-005B-ARCH, inventario FIX-005 y FIX-004A/adenda. No se modifica el contrato. Las variantes y evidencias anteriores no se reemplazan.

## Efectos y responsabilidad

L13 consume R y C, más fondeo técnico ADA puro de un patrocinador firmante, sin referencia financiera. R sigue Open/Closing, mantiene todos sus campos excepto n'=n−1 y aumento técnico explícito; no sucesor C. P quema exactamente NFT(C) derivado de seed. No se modifican acuerdo, sus consumos, necesidades, recibos ni versiones. R_final=R_refund+S, S_final=0 son derivables del preestado autenticado y del principal pagado; no se crea un estado financiero nuevo ni se acredita indexación final. El perfil admite S>0/S=0, Closing antes del vencimiento, Open vencido, Open con S=0 y consentimiento del funder. El patrocinador es una clave independiente; no se exige firma de opener, funder ni dueño técnico para Closing o vencimiento. Se exige intervalo finito incluso en Closing, como el perfil previo. No se consulta vigencia de cotización ni reglas ordinarias.

| Invariante | Responsable | Ejecución |
|---|---|---|
| Identidad P/C y familia de seis | P, C para ámbito propio | Mint y Spend efectivos |
| Input propio, datum, NFT y dirección | C | Cada Spend |
| Propósito Mint negativo bajo P y refs R/C del plan | C | Gate local; no autorización autónoma |
| Autenticación exacta de R y C, estado, ventana y contador | P | Mint obligatorio por burn |
| Exactamente tres redeemers y burn de NFT(C) | P | Mint obligatorio; dos Spend |
| Destinos, etiquetas, principal, depósito, suplemento, root y cambio | P | Conservación global |
| Ausencia de efectos ajenos y holders exclusivos P/C | P | Composición exacta |

P verifica igualdad exacta con las salidas esperadas, que son mutuamente distintas por credencial y etiquetas de componentes. El titular de T puede diferir de funder. Pago agrupado opcional sólo si coinciden y S>0, con suplemento agrupado explícito; si S=0 se omite principal y su suplemento. Se admiten pagos separados con igual titular. Todo suplemento, incremento de R y fee procede de un patrocinador que firma la tx y acepta los destinos; cambio exacto. No se reduce S ni T. Se usan los predicados de autenticidad y dominio del perfil dual, sin recorrer historia del acuerdo. `unique_refs` comprueba duplicados en el conjunto acotado por tx, costo cuadrático en inputs; no escala con historial del proyecto. La fase 1, mínimos ADA, colateral, firmas reales, fondos disponibles y admisión transaccional quedan pendientes. El retiro no requiere registro de stake ni especialistas; holders P/C son opcionales bajo el perfil histórico. La aceptación conjunta bajo ledger efectivo implica predicados de `validate_retirement`; el gate C aislado no autoriza pagos ni quema arbitraria. No es demostración formal de todas las rutas ni de procedencia inductiva.

## ABI y aislamiento

Nuevos tipos con las alternativas anteriores en idéntico orden y payload, agregados Mint índice 5 `FinanceWithdrawCommitment(RetirementPlan)` y Spend índice 9 `FinanceWithdrawInput(PolicyId)`. No se altera `dual_split_capital_link.ak`. P y C cambian de identidad; I/K/E/M se mantienen. No se migra ningún activo, no se promociona el blueprint. La compatibilidad de codificación de rutas anteriores se deriva de la estructura y requiere regresión posterior; no se acredita por pruebas L13.

## Medición

46 pruebas preparadas, 12 positivas y 34 adversariales; casos sintéticos de los dos Spend y Mint, no equivalentes a una transacción evaluada por fase 1. Aiken y Mesh no ejecutados durante autoría. Runner verifica SHA y reconstruye B4B3 del blueprint candidato, aplica P/C nuevos y mide delta, márgenes brutos/proyectados/objetivo, tamaño agregado y bytes referenciables de L13 (sólo P+C, aunque C ejecuta dos veces). EXIT 0 sin bloqueo estimado, 2 bloqueo, 1 error. 267 B overhead histórico, 14505 B objetivo no vinculante. No prometer fees, latencia p95/p99 ni ExUnits agregadas a partir de tests unitarios. Sin SQL; contención por raíz de proyecto y compromiso consumidos, sin lock global ni consultas financieras. L15/L16 y evaluación integral siguen pendientes; si L13 bloquea, conservar resultado y medir crecimiento acumulado sin reducir garantías. Arquitectura no seleccionada, sin firma ni envío, commits exclusivamente locales.
