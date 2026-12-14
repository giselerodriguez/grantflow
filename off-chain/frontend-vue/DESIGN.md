---
name: "GrantFlow — Sistema de Diseño Institucional"
description: "Sistema de diseño financiero institucional de alta densidad informativa para el protocolo cooperativo adaptativo GrantFlow."
---

## Overview

GrantFlow es un laboratorio de simulación presupuestaria para financiación cooperativa adaptativa bajo el principio rector: **«Cooperar no significa renunciar a la autonomía»**. El sistema visual proyecta rigor institucional, precisión matemática y serenidad operativa, inspirado en herramientas financieras modernas de alta densidad informativa.

La interfaz prioriza la legibilidad de cifras monetarias extensas, la distinción inequívoca entre importes históricos ejecutados e importes proyectados hipotéticos, y la separación estricta entre los tres núcleos del protocolo: **AE** (Allocation Engine), **GM** (Governance Model) y **SP** (Settlement Protocol). Opera en modo claro y modo oscuro de alto contraste (WCAG AA) con conmutación dinámica, sin gradientes ornamentales, sin glassmorphism y sin animaciones decorativas.

## Colors

La paleta se articula sobre un **azul petróleo profundo** como color primario de autoridad y navegación, acompañado por un **verde profundo** secundario para representar conservación de capital y cobertura cooperativa, sobre superficies neutras frías de alta legibilidad en modo claro y azul pizarra profundo en modo oscuro. Los colores semánticos (`success`, `warning`, `error`, `info`) se reservan exclusivamente para estados financieros, déficit, consentimientos y advertencias del protocolo.

```yaml
colors:
  light:
    primary: "#003441"
    on-primary: "#FFFFFF"
    primary-container: "#0F4C5C"
    on-primary-container: "#87BBCE"
    secondary: "#3F6653"
    on-secondary: "#FFFFFF"
    secondary-container: "#BEEAD1"
    on-secondary-container: "#436B58"
    tertiary: "#183148"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#304760"
    on-tertiary-container: "#9EB5D2"
    error: "#B91C1C"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000B"
    background: "#F8F9FF"
    on-background: "#0D1C2E"
    surface: "#F8F9FF"
    surface-dim: "#CCDBF3"
    surface-bright: "#F8F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#EFF4FF"
    surface-container: "#E6EEFF"
    surface-container-high: "#DCE9FF"
    surface-container-highest: "#D5E3FC"
    on-surface: "#0D1C2E"
    surface-variant: "#DCE4E7"
    on-surface-variant: "#40484B"
    outline: "#70787C"
    outline-variant: "#C0C8CB"
    inverse-surface: "#233144"
    inverse-on-surface: "#EAF1FF"
    inverse-primary: "#9ACEE1"
    success: "#006D30"
    on-success: "#FFFFFF"
    success-container: "#95F8A7"
    on-success-container: "#00210A"
    warning: "#9B4500"
    on-warning: "#FFFFFF"
    warning-container: "#FFDBCA"
    on-warning-container: "#331200"
    info: "#006399"
    on-info: "#FFFFFF"
    info-container: "#CDE5FF"
    on-info-container: "#001D32"
  dark:
    primary: "#9ACEE1"
    on-primary: "#003542"
    primary-container: "#0F4C5C"
    on-primary-container: "#87BBCE"
    secondary: "#A5D0B9"
    on-secondary: "#0E3727"
    secondary-container: "#29513F"
    on-secondary-container: "#97C2AB"
    tertiary: "#B1C9E6"
    on-tertiary: "#1A3249"
    tertiary-container: "#304760"
    on-tertiary-container: "#9EB5D2"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000B"
    on-error-container: "#FFDAD6"
    background: "#051425"
    on-background: "#D5E3FC"
    surface: "#051425"
    surface-dim: "#051425"
    surface-bright: "#2C3A4D"
    surface-container-lowest: "#010F20"
    surface-container-low: "#0D1C2E"
    surface-container: "#122032"
    surface-container-high: "#1D2B3D"
    surface-container-highest: "#283648"
    on-surface: "#D5E3FC"
    surface-variant: "#40484B"
    on-surface-variant: "#C0C8CB"
    outline: "#8A9295"
    outline-variant: "#40484B"
    inverse-surface: "#D5E3FC"
    inverse-on-surface: "#233144"
    inverse-primary: "#306576"
    success: "#79DB8D"
    on-success: "#003916"
    success-container: "#005323"
    on-success-container: "#95F8A7"
    warning: "#FFB68E"
    on-warning: "#532200"
    warning-container: "#763300"
    on-warning-container: "#FFDBCA"
    info: "#94CCFF"
    on-info: "#003352"
    info-container: "#004B74"
    on-info-container: "#CDE5FF"
```

## Typography

La jerarquía tipográfica combina **Schibsted Grotesk** para encabezados e indicadores monetarios de gran formato, **Reddit Sans** para tablas, formularios y texto operativo de alta densidad, y **Source Code Pro** para identificadores de protocolo, huellas SHA-256, versiones y vistas técnicas JSON. Toda cifra monetaria, porcentaje, versión y marca temporal utiliza `tabular-nums` para garantizar alineación vertical estricta en columnas financieras.

```yaml
typography:
  display-lg:
    fontFamily: "Schibsted Grotesk"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Schibsted Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Schibsted Grotesk"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Schibsted Grotesk"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Schibsted Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Reddit Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Reddit Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Reddit Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Reddit Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Reddit Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.15px
  label-sm:
    fontFamily: "Reddit Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.25px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

El diseño está optimizado para escritorio profesional mediante una **retícula fluida de 12 columnas** dentro de una estructura con barra lateral fija de navegación (`256px`) y cabecera contextual superior (`56px`). La escala espacial se basa en múltiplos estrictos de `4px` (`gutter-xs: 4px`, `gutter-sm: 8px`, `gutter-md: 16px`, `gutter-lg: 24px`), privilegiando densidad informativa controlada sin espacios vacíos exagerados. En pantallas móviles y tabletas, la barra lateral se colapsa y las grillas multipanel pasan a una sola columna.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

La profundidad se construye mediante **capas tonales y bordes finos de 1px** (`outline-variant`), evitando sombras difusas pesadas, elevaciones flotantes innecesarias y desenfoques de fondo (`backdrop-blur`). El lienzo base (`surface`) aloja tarjetas de datos en `surface-container-lowest` (`#FFFFFF`) con borde sutil `outline-variant`, mientras que las zonas de resumen o metadatos técnicos emplean `surface-container-low`.

## Shapes

Geometría sobria y precisa propia de software financiero institucional: radios contenidos que ordenan la información sin suavidad lúdica excesiva. Los controles de formulario y botones emplean `6px` (`DEFAULT`), las tarjetas y tablas `8px` (`md`), y únicamente las insignias de estado utilizan cápsula completa (`full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

El movimiento es estrictamente funcional e inmediato: transiciones de color y opacidad de `100ms` para estados interactivos (`hover`, `focus`, selección de filas) y `180ms` para paneles desplegables o diálogos de confirmación. Queda prohibida toda animación ornamental, bucle continuo o desplazamiento de diseño.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Idioma y tono:** Íntegramente en español, con tono institucional, preciso y transparente. Sin tecnicismos innecesarios en flujos operativos ni lenguaje promocional.
- **Formato numérico y monetario:** Formato argentino obligatorio con espacio tras el símbolo: `$ 12.000.000,00` (punto para miles, coma para decimales, dos decimales siempre visibles en tablas e indicadores).
- **Transparencia del protocolo:** Indicar de manera sobria y permanente el perfil activo (`nominal-absolute/v1`) y la condición de escenario hipotético de simulación. Distinguir siempre entre importes históricos ejecutados (SP) e importes proyectados matemáticos (AE).
- **Acciones:** Verbos específicos orientados al resultado financiero (`Solicitar asignación AE`, `Preparar liquidación SP`, `Bifurcar escenario`, `Constituir compromiso`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`


## Adaptación CORE-07B1

Referencia de Stitch preservada arriba. La implementación usa los tokens cromáticos, la retícula y jerarquía. Por ahora fuentes del sistema locales (no CDN), sin logotipo externo ni librería de iconos; la fidelidad tipográfica y la auditoría WCAG quedan pendientes. Solo Laboratorio y Resumen están habilitados. Los demás módulos no se simulan.
