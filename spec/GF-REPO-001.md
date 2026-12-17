# GF-REPO-001 — Organización y preservación del repositorio

Estado: política de consolidación documental; no certifica que la reorganización física se haya ejecutado. Alcance activo: CORE-12C / CORE-13. Precedencia económica y arquitectónica: GF-ARQ-002.

## Correcciones inmediatas

README centrado en problema, capacidades vigentes, limitaciones y recorridos reproducibles. AGENTS.md como guía de arquitectura y desarrollo; CLAUDE.md remite a ella. Metadatos del paquete off-chain histórico identificados sin renombrar su API ni alterar sus dependencias. Configuración privada excluida de Git. Versionar ejemplos sin credenciales. La portada y guía anteriores son recuperables desde `55acbf1`.

## Reorganización física durante 12C.3

El volumen de `spec/` y la coexistencia de sondas en `on-chain/validators/` justifican separar el árbol operativo de la investigación histórica, pero no autorizan eliminar evidencia. El inventario de partida identificó 72 nombres de archivo con `probe` en validadores y una concentración aproximada del 88% de bytes versionados reconstruidos en `spec/`. No confundir bytes del árbol actual con tamaño de `.git` ni con el tamaño comprimido de un release.

Antes de mover una ruta:

1. Inventariar rutas, bytes, hashes SHA-256, commits de origen, licencias, dependencias (imports, descubrimiento Aiken, Justfiles, CI, manifiestos y verificadores) y distinguir evidencia activa de histórica. Revisar que el material sea apto para publicación; nunca archivar secretos ni datos institucionales privados en releases públicos.
2. Mantener en el árbol de trabajo especificaciones vigentes, contratos, oráculos, fixtures y evidencias requeridos por pruebas activas, dictámenes y manifiestos. Seleccionar únicamente artefactos históricos voluminosos sin dependencia activa para un archivo versionado. Las sondas Cardano sólo salen de rutas activas mediante cambios controlados que conserven su build y reproducibilidad histórica; no modificar los validadores para satisfacer la organización del directorio.
3. Publicar primero el archivo autorizado en un destino duradero con versión, hash del contenedor, inventario de hashes individuales, referencia al commit y rutas relativas originales. Acreditar disponibilidad, extracción segura, restauración exacta y ejecución de los verificadores correspondientes en un checkout aislado. Sólo después retirar copias redundantes del árbol actual mediante un commit nuevo. Si el archivo no es recuperable, no retirar los originales. No reescribir historial ni force push. Reducir el checkout no elimina blobs de commits anteriores.

La selección concreta del almacenamiento (release u otro repositorio de evidencia), su autorización de publicación y los cambios de CI/build quedan pendientes de 12C.3. No hay migración ni publicación de archivos en esta corrección documental. Los manifiestos de aceptación anteriores permanecen intactos y se evalúan en su commit correspondiente; los nuevos cambios se acreditan contra su propia base. No actualizar hashes históricos para ocultar traslados.

CORE-13 debe verificar que el producto se instala sin depender de artefactos experimentales innecesarios, que la evidencia activa continúa accesible y que se puede recuperar el material archivado. No prometer reducción del tamaño histórico de Git ni aprobación del despliegue por esta reorganización.
