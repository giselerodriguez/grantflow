# GF-AE-003 — Intercambio exacto y reproducibilidad

## Alcance y resultados

Base: exportación `grantflow-main(3).zip` con AE-001 y AE-002 superpuestos. Nuevo adaptador `exchange.mjs`, sin modificaciones del solucionador o verificador. El contrato se documenta en [allocation-exchange.md](../../allocation-exchange.md). Se actualiza `just test-allocation`; CI descubre las pruebas por archivo.

Ejecución efectiva Node 22.16.0: 29/29 pruebas nuevas, 46/46 AE-001 y 15/15 AE-002. Total 90/90. Dos archivos nuevos JavaScript pasan `node --check`. El vector de problema se calculó también independientemente mediante `hashlib.sha256` de Python. El ejemplo resuelve 130 unidades con corte válido y round-trip exacto. No se ejecutó `just` ni CI en este entorno; los tres comandos Node correspondientes se ejecutaron por separado.

Casos: permutación, cambios semánticos, límites de magnitud, total superior a 256 bits, representación decimal inválida, claves duplicadas, JSON no canónico, restricciones desconocidas, Unicode, mensajes sobredimensionados, asociación al problema, adulteración de saldos/corte, distinción factibilidad/optimalidad, soluciones alternativas, rechazo de estados no verificables e inmutabilidad.

## Auditoría

- Arquitectura: adaptador Node independiente de Cardano, GM, SP y persistencia. No se añade dependencia de terceros.
- Contratos: versión propia, esquema cerrado, cadenas decimales y verificación antes de codificar/aceptar soluciones. Errores mediante ContractError, distintos de resultados del solver.
- Seguridad: recodificación estricta, límites previos al parseo, verificación de huella de problema y certificado. La huella no autentica a quien presenta el mensaje. No se aceptan como autoridad campos ajenos a AE.
- Fan-out: cero consultas externas. Verificación matemática sin resolver nuevamente. Una huella de problema por operación de solución.
- SQL: no aplica. Concurrencia: sin locks ni estado compartido. Latencia: no medida en esta unidad; se preservan las mediciones de AE-002 como históricas. Complejidad: recorridos lineales más ordenamiento y tamaño de bytes; sin matriz densa nueva.
- Decisiones: formato canónico estricto (no JCS), orden UTF-16, límite de 16 MiB provisional y únicamente soluciones verificables. La interfaz de errores, transporte de bytes, integración navegador y asociación con instantáneas autenticadas quedan pendientes.

No se modifican validadores, blueprint, dependencias, evidencia histórica ni se ejecutan transacciones.
