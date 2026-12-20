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
  calculatePeonyCrownRadius,
  PEONY_WHORL_COUNTS,
} from "./geometry.ts";

const PEONY_PRESET: FlowerPreset = normalizeFlowerPreset(rawPreset, "peony");

const WHORL_SPECS = [
  { lengthMin: 196, lengthMax: 218, widthMin: 82, widthMax: 96, originRx: 22, originRy: 19, depth: 0.78 },
  { lengthMin: 176, lengthMax: 198, widthMin: 74, widthMax: 88, originRx: 18, originRy: 15, depth: 0.86 },
  { lengthMin: 152, lengthMax: 172, widthMin: 64, widthMax: 78, originRx: 14, originRy: 12, depth: 0.94 },
  { lengthMin: 122, lengthMax: 142, widthMin: 50, widthMax: 64, originRx: 10, originRy: 9, depth: 1.0 },
] as const;

function createPeonyMap(
  seed: number,
  preset: FlowerPreset = PEONY_PRESET,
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
  } = resolveBotanicalPalette(random, preset, "Peony");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalBaseColor));
  const baseRotation = random.range(-0.22, 0.22);

  const petals: PetalParameters[] = [];
  for (let whorl = 0; whorl < PEONY_WHORL_COUNTS.length; whorl += 1) {
    const count = PEONY_WHORL_COUNTS[whorl];
    const spec = WHORL_SPECS[whorl];
    // Stagger each whorl by half-step + golden-angle drift so petals shingle organically
    const whorlPhase =
      baseRotation + whorl * 0.48 + (whorl % 2 === 1 ? Math.PI / count : 0);

    for (let slot = 0; slot < count; slot += 1) {
      const angle =
        whorlPhase +
        (slot * Math.PI * 2) / count +
        random.range(-0.085, 0.085);
      petals.push({
        center: {
          x: center.x + Math.cos(angle) * spec.originRx,
          y: center.y + Math.sin(angle) * spec.originRy,
        },
        angle,
        length: random.range(spec.lengthMin, spec.lengthMax),
        width: random.range(spec.widthMin, spec.widthMax),
        visible: true,
        whorl,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: spec.depth,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "peony",
    seed,
    center,
    boundingRadius: calculatePeonyCrownRadius(petals, 0.55),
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
      radius: 52,
      positionYFactor: -0.18,
      scale: [0.95, 0.72, 0.95],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.08,
      stamenColors: [centerStamen],
      stamenCount: 36,
    },
    stem: {
      start: { x: center.x, y: center.y + 24 },
      control1: { x: center.x + random.range(-26, 26), y: center.y + 180 },
      control2: { x: center.x + random.range(-32, 32), y: 750 },
      end: { x: center.x + random.range(-18, 18), y: 952 },
      width: 38,
      color: random.choice(["#356930", "#3e7535", "#2d5c2a"]),
    },
  };
}

export const peonyGenerator: FlowerGenerator = {
  type: "peony",
  bouquetProfile: {
    scale: 0.86,
    role: "hero",
    visualWeight: 3,
    spacingMultiplier: 1.2,
    heightOffset: 0.1,
  },
  calculateCrownRadius: calculatePeonyCrownRadius,
  createMap: (seed: number) => createPeonyMap(seed, PEONY_PRESET),
};
