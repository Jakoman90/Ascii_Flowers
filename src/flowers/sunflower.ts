import flowerPresets from "./flower-presets.json";
import { adjustHexBrightness, hexToRgb, rgbToHsl } from "./colors.ts";
import { calculateSunflowerCrownRadius } from "./geometry.ts";
import { numberPair } from "./presets.ts";
import { SeededRandom } from "./random.ts";
import type {
  FlowerGenerator,
  FlowerMap,
  FlowerPreset,
  FlowerRenderLayer,
  PetalParameters,
  Point,
} from "./types.ts";

const SIZE = 1000;

const SUNFLOWER_PRESET: FlowerPreset = {
  ...flowerPresets.sunflower,
  petalStyle: {
    ...flowerPresets.sunflower.petalStyle,
    edgeNoise: numberPair(
      flowerPresets.sunflower.petalStyle.edgeNoise,
      "sunflower.petalStyle.edgeNoise",
    ),
    curl: numberPair(
      flowerPresets.sunflower.petalStyle.curl,
      "sunflower.petalStyle.curl",
    ),
    cup: numberPair(
      flowerPresets.sunflower.petalStyle.cup,
      "sunflower.petalStyle.cup",
    ),
  },
};

export function createSunflowerMap(
  seed: number,
  preset: FlowerPreset = SUNFLOWER_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-12, 12),
    y: 400 + random.range(-14, 14),
  };

  const variants = preset.palette.variants;
  if (!variants?.length) {
    throw new Error(
      "Sunflower preset must define at least one weighted color variant.",
    );
  }
  const variant = random.weightedChoice(variants);
  if (
    !variant.throatColor ||
    !variant.spotColor ||
    !variant.centerCore ||
    !variant.centerStamen ||
    !variant.stigmaColor
  ) {
    throw new Error(
      `Sunflower color variant "${variant.name}" must define throat, spot, center, stamen, and stigma colors.`,
    );
  }

  const brightnessFactor = random.range(0.95, 1.04);
  const petalBaseColor = adjustHexBrightness(
    variant.petalBase,
    brightnessFactor,
  );
  const petalColor = adjustHexBrightness(variant.petalMain, brightnessFactor);
  const petalTipColor = adjustHexBrightness(variant.petalTip, brightnessFactor);
  const petalThroatColor = adjustHexBrightness(
    variant.throatColor,
    brightnessFactor,
  );
  const petalSpotColor = adjustHexBrightness(
    variant.spotColor,
    brightnessFactor,
  );
  const centerCore = adjustHexBrightness(variant.centerCore, brightnessFactor);
  const centerStamen = adjustHexBrightness(
    variant.centerStamen,
    brightnessFactor,
  );
  const stigmaColor = adjustHexBrightness(
    variant.stigmaColor,
    brightnessFactor,
  );

  for (const color of [
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    centerCore,
    centerStamen,
    stigmaColor,
  ]) {
    hexToRgb(color);
  }

  const [hue, saturation] = rgbToHsl(hexToRgb(petalBaseColor));
  const baseRotation = random.range(-0.15, 0.15);
  const petals: PetalParameters[] = Array.from(
    { length: preset.petalStyle.count },
    (_, index) => {
      const innerWhorl = index % 2 === 1;
      const angle =
        baseRotation +
        (index * Math.PI * 2) / preset.petalStyle.count +
        random.range(-0.02, 0.02);
      const originRadius = innerWhorl ? 64 : 74;
      return {
        center: {
          x: center.x + Math.cos(angle) * originRadius,
          y: center.y + Math.sin(angle) * (originRadius * 0.88),
        },
        angle,
        length: random.range(innerWhorl ? 172 : 186, innerWhorl ? 194 : 210),
        width: random.range(innerWhorl ? 38 : 42, innerWhorl ? 45 : 49),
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
    type: "sunflower",
    seed,
    center,
    boundingRadius: calculateSunflowerCrownRadius(petals, 0.55),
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
      radius: 76,
      positionYFactor: 0.02,
      scale: [1, 0.24, 1],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.16,
      stamenColors: [centerStamen],
      stamenCount: 55,
    },
    stem: {
      start: { x: center.x, y: center.y + 68 },
      control1: { x: center.x + random.range(-48, 48), y: center.y + 240 },
      control2: { x: center.x + random.range(-56, 56), y: 780 },
      end: { x: center.x + random.range(-24, 24), y: 955 },
      width: 50,
      color: random.choice(["#3b8c32", "#45993b", "#2f7829"]),
    },
  };
}

function drawSunflowerStem2D(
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

  context.fillStyle = "#2d6e28";
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(map.center.x, map.center.y + 250);
    context.bezierCurveTo(
      map.center.x + side * 85,
      map.center.y + 195,
      map.center.x + side * 185,
      map.center.y + 165,
      map.center.x + side * 210,
      map.center.y + 245,
    );
    context.bezierCurveTo(
      map.center.x + side * 145,
      map.center.y + 295,
      map.center.x + side * 62,
      map.center.y + 285,
      map.center.x,
      map.center.y + 275,
    );
    context.fill();
  }
}

function drawSunflowerPetal2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
): void {
  const halfWidth = petal.width * (innerWhorl ? 0.94 : 1.06);
  context.save();
  context.translate(petal.center.x, petal.center.y);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(0, 0, petal.length, 0);
  gradient.addColorStop(0, map.petalThroatColor ?? "#B85A0E");
  gradient.addColorStop(0.16, map.petalBaseColor ?? "#E68A0A");
  gradient.addColorStop(0.62, map.petalColor ?? "#FFD028");
  gradient.addColorStop(1, map.petalTipColor ?? "#FFF27A");

  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -halfWidth * 0.18);
  context.bezierCurveTo(
    petal.length * 0.28,
    -halfWidth * 0.95,
    petal.length * 0.72,
    -halfWidth * 0.78,
    petal.length,
    0,
  );
  context.bezierCurveTo(
    petal.length * 0.72,
    halfWidth * 0.78,
    petal.length * 0.28,
    halfWidth * 0.95,
    0,
    halfWidth * 0.18,
  );
  context.closePath();
  context.fill();

  context.strokeStyle = map.petalSpotColor ?? "#CC6E14";
  context.globalAlpha = 0.42;
  context.lineWidth = 2.2;
  for (const offset of [-0.28, 0, 0.28]) {
    context.beginPath();
    context.moveTo(petal.length * 0.08, offset * halfWidth * 0.5);
    context.lineTo(petal.length * 0.76, offset * halfWidth * 0.35);
    context.stroke();
  }
  context.globalAlpha = 1;
  context.restore();
}

function drawSunflowerCenter2D(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
): void {
  const { center, centerProfile } = map;
  const coreColor = centerProfile?.color ?? "#7A481E";
  const stamenColor = centerProfile?.stamenColors[0] ?? "#FFE042";
  const stigmaColor = map.stigmaColor ?? "#A8682A";

  // Involucral phyllary tips peeking around the disc edge
  context.fillStyle = "#2f6b28";
  for (let index = 0; index < 18; index += 1) {
    const angle = (index * Math.PI * 2) / 18;
    const bx = center.x + Math.cos(angle) * 86;
    const by = center.y + Math.sin(angle) * 76;
    context.beginPath();
    context.arc(bx, by, 10, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = coreColor;
  context.beginPath();
  context.ellipse(center.x, center.y, 82, 70, 0, 0, Math.PI * 2);
  context.fill();

  // Golden-angle phyllotaxis: dark central buds + golden outer pollen ring
  const goldenAngle = 2.399963229728653;
  for (let index = 0; index < 144; index += 1) {
    const t = Math.sqrt((index + 0.5) / 144);
    const angle = index * goldenAngle;
    const rx = t * 72;
    const ry = t * 61;
    const x = center.x + Math.cos(angle) * rx;
    const y = center.y + Math.sin(angle) * ry;
    if (t > 0.62) {
      context.fillStyle = index % 3 === 0 ? stigmaColor : stamenColor;
      context.beginPath();
      context.arc(x, y, 3.6, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = map.petalThroatColor ?? "#B85A0E";
      context.beginPath();
      context.arc(x, y, 2.8, 0, Math.PI * 2);
      context.fill();
    }
  }
}

export function renderSunflower(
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

  context.scale(size / SIZE, size / SIZE);
  if (layer === "stem" || layer === "all") {
    drawSunflowerStem2D(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (const innerPass of [false, true]) {
      map.petals.forEach((petal, index) => {
        if (petal.visible === false || (index % 2 === 1) !== innerPass) {
          return;
        }
        drawSunflowerPetal2D(context, petal, map, innerPass);
      });
    }
  }
  if (layer === "center" || layer === "all") {
    drawSunflowerCenter2D(context, map);
  }
  return context.getImageData(0, 0, size, size);
}

export const sunflowerGenerator: FlowerGenerator = {
  type: "sunflower",
  bouquetProfile: {
    scale: 0.6,
    role: "hero",
    visualWeight: 3,
    spacingMultiplier: 1.12,
    heightOffset: 0.08,
  },
  bouquetCenterScale: 0.85,
  createMap: (seed: number) => createSunflowerMap(seed, SUNFLOWER_PRESET),
  render: renderSunflower,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderSunflower(map, size, layer),
};
