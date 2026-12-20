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
  calculateRanunculusCrownRadius,
  getRanunculusWhorlLengthFactor,
  RANUNCULUS_PETAL_REFERENCE_LENGTH,
  RANUNCULUS_WHORL_COUNTS,
  RANUNCULUS_WHORL_MAX_INDEX,
} from "./geometry.ts";

const RANUNCULUS_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "ranunculus",
);

function createRanunculusMap(
  seed: number,
  preset: FlowerPreset = RANUNCULUS_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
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
  } = resolveBotanicalPalette(random, preset, "Ranunculus");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalBaseColor));
  const baseRotation = random.range(-0.35, 0.35);

  const petals: PetalParameters[] = [];
  const goldenAngle = 2.399963229728653; // ~137.508° botanical spiral divergence

  for (let whorl = 0; whorl < RANUNCULUS_WHORL_COUNTS.length; whorl += 1) {
    const count = RANUNCULUS_WHORL_COUNTS[whorl];
    const innerT = whorl / RANUNCULUS_WHORL_MAX_INDEX;
    const nominalLength =
      RANUNCULUS_PETAL_REFERENCE_LENGTH * getRanunculusWhorlLengthFactor(whorl);
    const originRadius = 22 * (1 - 0.78 * innerT);
    const depth = 0.68 + 0.32 * innerT;

    // Golden-angle whorl stagger creates authentic Ranunculus parastichy spirals
    const whorlPhase =
      baseRotation + whorl * goldenAngle + (whorl % 2 === 1 ? Math.PI / count : 0);

    for (let slot = 0; slot < count; slot += 1) {
      const angle =
        whorlPhase +
        (slot * Math.PI * 2) / count +
        random.range(-0.055, 0.055);
      const length = nominalLength * random.range(0.965, 1.035);
      const width = length * random.range(0.54, 0.62);

      petals.push({
        center: {
          x: center.x + Math.cos(angle) * originRadius,
          y: center.y + Math.sin(angle) * originRadius * 0.92,
        },
        angle,
        length,
        width,
        visible: true,
        whorl,
        noiseOffset: random.range(0, Math.PI * 2),
        depth,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "ranunculus",
    seed,
    center,
    boundingRadius: calculateRanunculusCrownRadius(petals, 0.55),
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
      radius: 22,
      positionYFactor: 0.2,
      scale: [0.88, 1.05, 0.88],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.08,
      stamenColors: [centerStamen],
      stamenCount: 18,
    },
    stem: {
      start: { x: center.x, y: center.y + 34 },
      control1: { x: center.x + random.range(-22, 22), y: center.y + 195 },
      control2: { x: center.x + random.range(-28, 28), y: 745 },
      end: { x: center.x + random.range(-16, 16), y: 952 },
      width: 26,
      color: random.choice(["#3d782e", "#468534", "#346927"]),
    },
  };
}

export const ranunculusGenerator: FlowerGenerator = {
  type: "ranunculus",
  bouquetProfile: {
    scale: 0.6,
    role: "secondary",
    visualWeight: 1.5,
    spacingMultiplier: 1.18,
    heightOffset: 0.04,
  },
  calculateCrownRadius: calculateRanunculusCrownRadius,
  createMap: (seed: number) => createRanunculusMap(seed, RANUNCULUS_PRESET),
};
