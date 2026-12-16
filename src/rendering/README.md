# 🎨 3D Scene Assembly, Satin Ribbon & ASCII Rendering

<p>
  <img src="https://img.shields.io/badge/Buffer-1024%C3%97768%20WebGL-990000?style=flat-square" alt="WebGL 1024x768" />
  <img src="https://img.shields.io/badge/ASCII%20Grid-260%C3%97155-7da884?style=flat-square" alt="ASCII Grid 260x155" />
  <img src="https://img.shields.io/badge/Ribbon-Procedural%203D%20Bow-c8192a?style=flat-square" alt="Red Satin Ribbon" />
</p>

The `src/rendering/` directory turns a `FlowerMap` (single flower or mixed bouquet) into an interactive Three.js WebGL scene and rasterizes each frame into colored ASCII art.

## Modules

| File | Responsibility |
| :--- | :--- |
| `threeBouquetRenderer.ts` | Manages the `WebGLRenderer` (`1024 × 768`), `PerspectiveCamera` (FOV `38°`), 3-point lighting (`HemisphereLight`, `AmbientLight`, key/fill/lower `DirectionalLight`s), pointer/wheel orbit controls, and pixel buffer extraction (`captureContext.getImageData`). |
| `threeBouquetScene.ts` | Instantiates every flower's leaves, 3D stem (`THREECurve` + `TubeGeometry`), tilted head (`rotation.order = "XZY"`), petals, and center. When rendering a bouquet, measures the stem bundle radius at the pinch point and attaches the red satin ribbon. |
| `bouquetRibbon.ts` | Procedurally generates the hand-tied red satin ribbon and bow at the base of the bouquet. |
| `threeHelpers.ts` | Shared world constants (`WORLD_SCALE = 0.01`, `BOUQUET_BASE_HEIGHT = -4.2`), `THREECurve` cubic Bézier curve, `buildBotanicalPetalMesh`, and fallback generic petal/center builders. |
| `asciiRenderer.ts` | Converts the WebGL `ImageData` buffer into a `260 × 155` grid of vivid colored ASCII glyphs. |

---

## 🎀 Procedural 3D Red Satin Ribbon & Bow (`bouquetRibbon.ts`)

When `buildBouquetScene` assembles a bouquet:

1. **Bundle Radius Measurement (`measureBundleRadiusAtY`)**:
   Walks every flower's `createBouquetStemCurve` at `waistY = BOUQUET_BASE_HEIGHT + 1.55` and computes the maximum radial stem envelope (including `tubeRadius` and `sceneOffset.z`). This ensures the ribbon hugs the gathered stems tightly regardless of flower count.
2. **Flat Pillowed Strip Sweep (`createRibbonStripGeometry`)**:
   Instead of round tubes, the ribbon is swept along a `CatmullRomCurve3` with a 12-vertex pillowed rectangular cross-section (`edgeArch = sqrt(max(0.08, 1 - across^2 * 0.85))`), giving the ribbon realistic flat satin facets that catch directional light.
3. **Four Procedural Components**:
   - **Helical Wrap (`createWrapBandGeometry`)**: Wraps `2.35` turns around `bandRadius + 0.04` with a subtle hourglass waist pinch.
   - **Central Knot**: Scaled `SphereGeometry` seated on the front (`+Z`) of the wrap.
   - **Twin Bow Loops (`createBowLoopGeometry`)**: Left and right loops whose width profile pinches narrow at the knot and swells along the outer ear (`0.14 + 0.3 * sin(t * π)^0.65`).
   - **Dovetail Tails (`createBowTailGeometry`)**: Asymmetric flowing tails (`1.06` vs `0.92` length) with a V-notch cutout (`dovetailEnd`) at `t > 0.86`.

---

## ⌨️ WebGL-to-ASCII Rasterizer (`asciiRenderer.ts`)

`AsciiRenderer.render(pixelBuffer)` transforms the `1024 × 768` WebGL frame into an `HTMLCanvasElement` of `260` columns × `155` rows (`CELL_WIDTH = 6.4`, `CELL_HEIGHT = 10`, `ROW_ADVANCE = 8.2`):

1. **Nearest-Neighbor Downsampling**: Draws the source buffer onto a `260 × 155` offscreen canvas with `imageSmoothingEnabled = false`.
2. **Perceived Brightness + Dither Noise**:
   $$\text{brightness} = 0.55 \cdot \text{luma} + 0.45 \cdot \max(R, G, B)$$
   where $\text{luma} = (0.2126 R + 0.7152 G + 0.0722 B) / 255$. A deterministic trigonometric dither (`±0.035`) breaks up flat shading bands.
3. **Glyph Mapping**: Luminance is gamma-curved ($\text{value}^{0.72}$) and mapped onto the 9-character ramp:
   ```text
   .:-=+*#%@
   ```
4. **Vivid Color Boost (`vividRgb`)**: Boosts channel saturation (`1.38×` from channel average) and brightness (`1.25×`) so thin monospace glyphs remain vibrant against the `#000` canvas.
