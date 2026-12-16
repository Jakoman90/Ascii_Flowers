import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const EUCALYPTUS_PETAL_REFERENCE_LENGTH = 82;
export const EUCALYPTUS_PETAL_AXIAL_SEGMENTS = 28;
export const EUCALYPTUS_PETAL_ACROSS_SEGMENTS = 16;
export const EUCALYPTUS_PAIR_COUNT = 8;

export type EucalyptusLeafLocalPoint = TepalLocalPoint;

export interface EucalyptusStemNode {
  x: number;
  y: number;
  z: number;
}

/**
 * Shared deterministic node curve along the slender arching eucalyptus rachis.
 * Consumed by both `computeEucalyptusLeafLocalPoint` and `createEucalyptusCenter`
 * so the 8 opposite leaf pairs and stem nodes stay locked together.
 */
export function computeEucalyptusStemNode(
  pairIndex: number,
  eucScale: number,
  closure = 0.55,
): EucalyptusStemNode {
  const t = pairIndex / (EUCALYPTUS_PAIR_COUNT - 1);
  const posT = Math.max(0, t);
  const closureArch =
    1 - Math.max(-0.2, Math.min(0.4, (closure - 0.55) * 0.55));
  const x =
    (0.30 * posT ** 1.55 + 0.04 * Math.sin(posT * Math.PI)) *
    closureArch *
    eucScale;
  const z = 0.08 * posT ** 1.4 * closureArch * eucScale;
  const y = (-0.52 + 2.42 * t) * eucScale;

  return { x, y, z };
}

export function computeEucalyptusLeafLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): EucalyptusLeafLocalPoint {
  const WORLD_SCALE = 0.01;
  const eucScale = petal.length / EUCALYPTUS_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const halfWidthBase = petal.width * WORLD_SCALE * 0.5;
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const pairIndex = Math.max(
    0,
    Math.min(
      EUCALYPTUS_PAIR_COUNT - 1,
      petal.whorl ?? (innerWhorl ? 3 : 1),
    ),
  );
  const tierNorm = pairIndex / (EUCALYPTUS_PAIR_COUNT - 1);
  const pairScale = 1.04 - tierNorm * 0.56;

  // 1. slenderOvateBlade: sleek ovate-elliptic eucalyptus leaf with crisp tapered tip
  const bladeLength = length * 0.66 * pairScale * (1 - closureOffset * 0.16);
  const bladeProgress = Math.sin((axial * Math.PI) / 2) ** 0.9;
  const widthEnvelope =
    0.06 * (1 - axial) ** 2 + 0.96 * Math.sin(axial ** 0.72 * Math.PI) ** 0.78;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 5 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 9 - petal.noiseOffset * 0.7);
  const bladeSpan = bladeLength * bladeProgress;
  const bladeWidth = halfWidthBase * pairScale * widthEnvelope * edgeNoise * across;

  // 2. archingSprigNodeOffset: anchor petiole onto the shared 3D rachis node
  const stemNode = computeEucalyptusStemNode(pairIndex, eucScale, closure);
  const cosA = Math.cos(petal.angle);
  const sinA = Math.sin(petal.angle);
  const nodeRadial = stemNode.x * cosA - stemNode.z * sinA;
  const nodeLateral = stemNode.x * sinA + stemNode.z * cosA;
  const petioleReach = 0.065 * pairScale * eucScale;

  // 3. foliagePitchAndRoll: horizontal-to-slightly-drooping foliage poise + gentle twist
  const pitchAngle =
    0.06 -
    0.12 * tierNorm +
    0.08 * (petal.cup - 0.28) +
    closureOffset * 0.18;
  const rollDirection = innerWhorl ? -1 : 1;
  const rollAngle =
    rollDirection *
    (0.14 + 0.05 * Math.sin(pairIndex * 1.4 + petal.noiseOffset)) *
    (0.35 + 0.65 * axial);
  const rolledLateral = bladeWidth * Math.cos(rollAngle);
  const rollHeight = bladeWidth * Math.sin(rollAngle);
  const pitchedRadial = petioleReach + bladeSpan * Math.cos(pitchAngle);
  const pitchedHeight = bladeSpan * Math.sin(pitchAngle) + rollHeight;

  // 4. midribVCupAndDroop: subtle midrib V-fold + graceful downward tip arch
  const midribVCup =
    Math.abs(across) *
    0.026 *
    Math.sin(axial * Math.PI * 0.9) *
    pairScale *
    eucScale;
  const tipDroop =
    -0.065 *
    Math.max(0, (axial - 0.52) / 0.48) ** 1.5 *
    pairScale *
    eucScale;
  const midribVCupAndDroop = midribVCup + tipDroop;

  // 5. marginRipple: subtle organic leathery edge wave
  const marginRipple =
    Math.sin(axial * Math.PI * 3.5 + petal.noiseOffset) *
    Math.abs(across) ** 1.65 *
    Math.sin(axial * Math.PI) *
    0.022 *
    petal.curl *
    pairScale *
    eucScale;

  return {
    radial: nodeRadial + pitchedRadial,
    height: stemNode.y + pitchedHeight + midribVCupAndDroop + marginRipple,
    lateral: nodeLateral + rolledLateral,
  };
}

export function calculateEucalyptusCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    EUCALYPTUS_PETAL_AXIAL_SEGMENTS,
    EUCALYPTUS_PETAL_ACROSS_SEGMENTS,
    computeEucalyptusLeafLocalPoint,
    closure,
  );
}
