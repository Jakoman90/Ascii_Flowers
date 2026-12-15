import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const SNAPDRAGON_PETAL_REFERENCE_LENGTH = 135;
export const SNAPDRAGON_PETAL_AXIAL_SEGMENTS = 28;
export const SNAPDRAGON_PETAL_ACROSS_SEGMENTS = 16;

export type SnapdragonPetalLocalPoint = TepalLocalPoint;

export function computeSnapdragonPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): SnapdragonPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const snapScale = petal.length / SNAPDRAGON_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  // Raceme vertical tier encoded in petal.depth (0.12 = lower spike, 1.0 = upper)
  const tierNorm = Math.max(0, Math.min(1, petal.depth));
  const baseRadius = (0.11 + (1 - tierNorm) * 0.06) * snapScale;
  const tierHeight = (-0.28 + tierNorm * 2.15) * snapScale;

  // 1. tubeFlare: compact tubular corolla expanding into bilabiate mouth
  const tubeFlare =
    0.26 * axial + 0.74 * Math.sin((axial * Math.PI) / 2) ** 1.18;
  const radial =
    baseRadius +
    length *
      (0.5 * tubeFlare) *
      (1 - closureOffset * 0.2 * axial) *
      (innerWhorl ? 0.93 : 1.04);

  // 2. hoodArch & 3. lipReflex: plump bilabiate upper hood + reflexed lower lip
  const hoodArch =
    Math.sin(axial * Math.PI * 0.72) ** 0.85 *
    (0.34 + 0.12 * (petal.cup - 0.55)) *
    snapScale;
  const lipReflex =
    Math.max(0, (axial - 0.58) / 0.42) ** 1.6 *
    (0.2 + 0.12 * petal.curl) *
    snapScale;

  // Tubular base -> wide bilabiate lobes
  const widthEnvelope =
    0.22 * (1 - axial) + 0.88 * Math.sin(axial ** 0.78 * Math.PI * 0.92) ** 0.75;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 6 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 11 - petal.noiseOffset * 0.7);
  const halfAngle = 0.42 * (petal.width / 68) * widthEnvelope * edgeNoise;
  const theta = across * halfAngle;

  // 4. palatePouch: swollen central palate ridge on mid-corolla
  const palatePouch =
    Math.exp(-((across / 0.36) ** 2)) *
    Math.sin(Math.max(0, (axial - 0.22) / 0.78) * Math.PI) *
    0.09 *
    snapScale;

  // 5. edgeWave: ruffled outer lip margin
  const edgeWave =
    Math.sin(axial * Math.PI * 5 + petal.noiseOffset) *
    Math.abs(across) ** 1.7 *
    Math.sin(axial * Math.PI) *
    0.042 *
    petal.curl *
    snapScale;

  return {
    radial: radial * Math.cos(theta),
    height: tierHeight + hoodArch - lipReflex + palatePouch + edgeWave,
    lateral: radial * Math.sin(theta),
  };
}

export function calculateSnapdragonCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    SNAPDRAGON_PETAL_AXIAL_SEGMENTS,
    SNAPDRAGON_PETAL_ACROSS_SEGMENTS,
    computeSnapdragonPetalLocalPoint,
    closure,
  );
}
