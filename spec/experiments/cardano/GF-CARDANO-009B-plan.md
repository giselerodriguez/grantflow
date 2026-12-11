# GF-CARDANO-009B — Primera liquidación conjunta (fase funcional)

Ejecutar únicamente en el devnet existente magic 42, desde off-chain: `node experiments/cofunding-settlement.mjs --settle-devnet`. Requiere 009A exitoso y su JSON exacto, además de las evidencias anteriores ya presentes. No crea billeteras, no solicita faucet, no recompila ni modifica validadores.

Orden inédita ORDER-005; B 2 ADA, A 1 ADA, necesidad EQUIPMENT-008. B es ancla por orden canónico de compromiso. A es pagador de fee y del depósito técnico de recibo. Dos testigos de clave se combinan sobre el mismo cuerpo. El script compara los 11 estados iniciales con sus evidencias, limita presupuestos y tamaño, y deja un marcador persistente de intento antes de enviar. Ante error, no repetir sin reconciliar el estado. Registra progreso y evidencia. Resultado esperado: 12 estados, 30 aportados, 18 desembolsados, 12 disponibles, 60 depósitos, 72 custodia; necesidad pagada 6 de 6. No se presupone que el tamaño inline sea suficiente.

Esta fase ejecuta únicamente el caso funcional positivo. Las pruebas de autorización con múltiples financiadores permanecen pendientes; no se declara 009 completo. Validación local del archivo: node --check; no se dispone de MeshJS/Yaci para ejecutar aquí. La firma y el envío se realizan únicamente en el entorno de prueba del usuario.
