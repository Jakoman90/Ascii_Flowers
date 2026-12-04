import flowerPresets from "./flower-presets.json";
import { SeededRandom } from "./random.ts";
import { calculateFlowerBoundingRadius } from "./geometry.ts";
import type { FlowerGenerator, FlowerMap, FlowerPreset, Point } from "./types.ts";

const SIZE = 1000;
const DAISY_PRESET = flowerPresets.daisy as FlowerPreset;

function hsvToRgb(hue: number, saturation: number, value: number): string {
  const sector = (hue * 6) % 6;
  const index = Math.floor(sector);
  const fraction = sector - index;
  const p = value * (1 - saturation);
  const q = value * (1 - saturation * fraction);
  const t = value * (1 - saturation * (1 - fraction));
  const colors = [
    [value, t, p],
    [q, value, p],
    [p, value, t],
    [p, q, value],
    [t, p, value],
    [value, p, q],
  ];
  const [red, green, blue] = colors[(index + 6) % 6];
  return `rgb(${Math.round(red * 255)} ${Math.round(green * 255)} ${Math.round(blue * 255)})`;
}

function createDaisyMap(seed: number): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: random.range(480, 520),
    y: random.range(360, 420),
  };
  const hueRanges = DAISY_PRESET.palette.hueRange;
  if (!hueRanges?.length) {
    throw new Error("Daisy preset must define at least one hue range.");
  }
  const hueRange = random.choice(hueRanges);
  const petals = [];

  for (let index = 0; index < DAISY_PRESET.petalStyle.count; index += 1) {
    const angle = (index * Math.PI * 2) / DAISY_PRESET.petalStyle.count;
    petals.push({
      center: {
        x: center.x + Math.cos(angle) * 55,
        y: center.y + Math.sin(angle) * 42,
      },
      angle,
      length: random.range(185, 215),
      width: random.range(42, 52),
      visible: true,
      noiseOffset: random.range(0, Math.PI * 2),
      depth: random.range(0.82, 1),
      cup: random.range(
        DAISY_PRESET.petalStyle.cup[0],
        DAISY_PRESET.petalStyle.cup[1],
      ),
      curl: random.range(
        DAISY_PRESET.petalStyle.curl[0],
        DAISY_PRESET.petalStyle.curl[1],
      ),
      samples: DAISY_PRESET.petalStyle.samples,
      edgeNoise: DAISY_PRESET.petalStyle.edgeNoise,
    });
  }

  return {
    type: "daisy",
    seed,
    center,
    boundingRadius: calculateFlowerBoundingRadius(center, petals),
    hue: random.range(hueRange[0], hueRange[1]),
    saturation: 1,
    depth: 0,
    petals,
    animation: DAISY_PRESET.animation,
    stem: {
      start: { x: center.x, y: center.y + 55 },
      control1: { x: center.x - 45, y: center.y + 220 },
      control2: { x: center.x + 70, y: 760 },
      end: { x: center.x - 30, y: 950 },
      width: 28,
      color: "#3dbb4d",
    },
  };
}

function drawDaisyPetal(
  context: CanvasRenderingContext2D,
  center: Point,
  angle: number,
  length: number,
  width: number,
  hue: number,
): void {
  context.save();
  context.translate(center.x, center.y);
  context.rotate(angle);
  const gradient = context.createLinearGradient(0, 0, length, 0);
  gradient.addColorStop(0, hsvToRgb(hue, 0.35, 0.72));
  gradient.addColorStop(0.7, hsvToRgb(hue, 0.2, 1));
  gradient.addColorStop(1, "#fffef0");
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -width * 0.35);
  context.bezierCurveTo(length * 0.35, -width, length * 0.8, -width, length, 0);
  context.bezierCurveTo(length * 0.8, width, length * 0.35, width, 0, width * 0.35);
  context.closePath();
  context.fill();
  context.restore();
}

function renderDaisy(map: FlowerMap, size = SIZE): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the daisy canvas context.");
  }
  const scale = size / SIZE;
  context.scale(scale, scale);
  context.fillStyle = "#000";
  context.fillRect(0, 0, SIZE, SIZE);
  context.strokeStyle = map.stem.color;
  context.lineWidth = map.stem.width;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(map.stem.start.x, map.stem.start.y);
  context.bezierCurveTo(
    map.stem.control1.x,
    map.stem.control1.y,
    map.stem.control2.x,
    map.stem.control2.y,
    map.stem.end.x,
    map.stem.end.y,
  );
  context.stroke();
  for (const petal of map.petals) {
    if (petal.visible === false) {
      continue;
    }
    drawDaisyPetal(context, petal.center, petal.angle, petal.length, petal.width, map.hue);
  }
  context.fillStyle = "#d49a24";
  context.beginPath();
  context.ellipse(map.center.x, map.center.y, 74, 58, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#ffe66a";
  for (let index = 0; index < 36; index += 1) {
    const angle = index * 2.4;
    const radius = 15 + (index % 5) * 10;
    context.beginPath();
    context.arc(
      map.center.x + Math.cos(angle) * radius,
      map.center.y + Math.sin(angle) * radius * 0.78,
      4,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  return context.getImageData(0, 0, size, size);
}

export const daisyGenerator: FlowerGenerator = {
  type: "daisy",
  bouquetProfile: {
    scale: 0.64,
    role: "filler",
    visualWeight: 0.8,
    spacingMultiplier: 0.98,
    heightOffset: -0.02,
  },
  createMap: createDaisyMap,
  render: renderDaisy,
};
