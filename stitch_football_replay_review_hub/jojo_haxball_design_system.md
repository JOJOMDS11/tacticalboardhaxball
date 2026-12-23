---
name: "JOJO HaxBall — Replay Studio"
description: "Dark-first tactical esports replay studio and team discussion workspace for HaxBall squads."
---

## Overview

JOJO HaxBall Replay Studio is a dark-mode tactical analysis and squad discussion environment built for competitive online HaxBall teams (3v3 Futsal, 4v4, 7v7, 11v11). It pairs crisp, low-glare charcoal surfaces with high-visibility electric violet accents and unmistakable Red vs. Blue team markers so captains and players can scrub replays, draw plays directly on the pitch, and debate positioning in real time.

## Colors

The palette preserves the JOJO HaxBall dark workspace (`#18181B` to `#303036`) with `#B917FF` as the signature interactive accent. Semantic team colors (`team-red` and `team-blue`) are reserved strictly for team scores, player discs, and team-tagged chat badges.

```yaml
colors:
  primary: "#9D14DB"
  on-primary: "#FFFFFF"
  primary-container: "#B917FF"
  on-primary-container: "#FFFFFF"
  primary-soft: "#E9B3FF"
  on-primary-soft: "#310048"
  secondary: "#5865F2"
  on-secondary: "#FFFFFF"
  tertiary: "#FFB867"
  on-tertiary: "#482900"
  team-red: "#D32F2F"
  on-team-red: "#FFFFFF"
  team-blue: "#1565C0"
  on-team-blue: "#FFFFFF"
  pitch: "#3A3D42"
  pitch-alt: "#2F3236"
  pitch-line: "#9CA3AF"
  success: "#22C55E"
  on-success: "#052E16"
  error: "#EF4444"
  on-error: "#1C1C1C"
  background: "#141417"
  on-background: "#F4F4F5"
  surface: "#18181B"
  on-surface: "#F4F4F5"
  surface-container-lowest: "#111114"
  surface-container-low: "#1F1F24"
  surface-container: "#26262C"
  surface-container-high: "#303038"
  surface-container-highest: "#3B3B45"
  on-surface-variant: "#A1A1AA"
  outline: "#52525B"
  outline-variant: "#3A3A42"
```

## Typography

**Hubot Sans** delivers sharp, athletic headings for match scores and panel titles. **Commissioner** handles chat messages, tactical callouts, and UI controls with high legibility at small sizes. **Chivo Mono** renders tabular match timestamps (`01:42`), playback speeds (`1.0×`), and frame counters.

```yaml
typography:
  display-lg:
    fontFamily: "Hubot Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Hubot Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Hubot Sans"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Hubot Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Hubot Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Chivo Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Chivo Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop-first studio grid (`1280px+`) built around a 4-zone replay workspace: top control toolbar, central 16:9 HaxBall pitch stage, right-hand team discussion chat (`320px–360px`), and bottom full-width timeline scrubber. A strict `4px` base unit (`8px` / `12px` / `16px` / `24px`) keeps toolbars dense yet breathable without overlapping the pitch.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

Tonal layering (`surface` → `surface-container-low` → `surface-container` → `surface-container-high`) separates the pitch stage from the top toolbar, right chat drawer, and bottom timeline. Crisp `1px` `outline-variant` hairlines define panel boundaries without heavy drop shadows.

## Shapes

Compact, utilitarian radii keep video controls and chat cards crisp. Tool buttons use `6px` (`sm`), panels and chat bubbles use `10px` (`md`), pitch frames use `12px` (`lg`), and player discs, timestamp chips, and status dots use `9999px` (`full`).

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Snappy, low-latency feedback for playback transport, timeline scrubbing, and timestamp jumping. Interactive states settle within `100ms`, while panel switches use `180ms` ease-out transitions.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  panel-switch:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Direct, natural Brazilian Portuguese tailored to HaxBall players and team captains ("Importar .hbr2", "Marcar jogada", "Voltar 1 frame", "Enviar no chat"). All timestamps use `MM:SS` tabular numerals, and playback speeds use `0.25×` to `4×`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
