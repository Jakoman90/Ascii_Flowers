import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const LAVENDER_PETAL_REFERENCE_LENGTH = 90;
export const LAVENDER_PETAL_AXIAL_SEGMENTS = 28;
export const LAVENDER_PETAL_ACROSS_SEGMENTS = 16;

export const LAVENDER_VERTICIL_COUNT = 6;
/** Non-uniform vertical positions along the spike: wider internodes at bottom, tighter near apex. */
export const LAVENDER_VERTICIL_HEIGHTS = [
  -0.14,
  0.28,
  0.66,
  1.0,
  1.3,
  1.56,
] as const;

export type LavenderPetalLocalPoint = TepalLocalPoint;

export function computeLavenderPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): LavenderPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const lavScale = petal.length / LAVENDER_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const verticilIndex = Math.max(
    0,
    Math.min(LAVENDER_VERTICIL_COUNT - 1, petal.whorl ?? (innerWhorl ? 3 : 1)),
  );
  const tierNorm = verticilIndex / (LAVENDER_VERTICIL_COUNT - 1);
  const verticilY = LAVENDER_VERTICIL_HEIGHTS[verticilIndex] * lavScale;

  // Slender base emerging from the ovate-tubular calyx clustered tightly around the stem
  const baseRadius = (0.075 - tierNorm * 0.02) * lavScale;

  // 1. tubeProject: slender corolla tube projecting outward from the calyx
  const tubeProject =
    0.32 * axial + 0.68 * Math.sin((axial * Math.PI) / 2) ** 1.15;
  const radial =
    baseRadius +
    length *
      (0.46 * tubeProject) *
      (1 - closureOffset * 0.18 * axial) *
      (innerWhorl ? 0.94 : 1.04);

  // 2. upperBilobedLift: upright bilabiate upper lip emerging at an upward angle
  const upperBilobedLift =
    Math.sin(axial * Math.PI * 0.66) ** 0.85 *
    (0.24 + 0.08 * (petal.cup - 0.5)) *
    lavScale;

  // 3. lowerLipSpread: subtle outward reflex at the bilabiate lobe tips
  const lowerLipSpread =
    Math.max(0, (axial - 0.64) / 0.36) ** 1.6 *
    (0.09 + 0.06 * petal.curl) *
    lavScale;

  // Narrow tubular throat flaring into delicate 2+3 bilabiate lobes
  const widthEnvelope =
    0.2 * (1 - axial) + 0.86 * Math.sin(axial ** 0.8 * Math.PI * 0.92) ** 0.78;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 6 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 11 - petal.noiseOffset * 0.7);
  const halfAngle = 0.38 * (petal.width / 42) * widthEnvelope * edgeNoise;
  const theta = across * halfAngle;

  // 4. bilabiateCup: transverse concave scoop along the corolla mouth
  const bilabiateCup =
    across * across * 0.045 * Math.sin(axial * Math.PI * 0.88) * lavScale;

  // 5. marginFlutter: soft organic undulation at the lobe edge
  const marginFlutter =
    Math.sin(axial * Math.PI * 5 + petal.noiseOffset) *
    Math.abs(across) ** 1.7 *
    Math.sin(axial * Math.PI) *
    0.025 *
    petal.curl *
    lavScale;

  return {
    radial: radial * Math.cos(theta),
    height:
      verticilY +
      upperBilobedLift -
      lowerLipSpread +
      bilabiateCup +
      marginFlutter,
    lateral: radial * Math.sin(theta),
  };
}

export function calculateLavenderCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    LAVENDER_PETAL_AXIAL_SEGMENTS,
    LAVENDER_PETAL_ACROSS_SEGMENTS,
    computeLavenderPetalLocalPoint,
    closure,
  );
}
