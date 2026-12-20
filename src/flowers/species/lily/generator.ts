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
import { calculateLilyCrownRadius } from "./geometry.ts";

const LILY_PRESET: FlowerPreset = normalizeFlowerPreset(rawPreset, "lily");

function createLilyMap(
  seed: number,
  preset: FlowerPreset = LILY_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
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
  } = resolveBotanicalPalette(random, preset, "Lily");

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
          x: center.x + Math.cos(angle) * (innerWhorl ? 14 : 18),
          y: center.y + Math.sin(angle) * (innerWhorl ? 12 : 16),
        },
        angle,
        length: random.range(innerWhorl ? 248 : 234, innerWhorl ? 270 : 254),
        width: random.range(56, 66),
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
    type: "lily",
    seed,
    center,
    boundingRadius: calculateLilyCrownRadius(petals, 0.55),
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
      radius: 44,
      positionYFactor: -0.22,
      scale: [0.85, 1.35, 0.85],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.08,
      stamenColors: [centerStamen],
      stamenCount: 6,
    },
    stem: {
      start: { x: center.x, y: center.y + 18 },
      control1: { x: center.x + random.range(-28, 28), y: center.y + 170 },
      control2: { x: center.x + random.range(-36, 36), y: 740 },
      end: { x: center.x + random.range(-18, 18), y: 950 },
      width: 34,
      color: random.choice(["#337c34", "#3b873a", "#2b6e2d"]),
    },
  };
}

export const lilyGenerator: FlowerGenerator = {
  type: "lily",
  bouquetProfile: {
    scale: 0.82,
    role: "hero",
    visualWeight: 3,
    spacingMultiplier: 1.05,
    heightOffset: 0.12,
  },
  calculateCrownRadius: calculateLilyCrownRadius,
  createMap: (seed: number) => createLilyMap(seed, LILY_PRESET),
};
