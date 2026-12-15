import rawPreset from "./preset.json";
import {
  hexToRgb,
  resolveBotanicalPalette,
  rgbToHsl,
} from "../../core/colors.ts";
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
import { calculateDaisyCrownRadius } from "./geometry.ts";

const SIZE = 1000;
const DAISY_PRESET: FlowerPreset = normalizeFlowerPreset(rawPreset, "daisy");

export function createDaisyMap(
  seed: number,
  preset: FlowerPreset = DAISY_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Daisy");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalBaseColor));
  const baseRotation = random.range(-0.18, 0.18);
  const petals: PetalParameters[] = Array.from(
    { length: preset.petalStyle.count },
    (_, index) => {
      const innerWhorl = index % 2 === 1;
      const angle =
        baseRotation +
        (index * Math.PI * 2) / preset.petalStyle.count +
        random.range(-0.025, 0.025);
      const originRadius = innerWhorl ? 28 : 34;
      return {
        center: {
          x: center.x + Math.cos(angle) * originRadius,
          y: center.y + Math.sin(angle) * (originRadius * 0.88),
        },
        angle,
        length: random.range(innerWhorl ? 136 : 144, innerWhorl ? 152 : 162),
        width: random.range(innerWhorl ? 17 : 19, innerWhorl ? 21 : 24),
        visible: true,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: innerWhorl ? 1 : 0.9,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(
          preset.petalStyle.curl[0],
          preset.petalStyle.curl[1],
        ),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      };
    },
  );

  return {
    type: "daisy",
    seed,
    center,
    boundingRadius: calculateDaisyCrownRadius(petals, 0.55),
    hue,
    saturation,
    depth: 0,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    stigmaColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.03,
    petals,
    animation: preset.animation,
    centerProfile: {
      radius: 36,
      positionYFactor: 0.06,
      scale: [1, 0.52, 1],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.22,
      stamenColors: [centerStamen],
      stamenCount: 36,
    },
    stem: {
      start: { x: center.x, y: center.y + 34 },
      control1: { x: center.x + random.range(-32, 32), y: center.y + 200 },
      control2: { x: center.x + random.range(-44, 44), y: 760 },
      end: { x: center.x + random.range(-22, 22), y: 950 },
      width: 22,
      color: random.choice(["#3aa848", "#349940", "#42b552"]),
    },
  };
}

function drawDaisyStem2D(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
): void {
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

  context.fillStyle = "#2d8237";
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(map.center.x, map.center.y + 280);
    context.bezierCurveTo(
      map.center.x + side * 46,
      map.center.y + 245,
      map.center.x + side * 128,
      map.center.y + 215,
      map.center.x + side * 142,
      map.center.y + 258,
    );
    context.bezierCurveTo(
      map.center.x + side * 102,
      map.center.y + 292,
      map.center.x + side * 44,
      map.center.y + 294,
      map.center.x,
      map.center.y + 295,
    );
    context.fill();
  }
}

function drawDaisyPetal2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
): void {
  const halfWidth = petal.width * (innerWhorl ? 0.9 : 1.04);
  context.save();
  context.translate(petal.center.x, petal.center.y);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(0, 0, petal.length, 0);
  gradient.addColorStop(0, map.petalThroatColor ?? "#C4BE74");
  gradient.addColorStop(0.16, map.petalBaseColor ?? "#B6BBC2");
  gradient.addColorStop(0.62, map.petalColor ?? "#D2D6DC");
  gradient.addColorStop(1, map.petalTipColor ?? "#E6E9EE");

  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -halfWidth * 0.22);
  context.bezierCurveTo(
    petal.length * 0.28,
    -halfWidth * 0.96,
    petal.length * 0.78,
    -halfWidth * 0.92,
    petal.length,
    -halfWidth * 0.14,
  );
  context.quadraticCurveTo(
    petal.length * 0.97,
    0,
    petal.length,
    halfWidth * 0.14,
  );
  context.bezierCurveTo(
    petal.length * 0.78,
    halfWidth * 0.92,
    petal.length * 0.28,
    halfWidth * 0.96,
    0,
    halfWidth * 0.22,
  );
  context.closePath();
  context.fill();

  context.strokeStyle = map.petalSpotColor ?? "#9EA4AE";
  context.globalAlpha = 0.42;
  context.lineWidth = 1.4;
  for (const offset of [-0.34, 0, 0.34]) {
    context.beginPath();
    context.moveTo(petal.length * 0.08, offset * halfWidth * 0.45);
    context.lineTo(petal.length * 0.84, offset * halfWidth * 0.42);
    context.stroke();
  }
  context.globalAlpha = 1;
  context.restore();
}

function drawDaisyCenter2D(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
): void {
  const { center, centerProfile } = map;
  const coreColor = centerProfile?.color ?? "#DC780A";
  const stamenColor = centerProfile?.stamenColors[0] ?? "#FFAA24";
  const stigmaColor = map.stigmaColor ?? "#B85506";

  context.fillStyle = "#347d34";
  for (let index = 0; index < 12; index += 1) {
    const angle = (index * Math.PI * 2) / 12;
    const bx = center.x + Math.cos(angle) * 40;
    const by = center.y + Math.sin(angle) * 35;
    context.beginPath();
    context.arc(bx, by, 6, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = coreColor;
  context.beginPath();
  context.ellipse(center.x, center.y, 38, 34, 0, 0, Math.PI * 2);
  context.fill();

  const goldenAngle = 2.399963229728653;
  for (let index = 0; index < 72; index += 1) {
    const t = Math.sqrt((index + 0.5) / 72);
    const angle = index * goldenAngle;
    const x = center.x + Math.cos(angle) * t * 33;
    const y = center.y + Math.sin(angle) * t * 29;
    context.fillStyle = t > 0.5 ? stamenColor : stigmaColor;
    context.beginPath();
    context.arc(x, y, t > 0.5 ? 2.8 : 2.2, 0, Math.PI * 2);
    context.fill();
  }
}

export function renderDaisy(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the daisy canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }

  context.scale(size / SIZE, size / SIZE);
  if (layer === "stem" || layer === "all") {
    drawDaisyStem2D(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (const innerPass of [false, true]) {
      map.petals.forEach((petal, index) => {
        if (petal.visible === false || (index % 2 === 1) !== innerPass) {
          return;
        }
        drawDaisyPetal2D(context, petal, map, innerPass);
      });
    }
  }
  if (layer === "center" || layer === "all") {
    drawDaisyCenter2D(context, map);
  }
  return context.getImageData(0, 0, size, size);
}

export const daisyGenerator: FlowerGenerator = {
  type: "daisy",
  bouquetProfile: {
    scale: 0.6,
    role: "filler",
    visualWeight: 0.8,
    spacingMultiplier: 0.96,
    heightOffset: -0.02,
  },
  bouquetCenterScale: 0.82,
  calculateCrownRadius: calculateDaisyCrownRadius,
  createMap: (seed: number) => createDaisyMap(seed, DAISY_PRESET),
  render: renderDaisy,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderDaisy(map, size, layer),
};
