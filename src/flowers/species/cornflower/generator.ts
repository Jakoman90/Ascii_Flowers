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
import { calculateCornflowerCrownRadius } from "./geometry.ts";

const CORNFLOWER_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "cornflower",
);

function createCornflowerMap(
  seed: number,
  preset: FlowerPreset = CORNFLOWER_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 410 + random.range(-10, 10),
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
  } = resolveBotanicalPalette(random, preset, "Cornflower");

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
      const originRadius = innerWhorl ? 14 : 18;
      return {
        center: {
          x: center.x + Math.cos(angle) * originRadius,
          y: center.y + Math.sin(angle) * (originRadius * 0.88),
        },
        angle,
        length: random.range(innerWhorl ? 116 : 140, innerWhorl ? 128 : 150),
        width: random.range(innerWhorl ? 18 : 23, innerWhorl ? 22 : 27),
        visible: true,
        whorl: innerWhorl ? 1 : 0,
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
    type: "cornflower",
    seed,
    center,
    boundingRadius: calculateCornflowerCrownRadius(petals, 0.55),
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
      radius: 24,
      positionYFactor: 0.04,
      scale: [1, 0.58, 1],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.12,
      stamenColors: [centerStamen],
      stamenCount: 34,
    },
    stem: {
      start: { x: center.x, y: center.y + 34 },
      control1: { x: center.x + random.range(-30, 30), y: center.y + 190 },
      control2: { x: center.x + random.range(-40, 40), y: 760 },
      end: { x: center.x + random.range(-20, 20), y: 950 },
      width: 20,
      color: random.choice(["#4f7e55", "#47734d", "#598b5f"]),
    },
  };
}

export const cornflowerGenerator: FlowerGenerator = {
  type: "cornflower",
  bouquetProfile: {
    scale: 0.62,
    role: "filler",
    visualWeight: 0.85,
    spacingMultiplier: 1.04,
    heightOffset: 0.0,
  },
  calculateCrownRadius: calculateCornflowerCrownRadius,
  createMap: (seed: number) => createCornflowerMap(seed, CORNFLOWER_PRESET),
};
