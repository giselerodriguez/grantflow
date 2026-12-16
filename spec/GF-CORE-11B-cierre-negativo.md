# GF-CORE-11B — Cierre experimental negativo fundamentado

**Decisión aprobada el 15 de diciembre de 2026 (Argentina), 16 de diciembre UTC.** Investigación activa cerrada con resultado negativo de la composición candidata. No aceptación funcional, no despliegue, CORE-11C bloqueado, RF-ARQ-001 incumplido. El manifiesto de cierre `GF-CORE-11B-cierre-negativo.json` es la evidencia de archivo generada al verificar los originales; el manifiesto de delta anterior se conserva íntegro como registro histórico de la entrada, no como estado vigente.

## Alcance y decisión

Se detiene la investigación activa de CORE-11B. No se autorizan nuevas optimizaciones, redistribuciones de validadores, rediseños de SP-Cardano ni apertura de otra línea blockchain. No se eliminan variantes ni se alteran GF-ECON-001/002, GF-ARQ-001, el perfil 09C, AE, GM, SP-Reference o SP-PostgreSQL. El futuro alcance se revisará prospectivamente; el requisito original de tres SP no se declara cumplido. El resultado **no demuestra una imposibilidad general de Cardano**: demuestra la inviabilidad física de los candidatos medidos bajo los parámetros registrados, sin afirmar que toda representación posible sea inviable.

## Evidencia determinante

Compilación aislada con Aiken v1.1.24+bacbeb3, 0 errores y advertencias. Fuente registrada `cd29c497bc4c8925f6ab86dc4429b80d30f73add6fa5b5ab41984c380148cfbd`; blueprint `0a0a19230f166dd5476a13b125c718b0a098b7286abf44f39e4dd7ed786f1293`. Los parámetros de P son dimensionales y ficticios: `definition_bound=false`. No constituyen una instancia económica autorizada. Preprod, epoch 331, protocolo mayor 11, max_tx_size 16384 B, memoria 17500000, pasos 10000000000, max_val_size 5000, coins_per_utxo_size 4310. Ver log `acceptance/runs/GF-CORE-11B-physical-wsl-20261216T001139Z.txt` y originales en `acceptance/artifacts/GF-CORE-11B/physical/`.

| Rol | Bytes de script aplicado | Exceso bruto | Publicación |
|---|---:|---:|---|
| P | 18768 | 2384 | BLOCKED_RAW_SIZE |
| C | 8316 | 0 | PASS_SYNTHETIC |
| F | 8316 | 0 | PASS_SYNTHETIC |
| I | 18008 | 1624 | BLOCKED_RAW_SIZE |
| K | 20132 | 3748 | BLOCKED_RAW_SIZE |
| S | 31916 | 15532 | BLOCKED_RAW_SIZE |

La prueba final terminó con EXIT_CODE=2 (resultado negativo esperado, no error instrumental). Cada custodia: 8457 B sin firma, 8583 B estimación firmada superior, margen 7801 B, depósito 36747060 lovelace, comisión 532153 lovelace. Total C/F: 73494120 lovelace en depósitos y 1064306 en comisiones calculadas; no desembolsados. Cuatro scripts no caben ni sin envoltorio. No se construyeron CBOR de publicación para los bloqueados. Sin firma, envío, fase 1, registro de especialistas ni validación de instancia real. Dos lecturas REST y una llamada Mesh de parámetros; los cost models y su metadata se conservan. La fase de evaluación transaccional financiera integral queda bloqueada, no se simula como ejecutada.

| Benchmark sintético de familia | Memoria | CPU |
|---|---:|---:|
| Una línea | 28360487 | 10317588062 |
| Dos líneas | 32480403 | 11997332177 |
| Constitución | 15477859 | 5378553216 |
| Ampliación | 11376275 | 4097218741 |

No equivalen a ExUnits de scripts aplicados por propósito. La refactorización redujo datums de salida de 35752 a 8247 B, datos parciales de 48347 a 22201 B, outputs de 101 a 70 para el fixture de 16 líneas; mint compacto de 10203 a 46 B en la campaña previa. No se acredita ejecución de ninguna de estas órdenes en el ledger de la familia 11B. El caso de 16 líneas continúa excediendo el presupuesto aun en datos parciales. No se fragmenta Atomic.

## Contabilidad y preservación

649 pruebas formalmente acreditadas hasta 11A, 50 grupos SQL separados. 759 pruebas candidatas acumuladas (110 nuevas distintas respecto de 11A), no aceptación. Última campaña: 106/106 comprobaciones distintas (71 regresiones, 27 nuevas, 8 observadores), 20 ejecuciones repetidas de cleanup excluidas del contador y 4 benchmarks separados. Se preservan los errores de compilación, filtros vacíos y configuración, incluyendo los intentos físicos 000702Z y 000922Z. El segundo se reconstruyó del texto de terminal y se comprobó coincidencia exacta de SHA-256 con el hash informado. No se lo clasifica como fallo de publicación. Todos los antecedentes y fuentes previos permanecen en Git. Los dos ZIP históricos se restauran byte a byte de sus deltas originales y se verifican miembro a miembro contra los manifiestos de la época. El blueprint activo de 11A no se reemplaza. El cierre archiva el blueprint y los seis scripts aplicados, los CBOR de C/F, parámetros originales y resultados, y una copia de las fuentes exactas de compilación con inventario. No recopila wallets, .env ni credenciales.

## Capacidades no acreditadas

Génesis y publicación completas, autenticación inductiva exhaustiva (incluidas revisiones), cierre anticipado consentido, liquidación mínima y cooperativa ejecutable, recuperación y conservación en transacciones reales, concurrencia efectiva, costo integral y conformidad 09C. Los resultados de recuperación sintética no autorizan custodia. Fan-out físico mejoró pero sigue elevado; no hay cambios SQL, ni p95/p99 ni latencia de finalidad acreditados. No introducir un veto ni un nuevo modelo de confianza para justificar una mejora. CORE-11A conserva su alcance histórico sintético, sin extensión de su aceptación.

## Reproducción del archivo, sin nuevas campañas

`python3 infra/conformance/close-11b-negative.py prepare /home/gisele/grantflow-11b-physical-bSglDj68` verifica archivos, fuentes y artefactos originales y genera el manifiesto de cierre. `stage` valida y prepara exclusivamente las rutas de cierre; `verify-commit` verifica bytes y padre del commit. Los ejecutores históricos de pruebas y el verificador de entrada se conservan: sus precondiciones de HEAD e índice dejan de aplicar después del cierre. No ejecutarlos para justificar aceptación. La publicación GitHub se limita a un push normal de main tras revisión de historia saliente; no es publicación en Cardano.
