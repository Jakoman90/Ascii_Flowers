# 💐 Bouquet Layout & Collision Optimization

<p>
  <img src="https://img.shields.io/badge/Packing-Tangent%20Circles-7da884?style=flat-square" alt="Tangent Circle Packing" />
  <img src="https://img.shields.io/badge/Roll-Gear%20Meshing-c9a7eb?style=flat-square" alt="Gear Meshing" />
  <img src="https://img.shields.io/badge/Petals-Adaptive%20Cupping-f0b67f?style=flat-square" alt="Adaptive Cupping" />
</p>

This module (`src/flowers/bouquet/`) handles bouquet selection, adaptive sizing, 2D tangent circle packing, 3D dome projection, and petal-level collision avoidance. Its goal is to arrange heterogeneous flower species into a dense, organic, hand-tied dome without unsightly petal clipping or stem crisscrossing.

## Files

- `config.ts` — Tunable geometric constants and `BOUQUET_PRESETS` (`default`, `conservative`, `intermediate`, `closed`).
- `layout.ts` — `createMixedBouquetMap`, tangent circle packer, 3D dome builder, gear-meshing optimizer, and adaptive petal cupping.
- `selection.ts` — UI selection model (`BouquetSelection`) and `localStorage` persistence.

---

## 1. Crown Measurement & Packing Radius

Before placing any flower, its actual 3D horizontal footprint is measured rather than guessed from a fixed constant (`buildGeneratedFlower` in `layout.ts`):

1. **Crown Radius (`crownRadius`)**: Computed by `generator.calculateCrownRadius(scaledPetals, closure)` (or fallback `computeCrownRadius`), which walks the bent petal spine (`computePetalHorizontalReach` or `calculateGridCrownRadius`) at the active `corollaClosure`.
2. **Packing Radius**:
   $$\text{packingRadius} = \text{crownRadius} \times \text{spacingMultiplier} \times \text{PACKING\_TIGHTNESS}$$
   where `PACKING_TIGHTNESS = 0.65` allows light, natural petal shingling at the outer rim while protecting the core.
3. **Minimum Pairwise Distance**:
   $$d_{\min}(i, j) = r_i + r_j + \text{CROWN\_GAP}$$
   Any candidate center $(x, y)$ is rejected by `isValidTangentCandidate` if $\sqrt{(x - x_k)^2 + (y - y_k)^2} < d_{\min}(k, \text{cand}) - 10^{-2}$ for any already-placed flower $k$.

---

## 2. Three-Phase Tangent Circle Packing (`layout.ts`)

Flowers are placed in strict role priority (`hero` → `secondary` → `filler`) inside a target circle of radius `TARGET_BOUQUET_RADIUS = 455` (layout px):

### 🌹 Phase 1: Hero Flowers
- Hero entries are generated, shuffled deterministically, and placed first near the origin `(0, 0)`.
- **Special 2-Hero Case**: Placed symmetrically across `baseAngle` at distances $0.48 \cdot d_{\min}$ and $0.52 \cdot d_{\min}$ with slight height offsets (`+0.04`, `-0.02`) so two focal blooms balance each other cleanly.
- **1 or 3+ Heroes**: Placed sequentially via `findBestTangentPosition`.

### 🌷 Phase 2 & 3: Adaptive Secondary & Filler Tiers
- **Secondary** flowers fill up to `targetRadius - SECONDARY_RADIUS_INSET` (`455 - 15 = 440` px), reserving the outer perimeter for fillers.
- **Filler** flowers fill up to `targetRadius + FILLER_RADIUS_OUTSET` (`455 + 20 = 475` px) to close perimeter gaps.
- **Multi-Pass Scale Tiers**: When an adaptive filler entry can no longer fit at its current size without exceeding `roleRadiusLimit`, `createMixedBouquetMap` advances it to the next smaller scale tier:
  - Native fillers: `NATIVE_FILLER_SCALE_TIERS = [1, 0.8, 0.64]`
  - Role-override fillers (e.g. a poppy used as filler): `FILLER_SCALE_TIERS = [0.72, 0.56]`

### Two-Circle Tangent Candidate Generation (`findBestTangentPosition`)

To pack flowers tightly into interior pockets rather than leaving dead gaps:

1. **Exact Two-Circle Intersections**: For every pair of already-placed flowers $(A, B)$ with required distances $r_A = d_{\min}(A, \text{cand})$ and $r_B = d_{\min}(B, \text{cand})$ and center separation $d = \|B - A\|$:
   If $|r_A - r_B| < d < r_A + r_B$, the law of cosines yields the offset angle:
   $$\cos(\alpha) = \frac{r_A^2 + d^2 - r_B^2}{2 r_A d}$$
   Generating two exact tangent pocket points at $\text{atan2}(\Delta y, \Delta x) \pm \arccos(\cos \alpha)$ at distance $r_A$ from $A$.
2. **24-Step Radial Fallback**: Samples 24 evenly spaced angles around every placed flower at distance $r_A$ (rotated by `baseAngle`).
3. **Pocket Contact Scoring**: Every collision-free candidate is scored by:
   $$\text{score}(x, y) = \sqrt{x^2 + y^2} - \text{contacts}(x, y) \times \text{POCKET\_CONTACT\_BONUS}$$
   where `contacts` counts how many existing flowers lie within $1.03 \times d_{\min}$, and `POCKET_CONTACT_BONUS = 18`. Candidates nestled inside multi-flower pockets score lower and win over open-rim spots.

---

## 3. 3D Dome Projection & Vertical Stagger (`finalizeLayoutsFromPlaced`)

Once 2D positions $(x, y)$ are settled:

1. **Multi-Hero Recentering**: If `heroCount >= 2`, the bounding box midpoint is shifted by `0.65` toward `(0, 0)` so the dome balances over the stem bundle.
2. **Dome Curvature**: Each flower's normalized radial distance $r_{\text{norm}} = \min(1, \frac{\sqrt{x^2 + y^2}}{R_{\max}})$ maps to a smooth dome height:
   $$h_{\text{dome}} = \text{DOME\_RISE}_{\text{scaled}} \cdot (1 - r_{\text{norm}}^{\text{DOME\_EXPONENT}}) + \text{DOME\_BASE\_HEIGHT}$$
   with `DOME_RISE = 1.35`, `DOME_EXPONENT = 1.45`, and `DOME_BASE_HEIGHT = 0.45`.
3. **Graph 2-Coloring Stagger**: Adjacent flowers (within $1.35 \times d_{\min}$) are greedily assigned alternating signs `altSigns[i] ∈ {-1, +1}` to create a micro-elevation stagger (`±0.14` inner, `±0.12` outer) so neighboring corollas layer over one another instead of colliding edge-to-edge.
4. **Outward & Repulsion Tilt** (`threeBouquetScene.ts`):
   - Radial outward tilt: $\theta_{\text{out}} = r_{\text{norm}}^{1.15} \cdot \text{MAX\_OUTWARD\_TILT} \cdot \text{tiltScale}$ (`MAX_OUTWARD_TILT = 0.72`).
   - Inverse-distance neighbor repulsion vector (`repulsionX`, `repulsionZ`) weighted by $1 / \max(d, 30)$ for flowers within `260` px (applied when `ENABLE_REPULSION_TILT` is enabled in `config.ts`).

---

## 4. Petal-Level Collision Avoidance

Even with optimal center placement, large petals can still approach neighboring flowers. Two additional passes resolve this organically:

### Gear-Meshing Roll Optimization (`calculateGearMeshRollAngles`)
Instead of random orientations, each flower samples 12 candidate roll angles $\phi \in [0, \frac{\pi}{3})$ in $5^\circ$ increments (`step * Math.PI / 36`). For each nearby neighbor $j$ (within $0.95 \times (R_i + R_j)$), it computes the minimum angular distance between any petal tip and the neighbor's direction vector, weighted by $1 / \max(d_{ij}, 30)$. Maximizing this clearance naturally nests petal lobes into the valleys between neighboring petals—like meshing gears.

### Adaptive Cupping & Curling (`adaptPetalsToCollisions`)
Flowers are sorted by dominance (highest elevation first, then closest to center). For each overlapping pair (`centerDistance < R_dom + R_sub`), layout-space petal AABBs are compared using `computeFlatOverlapRatio`. When overlap exceeds `0.16`:
- Instead of truncating petal length (which stunts the flower), outer-shell petals facing a neighbor increase their **cupping** (`petal.cup`, up to `1.85`) and **curling** (`petal.curl`, up to `1.65`) when `ENABLE_DIRECTIONAL_CUPPING` is active.
- This contracts the horizontal bounding footprint naturally while preserving full surface area.

> [!TIP]
> All layout parameters (`PACKING_TIGHTNESS`, `DOME_RISE`, `MAX_OUTWARD_TILT`, `ENABLE_GEAR_MESHING`) are centralized in `config.ts` for rapid tuning.

---

## 5. 🌿 Cohesive Stem Bundle Ordering

To prevent stems from crisscrossing underneath the dome, each flower's stem base (`stemBaseX`, `stemBaseZ`) preserves the exact radial angle `atan2(y, x)` (±`0.08` rad jitter) of its bloom, mapped onto concentric rings scaled by `STEM_BUNDLE_BASE_RADIUS = 18` and $\sqrt{N / 17}$ across `radialShell ∈ {0, 1, 2}` (`0`, `0.55`, `1.0`).
