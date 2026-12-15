import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const PEONY_PETAL_REFERENCE_LENGTH = 210;
export const PEONY_PETAL_AXIAL_SEGMENTS = 28;
export const PEONY_PETAL_ACROSS_SEGMENTS = 16;

export const PEONY_WHORL_COUNTS = [7, 7, 8, 6] as const;
export const PEONY_WHORL_MAX_INDEX = PEONY_WHORL_COUNTS.length - 1;

export type PeonyPetalLocalPoint = TepalLocalPoint;

export function computePeonyPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): PeonyPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const peonyScale = petal.length / PEONY_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;

  const whorlIndex = petal.whorl ?? (innerWhorl ? 2 : 0);
  const whorlT = Math.max(0, Math.min(1, whorlIndex / PEONY_WHORL_MAX_INDEX));

  const halfWidthBase =
    petal.width * WORLD_SCALE * (1.06 - 0.14 * whorlT);
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  // Concentric insertion on the thickened receptacle: outer guard petals sit lower & wider
  const baseRadius = (0.14 - 0.055 * whorlT) * peonyScale;
  const baseHeight = (-0.28 + 0.09 * whorlT) * peonyScale;

  // 1. Bowl progression & radial sweep (outer petals open into a wide bowl, inner petals stand upright)
  const radialOpenness = (0.86 - 0.36 * whorlT) * (1 - closureOffset * 0.34 * axial);
  const radialProgress =
    0.26 * axial + 0.74 * Math.sin((axial * Math.PI) / 2) ** 1.18;

  // 2. Inward cup curl on upper blade (strong incurve for inner whorls, gentle relaxation on outer guard rims)
  const upperPhase = Math.max(0, (axial - 0.56) / 0.44);
  const upperCurve = upperPhase ** 1.65;
  const inwardCupCurl = upperCurve * (0.04 + 0.32 * whorlT);
  const outerRimRelax = upperCurve * (1 - whorlT) ** 1.6 * 0.12 * petal.curl;

  const radial =
    baseRadius +
    length * (radialOpenness * radialProgress - inwardCupCurl * 0.75);

  // 3. Hemispherical bowl lift
  const bowlLift =
    Math.sin(axial * Math.PI * (0.6 + 0.14 * whorlT)) ** 0.74 *
    (0.62 + 0.42 * whorlT + 0.18 * (petal.cup - 0.75) + closureOffset * 0.42) *
    peonyScale;

  // Broad obovate peony outline: narrow claw, fullest at axial ~0.68, gently notched/scalloped apex
  const obovateEnvelope =
    0.16 * (1 - axial) +
    1.04 * Math.sin(axial ** 0.68 * Math.PI) ** 0.72;
  const apicalNotch =
    1 -
    0.09 *
      Math.exp(-((across / 0.24) ** 2)) *
      Math.max(0, (axial - 0.78) / 0.22) ** 1.5;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 5 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 11 - petal.noiseOffset * 0.8);
  const lateral = halfWidthBase * obovateEnvelope * apicalNotch * edgeNoise * across;

  // 4. Transverse spoon-like concavity (crossScoop)
  const crossScoop =
    across *
    across *
    (0.18 + 0.08 * whorlT) *
    Math.sin(axial * Math.PI * 0.9) *
    peonyScale;

  // 5. Silky radial pleating / central fold creases
  const centralFoldCrease =
    Math.sin(across * Math.PI * 2.5 + petal.noiseOffset) *
    Math.sin(axial * Math.PI) *
    (0.026 + 0.024 * whorlT) *
    peonyScale;

  // 6. Ruffled & crinkled upper margin
  const axialRuffleMask = Math.max(0, (axial - 0.24) / 0.76) ** 1.35;
  const marginRuffle =
    Math.sin(across * Math.PI * 4.5 + axial * Math.PI * 3.2 + petal.noiseOffset) *
    Math.abs(across) ** 1.25 *
    axialRuffleMask *
    (0.052 + 0.048 * whorlT) *
    petal.curl *
    peonyScale;

  const height =
    baseHeight +
    bowlLift +
    inwardCupCurl * 0.34 * peonyScale -
    outerRimRelax * peonyScale +
    crossScoop +
    centralFoldCrease +
    marginRuffle;

  return {
    radial,
    height,
    lateral,
  };
}

export function calculatePeonyCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    PEONY_PETAL_AXIAL_SEGMENTS,
    PEONY_PETAL_ACROSS_SEGMENTS,
    computePeonyPetalLocalPoint,
    closure,
  );
}
