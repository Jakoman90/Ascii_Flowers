import type { FlowerMap, PetalParameters, Point } from "./types.ts";
import { Box3, Vector3 } from "three";
import { TUCK_MARGIN } from "./bouquetConfig.ts";

export const TULIP_PETAL_REFERENCE_LENGTH = 180;
export const TULIP_PETAL_AXIAL_SEGMENTS = 28;
export const TULIP_PETAL_ACROSS_SEGMENTS = 16;

export const SUNFLOWER_PETAL_REFERENCE_LENGTH = 195;
export const SUNFLOWER_PETAL_AXIAL_SEGMENTS = 28;
export const SUNFLOWER_PETAL_ACROSS_SEGMENTS = 16;

export const POPPY_PETAL_REFERENCE_LENGTH = 200;
export const POPPY_PETAL_AXIAL_SEGMENTS = 28;
export const POPPY_PETAL_ACROSS_SEGMENTS = 16;

export const LILY_PETAL_REFERENCE_LENGTH = 250;
export const LILY_PETAL_AXIAL_SEGMENTS = 28;
export const LILY_PETAL_ACROSS_SEGMENTS = 16;

export interface LilyTepalLocalPoint {
  radial: number;
  height: number;
  lateral: number;
}

export function computeLilyTepalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): LilyTepalLocalPoint {
  const WORLD_SCALE = 0.01;
  const lilyScale = petal.length / LILY_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const halfWidthBase = petal.width * WORLD_SCALE * (innerWhorl ? 1.12 : 0.92);
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const baseRadius = (innerWhorl ? 0.05 : 0.075) * lilyScale;
  const baseHeight = (innerWhorl ? -0.33 : -0.38) * lilyScale;

  const radialProgress =
    0.32 * axial + 0.68 * Math.sin((axial * Math.PI) / 2) ** 1.45;
  const recurve = Math.max(0, (axial - 0.68) / 0.32) ** 1.85;
  const radial =
    baseRadius +
    length *
      (0.88 * radialProgress - 0.15 * recurve) *
      (1 - closureOffset * 0.38 * axial);

  const funnelLift =
    Math.sin(axial * Math.PI * 0.66) ** 0.78 *
    (0.68 + 0.18 * (petal.cup - 0.55) + closureOffset * 0.45) *
    lilyScale *
    (innerWhorl ? 1.05 : 0.97);
  const tipRecurveDrop = recurve * (0.48 + 0.22 * petal.curl) * lilyScale;

  const widthEnvelope =
    0.12 * (1 - axial) +
    0.95 * Math.sin(axial ** 0.82 * Math.PI) ** 0.85;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 7 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 13 - petal.noiseOffset * 0.7);
  const lateral = halfWidthBase * widthEnvelope * edgeNoise * across;

  const crossCup =
    across * across * 0.13 * Math.sin(axial * Math.PI * 0.85) * lilyScale;
  const midribKeel =
    -Math.exp(-((across / 0.14) ** 2)) *
    0.036 *
    Math.sin(axial * Math.PI * 0.9) *
    lilyScale;
  const edgeRuffle =
    Math.sin(axial * Math.PI * 6 + petal.noiseOffset) *
    Math.abs(across) ** 1.8 *
    Math.sin(axial * Math.PI) *
    0.075 *
    petal.curl *
    lilyScale;

  return {
    radial,
    height: baseHeight + funnelLift - tipRecurveDrop + crossCup + midribKeel + edgeRuffle,
    lateral,
  };
}

export function calculateLilyCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  let maximumReach = 0;
  for (let index = 0; index < petals.length; index += 1) {
    const petal = petals[index];
    if (petal.visible === false) continue;
    const innerWhorl = index % 2 === 1;
    for (let axialIndex = 0; axialIndex <= LILY_PETAL_AXIAL_SEGMENTS; axialIndex += 1) {
      const axial = axialIndex / LILY_PETAL_AXIAL_SEGMENTS;
      for (let acrossIndex = 0; acrossIndex <= LILY_PETAL_ACROSS_SEGMENTS; acrossIndex += 1) {
        const across = (acrossIndex / LILY_PETAL_ACROSS_SEGMENTS) * 2 - 1;
        const point = computeLilyTepalLocalPoint(
          axial,
          across,
          petal,
          innerWhorl,
          closure,
        );
        const reach = Math.hypot(point.radial, point.lateral);
        if (reach > maximumReach) {
          maximumReach = reach;
        }
      }
    }
  }
  return maximumReach / 0.01;
}

export interface TulipTepalLocalPoint {
  radial: number;
  height: number;
  lateral: number;
}

export function computeTulipTepalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): TulipTepalLocalPoint {
  const WORLD_SCALE = 0.01;
  const tulipScale = petal.length / TULIP_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const baseRadius = (innerWhorl ? 0.055 : 0.088) * tulipScale;
  const baseHeight = (innerWhorl ? -0.3 : -0.34) * tulipScale;

  const bellyCurve = Math.sin(axial ** 0.72 * Math.PI * 0.68);
  const rimIncurve =
    Math.max(0, (axial - 0.52) / 0.48) ** 1.5 *
    (0.12 + closureOffset * 0.25);
  const whorlScale = innerWhorl ? 0.93 : 1.02;
  const gobletRadius =
    (baseRadius +
      length *
        (0.34 * bellyCurve - rimIncurve) *
        (1 - closureOffset * 0.25 * axial)) *
    whorlScale;

  const cupRise =
    Math.sin(axial * Math.PI * 0.54) ** 0.88 *
    (0.98 + 0.14 * (petal.cup - 0.95) + closureOffset * 0.35) *
    length *
    (innerWhorl ? 1.04 : 0.98);

  const widthScale = (petal.width / 89) * (innerWhorl ? 1.05 : 0.96);
  const widthEnvelope =
    0.22 * (1 - axial) +
    0.84 * Math.sin(axial ** 0.68 * Math.PI) ** 0.7 +
    0.06 * axial;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 7 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 13 - petal.noiseOffset * 0.7);

  const halfAngle = 0.68 * widthScale * widthEnvelope * edgeNoise;
  const theta = across * halfAngle;

  const crossCup =
    -(across * across) * 0.028 * Math.sin(axial * Math.PI * 0.9) * tulipScale;
  const midribKeel =
    Math.exp(-((across / 0.22) ** 2)) *
    0.018 *
    Math.sin(axial * Math.PI * 0.85) *
    tulipScale;
  const r = Math.max(0.02, gobletRadius + crossCup + midribKeel);

  const edgeRuffle =
    Math.sin(axial * Math.PI * 4 + petal.noiseOffset) *
    Math.abs(across) ** 1.8 *
    Math.sin(axial * Math.PI) *
    0.022 *
    petal.curl *
    tulipScale;

  return {
    radial: r * Math.cos(theta),
    height: baseHeight + cupRise + edgeRuffle,
    lateral: r * Math.sin(theta),
  };
}

export function calculateTulipCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  let maximumReach = 0;
  for (let index = 0; index < petals.length; index += 1) {
    const petal = petals[index];
    if (petal.visible === false) continue;
    const innerWhorl = index % 2 === 1;
    for (
      let axialIndex = 0;
      axialIndex <= TULIP_PETAL_AXIAL_SEGMENTS;
      axialIndex += 1
    ) {
      const axial = axialIndex / TULIP_PETAL_AXIAL_SEGMENTS;
      for (
        let acrossIndex = 0;
        acrossIndex <= TULIP_PETAL_ACROSS_SEGMENTS;
        acrossIndex += 1
      ) {
        const across = (acrossIndex / TULIP_PETAL_ACROSS_SEGMENTS) * 2 - 1;
        const point = computeTulipTepalLocalPoint(
          axial,
          across,
          petal,
          innerWhorl,
          closure,
        );
        const reach = Math.hypot(point.radial, point.lateral);
        if (reach > maximumReach) {
          maximumReach = reach;
        }
      }
    }
  }
  return maximumReach / 0.01;
}

export interface SunflowerPetalLocalPoint {
  radial: number;
  height: number;
  lateral: number;
}

export function computeSunflowerPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): SunflowerPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const sunflowerScale = petal.length / SUNFLOWER_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const halfWidthBase = petal.width * WORLD_SCALE * (innerWhorl ? 0.92 : 1.04);
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const baseRadius = (innerWhorl ? 0.66 : 0.78) * sunflowerScale;
  const baseHeight = (innerWhorl ? 0.08 : -0.04) * sunflowerScale;

  const radialProgress =
    0.34 * axial + 0.66 * Math.sin((axial * Math.PI) / 2) ** 1.12;
  const tipDroop = Math.max(0, (axial - 0.52) / 0.48) ** 1.65;
  const radial =
    baseRadius +
    length *
      (0.95 * radialProgress - 0.09 * tipDroop) *
      (1 - closureOffset * 0.28 * axial);

  const collarLift =
    Math.sin(axial * Math.PI * 0.62) ** 0.82 *
    (0.34 + 0.16 * (petal.cup - 0.35) + closureOffset * 0.46) *
    sunflowerScale *
    (innerWhorl ? 1.26 : 0.88);
  const tipDroopDrop =
    tipDroop *
    (0.3 + 0.22 * petal.curl) *
    sunflowerScale *
    (innerWhorl ? 0.82 : 1.14);

  const belly = Math.sin(Math.pow(axial, 0.68) * Math.PI);
  const widthEnvelope =
    (0.16 * (1 - axial) + 0.88 * Math.pow(belly, 1.15)) *
    (1 - 0.35 * Math.pow(axial, 2.2));
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 7 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 13 - petal.noiseOffset * 0.7);
  const lateral = halfWidthBase * widthEnvelope * edgeNoise * across;

  const crossCup =
    across * across * 0.095 * Math.sin(axial * Math.PI * 0.9) * sunflowerScale;
  const veinPleats =
    (Math.cos(across * Math.PI * 2) * 0.01 -
      Math.exp(-((across / 0.18) ** 2)) * 0.016) *
    Math.sin(axial * Math.PI * 0.92) *
    sunflowerScale;
  const marginWave =
    Math.sin(axial * Math.PI * 5 + petal.noiseOffset) *
    Math.abs(across) ** 1.65 *
    Math.sin(axial * Math.PI) *
    0.048 *
    petal.curl *
    sunflowerScale;

  return {
    radial,
    height:
      baseHeight +
      collarLift -
      tipDroopDrop +
      crossCup +
      veinPleats +
      marginWave,
    lateral,
  };
}

export function calculateSunflowerCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  let maximumReach = 0;
  for (let index = 0; index < petals.length; index += 1) {
    const petal = petals[index];
    if (petal.visible === false) continue;
    const innerWhorl = index % 2 === 1;
    for (
      let axialIndex = 0;
      axialIndex <= SUNFLOWER_PETAL_AXIAL_SEGMENTS;
      axialIndex += 1
    ) {
      const axial = axialIndex / SUNFLOWER_PETAL_AXIAL_SEGMENTS;
      for (
        let acrossIndex = 0;
        acrossIndex <= SUNFLOWER_PETAL_ACROSS_SEGMENTS;
        acrossIndex += 1
      ) {
        const across = (acrossIndex / SUNFLOWER_PETAL_ACROSS_SEGMENTS) * 2 - 1;
        const point = computeSunflowerPetalLocalPoint(
          axial,
          across,
          petal,
          innerWhorl,
          closure,
        );
        const reach = Math.hypot(point.radial, point.lateral);
        if (reach > maximumReach) {
          maximumReach = reach;
        }
      }
    }
  }
  return maximumReach / 0.01;
}

export interface PoppyPetalLocalPoint {
  radial: number;
  height: number;
  lateral: number;
}

export function computePoppyPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): PoppyPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const poppyScale = petal.length / POPPY_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const widthRatio = petal.width / Math.max(petal.length, 1);
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const baseRadius = (innerWhorl ? 0.055 : 0.085) * poppyScale;
  const baseHeight = (innerWhorl ? -0.02 : -0.14) * poppyScale;

  const radialProgress =
    0.22 * axial + 0.78 * Math.sin((axial * Math.PI) / 2) ** 1.12;
  const marginFlare = Math.max(0, (axial - 0.74) / 0.26) ** 1.5;
  const r =
    baseRadius +
    length *
      (0.82 * radialProgress + 0.04 * marginFlare) *
      (1 - closureOffset * 0.32 * axial);

  const bowlCup =
    Math.sin(axial * Math.PI * 0.62) ** 0.78 *
    (0.72 + 0.28 * (petal.cup - 0.65) + closureOffset * 0.45) *
    poppyScale *
    (innerWhorl ? 1.18 : 0.92);

  const flareDrop = marginFlare * (0.09 + 0.06 * petal.curl) * poppyScale;

  const widthEnvelope =
    0.11 * (1 - axial) +
    0.94 * Math.sin(axial ** 0.7 * Math.PI * 0.92) ** 0.72;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 6 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 11 - petal.noiseOffset * 0.7);
  const maxHalfAngle = Math.min(
    Math.PI * 0.42,
    (0.62 + 0.28 * widthRatio) * (innerWhorl ? 0.92 : 1.04),
  );
  const halfAngle = maxHalfAngle * widthEnvelope * edgeNoise;
  const theta = across * halfAngle;

  const radial = r * Math.cos(theta);
  const lateral = r * Math.sin(theta);

  const crossBowl =
    across * across * 0.22 * Math.sin(axial * Math.PI * 0.85) * poppyScale;

  const crepePleat =
    Math.sin(across * Math.PI * 6 + petal.noiseOffset * 1.7) *
    Math.sin(axial * Math.PI) ** 0.8 *
    axial ** 0.6 *
    0.036 *
    poppyScale;

  const edgeRuffle =
    Math.sin(axial * Math.PI * 5.5 + petal.noiseOffset) *
    Math.abs(across) ** 1.5 *
    Math.sin(axial * Math.PI) *
    0.075 *
    petal.curl *
    poppyScale;

  return {
    radial,
    height: baseHeight + bowlCup - flareDrop + crossBowl + crepePleat + edgeRuffle,
    lateral,
  };
}

export function calculatePoppyCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  let maximumReach = 0;
  for (let index = 0; index < petals.length; index += 1) {
    const petal = petals[index];
    if (petal.visible === false) continue;
    const innerWhorl = index % 2 === 1;
    for (
      let axialIndex = 0;
      axialIndex <= POPPY_PETAL_AXIAL_SEGMENTS;
      axialIndex += 1
    ) {
      const axial = axialIndex / POPPY_PETAL_AXIAL_SEGMENTS;
      for (
        let acrossIndex = 0;
        acrossIndex <= POPPY_PETAL_ACROSS_SEGMENTS;
        acrossIndex += 1
      ) {
        const across = (acrossIndex / POPPY_PETAL_ACROSS_SEGMENTS) * 2 - 1;
        const point = computePoppyPetalLocalPoint(
          axial,
          across,
          petal,
          innerWhorl,
          closure,
        );
        const reach = Math.hypot(point.radial, point.lateral);
        if (reach > maximumReach) {
          maximumReach = reach;
        }
      }
    }
  }
  return maximumReach / 0.01;
}

export function calculateDominantBottomShell(
  dominantHeight: number,
  radialDistance: number,
  corollaRadius: number,
): number {
  const normalizedRadius = Math.max(
    0,
    Math.min(1, radialDistance / Math.max(corollaRadius, 1)),
  );
  const reverseCup = (1 - normalizedRadius) ** 1.55;
  return dominantHeight - TUCK_MARGIN - reverseCup * 0.18;
}

export function calculatePetalBoundingRadius(petal: PetalParameters): number {
  const maximumAxialExtent =
    petal.length *
    (1 +
      Math.abs(petal.edgeNoise[0]) +
      Math.abs(petal.edgeNoise[1]) +
      Math.abs(petal.cup) * 0.035);
  const maximumLateralExtent =
    petal.width * (0.84 + Math.abs(petal.curl) * 0.12);
  return Math.hypot(maximumAxialExtent, maximumLateralExtent);
}

export function calculatePetalDirectionalExtent(
  petal: PetalParameters,
  direction: Point,
): number {
  const directionLength = Math.hypot(direction.x, direction.y);
  if (directionLength === 0) {
    return calculatePetalBoundingRadius(petal);
  }
  const cosine = Math.cos(petal.angle) * (direction.x / directionLength) +
    Math.sin(petal.angle) * (direction.y / directionLength);
  const sine = Math.abs(
    Math.sin(petal.angle) * (direction.x / directionLength) -
      Math.cos(petal.angle) * (direction.y / directionLength),
  );
  const axialExtent =
    petal.length *
    (1 + Math.abs(petal.cup) * 0.035 + Math.abs(petal.edgeNoise[0]));
  const lateralExtent =
    petal.width * (0.84 + Math.abs(petal.curl) * 0.12);
  return Math.max(0, cosine) * axialExtent + sine * lateralExtent;
}

export function isPetalBaseCollision(
  petal: PetalParameters,
  direction: Point,
): boolean {
  const distance = Math.hypot(direction.x, direction.y);
  if (distance === 0) {
    return true;
  }
  const axisX = Math.cos(petal.angle);
  const axisY = Math.sin(petal.angle);
  const projection = direction.x * axisX + direction.y * axisY;
  const lateralDistance = Math.abs(direction.x * axisY - direction.y * axisX);
  return (
    projection >= -petal.width * 0.18 &&
    projection <= petal.length * 0.14 &&
    lateralDistance <= petal.width * 0.9
  );
}

export function calculatePetalBounds(petal: PetalParameters): Box3 {
  const axisX = Math.cos(petal.angle);
  const axisY = Math.sin(petal.angle);
  const axialExtent =
    petal.length *
    (1 + Math.abs(petal.cup) * 0.035 + Math.abs(petal.edgeNoise[0]));
  const lateralExtent =
    petal.width * (0.84 + Math.abs(petal.curl) * 0.12);
  const extentX = Math.hypot(axisX * axialExtent, axisY * lateralExtent);
  const extentY = Math.hypot(axisY * axialExtent, axisX * lateralExtent);
  return new Box3(
    new Vector3(petal.center.x - extentX, petal.center.y - extentY, -1),
    new Vector3(petal.center.x + extentX, petal.center.y + extentY, 1),
  );
}

export function calculateBoxOverlapRatio(first: Box3, second: Box3): number {
  if (!first.intersectsBox(second)) {
    return 0;
  }
  const overlapWidth = Math.max(
    0,
    Math.min(first.max.x, second.max.x) - Math.max(first.min.x, second.min.x),
  );
  const overlapHeight = Math.max(
    0,
    Math.min(first.max.y, second.max.y) - Math.max(first.min.y, second.min.y),
  );
  const overlapArea = overlapWidth * overlapHeight;
  const firstArea = Math.max(
    (first.max.x - first.min.x) * (first.max.y - first.min.y),
    1,
  );
  const secondArea = Math.max(
    (second.max.x - second.min.x) * (second.max.y - second.min.y),
    1,
  );
  return overlapArea / Math.min(firstArea, secondArea);
}

export function calculateFlowerBoundingRadius(
  center: Point,
  petals: readonly PetalParameters[],
): number {
  return Math.max(
    ...petals.map(
      (petal) =>
        petal.visible !== false
          ? Math.hypot(
              petal.center.x - center.x,
              petal.center.y - center.y,
            ) + calculatePetalBoundingRadius(petal)
          : 0,
    ),
  );
}

export function updateFlowerBoundingRadius(flower: FlowerMap): void {
  const closure = flower.petals[0]?.corollaClosure ?? 0.55;
  flower.boundingRadius = flower.type === "tulip"
    ? calculateTulipCrownRadius(flower.petals, closure)
    : flower.type === "lily"
    ? calculateLilyCrownRadius(flower.petals, closure)
    : flower.type === "sunflower"
    ? calculateSunflowerCrownRadius(flower.petals, closure)
    : flower.type === "poppy"
    ? calculatePoppyCrownRadius(flower.petals, closure)
    : calculateFlowerBoundingRadius(flower.center, flower.petals);
}

/**
 * Compute the horizontal reach (in WORLD_SCALE units) of a single petal
 * by walking its spine with the closure bending — identical math to
 * computePetalVerticesForProfile in the renderer.
 *
 * Returns the maximum |x| coordinate of the spine tip plus the lateral
 * half-width contribution, which is the petal's footprint on the
 * horizontal plane when viewed from above.
 */
export function computePetalHorizontalReach(
  petal: PetalParameters,
  closure: number,
): number {
  const WORLD_SCALE = 0.01;
  const radialSegments = 18;
  const length = petal.length * WORLD_SCALE;
  const width = petal.width * WORLD_SCALE;
  const flowerScale = petal.length / 230;
  const baseDrop = -92 * flowerScale * WORLD_SCALE * 0.48;

  const smoothstep = (v: number) => v * v * (3 - 2 * v);

  let prevBaseX = 0;
  let prevBaseY = baseDrop;
  let spineX = 0;
  let maxReach = 0;

  for (let i = 1; i <= radialSegments; i++) {
    const axial = i / radialSegments;

    // Reproduce the same base curve as the renderer
    const coneRise =
      (0.08 + 1.05 * petal.cup) * axial ** 1.5 * WORLD_SCALE * 100;
    const bowlRise =
      Math.sin(axial * Math.PI * 0.86) ** 0.8 *
      (0.22 + 0.16 * petal.curl) *
      WORLD_SCALE *
      55;
    const tipDroop =
      axial > 0.75
        ? Math.sin(((axial - 0.75) / 0.25) * Math.PI * 0.5) ** 1.8 *
          WORLD_SCALE *
          34
        : 0;

    const baseX = length * axial;
    const baseY = baseDrop + coneRise + bowlRise - tipDroop;

    const theta = closure * smoothstep(axial);
    const segX = baseX - prevBaseX;
    const segY = baseY - prevBaseY;
    spineX += segX * Math.cos(theta) - segY * Math.sin(theta);

    prevBaseX = baseX;
    prevBaseY = baseY;

    // Edge lift and fold add a small lateral displacement via (-sinT, cosT)
    // but we care about the horizontal (X) projection, so the spine.x
    // component plus the edge-lift's -h*sin(theta) is the worst case.
    // For simplicity, use the spine.x as the dominant horizontal reach.
    const edgeLift =
      1 ** 1.7 * (0.06 + 0.24 * axial) * WORLD_SCALE * 45; // |across|=1
    const hContrib = edgeLift * Math.sin(theta); // h * sinT pushes horizontally inward

    // The lateral half-width lies along Z, perpendicular to the petal direction.
    // Its horizontal footprint when the petal is placed at some angle is at most halfWidth.
    const edgeNoise =
      1 +
      petal.edgeNoise[0] * Math.sin(axial * Math.PI * 7 + petal.noiseOffset) +
      petal.edgeNoise[1] *
        Math.sin(axial * Math.PI * 13 - petal.noiseOffset * 0.7);
    const halfWidth =
      width *
      Math.sin(axial * Math.PI * 0.92) ** 0.58 *
      edgeNoise *
      (0.72 + 0.28 * axial);

    // True 2D radial reach from the flower center in the XZ plane:
    // center of petal is at (spineX, 0); outer lateral edge is at (spineX - h*sinT, ±halfWidth)
    const rowReach = Math.max(
      Math.abs(spineX),
      Math.hypot(spineX - hContrib, halfWidth),
    );
    if (rowReach > maxReach) maxReach = rowReach;
  }

  return maxReach;
}

/**
 * Compute the crown radius for an entire flower: the maximum horizontal
 * reach of any visible petal, converted back to layout pixels
 * (÷ WORLD_SCALE) so it can be compared with the layout coordinate system.
 */
export function computeCrownRadius(
  flower: FlowerMap,
  closure: number,
): number {
  const WORLD_SCALE = 0.01;
  let maxReach = 0;
  for (const petal of flower.petals) {
    if (petal.visible === false) continue;
    const reach = computePetalHorizontalReach(petal, closure);
    if (reach > maxReach) maxReach = reach;
  }
  // Convert from world units back to layout pixels
  return maxReach / WORLD_SCALE;
}
