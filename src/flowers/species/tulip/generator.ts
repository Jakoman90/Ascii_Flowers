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
import { calculateTulipCrownRadius } from "./geometry.ts";

const TULIP_PRESET: FlowerPreset = normalizeFlowerPreset(rawPreset, "tulip");

function createTulipMap(
  seed: number,
  preset: FlowerPreset = TULIP_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-8, 8),
    y: 430 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Tulip");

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
      return {
        center: {
          x: center.x + Math.cos(angle) * (innerWhorl ? 10 : 14),
          y: center.y + Math.sin(angle) * (innerWhorl ? 8 : 12),
        },
        angle,
        length: random.range(innerWhorl ? 178 : 168, innerWhorl ? 194 : 184),
        width: random.range(86, 100),
        visible: true,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: innerWhorl ? 1 : 0.9,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      };
    },
  );

  return {
    type: "tulip",
    seed,
    center,
    boundingRadius: calculateTulipCrownRadius(petals),
    hue,
    saturation,
    depth: 0,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    stigmaColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.08,
    petals,
    animation: preset.animation,
    centerProfile: {
      radius: 36,
      positionYFactor: -0.1,
      scale: [0.85, 1.4, 0.85],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.14,
      stamenColors: [centerStamen],
      stamenCount: 6,
    },
    stem: {
      start: { x: center.x, y: center.y + 12 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 150 },
      control2: { x: center.x + random.range(-30, 30), y: 760 },
      end: { x: center.x + random.range(-20, 20), y: 860 },
      width: 26,
      color: random.choice(["#3d813e", "#357538", "#448a44"]),
    },
  };
}

export const tulipGenerator: FlowerGenerator = {
  type: "tulip",
  bouquetProfile: {
    scale: 0.95,
    role: "secondary",
    visualWeight: 1.4,
    spacingMultiplier: 1.125,
    heightOffset: 0.06,
  },
  calculateCrownRadius: calculateTulipCrownRadius,
  createMap: (seed: number) => createTulipMap(seed, TULIP_PRESET),
};
