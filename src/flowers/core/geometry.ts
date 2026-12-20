import { TUCK_MARGIN } from "../bouquet/config.ts";
import type {
  FlowerMap,
  PetalParameters,
  TepalLocalPoint,
} from "./types.ts";

export function calculateGridCrownRadius(
  petals: readonly PetalParameters[],
  axialSegments: number,
  acrossSegments: number,
  computeLocalPoint: (
    axial: number,
    across: number,
    petal: PetalParameters,
    innerWhorl: boolean,
    closure: number,
  ) => TepalLocalPoint,
  closure = 0.55,
): number {
  let maximumReach = 0;
  for (let index = 0; index < petals.length; index += 1) {
    const petal = petals[index];
    if (petal.visible === false) continue;
    const innerWhorl = index % 2 === 1;
    for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
      const axial = axialIndex / axialSegments;
      for (
        let acrossIndex = 0;
        acrossIndex <= acrossSegments;
        acrossIndex += 1
      ) {
        const across = (acrossIndex / acrossSegments) * 2 - 1;
        const point = computeLocalPoint(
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

export function updateFlowerBoundingRadius(
  flower: FlowerMap,
  calculateCrownRadius?: (
    petals: readonly PetalParameters[],
    closure?: number,
  ) => number,
): void {
  if (!calculateCrownRadius) return;
  const closure = flower.petals[0]?.corollaClosure ?? 0.55;
  flower.boundingRadius = calculateCrownRadius(flower.petals, closure);
}
