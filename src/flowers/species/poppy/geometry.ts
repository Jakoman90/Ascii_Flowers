import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const POPPY_PETAL_REFERENCE_LENGTH = 200;
export const POPPY_PETAL_AXIAL_SEGMENTS = 28;
export const POPPY_PETAL_ACROSS_SEGMENTS = 16;

export type PoppyPetalLocalPoint = TepalLocalPoint;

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
  return calculateGridCrownRadius(
    petals,
    POPPY_PETAL_AXIAL_SEGMENTS,
    POPPY_PETAL_ACROSS_SEGMENTS,
    computePoppyPetalLocalPoint,
    closure,
  );
}
