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
import { calculateSunflowerCrownRadius } from "./geometry.ts";

const SUNFLOWER_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "sunflower",
);

function createSunflowerMap(
  seed: number,
  preset: FlowerPreset = SUNFLOWER_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-12, 12),
    y: 400 + random.range(-14, 14),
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
  } = resolveBotanicalPalette(random, preset, "Sunflower");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalBaseColor));
  const baseRotation = random.range(-0.15, 0.15);
  const petals: PetalParameters[] = Array.from(
    { length: preset.petalStyle.count },
    (_, index) => {
      const innerWhorl = index % 2 === 1;
      const angle =
        baseRotation +
        (index * Math.PI * 2) / preset.petalStyle.count +
        random.range(-0.02, 0.02);
      const originRadius = innerWhorl ? 64 : 74;
      return {
        center: {
          x: center.x + Math.cos(angle) * originRadius,
          y: center.y + Math.sin(angle) * (originRadius * 0.88),
        },
        angle,
        length: random.range(innerWhorl ? 172 : 186, innerWhorl ? 194 : 210),
        width: random.range(innerWhorl ? 38 : 42, innerWhorl ? 45 : 49),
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
    type: "sunflower",
    seed,
    center,
    boundingRadius: calculateSunflowerCrownRadius(petals, 0.55),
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
      radius: 76,
      positionYFactor: 0.02,
      scale: [1, 0.24, 1],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.16,
      stamenColors: [centerStamen],
      stamenCount: 55,
    },
    stem: {
      start: { x: center.x, y: center.y + 68 },
      control1: { x: center.x + random.range(-48, 48), y: center.y + 240 },
      control2: { x: center.x + random.range(-56, 56), y: 780 },
      end: { x: center.x + random.range(-24, 24), y: 955 },
      width: 50,
      color: random.choice(["#3b8c32", "#45993b", "#2f7829"]),
    },
  };
}

export const sunflowerGenerator: FlowerGenerator = {
  type: "sunflower",
  bouquetProfile: {
    scale: 0.6,
    role: "hero",
    visualWeight: 3,
    spacingMultiplier: 1.12,
    heightOffset: 0.08,
  },
  calculateCrownRadius: calculateSunflowerCrownRadius,
  createMap: (seed: number) => createSunflowerMap(seed, SUNFLOWER_PRESET),
};
