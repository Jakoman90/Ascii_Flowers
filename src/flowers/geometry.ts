import type { FlowerMap, PetalParameters, Point } from "./types.ts";
import { Box3, Vector3 } from "three";
import { TUCK_MARGIN } from "./bouquetConfig.ts";

export function calculateDominantBottomShell(
  dominantHeight: number,
  radialDistance: number,
  corollaRadius: number,
): number {
  const normalizedRadius = Math.max(
    0,
    Math.min(1, radialDistance / Math.max(corollaRadius, 1)),
  );
  const reverseCup = (1 - normalizedRadius) ** 1.55;
  return dominantHeight - TUCK_MARGIN - reverseCup * 0.18;
}

export function calculatePetalBoundingRadius(petal: PetalParameters): number {
  const maximumAxialExtent =
    petal.length *
    (1 +
      Math.abs(petal.edgeNoise[0]) +
      Math.abs(petal.edgeNoise[1]) +
      Math.abs(petal.cup) * 0.035);
  const maximumLateralExtent =
    petal.width * (0.84 + Math.abs(petal.curl) * 0.12);
  return Math.hypot(maximumAxialExtent, maximumLateralExtent);
}

export function calculatePetalDirectionalExtent(
  petal: PetalParameters,
  direction: Point,
): number {
  const directionLength = Math.hypot(direction.x, direction.y);
  if (directionLength === 0) {
    return calculatePetalBoundingRadius(petal);
  }
  const cosine = Math.cos(petal.angle) * (direction.x / directionLength) +
    Math.sin(petal.angle) * (direction.y / directionLength);
  const sine = Math.abs(
    Math.sin(petal.angle) * (direction.x / directionLength) -
      Math.cos(petal.angle) * (direction.y / directionLength),
  );
  const axialExtent =
    petal.length *
    (1 + Math.abs(petal.cup) * 0.035 + Math.abs(petal.edgeNoise[0]));
  const lateralExtent =
    petal.width * (0.84 + Math.abs(petal.curl) * 0.12);
  return Math.max(0, cosine) * axialExtent + sine * lateralExtent;
}

export function isPetalBaseCollision(
  petal: PetalParameters,
  direction: Point,
): boolean {
  const distance = Math.hypot(direction.x, direction.y);
  if (distance === 0) {
    return true;
  }
  const axisX = Math.cos(petal.angle);
  const axisY = Math.sin(petal.angle);
  const projection = direction.x * axisX + direction.y * axisY;
  const lateralDistance = Math.abs(direction.x * axisY - direction.y * axisX);
  return (
    projection >= -petal.width * 0.18 &&
    projection <= petal.length * 0.14 &&
    lateralDistance <= petal.width * 0.9
  );
}

export function calculatePetalBounds(petal: PetalParameters): Box3 {
  const axisX = Math.cos(petal.angle);
  const axisY = Math.sin(petal.angle);
  const axialExtent =
    petal.length *
    (1 + Math.abs(petal.cup) * 0.035 + Math.abs(petal.edgeNoise[0]));
  const lateralExtent =
    petal.width * (0.84 + Math.abs(petal.curl) * 0.12);
  const extentX = Math.hypot(axisX * axialExtent, axisY * lateralExtent);
  const extentY = Math.hypot(axisY * axialExtent, axisX * lateralExtent);
  return new Box3(
    new Vector3(petal.center.x - extentX, petal.center.y - extentY, -1),
    new Vector3(petal.center.x + extentX, petal.center.y + extentY, 1),
  );
}

export function calculateBoxOverlapRatio(first: Box3, second: Box3): number {
  if (!first.intersectsBox(second)) {
    return 0;
  }
  const overlapWidth = Math.max(
    0,
    Math.min(first.max.x, second.max.x) - Math.max(first.min.x, second.min.x),
  );
  const overlapHeight = Math.max(
    0,
    Math.min(first.max.y, second.max.y) - Math.max(first.min.y, second.min.y),
  );
  const overlapArea = overlapWidth * overlapHeight;
  const firstArea = Math.max(
    (first.max.x - first.min.x) * (first.max.y - first.min.y),
    1,
  );
  const secondArea = Math.max(
    (second.max.x - second.min.x) * (second.max.y - second.min.y),
    1,
  );
  return overlapArea / Math.min(firstArea, secondArea);
}

export function calculateFlowerBoundingRadius(
  center: Point,
  petals: readonly PetalParameters[],
): number {
  return Math.max(
    ...petals.map(
      (petal) =>
        petal.visible !== false
          ? Math.hypot(
              petal.center.x - center.x,
              petal.center.y - center.y,
            ) + calculatePetalBoundingRadius(petal)
          : 0,
    ),
  );
}

export function updateFlowerBoundingRadius(flower: FlowerMap): void {
  flower.boundingRadius = calculateFlowerBoundingRadius(
    flower.center,
    flower.petals,
  );
}
