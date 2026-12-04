import {
  calculateTulipCrownRadius,
} from "./geometry.ts";
import { adjustHexBrightness, hexToRgb, rgbToHsl } from "./colors.ts";
import { SeededRandom } from "./random.ts";
import { numberPair } from "./presets.ts";
import type {
  FlowerGenerator,
  FlowerMap,
  FlowerPreset,
  FlowerRenderLayer,
  PetalParameters,
  Point,
} from "./types.ts";
import flowerPresets from "./flower-presets.json";

const SIZE = 1000;

const TULIP_PRESET: FlowerPreset = {
  ...flowerPresets.tulip,
  petalStyle: {
    ...flowerPresets.tulip.petalStyle,
    edgeNoise: numberPair(
      flowerPresets.tulip.petalStyle.edgeNoise,
      "tulip.petalStyle.edgeNoise",
    ),
    curl: numberPair(flowerPresets.tulip.petalStyle.curl, "tulip.petalStyle.curl"),
    cup: numberPair(flowerPresets.tulip.petalStyle.cup, "tulip.petalStyle.cup"),
  },
};

export function createTulipMap(
  seed: number,
  preset: FlowerPreset = TULIP_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-8, 8),
    y: 430 + random.range(-12, 12),
  };
  const variants = preset.palette.variants;
  if (!variants?.length) {
    throw new Error("Tulip preset must define at least one weighted color variant.");
  }
  const variant = random.weightedChoice(variants);
  const brightnessFactor = random.range(0.92, 1.08);
  const petalBaseColor = adjustHexBrightness(variant.petalBase, brightnessFactor);
  const petalColor = adjustHexBrightness(variant.petalMain, brightnessFactor);
  const petalTipColor = adjustHexBrightness(variant.petalTip, brightnessFactor);
  for (const color of [petalBaseColor, petalColor, petalTipColor]) {
    hexToRgb(color);
  }
  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const petals: PetalParameters[] = Array.from(
    { length: preset.petalStyle.count },
    (_, index) => {
      const innerWhorl = index % 2 === 1;
      return {
        center,
        angle:
          (index * Math.PI * 2) / preset.petalStyle.count +
          random.range(-0.035, 0.035),
        length: random.range(innerWhorl ? 180 : 170, innerWhorl ? 196 : 186),
        width: random.range(124, 144),
        visible: true,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: innerWhorl ? 1 : 0.92,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      };
    },
  );

  return {
    type: "tulip",
    seed,
    center,
    boundingRadius: calculateTulipCrownRadius(petals),
    hue,
    saturation,
    depth: 0,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.04,
    petals,
    animation: preset.animation,
    stem: {
      start: { x: center.x, y: center.y + 8 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 150 },
      control2: { x: center.x + random.range(-30, 30), y: 760 },
      end: { x: center.x + random.range(-20, 20), y: 850 },
      width: 25,
      color: "#3d813e",
    },
  };
}

function drawStem(context: CanvasRenderingContext2D, map: FlowerMap): void {
  const { stem } = map;
  context.lineCap = "round";
  context.strokeStyle = stem.color;
  context.lineWidth = stem.width;
  context.beginPath();
  context.moveTo(stem.start.x, stem.start.y);
  context.bezierCurveTo(
    stem.control1.x,
    stem.control1.y,
    stem.control2.x,
    stem.control2.y,
    stem.end.x,
    stem.end.y,
  );
  context.stroke();

  context.fillStyle = "#397a3b";
  context.beginPath();
  context.moveTo(map.center.x, map.center.y + 250);
  context.bezierCurveTo(
    map.center.x - 24,
    map.center.y + 190,
    map.center.x - 115,
    map.center.y + 85,
    map.center.x - 48,
    map.center.y + 28,
  );
  context.bezierCurveTo(
    map.center.x - 10,
    map.center.y + 105,
    map.center.x + 2,
    map.center.y + 170,
    map.center.x,
    map.center.y + 250,
  );
  context.fill();

  context.beginPath();
  context.moveTo(map.center.x, map.center.y + 225);
  context.bezierCurveTo(
    map.center.x + 38,
    map.center.y + 155,
    map.center.x + 92,
    map.center.y + 70,
    map.center.x + 36,
    map.center.y + 24,
  );
  context.bezierCurveTo(
    map.center.x + 7,
    map.center.y + 105,
    map.center.x + 4,
    map.center.y + 170,
    map.center.x,
    map.center.y + 225,
  );
  context.fill();
}

function drawBloom(context: CanvasRenderingContext2D, map: FlowerMap): void {
  const { x, y } = map.center;
  const baseColor = map.petalBaseColor;
  const mainColor = map.petalColor;
  const tipColor = map.petalTipColor;
  if (!baseColor || !mainColor || !tipColor) {
    throw new Error("Tulip map must define its petal gradient colors.");
  }
  const gradient = context.createLinearGradient(x, y + 34, x, y - 150);
  gradient.addColorStop(0, baseColor);
  gradient.addColorStop(0.38, mainColor);
  gradient.addColorStop(0.82, tipColor);
  gradient.addColorStop(1, tipColor);
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(x - 42, y + 32);
  context.bezierCurveTo(x - 82, y + 4, x - 120, y - 58, x - 105, y - 126);
  context.bezierCurveTo(x - 73, y - 120, x - 48, y - 158, x - 22, y - 140);
  context.bezierCurveTo(x - 8, y - 130, x - 5, y - 112, x, y - 103);
  context.bezierCurveTo(x + 5, y - 112, x + 8, y - 130, x + 22, y - 140);
  context.bezierCurveTo(x + 48, y - 158, x + 73, y - 120, x + 105, y - 126);
  context.bezierCurveTo(x + 120, y - 58, x + 82, y + 4, x + 42, y + 32);
  context.closePath();
  context.fill();

  context.strokeStyle = "rgba(255, 255, 255, 0.28)";
  context.lineWidth = 3;
  for (const offset of [-43, 0, 43]) {
    context.beginPath();
    context.moveTo(x, y + 20);
    context.quadraticCurveTo(x + offset * 0.9, y - 50, x + offset, y - 126);
    context.stroke();
  }
}

function drawCenter(context: CanvasRenderingContext2D, map: FlowerMap): void {
  const { x, y } = map.center;
  context.fillStyle = "#d9a83b";
  for (let index = 0; index < 6; index += 1) {
    const angle = (index * Math.PI) / 3;
    context.beginPath();
    context.ellipse(
      x + Math.cos(angle) * 13,
      y + 5 + Math.sin(angle) * 13,
      4,
      8,
      angle,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.fillStyle = "#5a3928";
  context.beginPath();
  context.ellipse(x, y + 24, 6, 5, 0, 0, Math.PI * 2);
  context.fill();
}

function renderTulip(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the tulip canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }
  context.scale(size / SIZE, size / SIZE);
  if (layer === "stem" || layer === "all") {
    drawStem(context, map);
  }
  if (layer === "petals" || layer === "all") {
    drawBloom(context, map);
  }
  if (layer === "center" || layer === "all") {
    drawCenter(context, map);
  }
  return context.getImageData(0, 0, size, size);
}

export const tulipGenerator: FlowerGenerator = {
  type: "tulip",
  bouquetProfile: {
    scale: 0.95,
    role: "secondary",
    visualWeight: 1.4,
    spacingMultiplier: 1.125,
    heightOffset: 0.06,
  },
  bouquetCenterScale: 0.72,
  createMap: (seed: number) => createTulipMap(seed, TULIP_PRESET),
  render: renderTulip,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderTulip(map, size, layer),
};
