import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const DAISY_PETAL_REFERENCE_LENGTH = 150;
export const DAISY_PETAL_AXIAL_SEGMENTS = 28;
export const DAISY_PETAL_ACROSS_SEGMENTS = 16;

export type DaisyPetalLocalPoint = TepalLocalPoint;

export function computeDaisyPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): DaisyPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const daisyScale = petal.length / DAISY_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const halfWidthBase = petal.width * WORLD_SCALE * (innerWhorl ? 0.9 : 1.04);
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const baseRadius = (innerWhorl ? 0.24 : 0.29) * daisyScale;
  const baseHeight = (innerWhorl ? 0.04 : -0.02) * daisyScale;

  // Starry outward extension with gentle upward cup and soft tip arch
  const radialProgress =
    0.34 * axial + 0.66 * Math.sin((axial * Math.PI) / 2) ** 1.1;
  const tipArch = Math.max(0, (axial - 0.68) / 0.32) ** 1.75;
  const radial =
    baseRadius +
    length *
      (0.86 * radialProgress - 0.06 * tipArch) *
      (1 - closureOffset * 0.32 * axial);

  // Delicate upward saucer lift around the golden button
  const collarLift =
    Math.sin(axial * Math.PI * 0.68) ** 0.84 *
    (0.3 + 0.18 * (petal.cup - 0.3) + closureOffset * 0.42) *
    daisyScale *
    (innerWhorl ? 1.24 : 0.88);

  // Soft downward tip curve
  const tipArchDrop =
    tipArch *
    (0.16 + 0.16 * petal.curl) *
    daisyScale *
    (innerWhorl ? 0.82 : 1.12);

  // Slender spoon-strap ligule with clear separation between petals & subtle notched apex
  const strapBody = Math.sin(axial ** 0.72 * Math.PI);
  const apexNotch =
    1 -
    0.1 *
      Math.max(0, (axial - 0.86) / 0.14) ** 1.6 *
      Math.exp(-((across / 0.24) ** 2));
  const widthEnvelope =
    (0.14 * (1 - axial) + 0.88 * strapBody ** 0.78) *
    (1 - 0.14 * axial ** 3) *
    apexNotch;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 7 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 13 - petal.noiseOffset * 0.7);
  const lateral = halfWidthBase * widthEnvelope * edgeNoise * across;

  // Concave spoon cupping across the slender blade
  const crossCup =
    across * across * 0.062 * Math.sin(axial * Math.PI * 0.9) * daisyScale;

  // Subtle parallel longitudinal ribs
  const longitudinalRibs =
    (Math.cos(across * Math.PI * 2.5) * 0.007 -
      Math.exp(-((across / 0.16) ** 2)) * 0.01) *
    Math.sin(axial * Math.PI * 0.92) *
    daisyScale;

  // Delicate margin flutter
  const marginFlutter =
    Math.sin(axial * Math.PI * 5 + petal.noiseOffset) *
    Math.abs(across) ** 1.7 *
    Math.sin(axial * Math.PI) *
    0.026 *
    petal.curl *
    daisyScale;

  return {
    radial,
    height:
      baseHeight +
      collarLift -
      tipArchDrop +
      crossCup +
      longitudinalRibs +
      marginFlutter,
    lateral,
  };
}

export function calculateDaisyCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    DAISY_PETAL_AXIAL_SEGMENTS,
    DAISY_PETAL_ACROSS_SEGMENTS,
    computeDaisyPetalLocalPoint,
    closure,
  );
}
