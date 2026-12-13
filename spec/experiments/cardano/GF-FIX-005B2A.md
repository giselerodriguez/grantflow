# GF-FIX-005B2A — Genesis y primera sonda física

**Estado:** candidato parcial sin compilar ni desplegar. No usar para custodia. B2 se divide en A (predicado, composición y tamaño aplicado) y B (construcción/evaluación de genesis y publicación si corresponde). No se cambia C2R ni su blueprint archivado.

## Contrato

L01: consumo único de seed de clave enterprise, firma explícita de su dueño y todo pagador ADA puro, opener, titulares de los cuatro depósitos y autoridad de órdenes inicial (restricción conservadora adicional). Manifest B1 autentica seed, agreement_hash y facultades mediante parámetro del nuevo Core. Raíz OwnedRoot existente, Open, versión 1, rate_version 1, contador 0, ratio representable y vigencias válidas; intervalo real finito dentro del horizonte del proyecto. Las ventanas de cotización/autoridad/reglas deben ser válidas, no necesariamente vigentes en genesis. No se altera su semántica de liquidación. Evidencias de 32 bytes, moneda de 3 bytes conforme a perfil histórico. El hash documental no prueba verdad externa.

Mint exacto global de PROJECT, DUAL_AGREEMENTS, DUAL_NEEDS y DUAL_ORDERS, cada uno +1. Los dos nuevos centinelas usan LifecycleNode con kind explícito, empty_registry, policy, depósito y dueño. El centinela de órdenes conserva DualOrderNode. Cuatro outputs protegidos exactos, inline, sin reference_script, dirección enterprise del Core. Sin otros inputs de script, ni mint ajeno, cert, withdraw, votos, propuestas o treasury. Referencia opcional de código de la política, nunca estado propio. Fase 1 comprueba balance, firmas, min-ADA y disponibilidad del seed. Un fixture no prueba irrepetibilidad del ledger; el predicado requiere consumir el mismo seed en toda apertura.

## Integración

La sonda `project_dual_lifecycle_probe` mantiene constructor Mint 0 compatible con RecordDualOrder y agrega Genesis como constructor 1. Spend reutiliza C2R sin cambiar su ABI. Los especialistas son los históricos; ninguna credencial nueva. El nuevo policy ID NO es el antiguo. No se habilita alta de acuerdos, necesidades o compromisos, ni retiro de los nuevos nodos, ni cierre. No afirmar que esta sonda es un protocolo de ciclo de vida completo. No promover aunque compile o quepa. No migrar activos.

## Medición

Ejecutar sólo la nueva suite Aiken (30 checks previstos), build y size. El script verifica hashes aplicados históricos y los nuevos, distingue bytes ledger de transporte y compara contra el límite histórico de 16384. Un tamaño bruto >= límite bloquea publicación por esa vía, no es una falla funcional; un tamaño inferior no acredita publicación. Medir publicación y genesis CBOR en B2B o documentar bloqueo y redistribuir antes de altas. No repetir campañas históricas. No hacer envío ni firma.

## Objeciones de auditoría 005A

H01 autorización común vs versiones individuales: bloqueo explícito de L08 hasta definir contexto colectivo separado del estado individual y revalidar composición; no modificar AE. H02 manifest fijo: no rotación, recuperación de claves ni revisiones generales de reglas/facultades/ventanas; pérdida de clave puede paralizar la actividad, no debe vetar recuperación terminal futura. H03 exploración de 22 acciones no cubre las 19 transiciones; ampliaciones/revisiones fuera del alfabeto explorado, pruebas dirigidas aparte. La campaña adicional informada por la auditora no es evidencia ejecutada por este incremento. No se altera el documento histórico.

Costo inicial: cuatro UTxOs protegidos, tres centinelas y raíz, depósitos explícitos. Fan-out local, sin SQL; comparación de cuatro outputs y recorridos lineales de inputs/outputs; sin lock global, seed de un solo uso por proyecto. Sin medición de p95/p99, ExUnits, min-ADA ni publicación. La decisión de mantener genesis en Core se somete inmediatamente a tamaño aplicado. Si no cabe, evaluar redistribución sin relajar invariantes.
