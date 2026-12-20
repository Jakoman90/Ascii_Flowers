import rawPreset from "./preset.json";
import { hexToRgb, resolveBotanicalPalette, rgbToHsl } from "../../core/colors.ts";
import { normalizeFlowerPreset } from "../../core/presets.ts";
import { SeededRandom } from "../../core/random.ts";
import type {
  FlowerGenerator,
  FlowerMap,
  FlowerPreset,
  PetalParameters,
  Point,
} from "../../core/types.ts";
import {
  calculateEucalyptusCrownRadius,
  computeEucalyptusStemNode,
  EUCALYPTUS_PAIR_COUNT,
} from "./geometry.ts";

const EUCALYPTUS_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "eucalyptus",
);

function createEucalyptusMap(
  seed: number,
  preset: FlowerPreset = EUCALYPTUS_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 450 + random.range(-12, 12),
  };

  const {
    variant,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    centerCore,
    centerStamen,
    stigmaColor,
  } = resolveBotanicalPalette(random, preset, "Eucalyptus");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(0, Math.PI * 2);

  // Uniform base blade length across all 16 leaves guarantees eucScale === speciesScale
  // so every leaf base locks onto computeEucalyptusStemNode in 3D.
  const baseLength = random.range(78, 86);
  const baseWidth = random.range(34, 42);

  const petals: PetalParameters[] = [];
  for (let pairIndex = 0; pairIndex < EUCALYPTUS_PAIR_COUNT; pairIndex += 1) {
    const tierNorm = pairIndex / (EUCALYPTUS_PAIR_COUNT - 1);
    const pairAngle =
      baseRotation + pairIndex * (Math.PI * 0.44) + random.range(-0.1, 0.1);
    const node = computeEucalyptusStemNode(pairIndex, 1, 0.55);

    for (let side = 0; side < 2; side += 1) {
      const angle = pairAngle + side * Math.PI + random.range(-0.04, 0.04);
      petals.push({
        center: {
          x: center.x + node.x * 100 + Math.cos(angle) * 6,
          y: center.y - node.y * 100 + Math.sin(angle) * 4,
        },
        angle,
        length: baseLength,
        width: baseWidth,
        visible: true,
        whorl: pairIndex,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: 0.25 + tierNorm * 0.75,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "eucalyptus",
    seed,
    center,
    boundingRadius: calculateEucalyptusCrownRadius(petals, 0.55),
    hue,
    saturation,
    depth: 0,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    stigmaColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.05,
    petals,
    animation: preset.animation,
    centerProfile: {
      radius: 10,
      positionYFactor: -0.04,
      scale: [0.6, 1.3, 0.6],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.07,
      stamenColors: [centerStamen],
      stamenCount: 2,
    },
    stem: {
      start: { x: center.x, y: center.y + 68 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 210 },
      control2: { x: center.x + random.range(-24, 24), y: 780 },
      end: { x: center.x + random.range(-14, 14), y: 954 },
      width: 10,
      color: centerCore,
    },
  };
}

export const eucalyptusGenerator: FlowerGenerator = {
  type: "eucalyptus",
  bouquetProfile: {
    scale: 0.78,
    role: "filler",
    visualWeight: 0.7,
    spacingMultiplier: 1.12,
    heightOffset: 0.16,
  },
  calculateCrownRadius: calculateEucalyptusCrownRadius,
  createMap: (seed: number) => createEucalyptusMap(seed, EUCALYPTUS_PRESET),
};
