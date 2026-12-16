import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const GYPSOPHILA_PETAL_REFERENCE_LENGTH = 110;
export const GYPSOPHILA_PETAL_AXIAL_SEGMENTS = 28;
export const GYPSOPHILA_PETAL_ACROSS_SEGMENTS = 16;

export const GYPSOPHILA_TIER_COUNT = 4;
/** Horizontal radial spread (unscaled world units) for tiers 0 (apical crown) to 3 (outer misty skirt). */
export const GYPSOPHILA_TIER_RADII = [0.17, 0.37, 0.54, 0.65] as const;
/** Vertical heights (unscaled world units) for tiers 0 (apical crown) to 3 (outer misty skirt). */
export const GYPSOPHILA_TIER_HEIGHTS = [1.22, 0.94, 0.62, 0.3] as const;
/** Outward tilt angle (radians from +Y axis) for each panicle tier. */
export const GYPSOPHILA_TIER_TILTS = [0.2, 0.38, 0.56, 0.72] as const;

export type GypsophilaPetalLocalPoint = TepalLocalPoint;

export interface GypsophilaBranchletTip {
  tier: number;
  gypScale: number;
  radial: number;
  height: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  tilt: number;
}

/**
 * Computes deterministic dichasial branchlet tip coordinates in both petal-local
 * (radial, height, lateral) and head-space (x, y, z) frames, strictly derived from
 * petal.whorl, petal.angle, petal.length, petal.noiseOffset, and closure.
 * Shared as the single source of truth by computeGypsophilaPetalLocalPoint and
 * createGypsophilaCenter.
 */
export function computeGypsophilaBranchletTip(
  petal: Pick<
    PetalParameters,
    "whorl" | "angle" | "length" | "noiseOffset" | "tuckBend"
  >,
  closure = 0.55,
): GypsophilaBranchletTip {
  const gypScale = petal.length / GYPSOPHILA_PETAL_REFERENCE_LENGTH;
  const tier = Math.max(
    0,
    Math.min(GYPSOPHILA_TIER_COUNT - 1, Math.round(petal.whorl ?? 2)),
  );
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const radiusJitter = Math.sin(petal.noiseOffset * 1.7) * 0.036;
  const heightJitter = Math.cos(petal.noiseOffset * 2.3) * 0.062;

  const radial =
    (GYPSOPHILA_TIER_RADII[tier] + radiusJitter) *
    (1 - closureOffset * 0.28) *
    gypScale;
  const height =
    (GYPSOPHILA_TIER_HEIGHTS[tier] + heightJitter + closureOffset * 0.14) *
    gypScale;
  const lateral = 0;

  const cosA = Math.cos(petal.angle);
  const sinA = Math.sin(petal.angle);
  const tilt =
    GYPSOPHILA_TIER_TILTS[tier] * Math.max(0.65, 1 - closureOffset * 0.25);

  return {
    tier,
    gypScale,
    radial,
    height,
    lateral,
    x: radial * cosA,
    y: height,
    z: -radial * sinA,
    tilt,
  };
}

export function computeGypsophilaPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): GypsophilaPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  // 1. branchletOffset: deterministic dichasial cyme tip placement across 4 tiers
  const tip = computeGypsophilaBranchletTip(petal, closure);
  const { gypScale } = tip;

  // Floret horizontal radius scales linearly with petal.width (and scale in layout)
  const floretBaseRadius = petal.width * WORLD_SCALE * 0.52;
  const localTheta = across * Math.PI + petal.noiseOffset * 0.5;
  const radialProgress =
    0.14 * axial + 0.86 * Math.sin((axial * Math.PI) / 2) ** 0.85;

  // 2. fiveLobedNotchedOutline: 5 spatulate petals with shallow apical notches & inter-petal clefts
  const lobeAngle = 5 * (across * Math.PI);
  const lobeWave = 0.5 + 0.5 * Math.cos(lobeAngle);
  const apicalNotch =
    0.055 *
    Math.sin((axial * Math.PI) / 2) ** 2 *
    Math.max(0, Math.cos(lobeAngle));
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 5 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.cos(across * Math.PI * 5 - petal.noiseOffset * 0.7);
  const outlineFactor =
    (0.76 + 0.26 * lobeWave ** 0.72 - apicalNotch) *
    edgeNoise *
    (innerWhorl ? 0.94 : 1.03);

  const localR =
    0.008 * gypScale + floretBaseRadius * radialProgress * outlineFactor;

  // 3. doubleWhorlCup: inner dense pom-pom cup transitioning to outer flared corolla saucer
  const innerCupPhase = Math.min(1, axial / 0.48);
  const innerWhorlCup =
    Math.sin(innerCupPhase * Math.PI * 0.72) *
    (0.064 + 0.024 * petal.cup) *
    (innerWhorl ? 1.12 : 0.94);
  const outerSaucer =
    Math.sin(axial * Math.PI * 0.52) ** 1.25 *
    (0.052 + 0.028 * (petal.cup - 0.5));
  const doubleWhorlCup = (innerWhorlCup + outerSaucer) * gypScale;

  // 4. ruffledPetalCurl: delicate crinkled double-floret petal waves & soft tip recurve
  const tipRecurve =
    Math.max(0, (axial - 0.72) / 0.28) ** 1.65 * 0.026 * petal.curl;
  const ruffledPetalCurl =
    (Math.sin(axial * Math.PI * 4 + across * Math.PI * 5 + petal.noiseOffset) *
      Math.sin(axial * Math.PI * 0.95) *
      (0.015 + 0.022 * petal.curl) -
      tipRecurve) *
    gypScale;

  const floretLocalU = localR * Math.cos(localTheta);
  const floretLocalV = doubleWhorlCup + ruffledPetalCurl;
  const floretLocalW = localR * Math.sin(localTheta);

  // 5. outwardPanicleTilt: tilt each floret face outward along its branchlet axis
  const cosTilt = Math.cos(tip.tilt);
  const sinTilt = Math.sin(tip.tilt);

  return {
    radial: tip.radial + floretLocalU * cosTilt + floretLocalV * sinTilt,
    height: tip.height - floretLocalU * sinTilt + floretLocalV * cosTilt,
    lateral: tip.lateral + floretLocalW,
  };
}

export function calculateGypsophilaCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    GYPSOPHILA_PETAL_AXIAL_SEGMENTS,
    GYPSOPHILA_PETAL_ACROSS_SEGMENTS,
    computeGypsophilaPetalLocalPoint,
    closure,
  );
}
