# GF-CARDANO-012B-P2 — Registro de diez necesidades

## Objetivo
Preparar estados vivos reutilizables para 012C, sin liquidaciones, faucet adicional ni cambios de contrato. Usar el mismo devnet (magic 42), blueprint, parámetros y referencia de 011A. Evidencia P1 fijada por SHA-256; continuidad con 010B, P0, 011D y publicación. Comprobar todos los fingerprints antes de proceder.

## Diseño
- EQUIPMENT-013 a EQUIPMENT-022; namespace GRANTFLOW-DEVNET; categoría EQUIPMENT; mismo destinatario de 010B; aprobación individual 10 ADA, pagado cero. Identidades y evidencias deterministas.
- A autoriza, T paga y firma; no se accede a claves de D ni a fondos financieros de compromisos. Se consumen inicialmente los UTxOs de 100 y 90 ADA de T en la primera alta y luego se encadena su cambio. Colateral de 10 ADA separado. La primera operación tiene una entrada adicional; no comparar su costo sin considerar esto.
- Cada alta consume un predecesor del registro, crea su sucesor, el nuevo nodo y la necesidad. PROJECT y reference script son entradas de referencia. Verificar cadena completa de nodos antes y después de cada alta. Dos tokens nuevos y 10 ADA de depósito por alta. Presupuesto máximo de comisión operativo: 2 ADA por alta (barrera experimental, no regla del contrato).
- Barrera persistente antes de iniciar y por envío; evidencia JSON atómica con CBOR firmado y no firmado, presupuestos, tiempos, snapshots y respuestas del indexador. Ante error detener y conciliar; no repetir automáticamente ni borrar barreras.

## Estado proyectado
26 → 46 estados; 7 → 17 nodos de registro de necesidades (incluye centinela); 6 → 16 necesidades, 10 pendientes nuevas por 100 ADA de aprobación. Capital aportado 210, desembolsado 36, reintegrado 0, disponible 174 ADA sin cambio; depósitos técnicos 130 → 230 ADA; custodia 304 → 404 ADA; reference script separado 49,383980 ADA. T queda con 90 ADA menos comisiones en saldo operativo y 10 ADA de colateral. No se altera ningún compromiso.

## Ejecución
Desde off-chain: `node experiments/saturation-needs.mjs --register-devnet`. Entregar terminal y `runs/saturation-needs-*.json` para auditoría. No reiniciar Yaci.

## Limitaciones
Se verificó sintaxis JS, reconstrucción de 12 vectores históricos (implementación independiente Python), y los siete datums de nodos actuales. No se ejecutó MeshJS en el entorno de autoría. Las consultas completas por snapshot son instrumentación de auditoría, no diseño optimizado de producción. La secuencia controla contención, no mide concurrencia. La observación del indexador no equivale a finalidad.
