# Especificaciones de GrantFlow

Esta carpeta contiene la intención técnica del protocolo, sus invariantes, las decisiones de arquitectura y la evidencia experimental. Los documentos no se ejecutan ni se compilan. Si la implementación contradice una especificación vigente, debe investigarse la discrepancia antes de dar por válido el cambio.

## Base arquitectónica vigente

- [GF-ARQ-002: protocolo universal con infraestructuras de ejecución desacoplables](GF-ARQ-002.md): alcance prospectivo, primera etapa de producción institucional y calificación posterior de nuevas infraestructuras.
- [GF-ARQ-001: independencia tecnológica y conformidad multientorno](GF-ARQ-001.md): requisito histórico de tres SP, incumplido; se conserva su criterio original.
- [GF-CORE-11B: cierre experimental negativo](GF-CORE-11B-cierre-negativo.md): dictamen y límites del candidato Cardano; CORE-11C bloqueado.

## Núcleos y contratos

- [GF-ECON-002: frontera económica agnóstica y modalidades](GF-ECON-002.md): suplemento objetivo de ECON-001 para el desarrollo independiente de infraestructura; no modifica perfiles históricos. [Caso de aceptación GF-CORE-01](acceptance/GF-CORE-01-acceptance.md).

- [GF-ECON-001: modelo económico cooperativo y contratos transversales](GF-ECON-001.md): alcance objetivo acordado y roadmap de correcciones. Los contratos siguientes conservan la línea base hasta su actualización vertical; no acreditan las nuevas capacidades.

- [Motor de asignación (AE)](allocation-engine.md): restricciones, objetivos, flujo máximo y verificación independiente.
- [Modelo de gobernanza (GM)](governance-model.md): acuerdos, autoridades y elegibilidad.
- [Protocolo de liquidación (SP)](settlement-protocol.md): conservación del capital, autorización, replay y cierre.
- [Contratos de integración](integration-contracts.md): coordinación de los núcleos sin dependencia entre implementaciones.
- [Identidad de necesidades](need-identity.md): identificación y unicidad de obligaciones.
- [Arquitectura Cardano](cardano-architecture.md): realización experimental del SP.

## Evidencia y evolución

- [Primera implementación del AE](experiments/allocation/GF-AE-001.md).
- [Experimentos Cardano](experiments/cardano/): planes, mediciones, resultados y archivos de evidencia.
- [Auditorías](audits/): revisiones y hallazgos.
- [GiftCard](giftcard.md): ejemplo histórico del scaffold, no forma parte del núcleo financiero GrantFlow.

Las especificaciones distinguen requisitos, capacidades implementadas, pruebas ejecutadas y trabajo pendiente. Las evidencias históricas no deben reemplazarse ni reinterpretarse como certificación de una versión posterior.
