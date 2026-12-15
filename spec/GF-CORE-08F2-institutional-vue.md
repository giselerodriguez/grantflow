# GF-CORE-08F2 — Vue institucional persistente

Base: cierre 08F1. El perfil temporal conserva sus rutas y compilación por defecto. El perfil institucional se compila con `pnpm exec vite build --mode institutional` y se sirve mediante `GF_INSTITUTIONAL_UI=1` en la composición de 08F1. El operador asigna el workspace y las concesiones; no se deducen permisos de la identidad OIDC. No hay transferencias financieras reales.

## Contratos

- Reutilización de pantallas económicas guiadas, sesión opaca, selección explícita de workspace UUID. No se almacenan tokens en el navegador. `X-GF-Principal` verifica coincidencia de sesión, no otorga autoridad. Las consultas autorizadas siguen pasando por el gateway y RLS.
- Catálogo por cursor de hasta 50; historial por cursor de 10 anclado a cabeza y revisión. La selección no reconstruye todos los escenarios. Exportación explícita conserva replay y verificación de archivo. El perfil temporal mantiene límites y comportamiento anteriores.
- Borrador, ejemplo, planificación, revisión, cierre y comparación son cálculos hipotéticos, no escrituras. Comparación captura ambas versiones en la misma transacción de lectura autorizada. Replay y cálculos fuera de la conexión, con el executor E3.
- Una escritura reserva previamente en IndexedDB su clave, cuerpo canónico, identidad, ámbito y digest. Una respuesta perdida no implica rollback. Consultar acuse, validar identidad y digest; sólo un reintento explícito del mismo cuerpo y clave tras ausencia del acuse. Sin reintento automático. Una reserva por principal/workspace, hasta cuatro en el origen, sin expulsión. El almacenamiento local contiene temporalmente datos económicos; no es un almacén cifrado ni una copia de seguridad. No usar dispositivos compartidos sin control.

## Auditoría

Fan-out: catálogo, cabeza y proyección no tienen N+1; selección cabeza+inspección = 10 viajes SQL, listado+selección = 15; nuevo cálculo simple 4, cálculo de una versión 6, comparación 8, contando control transaccional. No nuevos índices ni migraciones. Consultas de captura mantienen límites anteriores. La comparación puede retener dos archivos en memoria y se somete al límite del executor; no se promete éxito de todas las combinaciones en la frontera. No hay locks nuevos ni transacciones de escritura para consultas. La confirmación de borrador vuelve a validar la previsualización antes de crear; no existe autorización económica efectiva. Mantener una sola ranura pesada y sin cola. No se acreditan p95/p99 HTTP ni presupuesto de RSS hasta F3. Sin cambios AE, GM, SP, lockfiles o dependencias.

## Validación

Seis pruebas del cliente con journal simulado, cuatro de consultas y worker con clientes SQL simulados; compilación de ambos perfiles y cinco pruebas HTTP sobre Keycloak y PostgreSQL reales (tres regresiones de F1 y dos nuevas) requeridas localmente. La integración real usa el adaptador del frontend con journal simulado, no ejecuta Vue ni IndexedDB en navegador. F3 debe acreditar el navegador real, persistencia de IndexedDB entre recargas/pestañas, límites bajo carga, recuperación y seguridad de despliegue. El entorno independiente bloqueó la navegación Chromium local; no se acredita esa prueba ni compilación Vue independiente. No se amplía el alcance financiero.
