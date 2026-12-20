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
  calculateLavenderCrownRadius,
  LAVENDER_VERTICIL_COUNT,
} from "./geometry.ts";

const SIZE = 1000;

const LAVENDER_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "lavender",
);

export function createLavenderMap(
  seed: number,
  preset: FlowerPreset = LAVENDER_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 450 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Lavender");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(0, Math.PI * 2);
  const floretsPerVerticil = Math.max(
    2,
    Math.round(preset.petalStyle.count / LAVENDER_VERTICIL_COUNT),
  );

  const petals: PetalParameters[] = [];
  for (let verticil = 0; verticil < LAVENDER_VERTICIL_COUNT; verticil += 1) {
    const tierNorm = verticil / (LAVENDER_VERTICIL_COUNT - 1);
    const tierScale = 1.06 - tierNorm * 0.28;
    const verticilPhase = baseRotation + verticil * 1.15;

    for (let slot = 0; slot < floretsPerVerticil; slot += 1) {
      const angle =
        verticilPhase +
        (slot * Math.PI * 2) / floretsPerVerticil +
        random.range(-0.18, 0.18);
      petals.push({
        center: {
          x: center.x + Math.cos(angle) * (10 - tierNorm * 3),
          y: center.y - tierNorm * 135 + Math.sin(angle) * 6,
        },
        angle,
        length: random.range(78, 94) * tierScale,
        width: random.range(36, 46) * tierScale,
        visible: true,
        whorl: verticil,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: 0.15 + tierNorm * 0.85,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "lavender",
    seed,
    center,
    boundingRadius: calculateLavenderCrownRadius(petals, 0.55),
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
      radius: 18,
      positionYFactor: -0.05,
      scale: [0.7, 1.5, 0.7],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.12,
      stamenColors: [centerStamen],
      stamenCount: 4,
    },
    stem: {
      start: { x: center.x, y: center.y + 14 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 190 },
      control2: { x: center.x + random.range(-24, 24), y: 760 },
      end: { x: center.x + random.range(-14, 14), y: 952 },
      width: 16,
      color: centerCore,
    },
  };
}

function drawLavenderLayer(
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
      context.save();
      context.translate(petal.center.x * scale, petal.center.y * scale);
      context.rotate(petal.angle);
      const length = petal.length * scale;
      const width = petal.width * scale;
      const gradient = context.createLinearGradient(0, 0, length, 0);
      gradient.addColorStop(0, map.petalBaseColor ?? "#6e38c2");
      gradient.addColorStop(0.55, map.petalColor ?? "#a262f5");
      gradient.addColorStop(1, map.petalTipColor ?? "#d4b3ff");
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(0, 0);
      context.quadraticCurveTo(length * 0.55, -width * 0.5, length, 0);
      context.quadraticCurveTo(length * 0.55, width * 0.5, 0, 0);
      context.fill();
      context.restore();
    }
  }

  if (layer === "center" || layer === "all") {
    context.save();
    context.fillStyle = map.petalSpotColor ?? "#5a448c";
    for (let verticil = 0; verticil < LAVENDER_VERTICIL_COUNT; verticil += 1) {
      const y = (map.center.y - verticil * 26) * scale;
      context.beginPath();
      context.ellipse(map.center.x * scale, y, 10 * scale, 12 * scale, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
}

export function renderLavender(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the lavender canvas context.");
  }
  drawLavenderLayer(context, map, layer, size / SIZE);
  return context.getImageData(0, 0, size, size);
}

export const lavenderGenerator: FlowerGenerator = {
  type: "lavender",
  bouquetProfile: {
    scale: 0.92,
    role: "filler",
    visualWeight: 0.7,
    spacingMultiplier: 1.02,
    heightOffset: 0.08,
  },
  bouquetCenterScale: 0.8,
  calculateCrownRadius: calculateLavenderCrownRadius,
  createMap: createLavenderMap,
  render: (map, size) => renderLavender(map, size, "all"),
  renderLayer: (map, layer, size) => renderLavender(map, size, layer),
};
