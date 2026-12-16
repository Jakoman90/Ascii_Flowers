import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const ROSE_PETAL_REFERENCE_LENGTH = 165;
export const ROSE_PETAL_AXIAL_SEGMENTS = 28;
export const ROSE_PETAL_ACROSS_SEGMENTS = 16;

// 7 concentric spiral whorls from outer reflexed guard petals to tightly closed central vortex
export const ROSE_WHORL_COUNTS = [7, 8, 8, 7, 6, 5, 4] as const;
export const ROSE_WHORL_MAX_INDEX = ROSE_WHORL_COUNTS.length - 1;

export type RosePetalLocalPoint = TepalLocalPoint;

export function computeRosePetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): RosePetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const roseScale = petal.length / ROSE_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;

  const whorlIndex = petal.whorl ?? (innerWhorl ? 4 : 0);
  const whorlT = Math.max(0, Math.min(1, whorlIndex / ROSE_WHORL_MAX_INDEX));

  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  // Tightly stepped concentric base rings converging right into the center of the rose
  const baseRadius = (0.28 * (1 - whorlT) ** 1.15 + 0.022) * roseScale;
  const baseHeight = (-0.34 + 0.2 * whorlT) * roseScale;

  // 1. deepCupWall: true teacup/chalice bowl (outer guard petals flare slightly, mid/inner petals rise steeply)
  const chaliceFlare =
    (0.68 * (1 - whorlT) ** 1.05 + 0.08) * (1 - closureOffset * 0.24 * axial);
  const bellyCurve =
    0.18 * axial + 0.82 * Math.sin((axial * Math.PI) / 2) ** 0.82;

  // 2. lipScroll: signature rolled-back upper rose petal lip (strongest on outer & mid whorls)
  const upperPhase = Math.max(0, (axial - 0.66) / 0.34);
  const lipScroll =
    upperPhase ** 1.7 * (1 - whorlT * 0.8) * (0.22 + 0.1 * petal.curl);

  // 3. rosetteIncurve: strong inward cupping on inner whorls so the rosette heart closes into a plump dome
  const innerIncurve =
    Math.max(0, (axial - 0.38) / 0.62) ** 1.45 * whorlT ** 1.1 * 0.34;

  // 4. spiralImbrication: clockwise rose tile-overlap (one edge tucks under neighbor, other wraps outside)
  const spiralImbrication =
    across * (0.045 + 0.025 * whorlT) * Math.sin(axial * Math.PI * 0.9) * roseScale;

  const r = Math.max(
    0.018,
    baseRadius +
      length * (chaliceFlare * bellyCurve + lipScroll * 0.55 - innerIncurve * 0.58) +
      spiralImbrication,
  );

  // Broad overlapping rounded-obovate rose petals wrapping cleanly around the circular cup
  const widthEnvelope =
    0.26 * (1 - axial) + 0.92 * Math.sin(axial ** 0.66 * Math.PI) ** 0.68;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 5 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 11 - petal.noiseOffset * 0.7);
  // Wide angular overlap so each concentric ring reads as continuous overlapping rose arcs
  const halfAngle =
    (0.62 + 0.14 * whorlT) * (petal.width / 78) * widthEnvelope * edgeNoise;
  const theta = across * halfAngle;

  // 5. quarteredFold: antique English rose quartering wave inside the inner rosette whorls
  const quarteredFold =
    Math.cos(across * Math.PI * 2 + petal.noiseOffset) *
    whorlT ** 1.3 *
    Math.sin(axial * Math.PI) *
    0.042 *
    roseScale;

  // Tall cupped wall height (deep English rose bowl, NOT a flat daisy plate)
  const cupRise =
    Math.sin(axial * Math.PI * (0.54 + 0.08 * whorlT)) ** 0.78 *
    (0.86 + 0.24 * whorlT + 0.12 * (petal.cup - 0.85) + closureOffset * 0.28) *
    length;

  // 6. outerGuardReflex: gentle downward roll only at the very top rim of outer guard petals
  const outerGuardReflex =
    upperPhase ** 1.85 * (1 - whorlT) ** 1.6 * 0.24 * petal.curl * roseScale;

  // Concave spooning across the petal width
  const crossCup =
    across * across * (0.08 + 0.05 * whorlT) * Math.sin(axial * Math.PI * 0.85) * roseScale;

  // Subtle apical scroll-point characteristic of rose petals
  const apexPointLift =
    Math.exp(-((across / 0.28) ** 2)) *
    upperPhase ** 1.4 *
    (0.06 + 0.04 * (1 - whorlT)) *
    roseScale;

  const height =
    baseHeight +
    cupRise +
    apexPointLift -
    outerGuardReflex +
    crossCup +
    quarteredFold;

  return {
    radial: r * Math.cos(theta),
    height,
    lateral: r * Math.sin(theta),
  };
}

export function calculateRoseCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    ROSE_PETAL_AXIAL_SEGMENTS,
    ROSE_PETAL_ACROSS_SEGMENTS,
    computeRosePetalLocalPoint,
    closure,
  );
}
