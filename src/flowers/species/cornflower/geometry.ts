import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const CORNFLOWER_PETAL_REFERENCE_LENGTH = 142;
export const CORNFLOWER_PETAL_AXIAL_SEGMENTS = 28;
export const CORNFLOWER_PETAL_ACROSS_SEGMENTS = 16;

export type CornflowerPetalLocalPoint = TepalLocalPoint;

export function computeCornflowerPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): CornflowerPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const cfScale = petal.length / CORNFLOWER_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const halfWidthBase = petal.width * WORLD_SCALE * (innerWhorl ? 0.86 : 1.08);
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const baseRadius = (innerWhorl ? 0.13 : 0.17) * cfScale;
  const baseHeight = (innerWhorl ? -0.01 : -0.09) * cfScale;

  // 1. Tubular base flare: slender basal claw (axial < 0.22) widening into a trumpet limb
  const flareT = Math.max(0, Math.min(1, (axial - 0.1) / 0.78));
  const flareSmooth = flareT * flareT * (3 - 2 * flareT);
  const tipTaper = 1 - 0.06 * Math.max(0, (axial - 0.88) / 0.12);
  const tubularBaseFlare = (0.11 + 0.89 * flareSmooth ** 0.82) * tipTaper;

  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 6 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 11 - petal.noiseOffset * 0.7);
  const lateral = halfWidthBase * tubularBaseFlare * edgeNoise * across;

  // 2. Crown arch and recurve: upright inner florets vs flaring arched outer florets
  const radialProgress =
    0.34 * axial + 0.66 * Math.sin((axial * Math.PI) / 2) ** 1.18;
  const tipRecurve = Math.max(0, (axial - 0.68) / 0.32) ** 1.75;
  const funnelLift =
    Math.sin(axial * Math.PI * 0.66) ** 0.82 *
    (0.42 + 0.22 * (petal.cup - 0.45) + closureOffset * 0.48) *
    cfScale *
    (innerWhorl ? 1.38 : 0.88);
  const recurveDrop =
    tipRecurve *
    (0.2 + 0.14 * petal.curl) *
    cfScale *
    (innerWhorl ? 0.68 : 1.16);
  const crownArchAndRecurve = funnelLift - recurveDrop;

  // 3. Serrated apex teeth: 5 deep pointed lobes at the flared ray floret tip
  const apexZone = Math.max(0, (axial - 0.72) / 0.28) ** 1.35;
  const toothWave = Math.cos(across * Math.PI * 5);
  const centralAccent = 1 - 0.18 * across * across;
  const toothProfile =
    (0.5 * (toothWave + 1)) ** 0.75 * centralAccent - 0.55;
  const serratedApexTeeth =
    toothProfile *
    apexZone *
    0.22 *
    length *
    (innerWhorl ? 0.88 : 1.0);

  const radial =
    baseRadius +
    length *
      (0.8 * radialProgress - 0.05 * tipRecurve) *
      (1 - closureOffset * 0.34 * axial) +
    serratedApexTeeth;

  // 4. Trumpet cross-cup: tight tubular throat U-cup transitioning to flared limb concavity
  const tubeCupFactor = 1.45 - 0.65 * Math.min(1, axial / 0.45);
  const trumpetCrossCup =
    across *
    across *
    0.085 *
    tubeCupFactor *
    Math.sin(axial * Math.PI * 0.88) *
    cfScale *
    (innerWhorl ? 1.18 : 0.95);

  // 5. Longitudinal fluting: crisp vascular pleats aligned with the 5 apical teeth
  const longitudinalFluting =
    toothWave *
    0.018 *
    Math.sin(axial * Math.PI * 0.92) *
    (0.35 + 0.65 * axial) *
    cfScale;

  // 6. Margin ruffle: subtle organic undulation along flared trumpet edges
  const marginRuffle =
    Math.sin(axial * Math.PI * 5.5 + petal.noiseOffset) *
    Math.abs(across) ** 1.6 *
    Math.sin(axial * Math.PI) *
    0.042 *
    petal.curl *
    cfScale;

  const apexLift = toothProfile * apexZone * 0.025 * cfScale;

  return {
    radial,
    height:
      baseHeight +
      crownArchAndRecurve +
      trumpetCrossCup +
      longitudinalFluting +
      marginRuffle +
      apexLift,
    lateral,
  };
}

export function calculateCornflowerCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    CORNFLOWER_PETAL_AXIAL_SEGMENTS,
    CORNFLOWER_PETAL_ACROSS_SEGMENTS,
    computeCornflowerPetalLocalPoint,
    closure,
  );
}
