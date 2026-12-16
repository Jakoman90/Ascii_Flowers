# 💐 Ascii Flowers

<p>
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/WebGL-990000?style=flat-square&logo=webgl&logoColor=white" alt="WebGL" />
  <img src="https://img.shields.io/badge/i18n-IT%20%7C%20ENG-7da884?style=flat-square" alt="Languages IT | ENG" />
</p>

A procedural 3D botanical bouquet generator that renders interactive WebGL flower arrangements and rasterizes them in real time into colored ASCII art in the browser.

Built with **TypeScript**, **Three.js**, and **Vite**, the application models every petal, stamen, leaf, stem, and satin ribbon in 3D space first—preserving natural lighting, perspective, and occlusion—before downsampling each frame into a `260 × 155` character grid.

> [!NOTE]
> Every flower, petal texture, stem curve, and the hand-tied red satin bow is generated procedurally from a single 32-bit integer seed—zero external 3D models or runtime font requests.

## Table of Contents

- [Features](#features)
- [Architecture & Pipeline](#architecture--pipeline)
- [Documentation Map](#documentation-map)
- [Getting Started](#getting-started)
- [Controls & URL Parameters](#controls--url-parameters)
- [Project Structure](#project-structure)

## 🌸 Features

- **14 Procedural Botanical Species**: Lily, 🌸 Peony, 🌹 Garden Rose, 🌻 Sunflower, 🌺 Poppy, Ranunculus, Snapdragon, 🌷 Tulip, Cornflower, Craspedia, 🌼 Daisy, Lavender, 🌿 Eucalyptus, and Baby's Breath (`gypsophila`).
- **Deterministic Seeded Generation**: Every flower's petal layout, color variant, micro-brightness, and spatial arrangement is driven by a 32-bit LCG PRNG (`SeededRandom`), making any bouquet reproducible via its `seed`.
- **Collision-Free Bouquet Packing**: Multi-phase circle-tangent packing, 3D dome curvature, graph-colored vertical stagger, gear-meshing roll optimization, and adaptive petal cupping prevent unnatural flower intersections.
- **Hand-Tied 3D Satin Ribbon & Bow**: A procedurally swept red satin ribbon wraps the gathered stem waist—automatically measured from the active stems—complete with a central knot, twin sculpted loops, and dovetail-notched tails.
- **Real-Time WebGL-to-ASCII Engine**: Renders the 3D scene offscreen at `1024 × 768` and converts it to vivid colored ASCII glyphs (`.:-=+*#%@`) with subtle deterministic dithering.
- **Interactive Composition Panel & i18n**: Filter species by role (`Primary` / `Secondary` / `Fillers`), set exact counts or `Auto` fill, preview species with pixel-art sprites, and switch live between **Italian (`IT`)** and **English (`ENG`)**.
- **Fully Self-Hosted Assets**: Typography (`Instrument Sans` and `IBM Plex Mono` `.woff2`) and species sprites are bundled locally with zero external network dependencies.

## ⚙️ Architecture & Pipeline

The application follows a decoupled four-stage pipeline from deterministic seed to colored ASCII output:

```text
Seed + BouquetSelection
  │
  ▼
1. Procedural Flower Generators (src/flowers/species/*)
   └─► Produces 2D/3D FlowerMap (petals, stem, 8-role botanical palette)
  │
  ▼
2. Bouquet Layout & Optimization (src/flowers/bouquet/layout.ts)
   └─► Tangent circle packing, 3D dome height, gear-meshing roll, petal cupping
  │
  ▼
3. Three.js Scene & WebGL Renderer (src/rendering/threeBouquet*.ts)
   └─► Builds procedural petal/center/leaf meshes, stems, and 3D red ribbon/bow
  │
  ▼
4. ASCII Rasterizer (src/rendering/asciiRenderer.ts)
   └─► Samples 1024×768 ImageData into 260×155 vivid colored ASCII glyphs
```

## 📚 Documentation Map

Detailed technical documentation is organized alongside each subsystem:

| Subsystem | Scope |
| :--- | :--- |
| **[Bouquet Layout & Packing Math](src/flowers/bouquet/README.md)** | Circle-tangent packing, two-circle intersection math, pocket scoring, 3D dome curvature, gear-meshing roll optimization, adaptive petal cupping, and stem bundling. |
| **[Procedural Flowers & Species](src/flowers/README.md)** | `FlowerModule` contract, `SeededRandom` LCG, 8-role botanical palettes, UV petal textures, multi-zone 3D petal geometry, and catalog of all 14 species. |
| **[3D Rendering, Ribbon & ASCII Pipeline](src/rendering/README.md)** | `ThreeBouquetScene`, `ThreeBouquetRenderer`, procedural 3D satin ribbon & bow (`bouquetRibbon.ts`), and the `AsciiRenderer` luminance/color conversion math. |
| **[UI Panel, Sprites & Localization](src/ui/README.md)** | Interactive composition panel, URL/storage persistence, pixel-art species sprites, self-hosted fonts, and `IT`/`ENG` i18n architecture. |

## 🚀 Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- npm

### Installation

```bash
npm install
```

> [!TIP]
> On Windows PowerShell, if execution policy restricts `npm.ps1`, run commands with `npm.cmd` instead (e.g., `npm.cmd run dev`).

### Development Server

```bash
npm run dev
```

### Production Build

Runs TypeScript type-checking (`tsc --noEmit`) followed by the Vite production bundle (`vite build`):

```bash
npm run build
```

### Deployment (Vercel)

The app is a zero-config static **Vite** build ready for Vercel:

- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Routing:** State is persisted via URL query parameters (`?seed=`, `?mix=`, `?flower=`), so no custom rewrite rules are required.

## 🎛️ Controls & URL Parameters

### Interactive Controls

- **Drag**: Orbit horizontally (`bouquetRotation`) and tilt elevation (`cameraElevation`).
- **Scroll Wheel**: Zoom camera distance (`10` to `36` world units).
- **Double-Click**: Reset camera view to the default framing.
- **Left Panel**: Toggle individual species, adjust quantities (`0–4` for Primary, `Auto` or `1–12` for Secondary/Fillers), and regenerate or roll a new `Seed`.
- **Top-Right Toggle**: Switch interface language between `IT` and `ENG`.

### URL Query Parameters

The application persists and restores state via URL query parameters:

- `?seed=48291` — Reproduces a specific deterministic bouquet seed.
- `?mix=h:lily=1,rose=1;s:poppy=auto;f:daisy=auto` — Encodes the exact species selection and counts (`h:` Primary/Hero, `s:` Secondary, `f:` Filler).
- `?flower=rose&seed=48291` — Opens standalone single-species 3D preview mode (hides the bouquet panel and frames the single flower using its `previewCamera`).

## 📁 Project Structure

```text
Ascii_Flowers/
├── index.html                  # App entry HTML
├── package.json                # Dependencies (three, vite, typescript)
├── tsconfig.json               # Strict TypeScript config
└── src/
    ├── main.ts                 # App bootstrap, animation loop, URL/state sync
    ├── vite-env.d.ts           # Vite client asset type declarations
    ├── assets/fonts/           # Self-hosted .woff2 fonts (Instrument Sans, IBM Plex Mono)
    ├── flowers/
    │   ├── catalog.ts          # Species registry & sprite asset mapping
    │   ├── core/               # Shared types, LCG PRNG, color & geometry helpers
    │   ├── bouquet/            # Layout optimizer, selection state, config constants
    │   └── species/            # 14 self-contained procedural species modules + sprites
    ├── rendering/
    │   ├── threeBouquetRenderer.ts  # WebGLRenderer, 3-point lights, camera & orbit controls
    │   ├── threeBouquetScene.ts     # 3D flower & stem assembly + bundle measurement
    │   ├── bouquetRibbon.ts         # Procedural 3D satin ribbon wrap, knot, bow & tails
    │   ├── threeHelpers.ts          # Shared petal mesh builder, curves, texture helpers
    │   └── asciiRenderer.ts         # ImageData -> 260×155 colored ASCII canvas
    ├── styles/
    │   ├── fonts.css           # Local @font-face declarations
    │   └── style.css           # Dark herbarium UI theme & responsive layout
    └── ui/
        ├── bouquetPanel.ts     # Bouquet composition panel component
        └── i18n.ts             # IT / ENG localization & top-right toggle
```
