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
import { calculateCraspediaCrownRadius } from "./geometry.ts";

const SIZE = 1000;

const CRASPEDIA_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "craspedia",
);

export function createCraspediaMap(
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

function drawCraspediaLayer(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
  layer: FlowerRenderLayer,
  scale: number,
): void {
  const random = new SeededRandom(map.seed ^ 0x517cc1b7);
  const radius = (map.centerProfile?.radius ?? 52) * scale;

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
    context.save();
    const cx = map.center.x * scale;
    const cy = map.center.y * scale;
    const gradient = context.createRadialGradient(
      cx - radius * 0.25,
      cy - radius * 0.25,
      radius * 0.1,
      cx,
      cy,
      radius,
    );
    gradient.addColorStop(0, map.petalTipColor ?? "#fff066");
    gradient.addColorStop(0.6, map.petalColor ?? "#ffd00a");
    gradient.addColorStop(1, map.petalBaseColor ?? "#c98a06");
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  if (layer === "center" || layer === "all") {
    context.save();
    const cx = map.center.x * scale;
    const cy = map.center.y * scale;
    const goldenAngle = 2.399963229728653;
    for (let i = 0; i < 60; i += 1) {
      const r = Math.sqrt((i + 0.5) / 60) * radius * 0.92;
      const a = i * goldenAngle + random.range(-0.08, 0.08);
      context.fillStyle =
        i % 3 === 0
          ? (map.petalTipColor ?? "#fff066")
          : (map.petalThroatColor ?? "#9e6404");
      context.beginPath();
      context.arc(
        cx + Math.cos(a) * r,
        cy + Math.sin(a) * r,
        3.2 * scale,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
    context.restore();
  }
}

export function renderCraspedia(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the craspedia canvas context.");
  }
  drawCraspediaLayer(context, map, layer, size / SIZE);
  return context.getImageData(0, 0, size, size);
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
  bouquetCenterScale: 0.9,
  calculateCrownRadius: calculateCraspediaCrownRadius,
  createMap: createCraspediaMap,
  render: (map, size) => renderCraspedia(map, size, "all"),
  renderLayer: (map, layer, size) => renderCraspedia(map, size, layer),
};
