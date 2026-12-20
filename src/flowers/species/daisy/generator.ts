import rawPreset from "./preset.json";
import {
  hexToRgb,
  resolveBotanicalPalette,
  rgbToHsl,
} from "../../core/colors.ts";
import { normalizeFlowerPreset } from "../../core/presets.ts";
import { SeededRandom } from "../../core/random.ts";
import type {
  FlowerGenerator,
  FlowerMap,
  FlowerPreset,
  PetalParameters,
  Point,
} from "../../core/types.ts";
import { calculateDaisyCrownRadius } from "./geometry.ts";

const DAISY_PRESET: FlowerPreset = normalizeFlowerPreset(rawPreset, "daisy");

function createDaisyMap(
  seed: number,
  preset: FlowerPreset = DAISY_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-12, 12),
    y: 410 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Daisy");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalBaseColor));
  const baseRotation = random.range(-0.18, 0.18);
  const petals: PetalParameters[] = Array.from(
    { length: preset.petalStyle.count },
    (_, index) => {
      const innerWhorl = index % 2 === 1;
      const angle =
        baseRotation +
        (index * Math.PI * 2) / preset.petalStyle.count +
        random.range(-0.025, 0.025);
      const originRadius = innerWhorl ? 28 : 34;
      return {
        center: {
          x: center.x + Math.cos(angle) * originRadius,
          y: center.y + Math.sin(angle) * (originRadius * 0.88),
        },
        angle,
        length: random.range(innerWhorl ? 136 : 144, innerWhorl ? 152 : 162),
        width: random.range(innerWhorl ? 17 : 19, innerWhorl ? 21 : 24),
        visible: true,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: innerWhorl ? 1 : 0.9,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(
          preset.petalStyle.curl[0],
          preset.petalStyle.curl[1],
        ),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      };
    },
  );

  return {
    type: "daisy",
    seed,
    center,
    boundingRadius: calculateDaisyCrownRadius(petals, 0.55),
    hue,
    saturation,
    depth: 0,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    stigmaColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.03,
    petals,
    animation: preset.animation,
    centerProfile: {
      radius: 36,
      positionYFactor: 0.06,
      scale: [1, 0.52, 1],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.22,
      stamenColors: [centerStamen],
      stamenCount: 36,
    },
    stem: {
      start: { x: center.x, y: center.y + 34 },
      control1: { x: center.x + random.range(-32, 32), y: center.y + 200 },
      control2: { x: center.x + random.range(-44, 44), y: 760 },
      end: { x: center.x + random.range(-22, 22), y: 950 },
      width: 22,
      color: random.choice(["#3aa848", "#349940", "#42b552"]),
    },
  };
}

export const daisyGenerator: FlowerGenerator = {
  type: "daisy",
  bouquetProfile: {
    scale: 0.6,
    role: "filler",
    visualWeight: 0.8,
    spacingMultiplier: 0.96,
    heightOffset: -0.02,
  },
  calculateCrownRadius: calculateDaisyCrownRadius,
  createMap: (seed: number) => createDaisyMap(seed, DAISY_PRESET),
};
