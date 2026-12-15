import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const SUNFLOWER_PETAL_REFERENCE_LENGTH = 195;
export const SUNFLOWER_PETAL_AXIAL_SEGMENTS = 28;
export const SUNFLOWER_PETAL_ACROSS_SEGMENTS = 16;

export type SunflowerPetalLocalPoint = TepalLocalPoint;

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
  return calculateGridCrownRadius(
    petals,
    SUNFLOWER_PETAL_AXIAL_SEGMENTS,
    SUNFLOWER_PETAL_ACROSS_SEGMENTS,
    computeSunflowerPetalLocalPoint,
    closure,
  );
}
