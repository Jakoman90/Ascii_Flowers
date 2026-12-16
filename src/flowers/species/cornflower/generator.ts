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
import { calculateCornflowerCrownRadius } from "./geometry.ts";

const SIZE = 1000;
const CORNFLOWER_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "cornflower",
);

export function createCornflowerMap(
  seed: number,
  preset: FlowerPreset = CORNFLOWER_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 410 + random.range(-10, 10),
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
  } = resolveBotanicalPalette(random, preset, "Cornflower");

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
      const originRadius = innerWhorl ? 14 : 18;
      return {
        center: {
          x: center.x + Math.cos(angle) * originRadius,
          y: center.y + Math.sin(angle) * (originRadius * 0.88),
        },
        angle,
        length: random.range(innerWhorl ? 116 : 140, innerWhorl ? 128 : 150),
        width: random.range(innerWhorl ? 18 : 23, innerWhorl ? 22 : 27),
        visible: true,
        whorl: innerWhorl ? 1 : 0,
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
    type: "cornflower",
    seed,
    center,
    boundingRadius: calculateCornflowerCrownRadius(petals, 0.55),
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
      radius: 24,
      positionYFactor: 0.04,
      scale: [1, 0.58, 1],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.12,
      stamenColors: [centerStamen],
      stamenCount: 34,
    },
    stem: {
      start: { x: center.x, y: center.y + 34 },
      control1: { x: center.x + random.range(-30, 30), y: center.y + 190 },
      control2: { x: center.x + random.range(-40, 40), y: 760 },
      end: { x: center.x + random.range(-20, 20), y: 950 },
      width: 20,
      color: random.choice(["#4f7e55", "#47734d", "#598b5f"]),
    },
  };
}

function drawCornflowerStem2D(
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

  // Narrow silvery-green linear-lanceolate cauline leaves
  context.fillStyle = "#5a8a60";
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(map.center.x, map.center.y + 235);
    context.bezierCurveTo(
      map.center.x + side * 42,
      map.center.y + 205,
      map.center.x + side * 110,
      map.center.y + 150,
      map.center.x + side * 145,
      map.center.y + 165,
    );
    context.bezierCurveTo(
      map.center.x + side * 102,
      map.center.y + 188,
      map.center.x + side * 45,
      map.center.y + 225,
      map.center.x,
      map.center.y + 248,
    );
    context.fill();
  }
}

function drawCornflowerPetal2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
): void {
  const halfWidth = petal.width * (innerWhorl ? 0.86 : 1.08);
  context.save();
  context.translate(petal.center.x, petal.center.y);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(0, 0, petal.length, 0);
  gradient.addColorStop(0, map.petalBaseColor ?? "#191F7A");
  gradient.addColorStop(0.16, map.petalThroatColor ?? "#DDE3FF");
  gradient.addColorStop(0.42, map.petalColor ?? "#2C62E8");
  gradient.addColorStop(1, map.petalTipColor ?? "#8CD4FF");

  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -halfWidth * 0.12);
  context.bezierCurveTo(
    petal.length * 0.25,
    -halfWidth * 0.24,
    petal.length * 0.65,
    -halfWidth * 0.98,
    petal.length * 0.84,
    -halfWidth * 0.92,
  );

  // Five deeply serrated apical teeth across the flared trumpet margin
  const teethOffsets = [-0.8, -0.4, 0, 0.4, 0.8];
  const notchOffsets = [-0.6, -0.2, 0.2, 0.6];
  for (let i = 0; i < teethOffsets.length; i += 1) {
    const toothAcross = teethOffsets[i];
    const toothLen = petal.length * (1 - 0.04 * toothAcross * toothAcross);
    context.lineTo(toothLen, toothAcross * halfWidth);
    if (i < notchOffsets.length) {
      const notchAcross = notchOffsets[i];
      context.lineTo(petal.length * 0.8, notchAcross * halfWidth);
    }
  }

  context.lineTo(petal.length * 0.84, halfWidth * 0.92);
  context.bezierCurveTo(
    petal.length * 0.65,
    halfWidth * 0.98,
    petal.length * 0.25,
    halfWidth * 0.24,
    0,
    halfWidth * 0.12,
  );
  context.closePath();
  context.fill();

  // Deep sapphire radial veins leading into the 5 teeth
  context.strokeStyle = map.petalSpotColor ?? "#102475";
  context.globalAlpha = 0.55;
  context.lineWidth = 1.4;
  for (const toothAcross of teethOffsets) {
    context.beginPath();
    context.moveTo(petal.length * 0.18, toothAcross * halfWidth * 0.16);
    context.lineTo(petal.length * 0.88, toothAcross * halfWidth * 0.88);
    context.stroke();
  }
  context.globalAlpha = 1;
  context.restore();
}

function drawCornflowerCenter2D(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
): void {
  const { center, centerProfile } = map;
  const coreColor = centerProfile?.color ?? "#24114A";
  const antherColor = centerProfile?.stamenColors[0] ?? "#EBE6FC";
  const phyllaryTrim = map.stigmaColor ?? "#48233B";

  // Involucre ring with dark fringed phyllary tips
  context.fillStyle = "#528252";
  context.beginPath();
  context.ellipse(center.x, center.y + 4, 29, 27, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = phyllaryTrim;
  for (let index = 0; index < 12; index += 1) {
    const angle = (index * Math.PI * 2) / 12;
    const px = center.x + Math.cos(angle) * 26;
    const py = center.y + Math.sin(angle) * 24;
    context.beginPath();
    context.arc(px, py, 3.6, 0, Math.PI * 2);
    context.fill();
  }

  // Dark royal-violet disc cushion
  context.fillStyle = coreColor;
  context.beginPath();
  context.ellipse(center.x, center.y, 24, 22, 0, 0, Math.PI * 2);
  context.fill();

  // Fibonacci tubular disc florets with bright exerted silvery-lavender anthers
  const goldenAngle = 2.399963229728653;
  for (let index = 0; index < 34; index += 1) {
    const t = Math.sqrt((index + 0.5) / 34);
    const angle = index * goldenAngle;
    const x = center.x + Math.cos(angle) * t * 21;
    const y = center.y + Math.sin(angle) * t * 19;
    context.fillStyle = t > 0.42 ? antherColor : coreColor;
    context.beginPath();
    context.arc(x, y, t > 0.42 ? 2.4 : 2.0, 0, Math.PI * 2);
    context.fill();
  }
}

export function renderCornflower(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the cornflower canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }

  context.scale(size / SIZE, size / SIZE);
  if (layer === "stem" || layer === "all") {
    drawCornflowerStem2D(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (const innerPass of [false, true]) {
      map.petals.forEach((petal, index) => {
        if (petal.visible === false || (index % 2 === 1) !== innerPass) {
          return;
        }
        drawCornflowerPetal2D(context, petal, map, innerPass);
      });
    }
  }
  if (layer === "center" || layer === "all") {
    drawCornflowerCenter2D(context, map);
  }
  return context.getImageData(0, 0, size, size);
}

export const cornflowerGenerator: FlowerGenerator = {
  type: "cornflower",
  bouquetProfile: {
    scale: 0.62,
    role: "filler",
    visualWeight: 0.85,
    spacingMultiplier: 1.04,
    heightOffset: 0.0,
  },
  bouquetCenterScale: 0.85,
  calculateCrownRadius: calculateCornflowerCrownRadius,
  createMap: (seed: number) => createCornflowerMap(seed, CORNFLOWER_PRESET),
  render: renderCornflower,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderCornflower(map, size, layer),
};
