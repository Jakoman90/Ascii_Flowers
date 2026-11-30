import { SeededRandom } from "./random.ts";
import {
  calculateBoxOverlapRatio,
  calculateDominantBottomShell,
  calculatePetalBounds,
  computeCrownRadius,
  updateFlowerBoundingRadius,
} from "./geometry.ts";
import {
  BOUQUET_PRESETS,
  CROWN_GAP,
  DIRECTIONAL_CUPPING_STRENGTH,
  DOME_BASE_HEIGHT,
  DOME_EXPONENT,
  DOME_RISE,
  ENABLE_GEAR_MESHING,
  ENABLE_DIRECTIONAL_CUPPING,
  ENABLE_SHELL_TUCKING,
  FLOWER_COUNT,
  MAX_TUCK_BEND,
  PACKING_TIGHTNESS,
  PETAL_SCALE,
  SELECTED_BOUQUET_PRESET,
  STEM_BUNDLE_BASE_RADIUS,
  TUCK_MARGIN,
} from "./bouquetConfig.ts";
import type { BouquetPreset } from "./bouquetConfig.ts";
import type {
  BouquetEntry,
  BouquetFlowerRole,
  FlowerGenerator,
  FlowerMap,
  Point,
} from "./types.ts";

interface BouquetLayout {
  x: number;
  y: number;
  stemX: number;
  z: number;
  height: number;
  stemBaseX: number;
  stemBaseZ: number;
  radialShell: 0 | 1 | 2;
}

interface GeneratedFlower {
  map: FlowerMap;
  role: BouquetFlowerRole;
  visualWeight: number;
  scale: number;
  spacingMultiplier: number;
  heightOffset: number;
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

/**
 * Creates optimal flower layouts for the bouquet using adaptive circle-packing.
 *
 * "Measure first, then place": each flower's real crown radius (computed from
 * its actual petal geometry and closure angle) determines the minimum distance
 * between centres. Pairwise spacing is calculated as:
 *   reqDist(i,j) = (crownRadii[i] + crownRadii[j]) * PACKING_TIGHTNESS + CROWN_GAP
 *
 * Flowers are grouped into adaptive circular layers. Each layer's radius and
 * capacity are derived from the measured crowns, rather than fixed flower counts.
 */
function createLayouts(
  seed: number,
  crownRadii: number[],
  spacingMultipliers: number[],
  flowerCount = FLOWER_COUNT,
): BouquetLayout[] {
  const random = new SeededRandom(seed ^ 0x6d2b79f5);
  const effectiveRadii = crownRadii.map(
    (radius, index) => radius * (spacingMultipliers[index] ?? 1),
  );
  const placed: {
    x: number;
    y: number;
    radius: number;
    ring: number;
    positionInRing: number;
  }[] = [
    {
      x: 0,
      y: 0,
      radius: effectiveRadii[0] ?? 120,
      ring: 0,
      positionInRing: 0,
    },
  ];
  let nextFlowerIndex = 1;
  let previousRingRadius = 0;
  let previousRingAverageRadius = effectiveRadii[0] ?? 120;
  let ring = 1;

  const getFlowerRadialDistance = (radius: number): number =>
    ring === 1
      ? ((effectiveRadii[0] ?? 120) + radius) * PACKING_TIGHTNESS + CROWN_GAP
      : previousRingRadius +
        (previousRingAverageRadius + radius) * PACKING_TIGHTNESS +
        CROWN_GAP;

  const getRequiredAngle = (
    first: { radius: number; radialDistance: number },
    second: { radius: number; radialDistance: number },
  ): number => {
    const requiredDistance =
      (first.radius + second.radius) * PACKING_TIGHTNESS + CROWN_GAP;
    const radialDifference = Math.abs(
      first.radialDistance - second.radialDistance,
    );
    if (requiredDistance <= radialDifference) {
      return 0;
    }

    const denominator = 2 * first.radialDistance * second.radialDistance;
    const cosine =
      (first.radialDistance ** 2 +
        second.radialDistance ** 2 -
        requiredDistance ** 2) /
      denominator;
    return Math.acos(Math.max(-1, Math.min(1, cosine)));
  };

  while (nextFlowerIndex < flowerCount) {
    const ringFlowers: {
      index: number;
      radius: number;
      radialDistance: number;
    }[] = [];

    while (nextFlowerIndex < flowerCount) {
      const radius = effectiveRadii[nextFlowerIndex] ?? 120;
      const nextRingFlowers = [
        ...ringFlowers,
        {
          index: nextFlowerIndex,
          radius,
          radialDistance: getFlowerRadialDistance(radius),
        },
      ];
      let requiredAngle = 0;

      if (nextRingFlowers.length > 1) {
        for (let index = 0; index < nextRingFlowers.length; index += 1) {
          const current = nextRingFlowers[index];
          const next =
            nextRingFlowers[(index + 1) % nextRingFlowers.length];
          requiredAngle += getRequiredAngle(current, next);
        }
      }

      if (ringFlowers.length > 0 && requiredAngle > Math.PI * 2) {
        break;
      }

      ringFlowers.push(nextRingFlowers[nextRingFlowers.length - 1]);
      nextFlowerIndex += 1;
    }

    if (ringFlowers.length === 0) {
      throw new Error(`Unable to place bouquet flower at index ${nextFlowerIndex}.`);
    }

    const minimumAngles = ringFlowers.map((flower, index) => {
      const next = ringFlowers[(index + 1) % ringFlowers.length];
      return ringFlowers.length === 1
        ? 0
        : getRequiredAngle(flower, next);
    });
    const angleSteps = [...minimumAngles];
    let remainingAngle =
      Math.PI * 2 - angleSteps.reduce((sum, angle) => sum + angle, 0);

    while (remainingAngle > 1e-6) {
      const expandable = angleSteps
        .map((angle, index) => ({ angle, index }))
        .filter(({ angle }) => angle < Math.PI - 1e-6);
      if (expandable.length === 0) {
        break;
      }
      const share = remainingAngle / expandable.length;
      let distributedAngle = 0;
      for (const { angle, index } of expandable) {
        const addition = Math.min(share, Math.PI - angle);
        angleSteps[index] += addition;
        distributedAngle += addition;
      }
      remainingAngle -= distributedAngle;
    }

    let angle = random.range(0, Math.PI * 2);
    for (let index = 0; index < ringFlowers.length; index += 1) {
      const flower = ringFlowers[index];
      placed.push({
        x: Math.cos(angle) * flower.radialDistance,
        y: Math.sin(angle) * flower.radialDistance,
        radius: flower.radius,
        ring,
        positionInRing: index,
      });
      angle += angleSteps[index];
    }

    previousRingRadius =
      ringFlowers.reduce((sum, flower) => sum + flower.radialDistance, 0) /
      ringFlowers.length;
    previousRingAverageRadius =
      ringFlowers.reduce((sum, flower) => sum + flower.radius, 0) /
      ringFlowers.length;
    ring += 1;
  }

  const maxPosRadius = Math.max(
    300,
    ...placed.map((point) => Math.hypot(point.x, point.y)),
  );

  return placed.map((pt) => {
    const posRadius = Math.hypot(pt.x, pt.y);
    const normR = Math.min(1, posRadius / maxPosRadius);
    // Natural hemispherical dome curve: higher toward the center, sloping smoothly outward
    const baseDomeHeight = DOME_RISE * (1 - normR ** DOME_EXPONENT) + DOME_BASE_HEIGHT;
    const altOffset =
      pt.ring === 0 ? 0.10 : pt.positionInRing % 2 === 0 ? 0.12 : -0.12;
    const radialShell = Math.min(pt.ring, 2) as 0 | 1 | 2;
    const domeHeight = baseDomeHeight + altOffset;
    // Keep stems ordered radially inside a tight cohesive bundle instead of crisscrossing
    const radialAngle = Math.atan2(pt.y, pt.x) + random.range(-0.08, 0.08);
    const tierBundleFrac = pt.ring === 0 ? 0 : pt.ring === 1 ? 0.55 : 1;
    const baseRingRadius =
      pt.ring === 0
        ? 0
        : STEM_BUNDLE_BASE_RADIUS * tierBundleFrac + random.range(-2.5, 2.5);

    return {
      x: pt.x,
      y: pt.y,
      stemX: pt.x * 0.04 + random.range(-3, 3),
      z: 0,
      height: domeHeight + random.range(-0.02, 0.02),
      stemBaseX: 500 + Math.cos(radialAngle) * baseRingRadius,
      stemBaseZ: 500 + Math.sin(radialAngle) * baseRingRadius,
      radialShell,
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
): number[] {
  const rollAngles: number[] = new Array(layouts.length).fill(0);

  for (let i = 0; i < layouts.length; i += 1) {
    if (layouts[i].x === 0 && layouts[i].y === 0) {
      rollAngles[i] = 0;
      continue;
    }

    // Identify nearby neighbor flowers
    const neighbors: { angle: number; dist: number }[] = [];
    for (let j = 0; j < layouts.length; j += 1) {
      if (i === j) continue;
      const dx = layouts[j].x - layouts[i].x;
      const dy = layouts[j].y - layouts[i].y;
      const dist = Math.hypot(dx, dy);
      if (dist < 235) {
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

  for (let dominantPosition = 0; dominantPosition < dominanceOrder.length; dominantPosition += 1) {
    const dominant = dominanceOrder[dominantPosition].flower;
    const dominantHeight = dominant.sceneOffset?.y ?? 0;
    const dominantShell = dominant.sceneOffset?.radialShell ?? 0;

    for (let nonDominantPosition = dominantPosition + 1; nonDominantPosition < dominanceOrder.length; nonDominantPosition += 1) {
      const nonDominant = dominanceOrder[nonDominantPosition].flower;
      const nonDominantHeight = nonDominant.sceneOffset?.y ?? 0;
      const nonDominantShell = nonDominant.sceneOffset?.radialShell ?? 0;

      const centerDistance = Math.hypot(
        dominant.center.x - nonDominant.center.x,
        dominant.center.y - nonDominant.center.y,
      );
      if (
        centerDistance >=
        dominant.boundingRadius + nonDominant.boundingRadius
      ) {
        continue;
      }

      const heightDifference = dominantHeight - nonDominantHeight;
      const radialShellDifference = Math.abs(
        dominantShell - nonDominantShell,
      );

      for (const petal of nonDominant.petals) {
        if (petal.visible === false) {
          continue;
        }
        const petalBounds = calculatePetalBounds(petal);
        let closestOverlap = 0;

        for (const dominantPetal of dominant.petals) {
          if (dominantPetal.visible === false) {
            continue;
          }
          const dominantBounds = calculatePetalBounds(dominantPetal);
          closestOverlap = Math.max(
            closestOverlap,
            calculateBoxOverlapRatio(petalBounds, dominantBounds),
          );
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
            petal.tuckBend = Math.min(
              MAX_TUCK_BEND,
              Math.max(
                petal.tuckBend ?? 0,
                closestOverlap * (0.7 + Math.min(0.3, shellPressure)),
              ),
            );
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
            }

          }
        }
      }

      updateFlowerBoundingRadius(nonDominant);
    }
  }
}

function createBouquetMapFromFlowers(
  seed: number,
  generatedFlowers: GeneratedFlower[],
  tuningOverride?: Partial<BouquetPreset>,
): FlowerMap {
  const activePreset = BOUQUET_PRESETS[SELECTED_BOUQUET_PRESET];
  const tuning: BouquetPreset = { ...activePreset, ...tuningOverride };
  const roleRank: Record<BouquetFlowerRole, number> = {
    hero: 0,
    secondary: 1,
    filler: 2,
  };
  const orderedFlowers = [...generatedFlowers].sort(
    (first, second) =>
      roleRank[first.role] - roleRank[second.role] ||
      second.visualWeight - first.visualWeight,
  );
  const flowerCount = orderedFlowers.length;

  // === PHASE 1: Generate raw flower maps (un-positioned, at origin) ===
  const rawFlowers = orderedFlowers.map((generated) => generated.map);

  // === PHASE 2: Compute closure per flower and crown radius ===
  const closures: number[] = [];
  for (let index = 0; index < flowerCount; index += 1) {
    const flowerSeed = rawFlowers[index].seed ?? (seed + index * 7919);
    const flowerRandom = new SeededRandom(flowerSeed ^ 0x4f7b2319);
    closures.push(
      tuning.closure *
        (1 + flowerRandom.range(-tuning.closureVariation, tuning.closureVariation)),
    );
  }

  // Compute crown radii on each species' scaled flowers.
  const crownRadii: number[] = rawFlowers.map((flower, index) => {
    const scale = orderedFlowers[index].scale;
    const scaledPetals = flower.petals.map((p) => ({
      ...p,
      length: p.length * scale,
      width: p.width * scale,
    }));
    const tempFlower: FlowerMap = { ...flower, petals: scaledPetals };
    return computeCrownRadius(tempFlower, closures[index]);
  });

  // === PHASE 3: Position with adaptive circle-packing ===
  const layouts = createLayouts(
    seed,
    crownRadii,
    orderedFlowers.map((generated) => generated.spacingMultiplier),
    flowerCount,
  ).map((layout) => ({
      ...layout,
      x: layout.x * tuning.distanceMultiplier,
      y: layout.y * tuning.distanceMultiplier,
      stemX: layout.stemX * tuning.distanceMultiplier,
    }));

  // === PHASE 4: Translate raw flowers into their computed positions ===
  const flowers = layouts.map((layout, index) =>
    translateMap(
      rawFlowers[index],
      layout,
      index,
      orderedFlowers[index].scale,
    ),
  );
  const stemBaseX = 500;

  // Calculate gear-meshing roll angles for each flower
  const rollAngles = tuning.gearMeshing && ENABLE_GEAR_MESHING
    ? calculateGearMeshRollAngles(layouts, flowers)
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
    const flowerSeed = flower.seed ?? (seed + index * 7919);
    const flowerRandom = new SeededRandom(flowerSeed ^ 0x4f7b2319);
    const flowerClosure =
      tuning.closure *
      (1 + flowerRandom.range(-tuning.closureVariation, tuning.closureVariation));
    for (const petal of flower.petals) {
      petal.corollaClosure = flowerClosure;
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
      y: layout.height + orderedFlowers[index].heightOffset,
      z: layout.z,
      stemBaseX: layout.stemBaseX,
      stemBaseZ: layout.stemBaseZ,
      rollAngle: rollAngles[index],
      repulsionX,
      repulsionZ,
      tiltScale: tuning.tiltScale,
      radialShell: layout.radialShell,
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
  const profile = flowerGenerator.bouquetProfile;
  const generatedFlowers: GeneratedFlower[] = [];
  for (let index = 0; index < flowerCount; index += 1) {
    generatedFlowers.push({
      map: flowerGenerator.createMap(seed + (index + 1) * 7919),
      role: profile?.role ?? "secondary",
      visualWeight: profile?.visualWeight ?? 1,
      scale: profile?.scale ?? PETAL_SCALE,
      spacingMultiplier: profile?.spacingMultiplier ?? 1,
      heightOffset: profile?.heightOffset ?? 0,
    });
  }
  return createBouquetMapFromFlowers(seed, generatedFlowers, tuningOverride);
}

export function createMixedBouquetMap(
  seed: number,
  entries: readonly BouquetEntry[],
  tuningOverride?: Partial<BouquetPreset>,
): FlowerMap {
  const generatedFlowers: GeneratedFlower[] = [];
  for (const entry of entries) {
    if (entry.count < 1 || !Number.isInteger(entry.count)) {
      throw new Error(
        `Bouquet entry "${entry.generator.type}" must have a positive integer count.`,
      );
    }
    const profile = entry.generator.bouquetProfile;
    for (let index = 0; index < entry.count; index += 1) {
      generatedFlowers.push({
        map: entry.generator.createMap(
          seed + (generatedFlowers.length + 1) * 7919,
        ),
        role: entry.role ?? profile?.role ?? "secondary",
        visualWeight: profile?.visualWeight ?? 1,
        scale: profile?.scale ?? PETAL_SCALE,
        spacingMultiplier: profile?.spacingMultiplier ?? 1,
        heightOffset: profile?.heightOffset ?? 0,
      });
    }
  }
  return createBouquetMapFromFlowers(seed, generatedFlowers, tuningOverride);
}

export function createMixedBouquetGenerator(
  entries: readonly BouquetEntry[],
): FlowerGenerator {
  const generators = new Map<string, FlowerGenerator>();
  for (const entry of entries) {
    generators.set(entry.generator.type, entry.generator);
  }
  return {
    type: "mixed-bouquet",
    createMap: (seed) => createMixedBouquetMap(seed, entries),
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
