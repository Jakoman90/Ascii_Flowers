import rawPreset from "./preset.json";
import { hexToRgb, resolveBotanicalPalette, rgbToHsl } from "../../core/colors.ts";
import { normalizeFlowerPreset } from "../../core/presets.ts";
import { SeededRandom } from "../../core/random.ts";
import type {
  FlowerGenerator,
  FlowerMap,
  FlowerPreset,
  FlowerRenderLayer,
  PetalParameters,
  Point,
} from "../../core/types.ts";
import {
  calculateRoseCrownRadius,
  ROSE_WHORL_COUNTS,
  ROSE_WHORL_MAX_INDEX,
} from "./geometry.ts";

const SIZE = 1000;

const ROSE_PRESET: FlowerPreset = normalizeFlowerPreset(rawPreset, "rose");

const WHORL_SPECS = [
  { lengthMin: 158, lengthMax: 174, widthMin: 82, widthMax: 94, originRx: 22, originRy: 20, depth: 0.72 },
  { lengthMin: 148, lengthMax: 162, widthMin: 76, widthMax: 88, originRx: 19, originRy: 17, depth: 0.77 },
  { lengthMin: 136, lengthMax: 150, widthMin: 70, widthMax: 82, originRx: 16, originRy: 14, depth: 0.82 },
  { lengthMin: 122, lengthMax: 136, widthMin: 64, widthMax: 74, originRx: 13, originRy: 11, depth: 0.87 },
  { lengthMin: 108, lengthMax: 122, widthMin: 56, widthMax: 66, originRx: 10, originRy: 9, depth: 0.92 },
  { lengthMin: 92, lengthMax: 106, widthMin: 48, widthMax: 58, originRx: 7, originRy: 6, depth: 0.96 },
  { lengthMin: 76, lengthMax: 90, widthMin: 42, widthMax: 50, originRx: 4, originRy: 4, depth: 1.0 },
] as const;

export function createRoseMap(
  seed: number,
  preset: FlowerPreset = ROSE_PRESET,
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
  } = resolveBotanicalPalette(random, preset, "Garden Rose");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(-0.24, 0.24);
  const goldenAngle = 2.399963229728653;
  const petals: PetalParameters[] = [];

  for (let whorl = 0; whorl < ROSE_WHORL_COUNTS.length; whorl += 1) {
    const count = ROSE_WHORL_COUNTS[whorl];
    const spec = WHORL_SPECS[whorl];
    // Golden-angle spiral phase drift across the 7 concentric whorls
    const whorlPhase = baseRotation + whorl * goldenAngle * 0.35;

    for (let slot = 0; slot < count; slot += 1) {
      const angle =
        whorlPhase +
        (slot * Math.PI * 2) / count +
        random.range(-0.06, 0.06);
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
    type: "rose",
    seed,
    center,
    boundingRadius: calculateRoseCrownRadius(petals, 0.55),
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
      positionYFactor: -0.18,
      scale: [0.9, 0.72, 0.9],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.1,
      stamenColors: [centerStamen],
      stamenCount: 16,
    },
    stem: {
      start: { x: center.x, y: center.y + 24 },
      control1: { x: center.x + random.range(-24, 24), y: center.y + 180 },
      control2: { x: center.x + random.range(-30, 30), y: 750 },
      end: { x: center.x + random.range(-16, 16), y: 952 },
      width: 30,
      color: random.choice(["#3d6e2e", "#467a34", "#356128"]),
    },
  };
}

function drawRoseLayer(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
  layer: FlowerRenderLayer,
  scale: number,
): void {
  if (layer === "stem" || layer === "all") {
    context.save();
    context.strokeStyle = map.stem.color;
    context.lineWidth = map.stem.width * scale;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(map.stem.start.x * scale, map.stem.start.y * scale);
    context.bezierCurveTo(
      map.stem.control1.x * scale,
      map.stem.control1.y * scale,
      map.stem.control2.x * scale,
      map.stem.control2.y * scale,
      map.stem.end.x * scale,
      map.stem.end.y * scale,
    );
    context.stroke();
    context.restore();
  }

  if (layer === "petals" || layer === "all") {
    for (const petal of map.petals) {
      if (petal.visible === false) continue;
      const whorlT = (petal.whorl ?? 0) / ROSE_WHORL_MAX_INDEX;
      context.save();
      context.translate(petal.center.x * scale, petal.center.y * scale);
      context.rotate(petal.angle);
      const length = petal.length * scale;
      const width = petal.width * scale;
      const gradient = context.createLinearGradient(0, 0, length, 0);
      gradient.addColorStop(
        0,
        whorlT >= 0.45
          ? (map.petalThroatColor ?? "#c72a58")
          : (map.petalBaseColor ?? "#f55b78"),
      );
      gradient.addColorStop(
        0.65,
        whorlT >= 0.45
          ? (map.petalBaseColor ?? "#f55b78")
          : (map.petalColor ?? "#f28ab8"),
      );
      gradient.addColorStop(1, map.petalTipColor ?? "#ffd1e6");
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(0, 0);
      context.quadraticCurveTo(length * 0.52, -width * 0.58, length, 0);
      context.quadraticCurveTo(length * 0.52, width * 0.58, 0, 0);
      context.fill();
      context.restore();
    }
  }

  if (layer === "center" || layer === "all") {
    context.save();
    context.fillStyle = map.petalBaseColor ?? "#f55b78";
    context.beginPath();
    context.arc(map.center.x * scale, map.center.y * scale, 18 * scale, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

export function renderRose(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the garden rose canvas context.");
  }
  drawRoseLayer(context, map, layer, size / SIZE);
  return context.getImageData(0, 0, size, size);
}

export const roseGenerator: FlowerGenerator = {
  type: "rose",
  bouquetProfile: {
    scale: 0.96,
    role: "hero",
    visualWeight: 3,
    spacingMultiplier: 1.10,
    heightOffset: -0.36,
  },
  bouquetCenterScale: 0.85,
  calculateCrownRadius: calculateRoseCrownRadius,
  createMap: createRoseMap,
  render: (map, size) => renderRose(map, size, "all"),
  renderLayer: (map, layer, size) => renderRose(map, size, layer),
};
