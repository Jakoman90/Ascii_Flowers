import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const LILY_PETAL_REFERENCE_LENGTH = 250;
export const LILY_PETAL_AXIAL_SEGMENTS = 28;
export const LILY_PETAL_ACROSS_SEGMENTS = 16;

export type LilyTepalLocalPoint = TepalLocalPoint;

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
    height:
      baseHeight + funnelLift - tipRecurveDrop + crossCup + midribKeel + edgeRuffle,
    lateral,
  };
}

export function calculateLilyCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    LILY_PETAL_AXIAL_SEGMENTS,
    LILY_PETAL_ACROSS_SEGMENTS,
    computeLilyTepalLocalPoint,
    closure,
  );
}
