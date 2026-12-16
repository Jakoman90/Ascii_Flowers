# 🌸 Procedural Flower Generation & Species Architecture

<p>
  <img src="https://img.shields.io/badge/Species-14%20Botanical-7da884?style=flat-square" alt="14 Botanical Species" />
  <img src="https://img.shields.io/badge/PRNG-32--bit%20LCG-a8a196?style=flat-square" alt="32-bit LCG" />
  <img src="https://img.shields.io/badge/Textures-256px%20UV%20Canvas-e56b63?style=flat-square" alt="256px UV Canvas" />
</p>

Every flower in **Ascii Flowers** is generated deterministically from a 32-bit integer seed without static 3D model files (`.glb`/`.obj`). Each species is self-contained under `src/flowers/species/<id>/` and registered in `src/flowers/catalog.ts`.

## Core Modules (`src/flowers/core/`)

| File | Responsibility |
| :--- | :--- |
| `types.ts` | Defines `FlowerModule`, `FlowerGenerator`, `Flower3DBuilder`, `FlowerMap`, `PetalParameters`, `FlowerColorVariant`, and `FlowerPreset`. |
| `random.ts` | `SeededRandom` — a 32-bit Linear Congruential Generator (`state = (state * 1664525 + 1013904223) >>> 0`) providing `next()`, `range()`, `integer()`, `choice()`, and `weightedChoice()`. |
| `colors.ts` | `resolveBotanicalPalette()` selects a weighted `FlowerColorVariant` from `preset.json`, applies a deterministic brightness micro-variation (`0.95–1.04`), and resolves the 8 botanical color roles (`petalBaseColor`, `petalColor`, `petalTipColor`, `petalThroatColor`, `petalSpotColor`, `centerCore`, `centerStamen`, `stigmaColor`). |
| `geometry.ts` | Shared bounding-radius calculators (`calculateGridCrownRadius`, `computePetalHorizontalReach`), petal AABB overlap helpers, and bottom-shell math. |
| `presets.ts` | Loads and validates species JSON presets. |

## Species Module Anatomy

Each folder in `src/flowers/species/<species>/` follows the same modular structure:

```text
species/<name>/
├── preset.json     # Weighted color variants, petal style ranges, animation params
├── geometry.ts     # Parametric 3D tepal/petal surface math + crown radius measurement
├── generator.ts    # Produces deterministic FlowerMap from a seed + 2D layer renderer
├── scene3d.ts      # Procedural UV CanvasTexture, multi-zone 3D petal meshes, stamens, leaves
├── <name>.png      # Pixel-art UI sprite for the bouquet composition panel
└── index.ts        # Exports the FlowerModule (label, allowedRoles, previewCamera, builders)
```

### How a Flower Is Built

1. **Seeded `FlowerMap` (`generator.ts`)**:
   Using `SeededRandom(seed)`, the generator resolves a botanical color palette, samples petal count, length, width, whorl index, cup/curl coefficients, and stem curve parameters, returning a serializable `FlowerMap`.
2. **Parametric 3D Surface (`geometry.ts`)**:
   Each petal/tepal is evaluated on an `(axial, across)` grid (`axial ∈ [0, 1]` from base to tip, `across ∈ [-1, 1]` across width), producing `TepalLocalPoint { radial, height, lateral }`. The same function is used both to build the 3D mesh and to measure `calculateGridCrownRadius` for collision-free bouquet packing.
3. **Procedural UV Texture & Multi-Zone Meshes (`scene3d.ts`)**:
   Instead of flat uniform colors, `scene3d.ts` paints a `256 × 256` offscreen `CanvasTexture` per flower using `smoothRange` gradients, midrib keel veins, nectar throats, and seeded organic spots/striations. Petals are arranged into inner/outer whorls, paired with articulated botanical centers (anthers, filaments, pistils, or ray/disc florets) and species-specific stem leaves.

## 🌿 Species Catalog (14 Species)

| Species | ID | English / Italian | Allowed Roles |
| :---: | :--- | :--- | :--- |
| 🪷 | `lily` | Lily / Giglio | `hero` |
| 🌸 | `peony` | Peony / Peonia | `hero` |
| 🌹 | `rose` | Garden rose / Rosa da giardino | `hero` |
| 🌻 | `sunflower` | Sunflower / Girasole | `hero` |
| 🌺 | `poppy` | Poppy / Papavero | `secondary`, `filler` |
| 🏵️ | `ranunculus` | Ranunculus / Ranuncolo | `secondary` |
| 🪴 | `snapdragon` | Snapdragon / Bocca di leone | `secondary` |
| 🌷 | `tulip` | Tulip / Tulipano | `secondary`, `filler` |
| 💠 | `cornflower` | Cornflower / Fiordaliso | `secondary`, `filler` |
| 🟡 | `craspedia` | Craspedia / Craspedia | `filler` |
| 🌼 | `daisy` | Daisy / Margherita | `filler` |
| 🌿 | `eucalyptus` | Eucalyptus / Eucalipto | `filler` |
| 🤍 | `gypsophila` | Baby's breath / Gipsofila | `filler` |
| 🪻 | `lavender` | Lavender / Lavanda | `filler` |
