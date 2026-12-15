import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const CRASPEDIA_PETAL_REFERENCE_LENGTH = 54;
export const CRASPEDIA_PETAL_AXIAL_SEGMENTS = 28;
export const CRASPEDIA_PETAL_ACROSS_SEGMENTS = 16;

export type CraspediaPetalLocalPoint = TepalLocalPoint;

export function computeCraspediaPetalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): CraspediaPetalLocalPoint {
  const WORLD_SCALE = 0.01;
  const crasScale = petal.length / CRASPEDIA_PETAL_REFERENCE_LENGTH;
  const baseGlobeRadius = petal.length * WORLD_SCALE;
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureScale = 1 - (closure - tuck - 0.55) * 0.08;

  // Map axial (0..1) from south pole (stem neck) to north pole (crown) of the compound sphere
  const phi = axial * Math.PI;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);

  // 6 overlapping spherical lune sectors covering 360° (inner/outer whorl slight radial stagger)
  const halfAngle = (Math.PI / 3) * (innerWhorl ? 1.06 : 1.02);
  const theta = across * halfAngle;

  // 1. globeRadius: spherical compound syncephalum radius
  // 2. partialHeadBumps: macro bumps representing clustered partial capitula
  const partialHeadBumps =
    (0.5 +
      0.5 *
        Math.cos(axial * Math.PI * 10 + petal.noiseOffset) *
        Math.cos(across * Math.PI * 4 - petal.noiseOffset * 0.6)) *
    0.042 *
    sinPhi *
    crasScale;

  // 3. floretTuftRelief: fine micro-tufts of 5-lobed tubular disc florets
  const floretTuftRelief =
    Math.sin(axial * Math.PI * 18 + across * Math.PI * 6) *
    0.014 *
    sinPhi *
    crasScale;

  // 4. bractBaseTuck: subtle involucre indentation right where the scape enters the sphere
  const bractBaseTuck = -(Math.max(0, 1 - axial / 0.14) ** 2) * 0.045 * crasScale;

  // 5. crownOrganicJitter: gentle organic asymmetry
  const crownOrganicJitter =
    (petal.edgeNoise[0] * Math.sin(axial * Math.PI * 5 + petal.noiseOffset) +
      petal.edgeNoise[1] * Math.cos(across * Math.PI * 3 + petal.noiseOffset)) *
    0.45 *
    baseGlobeRadius;

  const r = Math.max(
    0.02,
    (baseGlobeRadius * (innerWhorl ? 0.99 : 1.01) +
      partialHeadBumps +
      floretTuftRelief +
      bractBaseTuck +
      crownOrganicJitter) *
      closureScale,
  );

  // Lift sphere center so the stem attaches cleanly at the south pole (y ≈ 0)
  const centerY = baseGlobeRadius * 0.96;
  const horizontalR = r * sinPhi;

  return {
    radial: horizontalR * Math.cos(theta),
    height: centerY - r * cosPhi,
    lateral: horizontalR * Math.sin(theta),
  };
}

export function calculateCraspediaCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  // Include a small margin for the protruding Fibonacci partial-head floret tufts
  return (
    calculateGridCrownRadius(
      petals,
      CRASPEDIA_PETAL_AXIAL_SEGMENTS,
      CRASPEDIA_PETAL_ACROSS_SEGMENTS,
      computeCraspediaPetalLocalPoint,
      closure,
    ) * 1.12
  );
}
