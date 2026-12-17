# GF-CORE-12C1 — Acreditación de entrada institucional

Fecha: 17/12/2026.
Estado: APPLICATION_ENTRY_SHARED_UI_ACCREDITED.
CORE-12C.1 permanece abierto.
Sin aceptación productiva.

## Integridad

Base: 55acbf1cb701d1e6eeaa283c1c1223d98f22c136.
2406 rutas congeladas preservadas.
16 evidencias WSL exitosas preservadas.
14 hashes previamente comunicados o acreditados.
2 hashes intermedios calculados durante la consolidación.
Migraciones 001–023 intactas.
Migración aditiva 024: catálogo institucional.

## Acreditación

Campaña inicial:
8/8 pruebas del cliente financiero.
5/5 pruebas de catálogo.
TypeScript y tres builds Vue aprobados.
PostgreSQL real, HTTP y OIDC aprobados.
Catálogo 50+2, aislamiento, revocación,
constitución y recuperación sin reenvío.

Corrección de sesión:
TypeScript y build financiero aprobados.

Regresión posterior:
3/3 pruebas del asistente.
5/5 pruebas de catálogo y sesión.
12/12 pruebas HTTP/OIDC.
TypeScript y tres builds Vue aprobados.

Build financiero:
JavaScript 240.67 kB, gzip 79.98 kB.
CSS 19.05 kB, gzip 5.09 kB.

## Comprobación manual

La responsable del proyecto verificó:
- Navegación y selección de proyecto.
- Resumen, necesidades, acuerdos y compromisos.
- Asistente de constitución de tres pasos.
- Constitución efectiva desde el navegador.
- Capital y reconocimiento iniciales iguales a cero.
- Ausencia de los flashazos anteriores.
- Visualización de expiración de sesión.

Comprobación visual mediante capturas y confirmación manual.
No constituye una prueba automatizada de larga duración.
Laboratorio descartable, sin transferencia externa.

## Decisiones

Reutilizar el frontend existente.
No desarrollar una segunda interfaz independiente.
Mantener separados los contratos nominal e institucional.
Preservar AE, GM, SP y mecanismos de recuperación.
Sesión de ensayo limitada a quince minutos.
Sin extensión automática mediante comprobaciones.
No ocultar formularios durante revalidaciones normales.

## Observaciones pendientes

Mejorar selección de moneda y activo.
Distinguir unidades de importes.
Reducir exposición de identificadores técnicos.
Conservar borradores de forma segura entre sesiones.
Completar operaciones de configuración económica.
Unificar selección de perfiles por proyecto.

No repetir campañas económicas acreditadas.
No abrir otra etapa de rediseño visual.
Continuar integración funcional de CORE-12C.1.

## Evidencias intermedias incorporadas

- spec/acceptance/runs/GF-CORE-12C1-entry-session-check-20261217T022038Z.txt: SHA256 de5fec4745a92406f7fc751f9fa1dbd3d46087bc8bba40db10a3974b2499c9db
- spec/acceptance/runs/GF-CORE-12C1-entry-session-build-20261217T022044Z.txt: SHA256 1cad220bb458f9eeb05c7fca212ae37eb9cbbd562f6331da05b94fbf021c6b3f
