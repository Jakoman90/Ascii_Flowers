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
import { calculateSnapdragonCrownRadius } from "./geometry.ts";

const SIZE = 1000;

const SNAPDRAGON_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "snapdragon",
);

export function createSnapdragonMap(
  seed: number,
  preset: FlowerPreset = SNAPDRAGON_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 440 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Snapdragon");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(-0.2, 0.2);
  const goldenAngle = 2.399963229728653;
  const count = preset.petalStyle.count;
  const petals: PetalParameters[] = Array.from({ length: count }, (_, index) => {
    const tierNorm = index / Math.max(1, count - 1);
    const angle =
      baseRotation + index * goldenAngle + random.range(-0.06, 0.06);
    const tierScale = 1.1 - tierNorm * 0.42;
    return {
      center: {
        x: center.x + Math.cos(angle) * (16 - tierNorm * 5),
        y: center.y - tierNorm * 145 + Math.sin(angle) * 10,
      },
      angle,
      length: random.range(125, 148) * tierScale,
      width: random.range(64, 78) * tierScale,
      visible: true,
      whorl: index % 2,
      noiseOffset: random.range(0, Math.PI * 2),
      depth: 0.12 + tierNorm * 0.88,
      cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
      curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
      samples: preset.petalStyle.samples,
      edgeNoise: preset.petalStyle.edgeNoise,
    };
  });

  return {
    type: "snapdragon",
    seed,
    center,
    boundingRadius: calculateSnapdragonCrownRadius(petals, 0.55),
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
      radius: 26,
      positionYFactor: -0.1,
      scale: [0.8, 1.4, 0.8],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.12,
      stamenColors: [centerStamen],
      stamenCount: 4,
    },
    stem: {
      start: { x: center.x, y: center.y + 16 },
      control1: { x: center.x + random.range(-20, 20), y: center.y + 180 },
      control2: { x: center.x + random.range(-26, 26), y: 760 },
      end: { x: center.x + random.range(-16, 16), y: 950 },
      width: 24,
      color: random.choice(["#5d8f3c", "#689942", "#4e7c32"]),
    },
  };
}

function drawSnapdragonLayer(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
  layer: FlowerRenderLayer,
  scale: number,
): void {
  const random = new SeededRandom(map.seed ^ 0x61c88647);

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
      gradient.addColorStop(0, map.petalBaseColor ?? "#d95f8c");
      gradient.addColorStop(0.55, map.petalColor ?? "#f7a8c4");
      gradient.addColorStop(1, map.petalTipColor ?? "#ffd9e8");
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(0, 0);
      context.quadraticCurveTo(length * 0.55, -width * 0.55, length, 0);
      context.quadraticCurveTo(length * 0.55, width * 0.55, 0, 0);
      context.fill();

      context.fillStyle = map.petalThroatColor ?? "#ffb84d";
      context.beginPath();
      context.ellipse(
        length * 0.42,
        0,
        length * 0.16,
        width * 0.2,
        0,
        0,
        Math.PI * 2,
      );
      context.fill();
      context.restore();
    }
  }

  if (layer === "center" || layer === "all") {
    context.save();
    context.fillStyle = map.centerProfile?.color ?? "#6b9e3e";
    for (let bud = 0; bud < 6; bud += 1) {
      const y = (map.center.y - 118 - bud * 14) * scale;
      const x = (map.center.x + random.range(-6, 6)) * scale;
      context.beginPath();
      context.ellipse(x, y, 8 * scale, 11 * scale, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
}

export function renderSnapdragon(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the snapdragon canvas context.");
  }
  drawSnapdragonLayer(context, map, layer, size / SIZE);
  return context.getImageData(0, 0, size, size);
}

export const snapdragonGenerator: FlowerGenerator = {
  type: "snapdragon",
  bouquetProfile: {
    scale: 1.02,
    role: "secondary",
    visualWeight: 1.8,
    spacingMultiplier: 1.08,
    heightOffset: 0.16,
  },
  bouquetCenterScale: 0.78,
  calculateCrownRadius: calculateSnapdragonCrownRadius,
  createMap: createSnapdragonMap,
  render: (map, size) => renderSnapdragon(map, size, "all"),
  renderLayer: (map, layer, size) => renderSnapdragon(map, size, layer),
};
