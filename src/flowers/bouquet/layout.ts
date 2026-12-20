import { getFlowerModule } from "../catalog.ts";
import {
  calculateDominantBottomShell,
  computeCrownRadius,
  updateFlowerBoundingRadius,
} from "../core/geometry.ts";
import { SeededRandom } from "../core/random.ts";
import type {
  BouquetEntry,
  BouquetFlowerRole,
  FlowerGenerator,
  FlowerMap,
  MixedBouquetOptions,
  Point,
} from "../core/types.ts";
import {
  BOUQUET_PRESETS,
  CROWN_GAP,
  DIRECTIONAL_CUPPING_STRENGTH,
  DOME_BASE_HEIGHT,
  DOME_EXPONENT,
  DOME_RISE,
  ENABLE_DIRECTIONAL_CUPPING,
  ENABLE_GEAR_MESHING,
  ENABLE_SHELL_TUCKING,
  FILLER_HEIGHT_OFFSET,
  FILLER_RADIUS_OUTSET,
  FILLER_SCALE_MULTIPLIER,
  FILLER_SCALE_TIERS,
  FLOWER_COUNT,
  MAX_ADAPTIVE_FLOWERS_PER_ENTRY,
  MAX_TUCK_BEND,
  NATIVE_FILLER_SCALE_TIERS,
  PACKING_TIGHTNESS,
  PETAL_SCALE,
  POCKET_CONTACT_BONUS,
  SECONDARY_PROMOTION_SCALE_MULTIPLIER,
  SECONDARY_RADIUS_INSET,
  SELECTED_BOUQUET_PRESET,
  STEM_BUNDLE_BASE_RADIUS,
  TARGET_BOUQUET_RADIUS,
  TUCK_MARGIN,
} from "./config.ts";
import type { BouquetPreset } from "./config.ts";

interface BouquetLayout {
  x: number;
  y: number;
  stemX: number;
  z: number;
  height: number;
  stemBaseX: number;
  stemBaseZ: number;
  radialShell: 0 | 1 | 2;
  bouquetRadius: number;
}

interface GeneratedFlower {
  map: FlowerMap;
  role: BouquetFlowerRole;
  scale: number;
  spacingMultiplier: number;
  heightOffset: number;
  closure: number;
  crownRadius: number;
  packingRadius: number;
}

interface PlacedFlower {
  x: number;
  y: number;
  packingRadius: number;
}

function renderBouquet(
  map: FlowerMap,
  generators: ReadonlyMap<string, FlowerGenerator>,
  size = 1000,
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the bouquet canvas context.");
  }
  context.fillStyle = "#000";
  context.fillRect(0, 0, size, size);

  const flowers = [...(map.bouquet ?? [map])].sort(
    (first, second) => first.center.y - second.center.y,
  );
  for (const flower of flowers) {
    const flowerGenerator = generators.get(flower.type);
    if (!flowerGenerator?.renderLayer) {
      throw new Error(
        `Flower generator "${flower.type}" must support render layers for bouquets.`,
      );
    }
    for (const layer of ["stem", "petals", "center"] as const) {
      const layerCanvas = document.createElement("canvas");
      layerCanvas.width = size;
      layerCanvas.height = size;
      const layerContext = layerCanvas.getContext("2d");
      if (!layerContext) {
        throw new Error("Unable to create the bouquet layer context.");
      }
      const layerImage = flowerGenerator.renderLayer(flower, layer, size);
      if (layer === "center" && flowerGenerator.bouquetCenterScale) {
        const sourceCanvas = document.createElement("canvas");
        sourceCanvas.width = size;
        sourceCanvas.height = size;
        sourceCanvas.getContext("2d")?.putImageData(layerImage, 0, 0);
        const centerScale = flowerGenerator.bouquetCenterScale;
        layerContext.save();
        layerContext.translate(
          flower.center.x * (size / 1000),
          flower.center.y * (size / 1000),
        );
        layerContext.scale(centerScale, centerScale);
        layerContext.translate(
          -flower.center.x * (size / 1000),
          -flower.center.y * (size / 1000),
        );
        layerContext.drawImage(sourceCanvas, 0, 0);
        layerContext.restore();
      } else {
        layerContext.putImageData(layerImage, 0, 0);
      }
      context.drawImage(layerCanvas, 0, 0);
    }
  }

  return context.getImageData(0, 0, size, size);
}

function translateMap(
  map: FlowerMap,
  layout: BouquetLayout,
  depth: number,
  scale: number,
): FlowerMap {
  const targetCenterX = 500 + layout.x;
  const targetCenterY = 500 + layout.y;
  const translatePoint = (point: Point): Point => ({
    x: targetCenterX + (point.x - map.center.x) * scale,
    y: targetCenterY + (point.y - map.center.y) * scale,
  });

  return {
    ...map,
    center: { x: targetCenterX, y: targetCenterY },
    boundingRadius: map.boundingRadius * scale,
    depth,
    petals: map.petals.map((petal) => ({
      ...petal,
      center: translatePoint(petal.center),
      length: petal.length * scale,
      width: petal.width * scale,
      visible: true,
    })),
    stem: {
      ...map.stem,
      start: translatePoint(map.stem.start),
      control1: translatePoint(map.stem.control1),
      control2: translatePoint(map.stem.control2),
      end: translatePoint(map.stem.end),
    },
  };
}

function minPairDistance(
  firstPackingRadius: number,
  secondPackingRadius: number,
): number {
  return firstPackingRadius + secondPackingRadius + CROWN_GAP;
}

function shuffleInPlace<T>(items: T[], random: SeededRandom): void {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = random.integer(0, index + 1);
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
}

function isValidTangentCandidate(
  placed: readonly PlacedFlower[],
  x: number,
  y: number,
  candidatePackingRadius: number,
): boolean {
  for (let i = 0; i < placed.length; i += 1) {
    const existing = placed[i];
    const dx = x - existing.x;
    const dy = y - existing.y;
    const minDist =
      minPairDistance(existing.packingRadius, candidatePackingRadius) - 1e-2;
    if (minDist > 0 && dx * dx + dy * dy < minDist * minDist) {
      return false;
    }
  }
  return true;
}

/**
 * Number of already-placed flowers a candidate touches (within 3% of the
 * minimum pair distance). Higher counts mean the candidate nests in a pocket.
 */
function countTangentContacts(
  placed: readonly PlacedFlower[],
  x: number,
  y: number,
  candidatePackingRadius: number,
): number {
  let contacts = 0;
  for (let i = 0; i < placed.length; i += 1) {
    const existing = placed[i];
    const dx = x - existing.x;
    const dy = y - existing.y;
    const maxContactDist =
      minPairDistance(existing.packingRadius, candidatePackingRadius) * 1.03;
    if (dx * dx + dy * dy <= maxContactDist * maxContactDist) {
      contacts += 1;
    }
  }
  return contacts;
}

/**
 * Finds the collision-free position tangent to already-placed flowers that
 * sits closest to the bouquet center `(0, 0)`, filling interior pockets first.
 */
function findBestTangentPosition(
  placed: readonly PlacedFlower[],
  candidatePackingRadius: number,
  baseAngle: number,
): { x: number; y: number } {
  if (placed.length === 0) {
    return { x: 0, y: 0 };
  }

  const candidates: { x: number; y: number }[] = [];

  for (let a = 0; a < placed.length; a += 1) {
    const ra = minPairDistance(placed[a].packingRadius, candidatePackingRadius);
    for (let b = a + 1; b < placed.length; b += 1) {
      const rb = minPairDistance(
        placed[b].packingRadius,
        candidatePackingRadius,
      );
      const dx = placed[b].x - placed[a].x;
      const dy = placed[b].y - placed[a].y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-3 || dist >= ra + rb || dist <= Math.abs(ra - rb)) {
        continue;
      }
      const cosAngle = (ra * ra + dist * dist - rb * rb) / (2 * ra * dist);
      if (cosAngle < -1 || cosAngle > 1) {
        continue;
      }
      const baseDir = Math.atan2(dy, dx);
      const offsetAngle = Math.acos(Math.max(-1, Math.min(1, cosAngle)));
      candidates.push(
        {
          x: placed[a].x + Math.cos(baseDir + offsetAngle) * ra,
          y: placed[a].y + Math.sin(baseDir + offsetAngle) * ra,
        },
        {
          x: placed[a].x + Math.cos(baseDir - offsetAngle) * ra,
          y: placed[a].y + Math.sin(baseDir - offsetAngle) * ra,
        },
      );
    }
  }

  for (let a = 0; a < placed.length; a += 1) {
    const ra = minPairDistance(placed[a].packingRadius, candidatePackingRadius);
    for (let step = 0; step < 24; step += 1) {
      const angle = baseAngle + (step * Math.PI * 2) / 24;
      candidates.push({
        x: placed[a].x + Math.cos(angle) * ra,
        y: placed[a].y + Math.sin(angle) * ra,
      });
    }
  }

  let best: { x: number; y: number } | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    if (
      !isValidTangentCandidate(
        placed,
        candidate.x,
        candidate.y,
        candidatePackingRadius,
      )
    ) {
      continue;
    }
    const score =
      Math.hypot(candidate.x, candidate.y) -
      countTangentContacts(placed, candidate.x, candidate.y, candidatePackingRadius) *
        POCKET_CONTACT_BONUS;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (!best) {
    throw new Error("Unable to place bouquet flower without collision.");
  }
  return best;
}

function finalizeLayoutsFromPlaced(
  seed: number,
  placed: PlacedFlower[],
  flowers: readonly GeneratedFlower[],
): BouquetLayout[] {
  const random = new SeededRandom(seed ^ 0x6d2b79f5);
  const heroCount = flowers.filter((flower) => flower.role === "hero").length;

  // Gently recenter multi-hero layouts so the dome sits balanced over the stem bundle
  if (heroCount >= 2 && placed.length > 0) {
    const xs = placed.map((point) => point.x);
    const ys = placed.map((point) => point.y);
    const centerOffsetX = (Math.min(...xs) + Math.max(...xs)) * 0.5 * 0.65;
    const centerOffsetY = (Math.min(...ys) + Math.max(...ys)) * 0.5 * 0.65;
    for (const point of placed) {
      point.x -= centerOffsetX;
      point.y -= centerOffsetY;
    }
  }

  const maxPosRadius = Math.max(
    300,
    ...placed.map((point) => Math.hypot(point.x, point.y)),
  );

  // Graph 2-coloring for alternating vertical height stagger across adjacent neighbors
  const altSigns = new Array<number>(placed.length).fill(1);
  for (let i = 1; i < placed.length; i += 1) {
    let neighborBalance = 0;
    for (let j = 0; j < i; j += 1) {
      const dist = Math.hypot(placed[i].x - placed[j].x, placed[i].y - placed[j].y);
      if (
        dist <
        minPairDistance(placed[i].packingRadius, placed[j].packingRadius) * 1.35
      ) {
        neighborBalance += altSigns[j];
      }
    }
    altSigns[i] = neighborBalance >= 0 ? -1 : 1;
  }

  const scaledDomeRise = DOME_RISE * Math.min(1.35, Math.max(1, maxPosRadius / 345));
  const bundleBaseScale = Math.sqrt(Math.max(1, placed.length) / FLOWER_COUNT);

  return placed.map((pt, index) => {
    const posRadius = Math.hypot(pt.x, pt.y);
    const normR = Math.min(1, posRadius / maxPosRadius);
    const baseDomeHeight = scaledDomeRise * (1 - normR ** DOME_EXPONENT) + DOME_BASE_HEIGHT;
    const isHero = flowers[index].role === "hero";
    const altOffset = isHero
      ? 0.12
      : altSigns[index] * (normR < 0.65 ? 0.14 : 0.12);
    const radialShell: 0 | 1 | 2 = posRadius < 80 ? 0 : normR < 0.60 ? 1 : 2;
    const domeHeight = baseDomeHeight + altOffset;

    // Keep stems ordered radially inside a tight cohesive bundle instead of crisscrossing
    const radialAngle = Math.atan2(pt.y, pt.x) + random.range(-0.08, 0.08);
    const tierBundleFrac = radialShell === 0 ? 0 : radialShell === 1 ? 0.55 : 1;
    const baseRingRadius =
      radialShell === 0
        ? 0
        : STEM_BUNDLE_BASE_RADIUS * bundleBaseScale * tierBundleFrac +
          random.range(-2.5, 2.5);

    return {
      x: pt.x,
      y: pt.y,
      stemX: pt.x * 0.04 + random.range(-3, 3),
      z: 0,
      height: domeHeight + random.range(-0.02, 0.02),
      stemBaseX: 500 + Math.cos(radialAngle) * baseRingRadius,
      stemBaseZ: 500 + Math.sin(radialAngle) * baseRingRadius,
      radialShell,
      bouquetRadius: maxPosRadius,
    };
  });
}

/**
 * Solution 2: Rotazione di fase ("Incastro a ingranaggio" / Gear-meshing).
 * Evaluates candidate roll angles for each flower in the bouquet to ensure
 * its petal lobes naturally nest into the valleys between adjacent flowers,
 * rather than colliding tip-to-tip.
 */
function calculateGearMeshRollAngles(
  layouts: BouquetLayout[],
  flowers: FlowerMap[],
  crownRadii: number[],
): number[] {
  const rollAngles: number[] = new Array(layouts.length).fill(0);

  for (let i = 0; i < layouts.length; i += 1) {
    if (layouts[i].x === 0 && layouts[i].y === 0) {
      rollAngles[i] = 0;
      continue;
    }

    // Identify nearby neighbor flowers scaled by actual crown sizes
    const neighbors: { angle: number; dist: number }[] = [];
    for (let j = 0; j < layouts.length; j += 1) {
      if (i === j) continue;
      const dx = layouts[j].x - layouts[i].x;
      const dy = layouts[j].y - layouts[i].y;
      const dist = Math.hypot(dx, dy);
      const maxNeighborDist = ((crownRadii[i] ?? 120) + (crownRadii[j] ?? 120)) * 0.95;
      if (dist < maxNeighborDist) {
        neighbors.push({
          angle: Math.atan2(dy, dx),
          dist,
        });
      }
    }

    if (neighbors.length === 0) {
      rollAngles[i] = 0;
      continue;
    }

    const petals = flowers[i].petals;
    let bestAngle = 0;
    let maxClearance = -Number.MAX_VALUE;

    // Sample candidate roll rotations within one petal period [0, 60 deg) at 5 deg steps
    for (let step = 0; step < 12; step += 1) {
      const candidateRoll = (step * Math.PI) / 36;
      let totalClearance = 0;

      for (const neighbor of neighbors) {
        const weight = 1 / Math.max(neighbor.dist, 30);
        let minDiff = Math.PI;

        for (const petal of petals) {
          const petalWorldAngle =
            -(candidateRoll + petal.angle) % (Math.PI * 2);
          let diff = Math.abs(petalWorldAngle - neighbor.angle);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff < minDiff) minDiff = diff;
        }

        // We want petals pointing away from the neighbor vector (towards pi/6 = valleys)
        totalClearance += minDiff * weight;
      }

      if (totalClearance > maxClearance) {
        maxClearance = totalClearance;
        bestAngle = candidateRoll;
      }
    }

    rollAngles[i] = bestAngle;
  }

  return rollAngles;
}

/**
 * Solution 3: Chiusura a calice (Cupping) e curvatura adattiva.
 * When two petals on similar elevations collide, instead of artificially shrinking
 * their length (which stunts the flower), we increase their vertical cupping and curling.
 * This naturally contracts their horizontal bounding profile while preserving full
 * visual surface area and organic petal richness.
 */
interface FlatPetalBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  area: number;
}

function writePetalBounds(
  petal: FlowerMap["petals"][number],
  out: FlatPetalBounds,
): void {
  const axisX = Math.cos(petal.angle);
  const axisY = Math.sin(petal.angle);
  const axialExtent =
    petal.length *
    (1 + Math.abs(petal.cup) * 0.035 + Math.abs(petal.edgeNoise[0]));
  const lateralExtent = petal.width * (0.84 + Math.abs(petal.curl) * 0.12);
  const extentX = Math.hypot(axisX * axialExtent, axisY * lateralExtent);
  const extentY = Math.hypot(axisY * axialExtent, axisX * lateralExtent);
  out.minX = petal.center.x - extentX;
  out.minY = petal.center.y - extentY;
  out.maxX = petal.center.x + extentX;
  out.maxY = petal.center.y + extentY;
  out.area = Math.max(1, 4 * extentX * extentY);
}

function computeFlatOverlapRatio(a: FlatPetalBounds, b: FlatPetalBounds): number {
  if (a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY) {
    return 0;
  }
  const overlapW = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const overlapH = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  if (overlapW <= 0 || overlapH <= 0) return 0;
  return (overlapW * overlapH) / Math.min(a.area, b.area);
}

function adaptPetalsToCollisions(flowers: FlowerMap[]): void {
  const dominanceOrder = flowers
    .map((flower, index) => ({ flower, index }))
    .sort((first, second) => {
      const firstHeight = first.flower.sceneOffset?.y ?? 0;
      const secondHeight = second.flower.sceneOffset?.y ?? 0;
      if (secondHeight !== firstHeight) {
        return secondHeight - firstHeight;
      }
      const firstRadius = Math.hypot(
        first.flower.center.x - 500,
        first.flower.center.y - 500,
      );
      const secondRadius = Math.hypot(
        second.flower.center.x - 500,
        second.flower.center.y - 500,
      );
      return firstRadius - secondRadius;
    });

  // Precompute zero-allocation 2D AABBs per petal and cache species crown calculators
  const boundsByPosition: FlatPetalBounds[][] = dominanceOrder.map(({ flower }) =>
    flower.petals.map((petal) => {
      const b: FlatPetalBounds = { minX: 0, minY: 0, maxX: 0, maxY: 0, area: 1 };
      if (petal.visible !== false) {
        writePetalBounds(petal, b);
      }
      return b;
    }),
  );
  const crownCalcByPosition = dominanceOrder.map(
    ({ flower }) => getFlowerModule(flower.type)?.generator.calculateCrownRadius,
  );
  const radiusSynced = new Uint8Array(dominanceOrder.length);

  for (let dominantPosition = 0; dominantPosition < dominanceOrder.length; dominantPosition += 1) {
    const dominant = dominanceOrder[dominantPosition].flower;
    const dominantBoundsList = boundsByPosition[dominantPosition];
    const dominantHeight = dominant.sceneOffset?.y ?? 0;
    const dominantShell = dominant.sceneOffset?.radialShell ?? 0;

    for (let nonDominantPosition = dominantPosition + 1; nonDominantPosition < dominanceOrder.length; nonDominantPosition += 1) {
      const nonDominant = dominanceOrder[nonDominantPosition].flower;
      const nonDominantHeight = nonDominant.sceneOffset?.y ?? 0;
      const nonDominantShell = nonDominant.sceneOffset?.radialShell ?? 0;

      const dxCenter = dominant.center.x - nonDominant.center.x;
      const dyCenter = dominant.center.y - nonDominant.center.y;
      const radiusSum = dominant.boundingRadius + nonDominant.boundingRadius;
      if (dxCenter * dxCenter + dyCenter * dyCenter >= radiusSum * radiusSum) {
        continue;
      }

      const heightDifference = dominantHeight - nonDominantHeight;
      const radialShellDifference = Math.abs(
        dominantShell - nonDominantShell,
      );
      const nonDominantBoundsList = boundsByPosition[nonDominantPosition];
      let radiusMutated = false;

      for (let pIdx = 0; pIdx < nonDominant.petals.length; pIdx += 1) {
        const petal = nonDominant.petals[pIdx];
        if (petal.visible === false) {
          continue;
        }
        const petalBounds = nonDominantBoundsList[pIdx];
        let closestOverlap = 0;

        for (let dIdx = 0; dIdx < dominant.petals.length; dIdx += 1) {
          const dominantPetal = dominant.petals[dIdx];
          if (dominantPetal.visible === false) {
            continue;
          }
          const ratio = computeFlatOverlapRatio(
            petalBounds,
            dominantBoundsList[dIdx],
          );
          if (ratio > closestOverlap) {
            closestOverlap = ratio;
          }
        }

        if (closestOverlap <= 0.16) {
          continue;
        }

        if (
          heightDifference >= TUCK_MARGIN ||
          radialShellDifference >= 1
        ) {
          const radialDistance = Math.hypot(
            petal.center.x - dominant.center.x,
            petal.center.y - dominant.center.y,
          );
          const corollaRadius = dominant.boundingRadius;
          const shellLimit = calculateDominantBottomShell(
            dominantHeight,
            radialDistance,
            corollaRadius,
          );
          const shellPressure = Math.max(
            0,
            nonDominantHeight - shellLimit,
          );
          if (ENABLE_SHELL_TUCKING) {
            const prevTuck = petal.tuckBend ?? 0;
            const nextTuck = Math.min(
              MAX_TUCK_BEND,
              Math.max(
                prevTuck,
                closestOverlap * (0.7 + Math.min(0.3, shellPressure)),
              ),
            );
            if (nextTuck !== prevTuck) {
              petal.tuckBend = nextTuck;
              radiusMutated = true;
            }
          }
        } else {
          const direction = Math.atan2(
            dominant.center.y - nonDominant.center.y,
            dominant.center.x - nonDominant.center.x,
          );
          const roll = nonDominant.sceneOffset?.rollAngle ?? 0;
          const petalFacingNeighbor =
            Math.cos(-(petal.angle + roll) - direction) > 0.35;

          if (petalFacingNeighbor && ENABLE_DIRECTIONAL_CUPPING) {
            const outwardDirection = Math.atan2(
              nonDominant.center.y - 500,
              nonDominant.center.x - 500,
            );
            const petalFacingOutward =
              Math.cos(-(petal.angle + roll) - outwardDirection) > 0.35;
            if (
              nonDominantShell === 2 &&
              petalFacingOutward
            ) {
              const prevCup = petal.cup;
              const prevCurl = petal.curl;
              petal.cup = Math.min(
                1.85,
                petal.cup +
                  closestOverlap *
                    DIRECTIONAL_CUPPING_STRENGTH,
              );
              petal.curl = Math.min(
                1.65,
                petal.curl + closestOverlap * 0.14,
              );
              if (petal.cup !== prevCup || petal.curl !== prevCurl) {
                writePetalBounds(petal, petalBounds);
                radiusMutated = true;
              }
            }
          }
        }
      }

      if (!radiusSynced[nonDominantPosition] || radiusMutated) {
        updateFlowerBoundingRadius(
          nonDominant,
          crownCalcByPosition[nonDominantPosition],
        );
        radiusSynced[nonDominantPosition] = 1;
      }
    }
  }
}

function computeFlowerClosure(
  rawFlower: FlowerMap,
  seed: number,
  index: number,
  tuning: BouquetPreset,
): number {
  const flowerSeed = rawFlower.seed ?? (seed + index * 7919);
  const flowerRandom = new SeededRandom(flowerSeed ^ 0x4f7b2319);
  return (
    tuning.closure *
    (1 + flowerRandom.range(-tuning.closureVariation, tuning.closureVariation))
  );
}

function buildGeneratedFlower(
  seed: number,
  generationIndex: number,
  generator: FlowerGenerator,
  tuning: BouquetPreset,
  roleOverride?: BouquetFlowerRole,
  scaleMultiplierOverride?: number,
): GeneratedFlower {
  const profile = generator.bouquetProfile;
  const role = roleOverride ?? profile?.role ?? "secondary";
  const isRoleOverrideFiller = role === "filler" && profile?.role !== "filler";
  const isPromotedSecondary = role === "secondary" && profile?.role === "filler";
  const baseScale = profile?.scale ?? PETAL_SCALE;
  const scale = isRoleOverrideFiller
    ? baseScale * (scaleMultiplierOverride ?? FILLER_SCALE_MULTIPLIER)
    : isPromotedSecondary
    ? baseScale * (scaleMultiplierOverride ?? SECONDARY_PROMOTION_SCALE_MULTIPLIER)
    : role === "filler"
    ? baseScale * (scaleMultiplierOverride ?? 1)
    : baseScale;
  const spacingMultiplier = profile?.spacingMultiplier ?? 1;
  const heightOffset =
    (profile?.heightOffset ?? 0) +
    (isRoleOverrideFiller ? FILLER_HEIGHT_OFFSET : 0);
  const map = generator.createMap(seed + (generationIndex + 1) * 7919);
  const closure = computeFlowerClosure(map, seed, generationIndex, tuning);

  const scaledPetals = map.petals.map((p) => ({
    ...p,
    length: p.length * scale,
    width: p.width * scale,
  }));
  const crownRadius = generator.calculateCrownRadius
    ? generator.calculateCrownRadius(scaledPetals, closure)
    : computeCrownRadius({ ...map, petals: scaledPetals }, closure);
  const packingRadius = crownRadius * spacingMultiplier * PACKING_TIGHTNESS;

  return {
    map,
    role,
    scale,
    spacingMultiplier,
    heightOffset,
    closure,
    crownRadius,
    packingRadius,
  };
}

function assembleBouquetFromPlaced(
  seed: number,
  placed: PlacedFlower[],
  acceptedFlowers: readonly GeneratedFlower[],
  tuning: BouquetPreset,
): FlowerMap {
  const layouts = finalizeLayoutsFromPlaced(seed, placed, acceptedFlowers).map(
    (layout) => ({
      ...layout,
      x: layout.x * tuning.distanceMultiplier,
      y: layout.y * tuning.distanceMultiplier,
      stemX: layout.stemX * tuning.distanceMultiplier,
      bouquetRadius: layout.bouquetRadius * tuning.distanceMultiplier,
    }),
  );

  const flowers = layouts.map((layout, index) =>
    translateMap(
      acceptedFlowers[index].map,
      layout,
      index,
      acceptedFlowers[index].scale,
    ),
  );
  const crownRadii = acceptedFlowers.map((flower) => flower.crownRadius);
  const stemBaseX = 500;

  const rollAngles =
    tuning.gearMeshing && ENABLE_GEAR_MESHING
      ? calculateGearMeshRollAngles(layouts, flowers, crownRadii)
      : new Array<number>(flowers.length).fill(0);

  for (const [index, flower] of flowers.entries()) {
    const layout = layouts[index];
    const startX = flower.stem.start.x;
    const targetX = stemBaseX + layout.stemX;
    flower.stem.control1.x = targetX + (startX - targetX) * 0.42;
    flower.stem.control2.x =
      targetX + (flower.stem.end.x - targetX) * 0.18;
    flower.stem.start.x = flower.center.x;
    flower.stem.start.y = flower.center.y + 32;
    flower.stem.end.x = targetX;
    flower.stem.control1.y = Math.max(flower.stem.control1.y, 620);
    flower.stem.control2.y = Math.max(flower.stem.control2.y, 830);
    flower.stem.end.y = 982;
    for (const petal of flower.petals) {
      petal.corollaClosure = acceptedFlowers[index].closure;
    }
    let repulsionX = 0;
    let repulsionZ = 0;
    for (let neighborIndex = 0; neighborIndex < flowers.length; neighborIndex += 1) {
      if (neighborIndex === index) {
        continue;
      }
      const neighbor = flowers[neighborIndex];
      const dx = flower.center.x - neighbor.center.x;
      const dz = flower.center.y - neighbor.center.y;
      const distance = Math.hypot(dx, dz);
      if (distance > 1 && distance < 260) {
        const weight = 1 / Math.max(distance, 30);
        repulsionX += dx * weight;
        repulsionZ += dz * weight;
      }
    }
    const repulsionLength = Math.hypot(repulsionX, repulsionZ);
    if (repulsionLength > 0) {
      repulsionX /= repulsionLength;
      repulsionZ /= repulsionLength;
    }
    flower.sceneOffset = {
      x: 0,
      y: layout.height + acceptedFlowers[index].heightOffset,
      z: layout.z,
      stemBaseX: layout.stemBaseX,
      stemBaseZ: layout.stemBaseZ,
      rollAngle: rollAngles[index],
      repulsionX,
      repulsionZ,
      tiltScale: tuning.tiltScale,
      radialShell: layout.radialShell,
      bouquetRadius: layout.bouquetRadius,
    };
  }

  // Organically cup colliding petals rather than stunting them
  adaptPetalsToCollisions(flowers);

  const representative = flowers[flowers.length - 1];
  if (!representative) {
    throw new Error("A bouquet must contain at least one flower.");
  }

  return {
    ...representative,
    bouquet: flowers,
    depth: 0,
  };
}

export function createBouquetMap(
  seed: number,
  flowerGenerator: FlowerGenerator,
  flowerCount = FLOWER_COUNT,
  tuningOverride?: Partial<BouquetPreset>,
): FlowerMap {
  return createMixedBouquetMap(
    seed,
    [{ generator: flowerGenerator, count: flowerCount }],
    undefined,
    tuningOverride,
  );
}

export function createMixedBouquetMap(
  seed: number,
  entries: readonly BouquetEntry[],
  options?: MixedBouquetOptions,
  tuningOverride?: Partial<BouquetPreset>,
): FlowerMap {
  const activePreset = BOUQUET_PRESETS[SELECTED_BOUQUET_PRESET];
  const tuning: BouquetPreset = { ...activePreset, ...tuningOverride };
  const random = new SeededRandom(seed ^ 0x6d2b79f5);
  const baseAngle = random.range(0, Math.PI * 2);
  const targetRadius = options?.targetRadius ?? TARGET_BOUQUET_RADIUS;

  const roleRank: Record<BouquetFlowerRole, number> = {
    hero: 0,
    secondary: 1,
    filler: 2,
  };
  const orderedEntries = [...entries].sort(
    (first, second) =>
      roleRank[first.role ?? first.generator.bouquetProfile?.role ?? "secondary"] -
      roleRank[second.role ?? second.generator.bouquetProfile?.role ?? "secondary"],
  );

  const placed: PlacedFlower[] = [];
  const acceptedFlowers: GeneratedFlower[] = [];
  let generationCounter = 0;

  // === Phase 1: Generate & place all hero entries first ===
  const heroEntries = orderedEntries.filter(
    (entry) =>
      (entry.role ?? entry.generator.bouquetProfile?.role ?? "secondary") ===
      "hero",
  );
  const heroFlowers: GeneratedFlower[] = [];
  for (const entry of heroEntries) {
    const count = entry.count ?? 1;
    if (count < 1 || !Number.isInteger(count)) {
      throw new Error(
        `Bouquet entry "${entry.generator.type}" must have a positive integer count.`,
      );
    }
    for (let index = 0; index < count; index += 1) {
      heroFlowers.push(
        buildGeneratedFlower(seed, generationCounter, entry.generator, tuning, "hero"),
      );
      generationCounter += 1;
    }
  }
  shuffleInPlace(heroFlowers, random);

  if (heroFlowers.length === 2) {
    const heroDistance = minPairDistance(
      heroFlowers[0].packingRadius,
      heroFlowers[1].packingRadius,
    );
    placed.push(
      {
        x: -Math.cos(baseAngle) * heroDistance * 0.48,
        y: -Math.sin(baseAngle) * heroDistance * 0.48,
        packingRadius: heroFlowers[0].packingRadius,
      },
      {
        x: Math.cos(baseAngle) * heroDistance * 0.52,
        y: Math.sin(baseAngle) * heroDistance * 0.52,
        packingRadius: heroFlowers[1].packingRadius,
      },
    );
    heroFlowers[0].heightOffset += 0.04;
    heroFlowers[1].heightOffset -= 0.02;
    acceptedFlowers.push(...heroFlowers);
  } else {
    for (const hero of heroFlowers) {
      const pos = findBestTangentPosition(placed, hero.packingRadius, baseAngle);
      placed.push({ x: pos.x, y: pos.y, packingRadius: hero.packingRadius });
      acceptedFlowers.push(hero);
    }
  }

  // === Phase 2 & 3: Place secondary then filler flowers flush to targetRadius ===
  const remainingEntries = orderedEntries.filter(
    (entry) =>
      (entry.role ?? entry.generator.bouquetProfile?.role ?? "secondary") !==
      "hero",
  );

  for (const placementRole of ["secondary", "filler"] as const) {
    const entryStates = remainingEntries
      .filter(
        (entry) =>
          (entry.role ?? entry.generator.bouquetProfile?.role ?? "secondary") ===
          placementRole,
      )
      .map((entry) => {
        const isAdaptive = entry.count === undefined;
        if (
          !isAdaptive &&
          (entry.count! < 1 || !Number.isInteger(entry.count!))
        ) {
          throw new Error(
            `Bouquet entry "${entry.generator.type}" must have a positive integer count.`,
          );
        }
        const isRoleOverrideFiller =
          placementRole === "filler" &&
          entry.generator.bouquetProfile?.role !== "filler";
        const scaleTiers: readonly (number | undefined)[] =
          isAdaptive && placementRole === "filler"
            ? isRoleOverrideFiller
              ? FILLER_SCALE_TIERS
              : NATIVE_FILLER_SCALE_TIERS
            : [undefined];
        const maxForEntry = isAdaptive
          ? (entry.maxCount ?? MAX_ADAPTIVE_FLOWERS_PER_ENTRY)
          : entry.count!;

        return {
          entry,
          isAdaptive,
          maxForEntry,
          scaleTiers,
          scaleTierIndex: 0,
          placedInEntry: 0,
          done: maxForEntry < 1,
        };
      });

    const roleRadiusLimit =
      placementRole === "filler"
        ? targetRadius + FILLER_RADIUS_OUTSET
        : targetRadius - SECONDARY_RADIUS_INSET;

    while (entryStates.some((state) => !state.done)) {
      let madeProgress = false;
      const blockedEntries: typeof entryStates = [];
      const turnOrder = entryStates.filter((state) => !state.done);
      shuffleInPlace(turnOrder, random);

      for (const state of turnOrder) {
        const candidate = buildGeneratedFlower(
          seed,
          generationCounter,
          state.entry.generator,
          tuning,
          state.entry.role ?? placementRole,
          state.scaleTiers[state.scaleTierIndex],
        );
        generationCounter += 1;
        const pos = findBestTangentPosition(
          placed,
          candidate.packingRadius,
          baseAngle,
        );

        if (
          state.isAdaptive &&
          Math.hypot(pos.x, pos.y) + candidate.packingRadius > roleRadiusLimit
        ) {
          blockedEntries.push(state);
          continue;
        }

        placed.push({
          x: pos.x,
          y: pos.y,
          packingRadius: candidate.packingRadius,
        });
        acceptedFlowers.push(candidate);
        state.placedInEntry += 1;
        madeProgress = true;
        if (state.placedInEntry >= state.maxForEntry) {
          state.done = true;
        }
      }

      if (madeProgress) {
        continue;
      }

      let advancedScaleTier = false;
      for (const state of blockedEntries) {
        if (state.scaleTierIndex + 1 < state.scaleTiers.length) {
          state.scaleTierIndex += 1;
          advancedScaleTier = true;
        } else {
          state.done = true;
        }
      }
      if (!advancedScaleTier) {
        break;
      }
    }
  }

  return assembleBouquetFromPlaced(seed, placed, acceptedFlowers, tuning);
}

export function createMixedBouquetGenerator(
  entries: readonly BouquetEntry[],
  options?: MixedBouquetOptions,
): FlowerGenerator {
  const generators = new Map<string, FlowerGenerator>();
  for (const entry of entries) {
    generators.set(entry.generator.type, entry.generator);
  }
  return {
    type: "mixed-bouquet",
    createMap: (seed) => createMixedBouquetMap(seed, entries, options),
    render: (map, size) => renderBouquet(map, generators, size),
    renderLayer: (map, layer, size) => {
      const generator = generators.get(map.type);
      if (!generator?.renderLayer) {
        throw new Error(
          `Flower generator "${map.type}" must support render layers for bouquets.`,
        );
      }
      return generator.renderLayer(map, layer, size);
    },
  };
}

export function createBouquetGenerator(
  flowerGenerator: FlowerGenerator,
  flowerCount = FLOWER_COUNT,
): FlowerGenerator {
  return createMixedBouquetGenerator([
    { generator: flowerGenerator, count: flowerCount },
  ]);
}
