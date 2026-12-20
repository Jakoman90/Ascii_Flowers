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
import { calculateCraspediaCrownRadius } from "./geometry.ts";

const CRASPEDIA_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "craspedia",
);

function createCraspediaMap(
  seed: number,
  preset: FlowerPreset = CRASPEDIA_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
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
  } = resolveBotanicalPalette(random, preset, "Craspedia");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(0, Math.PI * 2);
  const globeRadius = random.range(48, 58);
  const count = preset.petalStyle.count;

  const petals: PetalParameters[] = Array.from({ length: count }, (_, index) => {
    const innerWhorl = index % 2 === 1;
    const angle = baseRotation + (index * Math.PI * 2) / count;
    return {
      center: {
        x: center.x + Math.cos(angle) * (innerWhorl ? 4 : 6),
        y: center.y + Math.sin(angle) * (innerWhorl ? 4 : 6),
      },
      angle,
      length: globeRadius * random.range(0.98, 1.03),
      width: globeRadius * 0.9,
      visible: true,
      whorl: innerWhorl ? 1 : 0,
      noiseOffset: random.range(0, Math.PI * 2),
      depth: innerWhorl ? 1 : 0.94,
      cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
      curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
      samples: preset.petalStyle.samples,
      edgeNoise: preset.petalStyle.edgeNoise,
    };
  });

  return {
    type: "craspedia",
    seed,
    center,
    boundingRadius: calculateCraspediaCrownRadius(petals, 0.55),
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
      radius: Math.round(globeRadius),
      positionYFactor: 0.45,
      scale: [1, 1, 1],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.1,
      stamenColors: [centerStamen],
      stamenCount: 110,
    },
    stem: {
      start: { x: center.x, y: center.y + 12 },
      control1: { x: center.x + random.range(-12, 12), y: center.y + 190 },
      control2: { x: center.x + random.range(-18, 18), y: 760 },
      end: { x: center.x + random.range(-12, 12), y: 954 },
      width: 15,
      color: centerCore,
    },
  };
}

export const craspediaGenerator: FlowerGenerator = {
  type: "craspedia",
  bouquetProfile: {
    scale: 0.66,
    role: "filler",
    visualWeight: 0.55,
    spacingMultiplier: 0.98,
    heightOffset: 0.16,
  },
  calculateCrownRadius: calculateCraspediaCrownRadius,
  createMap: createCraspediaMap,
};
