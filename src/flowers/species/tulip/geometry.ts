import { calculateGridCrownRadius } from "../../core/geometry.ts";
import type { PetalParameters, TepalLocalPoint } from "../../core/types.ts";

export const TULIP_PETAL_REFERENCE_LENGTH = 180;
export const TULIP_PETAL_AXIAL_SEGMENTS = 28;
export const TULIP_PETAL_ACROSS_SEGMENTS = 16;

export type TulipTepalLocalPoint = TepalLocalPoint;

export function computeTulipTepalLocalPoint(
  axial: number,
  across: number,
  petal: PetalParameters,
  innerWhorl: boolean,
  closure = 0.55,
): TulipTepalLocalPoint {
  const WORLD_SCALE = 0.01;
  const tulipScale = petal.length / TULIP_PETAL_REFERENCE_LENGTH;
  const length = petal.length * WORLD_SCALE;
  const tuck = Math.max(0, Math.min(0.34, petal.tuckBend ?? 0));
  const closureOffset = (closure - tuck - 0.55) * 0.35;

  const baseRadius = (innerWhorl ? 0.055 : 0.088) * tulipScale;
  const baseHeight = (innerWhorl ? -0.3 : -0.34) * tulipScale;

  const bellyCurve = Math.sin(axial ** 0.72 * Math.PI * 0.68);
  const rimIncurve =
    Math.max(0, (axial - 0.52) / 0.48) ** 1.5 *
    (0.12 + closureOffset * 0.25);
  const whorlScale = innerWhorl ? 0.93 : 1.02;
  const gobletRadius =
    (baseRadius +
      length *
        (0.34 * bellyCurve - rimIncurve) *
        (1 - closureOffset * 0.25 * axial)) *
    whorlScale;

  const cupRise =
    Math.sin(axial * Math.PI * 0.54) ** 0.88 *
    (0.98 + 0.14 * (petal.cup - 0.95) + closureOffset * 0.35) *
    length *
    (innerWhorl ? 1.04 : 0.98);

  const widthScale = (petal.width / 89) * (innerWhorl ? 1.05 : 0.96);
  const widthEnvelope =
    0.22 * (1 - axial) +
    0.84 * Math.sin(axial ** 0.68 * Math.PI) ** 0.7 +
    0.06 * axial;
  const edgeNoise =
    1 +
    petal.edgeNoise[0] * Math.sin(axial * Math.PI * 7 + petal.noiseOffset) +
    petal.edgeNoise[1] *
      Math.sin(axial * Math.PI * 13 - petal.noiseOffset * 0.7);

  const halfAngle = 0.68 * widthScale * widthEnvelope * edgeNoise;
  const theta = across * halfAngle;

  const crossCup =
    -(across * across) * 0.028 * Math.sin(axial * Math.PI * 0.9) * tulipScale;
  const midribKeel =
    Math.exp(-((across / 0.22) ** 2)) *
    0.018 *
    Math.sin(axial * Math.PI * 0.85) *
    tulipScale;
  const r = Math.max(0.02, gobletRadius + crossCup + midribKeel);

  const edgeRuffle =
    Math.sin(axial * Math.PI * 4 + petal.noiseOffset) *
    Math.abs(across) ** 1.8 *
    Math.sin(axial * Math.PI) *
    0.022 *
    petal.curl *
    tulipScale;

  return {
    radial: r * Math.cos(theta),
    height: baseHeight + cupRise + edgeRuffle,
    lateral: r * Math.sin(theta),
  };
}

export function calculateTulipCrownRadius(
  petals: readonly PetalParameters[],
  closure = 0.55,
): number {
  return calculateGridCrownRadius(
    petals,
    TULIP_PETAL_AXIAL_SEGMENTS,
    TULIP_PETAL_ACROSS_SEGMENTS,
    computeTulipTepalLocalPoint,
    closure,
  );
}
