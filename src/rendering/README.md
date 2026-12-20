# 🎨 3D Scene Assembly, Lossless Batching, Satin Ribbon & GPU ASCII Rendering

<p>
  <img src="https://img.shields.io/badge/3D%20Target-4x%20MSAA%20WebGL2-990000?style=flat-square" alt="WebGL2 4x MSAA" />
  <img src="https://img.shields.io/badge/Draw%20Calls-~2%20Batched%20%2B%201%20ASCII-4a7c59?style=flat-square" alt="Batched Draw Calls" />
  <img src="https://img.shields.io/badge/ASCII%20Grid-260%C3%97155%20GPU-7da884?style=flat-square" alt="GPU ASCII Grid 260x155" />
  <img src="https://img.shields.io/badge/Ribbon-Procedural%203D%20Bow-c8192a?style=flat-square" alt="Red Satin Ribbon" />
</p>

The `src/rendering/` directory turns a `FlowerMap` (single flower or mixed bouquet) into an interactive Three.js WebGL2 scene, batches all static geometry and procedural textures losslessly, and converts every live frame directly on the GPU into colored ASCII art with zero GPU-to-CPU readbacks.

## Modules

| File | Responsibility |
| :--- | :--- |
| `threeBouquetRenderer.ts` | Manages the `WebGLRenderer` (`preserveDrawingBuffer: false`), offscreen `4× MSAA` `WebGLRenderTarget` (`1024×768` desktop, `768×960` mobile portrait, `960×720` mobile landscape), `PerspectiveCamera` (FOV `38°`), 3-point lighting with mobile contrast tuning, damped orbit/pinch/wheel controls with rotational inertia, live GPU ASCII rendering (`renderLiveAscii`), and offscreen MSAA snapshots (`captureSnapshot`) for postcards. |
| `threeBouquetScene.ts` | Instantiates every flower's leaves, 3D stem (`THREECurve` + `TubeGeometry`), tilted head (`rotation.order = "XZY"`), petals, and center. When rendering a bouquet, measures the stem bundle radius at the pinch point and attaches the red satin ribbon. |
| `bouquetBatcher.ts` | Losslessly collapses thousands of static `MeshStandardMaterial` flower, stem, and ribbon meshes into ~2 GPU draw calls (`FrontSide` + `DoubleSide`) with a full-resolution padded texture atlas and per-vertex PBR attributes (`color`, `aBatchEmissive`, `aBatchPbr`). |
| `gpuAsciiPass.ts` | Single-triangle WebGL fragment shader post-processing pass that converts the offscreen 3D `WebGLRenderTarget` texture directly into vivid colored ASCII glyphs using a `4×` supersampled 9-glyph atlas texture. |
| `bouquetRibbon.ts` | Procedurally generates the hand-tied red satin ribbon and bow at the base of the bouquet. |
| `threeHelpers.ts` | Shared world constants (`WORLD_SCALE = 0.01`, `BOUQUET_BASE_HEIGHT = -4.2`), `THREECurve` cubic Bézier curve, direct TypedArray `buildBotanicalPetalMesh`, 14-bit `writeLinearColorToRgba` sRGB transfer LUT, and fallback generic petal/center builders. |
| `asciiRenderer.ts` | Offline 2D Canvas ASCII rasterizer used exclusively by `postcardRenderer.ts` for one-shot downloadable PNG gift postcards. |
| `postcardRenderer.ts` | Composes downloadable/shareable `9:16` Story and `4:5` Post cotton-paper gift postcards by tight-cropping an offscreen `1280×1280` `4× MSAA` snapshot and rasterizing it through `AsciiRenderer`. |

---

## ⚡ Lossless Static Batching & Texture Atlas (`bouquetBatcher.ts`)

Because the entire bouquet rotates as a single rigid body, `ThreeBouquetRenderer.setFlowerMap` runs the assembled scene through `batchStaticBouquetGroup`:

1. **Full-Resolution Padded Texture Atlas**:
   Packs all unique procedural `256×256` `CanvasTexture`s at full native resolution (plus a `4×4` pure-white tile for untextured meshes) into a single `SRGBColorSpace` atlas (`LinearFilter`, `generateMipmaps = false`). Each tile receives `4px` of clamped 9-slice edge extrusion so bilinear filtering at `u/v ∈ [0, 1]` matches isolated `ClampToEdgeWrapping` textures pixel-for-pixel.
2. **Direct TypedArray Merging**:
   Transforms every mesh's `position` and `normal` into bouquet-root space in a single pass (flipping triangle winding whenever `matrixWorld.determinant() < 0` to match Three.js `setFlipSided`) and disposes the temporary unmerged geometries, materials, and individual textures immediately.
3. **Exact Per-Vertex PBR Shading**:
   Bakes `material.color` into linear vertex `color`, `emissive * emissiveIntensity` into `aBatchEmissive`, and `(roughness, metalness)` into `aBatchPbr`, injected into `MeshStandardMaterial` via `onBeforeCompile`. A full 85-flower bouquet (~7,700 meshes, ~1.55M triangles, ~1,740 materials) collapses to **2 GPU draw calls** (`FrontSide` + `DoubleSide`) with zero triangle or texture loss.

---

## 🖥️ Zero-Readback GPU ASCII Pipeline (`threeBouquetRenderer.ts`, `gpuAsciiPass.ts`)

Live frames never call `getImageData`, `putImageData`, or `fillText`:

1. **Offscreen 3D Pass**: `WebGLRenderer` renders the batched bouquet into an `SRGB8_ALPHA8` `WebGLRenderTarget` with `4× MSAA` (resolved by WebGL2 hardware) at the active viewport profile's native 3D resolution (`1024×768` desktop, `768×960` mobile portrait, `960×720` mobile landscape).
2. **Supersampled Glyph Atlas**: `GpuAsciiPass` pre-renders the 9-character ramp `.:-=+*#%@` once onto a `4×` supersampled padded `CanvasTexture` so glyphs stay sharp at native logical dimensions (`1664×1273` desktop) and scale cleanly up to `2×` on Retina/HiDPI displays.
3. **Full-Screen Triangle Shader**: Samples the 3D render target with `NearestFilter` at cell centers `((col + 0.5) / cols, 1 - (row + 0.5) / rows)`, applies the exact brightness, trigonometric dither, contrast, gamma, radial gift-reveal wave, and vivid saturation/brightness boost in GLSL, and composites overlapping neighbor cells in exact row-major painter order so `ROW_ADVANCE = 8.2 < CELL_HEIGHT = 10` never clips tall or wide glyphs.
4. **Damped Motion & Snapshots**: Pointer drag, pinch-zoom, and wheel zoom smoothly interpolate via exponential damping (`1 - exp(-22·dt)`), with decaying rotational inertia on release (cancelled if the pointer pauses `> 65ms` before lifting). Postcard exports (`captureSnapshot`) render into a temporary offscreen MSAA target and perform a Y-flipped sRGB GPU blit to a readback target so the live screen canvas never resizes or flickers.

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

## ⌨️ Shared ASCII Shading Math (`gpuAsciiPass.ts` & `asciiRenderer.ts`)

Both the live GPU shader (`GpuAsciiPass`) and the offline 2D Canvas rasterizer (`AsciiRenderer`, used for PNG postcards) share the exact same color and glyph mapping (`CELL_WIDTH = 6.4`, `CELL_HEIGHT = 10`, `ROW_ADVANCE = 8.2`):

1. **Perceived Brightness + Dither Noise**:
   $$\text{brightness} = 0.55 \cdot \text{luma} + 0.45 \cdot \max(R, G, B)$$
   where $\text{luma} = (0.2126 R + 0.7152 G + 0.0722 B) / 255$. A deterministic trigonometric dither (`±0.035`) breaks up flat shading bands.
2. **Contrast & Gamma Ramp**: Luminance passes through optional contrast around `0.5`, is gamma-curved ($\text{value}^{0.72}$), and maps onto the 9-character ramp:
   ```text
   .:-=+*#%@
   ```
3. **Vivid Color Boost**: Boosts channel saturation (`1.38×` desktop / `1.40×` mobile portrait from channel average) and brightness (`1.25×`–`1.30×`) so thin monospace glyphs remain vibrant against the `#000` canvas.
