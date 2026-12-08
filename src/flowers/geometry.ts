import type { FlowerMap, PetalParameters, Point } from "./types.ts";
import { Box3, Vector3 } from "three";
import { TUCK_MARGIN } from "./bouquetConfig.ts";

export const TULIP_PETAL_REFERENCE_LENGTH = 130;
export const TULIP_PETAL_AXIAL_SEGMENTS = 24;
export const TULIP_PETAL_ACROSS_SEGMENTS = 12;
export const TULIP_PETAL_RADIAL_SCALE = 0.72;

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

export function calculateTulipTepalRadius(
  axial: number,
  across: number,
  noiseOffset: number,
): number {
  const radialProfile =
    0.18 +
    0.7 * Math.sin((axial * Math.PI) / 2) +
    0.06 * Math.sin(axial * Math.PI);
  const edgeScallop =
    Math.sin(axial * Math.PI) *
    (0.014 * Math.cos(across * Math.PI * 2 + noiseOffset));
  return radialProfile + 0.025 * (1 - across * across) + edgeScallop;
}

export function calculateTulipCrownRadius(
  petals: readonly PetalParameters[],
): number {
  let maximumReach = 0;
  for (const petal of petals) {
    if (petal.visible === false) continue;
    const petalScale = petal.length / TULIP_PETAL_REFERENCE_LENGTH;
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
        const across =
          (acrossIndex / TULIP_PETAL_ACROSS_SEGMENTS) * 2 - 1;
        const reach =
          calculateTulipTepalRadius(axial, across, petal.noiseOffset) *
          petalScale *
          TULIP_PETAL_RADIAL_SCALE;
        maximumReach = Math.max(maximumReach, reach);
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
  flower.boundingRadius = flower.type === "tulip"
    ? calculateTulipCrownRadius(flower.petals)
    : flower.type === "lily"
    ? calculateLilyCrownRadius(
        flower.petals,
        flower.petals[0]?.corollaClosure ?? 0.55,
      )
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
