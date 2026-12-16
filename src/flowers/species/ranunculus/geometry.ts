import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const RANUNCULUS_PETAL_REFERENCE_LENGTH = 175;
export const RANUNCULUS_PETAL_AXIAL_SEGMENTS = 28;
export const RANUNCULUS_PETAL_ACROSS_SEGMENTS = 16;

/**
 * 10 concentric spiral-shingled whorls (outermost 0 -> innermost 9) = 82 petals.
 * Recreates the dense, nested spherical-shell rosette of double Ranunculus asiaticus.
 */
export const RANUNCULUS_WHORL_COUNTS = [
  10, 10, 10, 9, 9, 8, 8, 7, 6, 5,
] as const;
export const RANUNCULUS_WHORL_MAX_INDEX = RANUNCULUS_WHORL_COUNTS.length - 1;

/**
 * Nominal petal length factor per whorl (outermost = 1.0 -> innermost = 0.42).
 * Used to recover a uniform flowerScale across all whorls even after bouquet scaling.
 */
export function getRanunculusWhorlLengthFactor(whorlIndex: number): number {
  const clamped = Math.max(0, Math.min(RANUNCULUS_WHORL_MAX_INDEX, whorlIndex));
  const innerT = clamped / RANUNCULUS_WHORL_MAX_INDEX;
  return 1 - 0.58 * innerT;
}

export type RanunculusPetalLocalPoint = TepalLocalPoint;

export function computeRanunculusPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): RanunculusPetalLocalPoint {
  const whorlIndex = Math.max(
    0,
    Math.min(
      RANUNCULUS_WHORL_MAX_INDEX,
      petal.whorl ?? (innerWhorl ? 6 : 0),
    ),
  );
  const innerT = whorlIndex / RANUNCULUS_WHORL_MAX_INDEX; // 0 = outermost, 1 = innermost
  const outerT = 1 - innerT; // 0 = innermost, 1 = outermost
  const whorlCount = RANUNCULUS_WHORL_COUNTS[whorlIndex];

  // Uniform flower scale across all 10 whorls (scales cleanly in bouquet layout too)
  const nominalLength =
    RANUNCULUS_PETAL_REFERENCE_LENGTH * getRanunculusWhorlLengthFactor(whorlIndex);
  const flowerScale = petal.length / nominalLength;

  // Scale-invariant width jitter ratio (~1.0 nominal)
  const widthRatio = petal.width / Math.max(petal.length, 1);
  const widthJitter = Math.max(0.84, Math.min(1.18, widthRatio / 0.58));

  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  // 1. receptacleSeat: concentric attachment along the convex/conical Ranunculus receptacle
  const baseRadius = (0.045 + 0.165 * outerT ** 1.08) * flowerScale;
  const baseHeight = (0.14 - 0.54 * outerT ** 0.94) * flowerScale;

  // 2. shellSweep: strictly nested concentric shell radii (0.21 inside -> 1.56 outside)
  const petalOrganicRadius = 1 + 0.032 * Math.sin(petal.noiseOffset * 2.3);
  const shellRadius =
    (0.21 + 1.35 * outerT ** 1.12) *
    petalOrganicRadius *
    (1 - closureOffset * 0.16 * axial) *
    flowerScale;
  const sweepProgress = Math.sin((axial * Math.PI) / 2) ** (0.72 + 0.16 * outerT);

  // 3. domeIncurve: signature tight spherical inward cup of inner & middle Ranunculus layers
  const incurvePhase = Math.max(0, (axial - 0.5) / 0.5) ** 1.55;
  const incurveStrength =
    (0.3 - 0.25 * outerT ** 1.18) *
    (0.86 + 0.28 * petal.cup + closureOffset * 0.42);

  // 4. outerGuardFlare: gentle outward relaxation of the outermost 2-3 circular guard rings
  const outerGuardFlare =
    Math.max(0, (axial - 0.66) / 0.34) ** 1.55 *
    outerT ** 2.5 *
    0.11 *
    petal.curl *
    flowerScale;

  // 5. spiralShingle: clear imbricate radial offset across each petal so neighbors overlap cleanly
  // like overlapping crescent scales with zero z-fighting
  const spiralShingle =
    across *
    (0.022 + 0.03 * outerT) *
    Math.sin(axial * Math.PI * 0.85) *
    flowerScale;

  // Transverse cup depth pulling petal edges gently inward toward the shell
  const crossBowlRadial =
    -(across * across) *
    (0.02 + 0.045 * outerT) *
    Math.sin(axial * Math.PI * 0.85) *
    flowerScale;

  const r = Math.max(
    0.025,
    (baseRadius + (shellRadius - baseRadius) * sweepProgress) *
      (1 - incurvePhase * incurveStrength) +
      outerGuardFlare +
      spiralShingle +
      crossBowlRadial,
  );

  // Broad rounded-obovate / fan-shaped Ranunculus petal outline:
  // narrow claw at base, widest at axial ~0.68, ultra-broad smooth circular arc at the apex (never pointy!)
  const obovateEnvelope =
    0.14 * (1 - axial) +
    0.96 * Math.sin(axial ** 1.28 * Math.PI) ** 0.34;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 4 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 9 - petal.noiseOffset * 0.7);

  // Each whorl seamlessly overlaps ~1.78x around the full 360° circumference
  const overlapFactor = 1.72 + 0.26 * innerT;
  const halfAngle =
    (Math.PI / whorlCount) *
    overlapFactor *
    widthJitter *
    obovateEnvelope *
    edgeNoise;
  const theta = across * halfAngle;

  // 6. pillowDomeLift + silkyRimRipple: plump oblate-sphere crown with recessed central pinhole
  // Rim height peaks at mid-inner shoulder (~0.74), dips slightly at center (~0.56), rounds down outside (~0.24)
  const rimHeight =
    (0.56 +
      0.24 * Math.sin(outerT * Math.PI * 0.86) -
      0.4 * outerT ** 2.05 +
      closureOffset * 0.14) *
    flowerScale;

  // Smooth upward wall rise: sweeps out under the belly first, then curves upward to the rim
  const riseProgress = axial ** (1.28 - 0.14 * innerT);
  // Broad rounded crescent top edge (dips softly near lateral edges so each ring reads as scalloped petals)
  const apicalArcDrop =
    across * across * (0.072 + 0.095 * outerT) * axial ** 1.5 * flowerScale;

  // Fine papery margin micro-ripple (subtle so concentric rings stay crisp and readable)
  const silkyRimRipple =
    Math.sin(across * Math.PI * 3.5 + axial * Math.PI * 2.5 + petal.noiseOffset) *
    Math.abs(across) ** 1.3 *
    Math.max(0, (axial - 0.55) / 0.45) ** 1.3 *
    (0.012 + 0.014 * outerT) *
    petal.curl *
    flowerScale;

  const height =
    baseHeight +
    (rimHeight - baseHeight) * riseProgress -
    apicalArcDrop +
    silkyRimRipple;

  return {
    radial: r * Math.cos(theta),
    height,
    lateral: r * Math.sin(theta),
  };
}

export function calculateRanunculusCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    RANUNCULUS_PETAL_AXIAL_SEGMENTS,
    RANUNCULUS_PETAL_ACROSS_SEGMENTS,
    computeRanunculusPetalLocalPoint,
    closure,
  );
}
