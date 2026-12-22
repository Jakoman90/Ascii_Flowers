# 💐 Ascii Flowers

<p>
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/WebGL-990000?style=flat-square&logo=webgl&logoColor=white" alt="WebGL" />
  <img src="https://img.shields.io/badge/i18n-IT%20%7C%20ENG-7da884?style=flat-square" alt="Languages IT | ENG" />
</p>

A procedural 3D botanical bouquet generator that renders interactive WebGL flower arrangements and rasterizes them in real time into colored ASCII art in the browser.

Built with **TypeScript**, **Three.js**, and **Vite**, the application models every petal, stamen, leaf, stem, and satin ribbon in 3D space first—preserving natural lighting, perspective, and occlusion—batches the static scene losslessly, and converts each frame directly on the GPU into a responsive colored ASCII grid (`260 × 155` on desktop, with tailored mobile portrait and landscape profiles).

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
- **Lossless Static Batching & Zero-Readback GPU ASCII**: Collapses thousands of static meshes and `256 × 256` procedural petal textures into `~2` GPU draw calls with a padded texture atlas, renders offscreen at `4× MSAA` (WebGL2), and converts every frame in GLSL using a `4×` supersampled `.:-=+*#%@` glyph atlas with damped orbit/pinch-zoom inertia and responsive desktop/mobile profiles.
- **Gift Bouquet Sharing & Sealed Envelope Reveal**: Share any bouquet with an optional dedication (`To` / `From` / `Message`) via compact binary/`DeflateRaw` `#<token>` hash links. Shared links open with a full-screen pixel-art sealed envelope, a radial ASCII reveal wave, and a cream florist enclosure card with typewriter text (persisted in `sessionStorage` after clearing the address bar).
- **Downloadable & Shareable PNG Gift Postcards**: Export `9:16` Story and `4:5` Post cotton-paper gift postcards composed from tight-cropped `1280 × 1280` `4× MSAA` offscreen snapshots rasterized through `AsciiRenderer`.
- **Interactive Composition Panel & i18n**: Filter species by role (`Primary` / `Secondary` / `Fillers`), set exact counts or `Auto` fill, preview species with pixel-art sprites, and switch live between **Italian (`IT`)** and **English (`ENG`)**.
- **Fully Self-Hosted Assets**: Typography (`Instrument Sans`, `Instrument Serif` regular & italic, and `IBM Plex Mono` `.woff2`), species sprites, and UI pixel-art sprites (`src/assets/sprites/`) are bundled locally with zero external network dependencies.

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
3. Three.js Scene & Lossless Batching
   (src/rendering/threeBouquetScene.ts, bouquetRibbon.ts, bouquetBatcher.ts)
   └─► Builds procedural petal/center/leaf meshes, stems, and 3D red ribbon/bow,
       collapsing them into ~2 batched draw calls with a padded texture atlas
  │
  ▼
4. Zero-Readback GPU ASCII Pass
   (src/rendering/threeBouquetRenderer.ts, gpuAsciiPass.ts)
   └─► Renders 4× MSAA WebGL2 target and shades live colored ASCII glyphs in GLSL
       (offline postcardRenderer.ts + asciiRenderer.ts handle PNG gift postcards)
```

## 📚 Documentation Map

Detailed technical documentation is organized alongside each subsystem:

| Subsystem | Scope |
| :--- | :--- |
| **[Bouquet Layout & Packing Math](src/flowers/bouquet/README.md)** | Circle-tangent packing, two-circle intersection math, pocket scoring, 3D dome curvature, gear-meshing roll optimization, adaptive petal cupping, and stem bundling. |
| **[Procedural Flowers & Species](src/flowers/README.md)** | `FlowerModule` contract, `SeededRandom` LCG, 8-role botanical palettes, UV petal textures, multi-zone 3D petal geometry, and catalog of all 14 species. |
| **[3D Rendering, Batching, Ribbon & ASCII Pipeline](src/rendering/README.md)** | `ThreeBouquetScene`, `ThreeBouquetRenderer`, lossless static batching (`bouquetBatcher.ts`), `GpuAsciiPass`, procedural 3D satin ribbon & bow (`bouquetRibbon.ts`), and offline PNG postcards (`postcardRenderer.ts`, `asciiRenderer.ts`). |
| **[UI Panel, Gift Flow, Sprites & Localization](src/ui/README.md)** | Composition panel, gift composer & postcard modal, sealed-envelope reveal overlay, compact `#<token>` URL codec, pixel-art sprites, self-hosted fonts, and `IT`/`ENG` i18n architecture. |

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
- **Routing:** Shared bouquets and gift cards use compact `#<token>` hash links, while standalone single-flower preview uses `?flower=<species>&seed=<n>`, so no custom rewrite rules are required.

## 🎛️ Controls & URL Parameters

### Interactive Controls

- **Drag / Touch Drag**: Orbit horizontally (`bouquetRotation`) and tilt elevation (`cameraElevation`) with rotational inertia.
- **Scroll Wheel / Pinch**: Zoom camera distance (`10` to `36` world units).
- **Double-Click**: Reset camera view to the default framing.
- **Left Panel**: Toggle individual species, adjust quantities (`0–4` for Primary, `Auto` or `1–12` for Secondary/Fillers), and regenerate or roll a new `Seed`.
- **Bottom Action Bar**: Quick-shuffle with a new seed (dice icon) or open the gift composer to attach a dedication, copy a compact `#<token>` share link, and download/share a `9:16` Story or `4:5` Post PNG postcard.
- **Gift Reveal Overlay**: Shared links with a dedication open on a pixel-art sealed envelope; opening it triggers a radial ASCII reveal wave and displays the cream florist enclosure card with typewriter text.
- **Top-Right Toggle**: Switch interface language between `IT` and `ENG`.

### URL Sharing & Preview

The application supports compact hash tokens for shared bouquets/gift cards and a single-flower preview query mode:

- `#<token>` — Encodes the bouquet seed, species selection, and optional gift card message in a compact URL fragment (cleared from the address bar after loading and kept in `sessionStorage` for refresh).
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
    ├── assets/
    │   ├── fonts/              # Self-hosted .woff2 fonts (Instrument Sans, Instrument Serif, IBM Plex Mono)
    │   └── sprites/            # UI pixel-art sprites (book, dice, letter, sealed envelope, stamp)
    ├── flowers/
    │   ├── catalog.ts          # Species registry & sprite asset mapping
    │   ├── core/               # Shared types, LCG PRNG, color & geometry helpers
    │   ├── bouquet/            # Layout optimizer, selection state, config constants
    │   └── species/            # 14 self-contained procedural species modules + sprites
    ├── rendering/
    │   ├── threeBouquetRenderer.ts  # WebGL2 MSAA target, lights, camera, controls & snapshots
    │   ├── threeBouquetScene.ts     # 3D flower & stem assembly + bundle measurement
    │   ├── bouquetBatcher.ts        # Lossless static mesh batching & padded texture atlas
    │   ├── gpuAsciiPass.ts          # Zero-readback GLSL ASCII shader & supersampled glyph atlas
    │   ├── bouquetRibbon.ts         # Procedural 3D satin ribbon wrap, knot, bow & tails
    │   ├── threeHelpers.ts          # Shared petal mesh builder, curves, texture helpers
    │   ├── asciiRenderer.ts         # Offline 2D Canvas ASCII rasterizer for postcards
    │   └── postcardRenderer.ts      # 9:16 Story & 4:5 Post cotton-paper PNG postcard composer
    ├── styles/
    │   ├── fonts.css           # Local @font-face declarations
    │   └── style.css           # Dark herbarium UI theme, gift overlays & responsive layout
    └── ui/
        ├── bouquetPanel.ts     # Bouquet composition panel component
        ├── giftModal.ts        # Floating action bar, gift composer & postcard export modal
        ├── giftOverlay.ts      # Sealed envelope reveal & cream florist enclosure card
        ├── giftUrl.ts          # Compact v1 binary/DeflateRaw #<token> codec & session storage
        └── i18n.ts             # IT / ENG localization & top-right toggle
```

## License

Copyright (c) 2026 Jakoman90. Free to copy, modify, and improve for **non-commercial use with attribution** — see [LICENSE](LICENSE).  
Bundled fonts (`Instrument Sans`, `Instrument Serif`, `IBM Plex Mono`) are licensed under [SIL OFL 1.1](src/assets/fonts/OFL.txt); third-party packages retain their respective licenses.
