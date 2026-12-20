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
import { calculatePoppyCrownRadius } from "./geometry.ts";

const POPPY_PRESET: FlowerPreset = normalizeFlowerPreset(rawPreset, "poppy");

function createPoppyMap(
  seed: number,
  preset: FlowerPreset = POPPY_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-12, 12),
    y: 420 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Poppy");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(-0.22, 0.22);
  const petals: PetalParameters[] = Array.from(
    { length: preset.petalStyle.count },
    (_, index) => {
      const innerWhorl = index % 2 === 1;
      const angle =
        baseRotation +
        (index * Math.PI * 2) / preset.petalStyle.count +
        random.range(-0.04, 0.04);
      return {
        center: {
          x: center.x + Math.cos(angle) * (innerWhorl ? 14 : 18),
          y: center.y + Math.sin(angle) * (innerWhorl ? 12 : 16),
        },
        angle,
        length: random.range(innerWhorl ? 182 : 198, innerWhorl ? 198 : 214),
        width: random.range(innerWhorl ? 132 : 146, innerWhorl ? 148 : 162),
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
    type: "poppy",
    seed,
    center,
    boundingRadius: calculatePoppyCrownRadius(petals, 0.55),
    hue,
    saturation,
    depth: 0,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    stigmaColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.09,
    petals,
    animation: preset.animation,
    centerProfile: {
      radius: 76,
      positionYFactor: 0.42,
      scale: [0.85, 0.55, 0.85],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.15,
      stamenColors: [centerStamen],
      stamenCount: 38,
    },
    stem: {
      start: { x: center.x, y: center.y + 22 },
      control1: { x: center.x + random.range(-36, 36), y: center.y + 180 },
      control2: { x: center.x + random.range(-44, 44), y: 740 },
      end: { x: center.x + random.range(-24, 24), y: 950 },
      width: 24,
      color: random.choice(["#3a7d34", "#468c3e", "#2f6b2b"]),
    },
  };
}

export const poppyGenerator: FlowerGenerator = {
  type: "poppy",
  bouquetProfile: {
    scale: 0.64,
    role: "secondary",
    visualWeight: 1,
    spacingMultiplier: 1.06,
    heightOffset: 0,
  },
  calculateCrownRadius: calculatePoppyCrownRadius,
  createMap: (seed: number) => createPoppyMap(seed, POPPY_PRESET),
};
