# GF-CORE-12C1 — Cierre técnico de entrada institucional

Fecha: 17/12/2026.
Estado: APPLICATION_ENTRY_SCOPE_ACCREDITED.
Cierre técnico del alcance de entrada institucional.
Sin aceptación productiva.

## Capacidades acreditadas

- Autenticación OIDC y sesiones institucionales.
- Constitución y catálogo de proyectos.
- Configuración económica inicial.
- Acreditación de capital y compromisos.
- Ampliación de compromisos y reconciliación.
- Recuperación de borradores y reutilización de Vue.
- Directorio de facultades propias.
- Administración institucional mediante operador separado.
- Participantes económicos con multiplicidad de roles.
- Entrada explícita por perfil tecnológico.

## Integridad

Base: 6ff260f9c32243616c22e37567dec99b1bfc4e74.
2493 rutas congeladas preservadas.
Migraciones 001–024 intactas.
Migración aditiva 025.
13 evidencias WSL verificadas por SHA256.

## Acreditación final

47/47 pruebas Node de la campaña inicial.
9/9 pruebas dirigidas posteriores a la corrección.
TypeScript y tres builds Vue aprobados.
PostgreSQL 17.12 y HTTP/OIDC reales.

Directorio administrativo:
- Paginación 50+2.
- Aislamiento por ámbito.
- Altas y revocaciones.
- Ausencia de resurrección de facultades.
- Overflow cerrado.
- ACL y RLS preservados.
- Operador separado del servidor financiero.

El error inicial del operador correspondió al plegado
del alias SQL noDirectAcl.
Se corrigió preservando los controles de autorización.
Las dos ejecuciones fallidas permanecen como evidencia.

## Arquitectura y rendimiento

AE, GM y contratos económicos preservados.
Sin nuevas tablas, índices, pools ni workers.
Catálogo: siete llamadas SQL externas nominales.
Sin N+1 ni consultas por participante.
Paginación y lecturas internas acotadas.
Sin nuevos locks financieros.
Sin reintentos automáticos de mutaciones inciertas.

No se acredita un SLO de latencia p95/p99 ni una
campaña completa de concurrencia para esta extensión.

## Límites pendientes

La comprobación visual específica de participantes,
facultades y selector de perfiles queda pendiente.

El simulador nominal continúa aislado.
No se declara equivalencia nominal/dual.
La simulación dual y el catálogo unificado permanecen
pendientes de integración funcional en CORE-12C.2.

Aprovisionamiento reproducible del operador y despliegue:
CORE-12C.3.

## Continuidad

CORE-12C.2: planificación, simulación, comparación,
consentimientos, ejecución financiera, recuperación y cierre.

Reutilizar AE, GM, SP y la aplicación existente.
No repetir campañas ya acreditadas.
No modificar garantías económicas para facilitar la UI.
