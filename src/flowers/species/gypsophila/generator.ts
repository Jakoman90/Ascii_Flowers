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
  calculateGypsophilaCrownRadius,
  computeGypsophilaBranchletTip,
} from "./geometry.ts";

const GYPSOPHILA_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "gypsophila",
);

/** 7 dichasial pairs (2 apical + 4 upper-mid + 4 mid + 4 outer skirt = 14 branchlet florets). */
const DICHASIAL_PAIR_TIERS = [0, 1, 1, 2, 2, 3, 3] as const;

function createGypsophilaMap(
  seed: number,
  preset: FlowerPreset = GYPSOPHILA_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 440 + random.range(-10, 10),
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
  } = resolveBotanicalPalette(random, preset, "Gypsophila");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(0, Math.PI * 2);

  // Opposite-decussate primary branch angles for the 7 dichasial pairs
  const pairBaseAngles = [
    baseRotation,
    baseRotation + Math.PI * 0.25,
    baseRotation + Math.PI * 1.25,
    baseRotation + Math.PI * 0.72,
    baseRotation + Math.PI * 1.72,
    baseRotation + Math.PI * 0.48,
    baseRotation + Math.PI * 1.48,
  ];

  const petals: PetalParameters[] = [];
  for (let pairIndex = 0; pairIndex < DICHASIAL_PAIR_TIERS.length; pairIndex += 1) {
    const tier = DICHASIAL_PAIR_TIERS[pairIndex];
    const forkHalfAngle = tier === 0 ? 1.45 : tier === 1 ? 0.44 : tier === 2 ? 0.36 : 0.32;
    const tierScale = tier === 0 ? 0.94 : tier === 1 ? 0.99 : tier === 2 ? 1.02 : 1.04;

    for (const side of [-1, 1] as const) {
      const angle =
        pairBaseAngles[pairIndex] +
        side * forkHalfAngle +
        random.range(-0.1, 0.1);
      const length = random.range(103, 115) * tierScale;
      const width = random.range(34, 41) * (tier === 0 ? 0.94 : 1.02);
      const noiseOffset = random.range(0, Math.PI * 2);
      const tip = computeGypsophilaBranchletTip(
        { whorl: tier, angle, length, noiseOffset },
        0.55,
      );

      petals.push({
        center: {
          x: center.x + tip.x * 100,
          y: center.y - tip.y * 52 + tip.z * 75,
        },
        angle,
        length,
        width,
        visible: true,
        whorl: tier,
        noiseOffset,
        depth: 1 - tier * 0.22,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "gypsophila",
    seed,
    center,
    boundingRadius: calculateGypsophilaCrownRadius(petals, 0.55),
    hue,
    saturation,
    depth: 0,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    stigmaColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.07,
    petals,
    animation: preset.animation,
    centerProfile: {
      radius: 16,
      positionYFactor: 0.1,
      scale: [0.85, 1.15, 0.85],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.1,
      stamenColors: [centerStamen],
      stamenCount: 5,
    },
    stem: {
      start: { x: center.x, y: center.y + 18 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 190 },
      control2: { x: center.x + random.range(-24, 24), y: 760 },
      end: { x: center.x + random.range(-14, 14), y: 952 },
      width: 14,
      color: centerCore,
    },
  };
}

export const gypsophilaGenerator: FlowerGenerator = {
  type: "gypsophila",
  bouquetProfile: {
    scale: 0.68,
    role: "filler",
    visualWeight: 0.5,
    spacingMultiplier: 1.12,
    heightOffset: 0.06,
  },
  calculateCrownRadius: calculateGypsophilaCrownRadius,
  createMap: createGypsophilaMap,
};
