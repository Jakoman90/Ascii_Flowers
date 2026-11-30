import { SeededRandom } from "./random.ts";
import { calculateFlowerBoundingRadius } from "./geometry.ts";
import type {
  FlowerGenerator,
  FlowerMap,
  FlowerRenderLayer,
  PetalParameters,
  Point,
} from "./types.ts";

const SIZE = 1000;
const PETAL_COUNT = 32;

function createSunflowerMap(seed: number): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: random.range(470, 530),
    y: random.range(330, 400),
  };
  const petals: PetalParameters[] = [];

  for (let index = 0; index < PETAL_COUNT; index += 1) {
    const angle =
      (index * Math.PI * 2) / PETAL_COUNT + random.range(-0.035, 0.035);
    petals.push({
      center: {
        x: center.x + Math.cos(angle) * random.range(62, 74),
        y: center.y + Math.sin(angle) * random.range(50, 64),
      },
      angle,
      length: random.range(300, 340),
      width: random.range(46, 62),
      visible: true,
      noiseOffset: random.range(0, Math.PI * 2),
      depth: 0.86 + (index % 5) * 0.035,
      cup: random.range(0.24, 0.38),
      curl: random.range(0.16, 0.3),
      samples: 48,
      edgeNoise: [0.025, 0.012],
    });
  }

  return {
    type: "sunflower",
    seed,
    center,
    boundingRadius: calculateFlowerBoundingRadius(center, petals),
    hue: random.range(0.112, 0.128),
    saturation: 1,
    depth: 0,
    petals,
    animation: {
      rotationSpeed: 0.035,
      swayAmplitude: 0.018,
      swaySpeed: 0.65,
    },
    petalLightness: 0.54,
    stem: {
      start: { x: center.x, y: center.y + 72 },
      control1: { x: center.x - 75, y: center.y + 250 },
      control2: { x: center.x + 95, y: 790 },
      end: { x: center.x - 42, y: 955 },
      width: 52,
      color: random.choice(["#3c9e36", "#4caf3b", "#2f8730"]),
    },
    centerProfile: {
      radius: 102,
      positionYFactor: 0.02,
      scale: [0.92, 0.26, 0.92],
      color: "#6b2b10",
      emissive: "#a84a0c",
      emissiveIntensity: 0.24,
      stamenColors: ["#ffe94a", "#ffb21c", "#ffd84a"],
      stamenCount: 36,
    },
  };
}

function drawSunflowerPetal(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  hue: number,
): void {
  context.save();
  context.translate(petal.center.x, petal.center.y);
  context.rotate(petal.angle);
  const gradient = context.createLinearGradient(0, 0, petal.length, 0);
  gradient.addColorStop(0, `hsl(${hue * 360} 88% 55%)`);
  gradient.addColorStop(0.72, `hsl(${(hue + 0.015) * 360} 96% 68%)`);
  gradient.addColorStop(1, "#ffe88a");
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -petal.width * 0.28);
  context.bezierCurveTo(
    petal.length * 0.28,
    -petal.width,
    petal.length * 0.82,
    -petal.width * 0.76,
    petal.length,
    0,
  );
  context.bezierCurveTo(
    petal.length * 0.82,
    petal.width * 0.76,
    petal.length * 0.28,
    petal.width,
    0,
    petal.width * 0.28,
  );
  context.closePath();
  context.fill();
  context.restore();
}

function drawSunflowerCenter(
  context: CanvasRenderingContext2D,
  center: Point,
): void {
  context.fillStyle = "#5b260d";
  context.beginPath();
  context.ellipse(center.x, center.y, 112, 88, 0, 0, Math.PI * 2);
  context.fill();

  for (let index = 0; index < 84; index += 1) {
    const angle = index * (137.5 * Math.PI / 180);
    const radius = 16 + (index % 9) * 8;
    context.fillStyle = index % 3 === 0 ? "#f5b52c" : "#8a3d12";
    context.beginPath();
    context.arc(
      center.x + Math.cos(angle) * radius,
      center.y + Math.sin(angle) * radius * 0.72,
      index % 4 === 0 ? 4 : 3,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
}

function drawSunflowerStem(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
): void {
  context.lineCap = "round";
  context.strokeStyle = map.stem.color;
  context.lineWidth = map.stem.width;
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
}

function renderSunflower(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the sunflower canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }

  const scale = size / SIZE;
  context.scale(scale, scale);
  if (layer === "stem" || layer === "all") {
    drawSunflowerStem(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (const petal of map.petals) {
      if (petal.visible !== false) {
        drawSunflowerPetal(context, petal, map.hue);
      }
    }
  }
  if (layer === "center" || layer === "all") {
    drawSunflowerCenter(context, map.center);
  }
  return context.getImageData(0, 0, size, size);
}

export const sunflowerGenerator: FlowerGenerator = {
  type: "sunflower",
  bouquetProfile: {
    scale: 0.69,
    role: "hero",
    visualWeight: 3,
    spacingMultiplier: 1.18,
    heightOffset: 0.08,
  },
  createMap: createSunflowerMap,
  render: renderSunflower,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderSunflower(map, size, layer),
};
