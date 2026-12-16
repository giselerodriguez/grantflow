# GrantFlow — Protocolo adaptativo de financiación cooperativa

**Adaptive Cooperative Financing Protocol**

*Cooperar no significa renunciar a la autonomía.*

GrantFlow está diseñado para que organizaciones autónomas coordinen, asignen y liquiden recursos destinados a objetivos compartidos, se adapten a cambios económicos y preserven los acuerdos, restricciones y derechos de cada participante, sin delegar completamente la custodia y la aplicación de las reglas a una sola organización.

No presupone que todos los participantes desempeñen roles excluyentes ni que la máxima cobertura matemática equivalga a equidad. Puede utilizarse en proyectos de investigación, extensión, cooperación y desarrollo, sin exigir una forma jurídica cooperativa. Cardano es la primera infraestructura experimental de liquidación, no una dependencia conceptual de AE o GM.

El [modelo económico cooperativo GF-ECON-001](spec/GF-ECON-001.md) establece el alcance objetivo acordado. Las capacidades adaptativas, la contabilidad dual y las nuevas garantías son requisitos pendientes de implementación y validación; los estados y experimentos descritos a continuación corresponden a la línea base existente.

> **Estado de investigación (15/12/2026): CORE-11B cerrado con resultado experimental negativo.** La familia candidata de SP-Cardano no es publicable bajo los parámetros Preprod registrados (4 de 6 scripts exceden 16.384 B). No se declara una imposibilidad general de Cardano, ni aceptación funcional de CORE-11B ni cumplimiento de RF-ARQ-001; CORE-11C queda bloqueado. Las evidencias históricas permanecen intactas. Consultar el [dictamen de cierre](spec/GF-CORE-11B-cierre-negativo.md) y su [manifiesto](spec/GF-CORE-11B-cierre-negativo.json). Se revisará el alcance futuro por separado. Las descripciones históricas siguientes no constituyen un aval de despliegue de la familia 11B.

## Base vigente del proyecto

**[GF-ARQ-002 — Protocolo universal con infraestructuras de ejecución desacoplables](spec/GF-ARQ-002.md).** Primero se consolida GrantFlow como protocolo y producto institucional apto para producción, con AE/GM independientes, SP-Reference y SP-PostgreSQL conformes a un perfil común. PostgreSQL es la primera implementación institucional, no la definición del protocolo. Las futuras infraestructuras se califican después, sin modificar las garantías económicas para adaptarlas a una tecnología. RF-ARQ-001 permanece históricamente incumplido; CORE-11C bloqueado. CORE-12 y CORE-13 se rigen prospectivamente por GF-ARQ-002. No se inicia otra investigación blockchain ahora.

Las descripciones de arquitectura y avances históricos siguientes conservan el contexto de sus entregas; no sustituyen el alcance vigente ni acreditan preparación para producción.

## Arquitectura

| Componente | Responsabilidad | Estado actual |
|---|---|---|
| Motor de asignación (AE) | Maximizar la cobertura factible y verificarla mediante un certificado de corte. | Perfiles `max-flow/v1` y `max-flow/v2` implementados en AE. |
| Modelo de gobernanza (GM) | Interpretar acuerdos, elegibilidad y autoridades. | Especificación; implementación pendiente. |
| Protocolo de liquidación (SP) | Custodiar aportes, validar órdenes, desembolsar y devolver remanentes. | Implementación Cardano; liquidaciones históricas en Preprod y cierre evaluado localmente. |
| Aplicación | Coordinar los tres componentes mediante contratos explícitos. | Integración y frontend pendientes. |

```text
Acuerdos y hechos ──→ GM ──→ Aplicación ──→ AE
                                  ↑         │
                                  └─ propuesta verificable
                                  │
                   Consentimiento + orden autorizada
                                  ↓
                                 SP ──→ liquidación / devolución
```

Una propuesta del AE no reserva fondos ni constituye autorización de gasto. SP verifica las reglas y el estado vigente antes de ejecutar. La aplicación conserva la identidad de los compromisos y las necesidades; no agrega indiscriminadamente aportes por titular.

## Ejemplo: por qué optimizar globalmente

Un proyecto dispone de dos aportes de 70 y 60 unidades. La fuente A admite equipamiento y software; la fuente B sólo admite equipamiento. Se necesitan 100 unidades de equipamiento y 30 de software. Distribuir proporcionalmente cada gasto de manera aislada puede impedir cubrir todas las necesidades aunque el capital total alcance.

El motor propone esta asignación óptima. Es un ejemplo matemático del AE: el SP actual aún exige una categoría única por compromiso, por lo que no ejecuta directamente esta distribución con un único compromiso de A. FIX-002 corrige esa incompatibilidad.

| Fuente | Equipamiento | Software | Total |
|---|---:|---:|---:|
| A | 40 | 30 | 70 |
| B | 60 | 0 | 60 |
| Total | 100 | 30 | 130 |

La red de flujo usa capacidades enteras exactas (`bigint`), aristas de elegibilidad dispersas y Edmonds-Karp. Un verificador independiente comprueba factibilidad y optimalidad por el teorema de flujo máximo/corte mínimo. La proporcionalidad obligatoria, los objetivos secundarios y las ventanas temporales **no** pertenecen al perfil inicial; se rechazan en lugar de ignorarse.

### Ejecutar el ejemplo (sin billeteras, red ni dependencias npm)

Desde la raíz del repositorio, con Node.js 22 o superior:

```bash
node --input-type=module <<'JS'
import { solve } from './off-chain/allocation-engine/solve.mjs';
import { verifyOptimality } from './off-chain/allocation-engine/verify.mjs';

const problema = {
  profile: 'max-flow/v1',
  sources: [{ id: 'A', capacity: 70n }, { id: 'B', capacity: 60n }],
  demands: [{ id: 'equipamiento', amount: 100n }, { id: 'software', amount: 30n }],
  eligibility: [
    { sourceId: 'A', demandId: 'equipamiento' },
    { sourceId: 'A', demandId: 'software' },
    { sourceId: 'B', demandId: 'equipamiento' },
  ],
};
const resultado = solve(problema);
console.log(resultado);
console.log(verifyOptimality(problema, resultado));
JS
```

Resultado esperado: `Optimal`, `total: 130n`, certificado verificado con `cutCapacity: 130n`.

Pruebas matemáticas:

```bash
just test-allocation
# Alternativa sin just:
node --test --test-reporter=spec off-chain/experiments/tests/allocation-engine.test.mjs
```

## Liquidación y cierre financiero

Por cada compromiso, SP conserva la identidad `C = D + R + S`: capital comprometido = desembolsado + reembolsado + saldo disponible. Los depósitos técnicos, el colateral y las comisiones se contabilizan por separado. Las liquidaciones requieren órdenes identificables y consentimiento de las autoridades pertinentes, con controles de replay y autenticidad.

El ciclo de un proyecto es `Open → Closing → Closed`. El cierre bloquea nuevos desembolsos, permite devolver el principal remanente al titular, retirar compromisos agotados y finalizar cuando el contador autenticado llega a cero. El cierre de principal no implica liberar todos los depósitos técnicos del proyecto.

## Evidencia experimental de Cardano

Red de prueba: **Preprod**, `networkMagic = 1`. Los siguientes identificadores corresponden a la versión histórica previa a las nuevas transiciones de cierre, no a un despliegue de la versión actual:

- Dirección del contrato: `addr_test1wzvw5edlh94j9jkhdxt4we7tufpxmy76ys6hwv3v80krf0q2l3ez5`
- Policy ID: `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`

| Experimento histórico | Hash de transacción | Evidencia archivada |
|---|---|---|
| Liquidación individual | `ccf604717b2f9f4d2cf390a2908e409623a8980424059b4ca8110a551ca8a0dd` | [P6-B](spec/experiments/cardano/runs/preprod-settlement-submit-2026-12-11T15-56-19-042Z.json) |
| Cofinanciación | `ddf3298c02c5157e2d124697ecc6a1bf1acb9f318a0b767c4e12b80a76cbc09c` | [P7](spec/experiments/cardano/runs/preprod-cofunding-submit-2026-12-11T16-22-13-721Z.json) |
| Liquidación múltiple | `6770c31c8ac85eb603d7389d4c7b621606322c7af961f1bb20a3180680809eb9` | [P8](spec/experiments/cardano/runs/preprod-multi-settlement-submit-2026-12-11T16-58-00-665Z.json) |

Los archivos registran observación y conciliación; no acreditan finalidad irreversible. La versión con cierre fue compilada y sus cuatro transiciones construidas y evaluadas localmente con MeshJS y UTxOs sintéticos, sin firma ni envío. Véase [CLOSE-007](spec/experiments/cardano/GF-CLOSE-007.md). Quedan pendientes su campaña de red y la validación efectiva de concurrencia en el ledger.

**Prototipo experimental: no utilizar capital real ni desplegar en mainnet.** No enviar fondos a la dirección histórica para probar la versión nueva. Un cambio del script cambia su identidad; no existe migración automática de estados históricos.

## Compilación y pruebas

Proyecto generado inicialmente con [cardano-init](https://github.com/input-output-hk/cardano-init). Herramientas de referencia: Aiken 1.1.24, stdlib 4.0.0, MeshJS 2.0.1, Node.js 24.16.0 en CI (mínimo 22), `just` y Yaci DevKit para la red local.

```bash
just build         # Compila Aiken y el consumidor off-chain; genera el blueprint compartido
just test-on-chain # Pruebas de validadores
just test-allocation # Pruebas puras del AE
just test-off-chain # AE y pruebas estándar off-chain
just test          # Secuencia agregada, incluye integración de devnet
```

`just build` regenera `blueprint/plutus.json`. Para conservar una versión experimental histórica, archivarla fuera de los artefactos generados antes de compilar. `just test` todavía no incorpora todos los experimentos propios ni un ciclo integral GrantFlow en Devnet; el circuito de integración del scaffold puede omitir pruebas si Yaci no está instalado. No equivale a certificar la entrega completa. Los experimentos de Preprod no deben incorporarse como envíos automáticos.

La CI ejecuta pruebas Aiken y regresiones JavaScript por archivo, sin transmitir a Preprod. Las credenciales locales se mantienen fuera del repositorio; `.env` es el contrato de configuración entre componentes. La plantilla `.env.example` completa y la configuración del frontend quedan pendientes. La red local publica sus datos de conexión en `.env`; consultar [devnet/README.md](devnet/README.md) antes de iniciarla. No reiniciar una red que contenga estados que se quieran conservar.

ContractsLibrary está presente en la integración Settings del scaffold. Su incorporación funcional al flujo financiero principal de GrantFlow aún está pendiente. No confundir las pruebas de GiftCard con las pruebas del protocolo.

## Organización y documentación

```text
off-chain/allocation-engine/  Motor matemático puro y verificador
off-chain/experiments/        Construcción, observación, pruebas y auditorías Cardano
on-chain/                     Validadores Aiken y pruebas adversariales
blueprint/                    Interfaz CIP-57 generada, no desplegada automáticamente
devnet/                       Infraestructura local Yaci DevKit
spec/                         Especificaciones, informes y evidencias
```

- [Motor de asignación](spec/allocation-engine.md) y [primera implementación](spec/experiments/allocation/GF-AE-001.md). [Intercambio](spec/allocation-exchange.md) y [auditoría del perfil inicial](spec/experiments/allocation/GF-AE-004.md).
- [Modelo de gobernanza](spec/governance-model.md).
- [Protocolo de liquidación](spec/settlement-protocol.md).
- [Contratos de integración](spec/integration-contracts.md).
- [Arquitectura Cardano](spec/cardano-architecture.md).
- [Índice de documentación](spec/README.md).

## Próximos pasos vigentes

CORE-12A: consolidación económica y conformidad Reference/PostgreSQL; CORE-12B: integración institucional, seguridad y rendimiento; CORE-12C: aplicación integrada. CORE-13: evaluación experimental comparativa y evidencia de preparación para producción según el alcance de GF-ARQ-002. La investigación de otras infraestructuras queda para una etapa posterior.

### Roadmap histórico (conservado, no vigente)

Seguir el roadmap de [GF-ECON-001](spec/GF-ECON-001.md): correcciones verticales de elegibilidad y límites, adaptación, recuperación, cierre, ejecutabilidad y concurrencia; auditoría de regresión; GM e integración. Investigar ContractsLibrary desde el comienzo y completar Devnet, Preprod, frontend y entrega. El AE inicial ya cuenta con benchmark y auditoría; los nuevos perfiles y la integración no están implementados.

### Avance de la adecuación cooperativa

[GF-FIX-002A](spec/experiments/allocation/GF-FIX-002A.md) incorpora al AE el perfil `max-flow/v2` con límites residuales compartidos por acuerdo, categoría y necesidad, y desagregación por compromiso. No cambia el validador histórico ni acredita que esos límites ya sean ejecutables en Cardano. El intercambio v1 conserva su alcance y rechaza v2; la proyección autenticada y su integración financiera siguen pendientes.

[GF-FIX-002B](spec/experiments/cardano/GF-FIX-002B.md) incorpora el registro autenticado de identidades de acuerdo en el código Aiken, pendiente de compilación y pruebas locales. El perfil intermedio todavía no vincula compromisos ni controla consumos acumulados; no desplegar ni registrar acuerdos con fondos en esta versión.

[GF-FIX-002C](spec/experiments/cardano/GF-FIX-002C.md) incorpora categorías explícitas y canónicas al registro autenticado de acuerdos y predicados preparatorios para compromisos vinculados. Pendiente de compilación Aiken; la emisión y liquidación de compromisos cooperativos siguen deshabilitadas hasta completar sus transiciones y límites. No desplegar esta versión intermedia.

[GF-FIX-002D1](spec/experiments/cardano/GF-FIX-002D1.md) incorpora contadores nominales acumulados por acuerdo, categoría y necesidad, y predicados de sucesor exacto. Pendiente de compilación Aiken, integración de transiciones financieras y medición de costos; la custodia cooperativa sigue deshabilitada. No desplegar.

[GF-FIX-002D2](spec/experiments/cardano/GF-FIX-002D2.md) incorpora una ruta de liquidación cooperativa nominal que consume el acuerdo autenticado y deriva sus cargos de las líneas financieras. En ese incremento la emisión vinculada estaba deshabilitada; alta y retiro nominal se incorporaron en D3. No desplegar.

[GF-FIX-002D3](spec/experiments/cardano/GF-FIX-002D3.md) añade el alta autenticada y el retiro terminal combinado de compromisos vinculados al acuerdo, en el perfil nominal experimental. Se preserva el consumo del acuerdo y se comparte el contador de compromisos vivos con el perfil histórico. La salida sigue condicionada a Closing; no existe aún recuperación por vencimiento independiente. Compilación, pruebas Aiken, constructores y evidencia integral pendientes. **No desplegar ni depositar fondos en esta versión.**

[GF-FIX-002E1](spec/experiments/allocation/GF-FIX-002E1.md) incorpora el intercambio canónico `allocation-exchange/v2` y una proyección nominal desde estados normalizados del perfil cooperativo. Verifica las propuestas y las vincula a referencias observadas, sin incluir depósitos como principal. Se preservan los vectores v1. Las pruebas verticales de esta entrega son sintéticas: no autentican un snapshot de Cardano ni construyen o evalúan una transacción. La integración real y los costos del nuevo SP siguen pendientes. No desplegar.

[GF-FIX-002E2](spec/experiments/cardano/GF-FIX-002E2.md) incorpora un adaptador experimental de datums/NFT y un constructor nominal de liquidación cooperativa sin firma ni envío. 33 pruebas de composición con dobles aprobadas; evaluación Mesh sintética posterior documentada en FIX-002F4A. No prueba actualidad ni procedencia del snapshot y no habilita despliegue.

[GF-FIX-002F4A](spec/experiments/cardano/GF-FIX-002F4A.md) conserva la evidencia local de FIX-002E2 (Mesh real y evaluación sintética aprobadas tras corregir CBOR) y el diagnóstico de tamaño: 27.274 B frente a 16.384 B en Preprod epoch 331. Añade una sonda modular separada del validador histórico: núcleo mint/spend y especialista withdraw de cero lovelace fijado por hash. Las 49 pruebas Aiken y la medición de tamaño fueron aprobadas localmente: Core 14.495 B y especialista 11.094 B. [GF-FIX-002F4B](spec/experiments/cardano/GF-FIX-002F4B.md) prepara la medición de publicación y registro Conway, separando depósitos de infraestructura y comisiones del principal. Publicación, registro efectivo y composición real siguen pendientes. **No desplegar.**

[GF-FIX-002F4C](spec/experiments/cardano/GF-FIX-002F4C.md) conserva los resultados locales de publicación y registro sintéticos (Core: 14.759 B firmados estimados; especialista: 11.358 B; registro: 11.498 B) y prepara una comparación de la liquidación de 130 ADA original/modular bajo idénticos parámetros. Añade auditoría de retiro cero y referencias de código; pruebas con dobles y evaluación sintética Mesh aprobadas según evidencia local archivada en [GF-FIX-002F5](spec/experiments/cardano/GF-FIX-002F5.md). **No desplegar.**

**Estado vigente FIX-002F5:** investigación modular nominal acreditada mediante evidencia local sintética; cierre documental y controles reforzados en [F5](spec/experiments/cardano/GF-FIX-002F5.md). La operadora reportó aprobadas las 47 pruebas y ambos laboratorios con los 14 parámetros coincidentes (epoch 331), reproduciendo hashes, tamaños, ExUnits y comisiones de F4C. Tras cambios relevantes de Aiken, `just check-modular-publication` es condición de aceptación experimental; no autoriza despliegue. Los párrafos anteriores describen los incrementos históricos, no el estado vigente de todas sus tareas.

[GF-FIX-003A](spec/experiments/allocation/GF-FIX-003A.md) formaliza el perfil dual exacto con cuanto fijo, reconocimiento histórico y proyección entera a AE v2. Distingue óptimo representable, autorización y cobertura íntegra; 15 pruebas de referencia, con 6075 instancias enumeradas independientemente. No cambia ABI ni implementa transiciones adaptativas.

[GF-FIX-003B](spec/experiments/allocation/GF-FIX-003B.md) incorpora primitivas puras de conversión exacta, proyección, acumulación y cobertura íntegra en JavaScript y Aiken. Cotas explícitas del perfil experimental: Q, p, q y transferencia individual hasta 64 bits; tasa derivada hasta 128 bits; producto de línea hasta 192 bits; acumuladores presupuestarios hasta 256 bits. 97 pruebas JS nuevas aprobadas; 91 vectores equivalentes Aiken pendientes de ejecución local. No cambia ningún validador ni ABI, no habilita liquidaciones duales.

[GF-FIX-003C](spec/experiments/allocation/GF-FIX-003C.md) implementa el modelo puro de identidad permanente, valoración versionada, reconocimiento histórico y crédito dual con residual económico y autorizado independientes. 69 pruebas JS nuevas aprobadas y 65 Aiken preparadas. No conecta el modelo a handlers ni cambia el ABI nominal. Autenticación, vigencia efectiva y transiciones de ledger pendientes.

**Estado vigente FIX-003C:** la operadora reportó aprobadas las pruebas JS/Aiken y el gate de publicación de B y C; no se recibió la salida cruda en este turno. Los módulos son preparatorios.

[GF-FIX-003D](spec/experiments/allocation/GF-FIX-003D.md) añade máximos adaptativos con versión, ámbitos e historia preservados, débitos derivados en cuantos y evaluadores separados de obligaciones y autorizaciones (fijo, porcentaje y porcentaje con tope). 77 pruebas JS nuevas aprobadas, 61 Aiken preparadas. No autentica bases, autoridades ni vigencias y no conecta handlers. No desplegar.

**Estado vigente FIX-003D:** la operadora informó aprobadas todas las comprobaciones locales de D (JS, Aiken y gate de publicación); se conserva como reporte local, no como nueva ejecución independiente.

[GF-FIX-003E](spec/experiments/allocation/GF-FIX-003E.md) incorpora predicados de vigencias independientes, intersección y contención de intervalos semiabiertos POSIX ms, adaptador Aiken de extremos de Plutus V3 y condición temporal separada de recuperación. 79 pruebas JS aprobadas y 75 Aiken preparadas. Las ventanas deben obtenerse de estados, reglas y autoridades auténticos, no de datos libres de un redeemer. Pendientes integración, admisión de plazos realizables en ledger, consentimiento de prórrogas y recuperación efectiva. Sin cambio de ABI. **No desplegar.**

[GF-FIX-003F1](spec/experiments/allocation/GF-FIX-003F1.md) conecta las primitivas duales puras con AE mediante proyección de límites compartidos en lovelace, exclusión temporal, selección íntegra comprobada y propuesta de líneas exactas vinculada a snapshot. 68 pruebas JS nuevas y 439 regresiones aprobadas en entorno de autoría. No modifica AE ni el ABI nominal, no autentica ni habilita desembolsos. Pendientes sucesores integrales, autenticación, handlers y medición vertical. **No desplegar.**


**Estado vigente FIX-003F1:** la operadora informó resultado verde; no se recibió la salida cruda ni el commit posterior.

[GF-FIX-003F2A](spec/experiments/allocation/GF-FIX-003F2A.md) compone la propuesta dual con débitos nominales, consumos por acuerdo, créditos globales de necesidades, pagos agregados y borrador de recibo histórico. Revalida los efectos sin resolver AE, no confía en la etiqueta de optimalidad. Cota provisional de 16 líneas indivisas, sin fraccionamiento automático. 83 pruebas JS nuevas y 507 regresiones aprobadas en autoría. Se corrigen campos no enumerables en las primitivas de normalización. F2B debe implementar y contrastar la composición pura Aiken; autenticación, datums, autoridades, conservación del valor completo, min ADA y ledger pendientes. **No desplegar.**

[GF-FIX-003F2B](spec/experiments/allocation/GF-FIX-003F2B.md) incorpora composición financiera pura en Aiken sobre los estados tocados por el lote: conserva capital nominal, consumos y reconocimientos en cuantos, verifica versiones, vigencias, cobertura íntegra y deriva pagos y financiadores. 46 vectores de referencia JS (10 positivos y 36 negativos) más una prueba de generación determinista y 590 regresiones aprobadas en autoría. 61 pruebas Aiken preparadas (pendientes de ejecución local). No cambia validadores, ABI ni AE. F3 debe autenticar todos los estados, resolver consumo persistente de autorización y replay, validar valores y recibos; F4 debe medir ejecución integral. **No desplegar.**

[GF-FIX-003F3A](spec/experiments/allocation/GF-FIX-003F3A.md) deriva el residual autorizado de cada necesidad a partir de un máximo acumulado en cuantos y su reconocimiento histórico; no lo acepta como dato libre. Vincula versión/evidencia/ventana comunes y conserva autorización exacta en sucesores puros JS/Aiken. Se propone integrar el máximo en el mismo datum de necesidad, sin nuevo estado global de escritura. 40 pruebas JS nuevas y 637 regresiones aprobadas en autoría; 20 casos Aiken pendientes de ejecución. No acredita procedencia, revisión autorizada, unicidad de NFT, orden puntual ni replay integral. Sin cambio de ABI ni validadores activos. **No desplegar.**

[GF-FIX-003F3B](spec/experiments/allocation/GF-FIX-003F3B.md) prepara la correspondencia de custodia dual Aiken: datums discriminados, dominios NFT separados, semilla de compromiso, valor y dirección exactos, inline datum, sucesores derivados e intervalo efectivo. La sonda cerrada no acepta mint/burn de su política ni estados propios ajenos al lote; no constituye un handler ni acredita emisión inicial, firmas, pagos o recibo. 35 pruebas Aiken preparadas; 677 regresiones JS aprobadas en autoría. F3C debe integrar autenticación de contexto y orden, registro, pagos, firmas y delegación. Sin cambio de ABI ni validadores activos. **No desplegar.**

[GF-FIX-003F3C1](spec/experiments/allocation/GF-FIX-003F3C1.md) prepara una sonda de raíz Open por referencia, vinculación de tasa y ventanas, firmas puntuales y pagos etiquetados por orden, reutilizando los efectos de custodia. 48 casos Aiken preparados y 677 regresiones JS ejecutadas. No incluye emisión inicial, registro/recibo, delegación ni min ADA; no constituye handler activo. **No desplegar.**

[GF-FIX-003F3C2](spec/experiments/allocation/GF-FIX-003F3C2.md) integra registro ordenado dual, recibo histórico, excepción de custodia comprobada y sondas Core/Specialist con retiro cero. El nuevo `just check-dual-publication` mide publicación y registro sintéticos del perfil dual; no sustituye el gate nominal. 45 casos Aiken nuevos (93 en módulo de orden IO), 793 regresiones JS ejecutadas en autoría. Compilación Aiken, tamaño, ExUnits, autenticación de alta/revisión y aceptación real de ledger pendientes. Las sondas sólo admiten liquidación, no alta ni retiro. **No desplegar.**

[GF-FIX-003F3C3A](spec/experiments/allocation/GF-FIX-003F3C3A.md) inicia la investigación de redistribución del especialista dual. F3C2 obtuvo 128/128 Aiken y pasó el gate nominal, pero su especialista de 21501 bytes de transporte bloqueó publicación (evidencia local archivada). El candidato conserva F3C2, desplaza registro y recibo a Mint con emisión exacta real y ancla común; Withdraw conserva composición económica, custodia y pagos, sin aceptar excepciones libres. Gate separado `just check-dual-split-publication`; 28 pruebas Aiken preparadas y 126 JS ejecutadas. Compilación, equivalencia, tamaños y presupuestos del candidato pendientes. No desplegar ni declarar F3C3 cerrado.

[GF-FIX-003F3C3B](spec/experiments/allocation/GF-FIX-003F3C3B.md) registra C3A local (124/124 órdenes, 35/35 custodia; especialista 19896 bytes aún no publicable) y ensaya una segunda separación: raíz, acuerdo inmutable, autoridad y hash de orden hacia Mint; Withdraw deriva efectos, verifica custodia, rango de ledger y pagos usando el recibo autenticado por Mint obligatorio. Se conservan las dos referencias previas. Perfil `--dual-context`, gate `just check-dual-context-publication`. 34 casos Aiken preparados, 128 pruebas JS aprobadas; compilación, tamaños y ExUnits pendientes. No desplegar.

[GF-FIX-003F3C3C](spec/experiments/allocation/GF-FIX-003F3C3C.md) conserva el resultado C3B (34/34 Aiken, especialista 18100 B, exceso 1716 B) y ensaya pagos, firmantes y seguidores en Mint obligatorio; Withdraw conserva economía y custodia exacta, localiza excepciones por activos reales sin autenticar aisladamente el registro. 43 casos Aiken preparados, 130 JS aprobados. Perfil `--dual-payment`, gate `just check-dual-payment-publication`. Tamaños y costo de ledger pendientes. No desplegar.

[GF-FIX-003F3C3D](spec/experiments/allocation/GF-FIX-003F3C3D.md) conserva C3C (43/43 Aiken; especialista 16509 B, exceso 125 B) y ensaya efectos de estados estrechos y correspondencia por igualdad completa en Withdraw. Mint y Spend conservan su contrato. 179 JS aprobados; 89 casos Aiken preparados. Perfil `--dual-lean`, gate `just check-dual-lean-publication`. Publicación sintética dual y nominal PASS; margen de registro 23 B. ExUnits acumulados pendientes. No desplegar.

[GF-FIX-003F3C4A](spec/experiments/allocation/GF-FIX-003F3C4A.md) prepara evaluación vertical sintética del perfil `dual-lean`: una orden individual, acuerdo compartido y cofinanciación íntegra. Deriva efectos JS, materializa datums/redeemers, audita vigencia CBOR y presupuestos de todos los propósitos. 15 pruebas fixture y 42 de auditoría ejecutadas en autoría. Evaluación vertical Mesh: 3/3 PASS. Saturación y fase 1 pendientes. No desplegar.
