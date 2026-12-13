# GF-FIX-005B-ARCH-OPT-03 — Composición de responsabilidades P/C/S

Estado: candidato experimental, no desplegable. Control: OPT-01-R2 (17.736.075 memoria Distributed-6); OPT-02 descartado.

## Contrato de composición

- C conserva autenticación local exacta del input, datum observado, dirección C, NFT único P, ADA, ausencia de reference script, credencial S fija, retiro efectivo de cero y redeemer S exacto (policy/custody/anchor/seed/agreement_hash). No vuelve a buscar el redeemer Mint.
- S es exactamente settlement_dual_financial_probe de R2. Comprueba el Mint(P) FinanceRecord(anchor), el mint efectivo exacto, Withdraw efectivo, el Execute del ancla, la composición y la igualdad completa de todos los estados financieros; cuenta entradas/salidas, excluye únicamente los componentes del recibo identificados y comprueba referencias únicas.
- P conserva Mint exacto, enlace S, ancla, cardinalidad de redeemers, autenticación de raíz y registro/recibo, titulares, pagos y firmas. Delega a los Spend efectivos de C la validación de seguidores. S autentica todos los inputs financieros a C y P autentica el predecessor a C. Todos los inputs protegidos están así obligados a ejecutar C. Un Execute adicional liga otro anchor incompatible con el único Withdraw S. Follow con otro anchor/policy falla en C. Predecessor exige FinanceIssue y el especialista I; BeginClosing/CloseFinancial y mantenimiento directo requieren mint cero y sin Withdraw; Retire exige burn y sin Withdraw; Topup exige M y mint cero. Distinct_family de P y validación de propósito de ledger impiden confundir rutas. No se presupone seguridad de un handler aislado ni de un contexto sintético que omita ejecutar algún propósito. La prueba de composición requiere todos los Spend, Mint y Withdraw; las comprobaciones de fase 1 y procedencia autenticada siguen pendientes.

## Alcance

No se modifican S/I/M, AE, GM, aritmética, ABI, límite de recursos ni identidad económica. P/C son nuevas variantes; no migración. 62 pruebas de settlement, incluidas 49 adaptadas y 13 nuevas; se explicita el cambio de alcance de las garantías locales. No se repiten rutas no modificadas antes de medir viabilidad. Runner verifica controles históricos, parámetros y costo, no firma ni envía. Objetivo de memoria <=15.750.000; si no entra, conservar bloqueo. Nueva publicación sintética de P/C, pruebas de las rutas restantes y fase 1 pendientes.
