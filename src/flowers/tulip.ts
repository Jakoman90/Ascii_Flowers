import { calculateFlowerBoundingRadius } from "./geometry.ts";
import { SeededRandom } from "./random.ts";
import type { FlowerMap, PetalParameters, Point } from "./types.ts";

const TULIP_COLORS = [
  "#ff3658",
  "#ff8eb2",
  "#ffe45c",
  "#ff8248",
  "#fff5e6",
  "#c74f82",
] as const;

export function createTulipMap(seed: number): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-8, 8),
    y: 430 + random.range(-12, 12),
  };
  const petalColor = random.choice(TULIP_COLORS);
  const petals: PetalParameters[] = Array.from({ length: 6 }, (_, index) => {
    const innerWhorl = index % 2 === 1;
    return {
      center,
      angle: (index * Math.PI) / 3 + random.range(-0.035, 0.035),
      length: random.range(innerWhorl ? 126 : 116, innerWhorl ? 142 : 132),
      width: random.range(124, 144),
      visible: true,
      noiseOffset: random.range(0, Math.PI * 2),
      depth: innerWhorl ? 1 : 0.92,
      cup: random.range(0.85, 1.05),
      curl: random.range(0.18, 0.28),
      samples: 48,
      edgeNoise: [0.018, 0.008],
    };
  });

  return {
    type: "tulip",
    seed,
    center,
    boundingRadius: calculateFlowerBoundingRadius(center, petals),
    hue: 0,
    saturation: 0,
    depth: 0,
    petalColor,
    petalEmissiveIntensity: 0.12,
    petals,
    animation: {
      rotationSpeed: 0.025,
      swayAmplitude: 0.015,
      swaySpeed: 0.55,
    },
    stem: {
      start: { x: center.x, y: center.y + 8 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 150 },
      control2: { x: center.x + random.range(-30, 30), y: 760 },
      end: { x: center.x + random.range(-20, 20), y: 850 },
      width: 25,
      color: "#3d813e",
    },
  };
}

export const tulipGenerator = {
  type: "tulip",
  createMap: createTulipMap,
};
