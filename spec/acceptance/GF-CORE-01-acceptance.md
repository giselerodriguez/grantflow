# GF-CORE-01 — Caso de aceptación vertical de proyecto individual

Contrato objetivo. No constituye una prueba ejecutada de GM o SP. El archivo `off-chain/tests/gf-core01-ae.test.mjs` sólo acredita las cuatro instancias matemáticas preproyectadas y dos controles negativos del AE existente.

## Datos y resultado independiente

Proyecto hipotético P-EXT, moneda ARS, activo hipotético ARS, unidad centavo; Q=1, p=q=1. En esta tabla M significa un millón de pesos, equivalente a 100000000 centavos. Los valores en el código son bigint de centavos. Ningún importe representa fondos custodiados realmente. Instantes de ejemplo t0=0, t1=10, t2=20, t3=30, unidad segundo de un reloj simulado; ventanas [0,100) para proyecto, acuerdos, compromisos, valoraciones, autorizaciones y facultades iniciales. Revisiones a t2 deben cerrar la vigencia anterior y vincular nueva versión; no se requiere una ABI específica todavía.

| Acuerdo | Financiador | Compromisos hipotéticos | Máximo agregado | Destino autorizado inicial |
|---|---|---|---|---|
| A | Universidad | A1=3 M, A2=2 M | 5 M | Salud, categoría salud, máximo 5 M |
| B | Fundación | B1=4 M | 4 M | Educación, categoría educación, máximo 4 M |
| C | Cooperativa | C1=3 M | 3 M | Infraestructura, categoría infraestructura, máximo 3 M |

Una necesidad por categoría, `PARTIAL_ALLOWED`; destino de pago explícito distinto de la identidad de la necesidad. Beneficiario contextual del proyecto. Cada límite por relación inicial coincide con el máximo de categoría. Máximo de gasto de cada necesidad coincide con su valoración vigente. Autoridades hipotéticas: promotor para apertura/cierre anticipado, financiador para condiciones de su acuerdo, autoridad de valoración y autorización designada por el acuerdo del proyecto; cada orden exige las evidencias hipotéticas de los titulares afectados y el contenido íntegro conforme a ECON-001. No se sustituyen evidencias efectivas por booleanos. En estos datos, los titulares de devolución son sus aportantes; no existen depósitos técnicos. La forma de representar autoridades y evidencias se concretará en GM/SP, sin introducir un firmante real en Reference.

Necesidades: Salud 3 M, Educación 2 M, Infraestructura 5 M. Inicialmente 12 M aportados hipotéticamente, 10 M de demanda. El máximo se acota por 3+2+3=8 M (las dos primeras demandas y el saldo de C); la asignación de ese valor demuestra alcanzabilidad. El corte verificado en AE debe valer 8 M. La variante previa al gasto con autorización adicional A→Infraestructura 2 M tiene máximo 10 M por demanda y una asignación que lo alcanza. A conserva máximo agregado 5 M, no se duplica por A1/A2.

Orden manual hipotética O1 a t1: A1→Salud 3 M, B1→Educación 2 M, C1→Infraestructura 3 M. No depende del desempate interno de AE. Efectos esperados: D=8 M total, S=4 M total, R=0; P=(3,2,3) M, H por acuerdo=(3,2,3) M. A1 y C1 saldo cero, A2 y B1 saldo 2 M cada uno. Cada compromiso conserva C=D+R+S. Replay no genera segundo efecto.

A t2, revisar valoración y autorización de Infraestructura de 5 a 6 M con evidencias nuevas hipotéticas, conservar P=3 M. Ramas desde la misma base post-O1:

- Escenario base: sin revisión del acuerdo A; demanda residual 3 M, máximo flujo 0, saldo disponible 4 M. B sólo puede financiar Educación, C agotado.
- Escenario alternativo: nueva versión de A permite Infraestructura, máximo de nueva categoría y relación 2 M, manteniendo máximo total 5 M y H_A=3 M. Máximo flujo 2 M, déficit residual 1 M; quedan 2 M no asignados de B. La cota 2 M proviene del residual de A y la construcción de una línea A2→Infraestructura prueba alcanzabilidad. No se relabelan consumos de Salud. Se comparan resultados sin cambiar la base ni el otro escenario.

En el alternativo, O2 manual A2→Infraestructura 2 M a t2; P=(3,2,5), D=10 M, S=2 M, R=0, H=(5,2,3). Cierre anticipado hipotético autorizado a t3; retirar compromisos según ECON-001, devolver B1=2 M a Fundación, retirar saldos cero sin inventar pagos, extinguir derechos hipotéticos y cerrar cuando no queden compromisos vivos. Total final C=12 M, D=10 M, R=2 M, S=0. La necesidad Infraestructura queda con 1 M sin cubrir; cerrar no equivale a afirmar todas las necesidades satisfechas. No se reabre ni se reemite identidad terminal. Los históricos y recibos hipotéticos permanecen. Si la política de cierre exige condiciones adicionales se debe declararlas y verificar, no asumirlas.

## Once pasos de aceptación futura

| Paso | Resultado exigido | Responsable |
|---|---|---|
| 1 | Proyecto identificado sin policy ID ni UTxO | Aplicación / SP |
| 2 | Participantes con roles contextuales; beneficiario no adquiere facultad por serlo | GM |
| 3 | Necesidades con valores, versión, destinatario y autorización | GM / SP |
| 4 | Acuerdos y límites agregados verificables | GM / SP |
| 5 | Ingresos hipotéticos 12 M, operación real sin efecto | Reference / aplicación |
| 6 | Máximo inicial 8 M y certificado; variante previa 10 M | AE (proyecciones explícitas acreditables ahora) |
| 7 | O1 simulado; consumos y saldos exactos | Reference |
| 8 | Revisión de Infraestructura 6 M sin alterar P ni H | GM / Reference |
| 9 | Máximos residuales 0 y 2 M, cortes verificados | AE (proyecciones explícitas acreditables ahora) |
| 10 | Comparación y aislamiento de ramas, hipótesis, versión y parámetros | Aplicación |
| 11 | O2, recuperación, cierre y conservación final | Reference |

## Negativos futuros mínimos

Duplicar compromiso, necesidad u orden; reutilizar evidencia de otra instancia/escenario; reemplazar destino; aportar promesa como saldo efectivo; ejecutar una orden con autorización sustituida; gasto que excede suma de límites aunque cada línea pase; revisión bajo consumo (por ejemplo V=2 M con P=3 M deja residual 0, exceso 1 M, no altera saldo); reducir máximo A bajo H sin borrar H; vencimiento o cruce de frontera de cualquiera de las vigencias; recuperación dirigida a otro titular; cierre con saldo/compromisos vivos; replay; exportar escenario y usarlo como autorización de pago; caída del transporte no equivale a nuevo permiso. Añadir pruebas duales no nominales de ECON-I06, FULL_REQUIRED, Atomic y Partitionable antes de acreditar esos perfiles. No se declara cobertura exhaustiva de ECON-I01–I15 con este único recorrido.

## Comprobación disponible ahora

Desde raíz: `node --test off-chain/tests/gf-core01-ae.test.mjs`. Se ejecutan cuatro vectores de `max-flow/v2` ya proyectados, un control de límite compartido adulterado y un certificado adulterado. No llama GM, Reference, Aiken, Mesh, red ni DB. Los valores esperados se obtienen por las cotas y construcciones de arriba, no del solucionador. No crea estados financieros ni prueba equivalencia de la proyección de GM (pendiente). Ningún paso integral se considera terminado por este archivo solamente.
