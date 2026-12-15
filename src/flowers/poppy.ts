import flowerPresets from "./flower-presets.json";
import { adjustHexBrightness, hexToRgb, rgbToHsl } from "./colors.ts";
import { calculatePoppyCrownRadius } from "./geometry.ts";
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

const POPPY_PRESET: FlowerPreset = {
  ...flowerPresets.poppy,
  petalStyle: {
    ...flowerPresets.poppy.petalStyle,
    edgeNoise: numberPair(
      flowerPresets.poppy.petalStyle.edgeNoise,
      "poppy.petalStyle.edgeNoise",
    ),
    curl: numberPair(flowerPresets.poppy.petalStyle.curl, "poppy.petalStyle.curl"),
    cup: numberPair(flowerPresets.poppy.petalStyle.cup, "poppy.petalStyle.cup"),
  },
};

export function createPoppyMap(
  seed: number,
  preset: FlowerPreset = POPPY_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-12, 12),
    y: 420 + random.range(-12, 12),
  };

  const variants = preset.palette.variants;
  if (!variants?.length) {
    throw new Error("Poppy preset must define at least one weighted color variant.");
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
      `Poppy color variant "${variant.name}" must define throat, spot, center, stamen, and stigma colors.`,
    );
  }

  const brightnessFactor = random.range(0.95, 1.04);
  const petalBaseColor = adjustHexBrightness(variant.petalBase, brightnessFactor);
  const petalColor = adjustHexBrightness(variant.petalMain, brightnessFactor);
  const petalTipColor = adjustHexBrightness(variant.petalTip, brightnessFactor);
  const petalThroatColor = adjustHexBrightness(
    variant.throatColor,
    brightnessFactor,
  );
  const petalSpotColor = adjustHexBrightness(variant.spotColor, brightnessFactor);
  const centerCore = adjustHexBrightness(variant.centerCore, brightnessFactor);
  const centerStamen = adjustHexBrightness(
    variant.centerStamen,
    brightnessFactor,
  );
  const stigmaColor = adjustHexBrightness(variant.stigmaColor, brightnessFactor);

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

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(-0.22, 0.22);
  const petals: PetalParameters[] = Array.from(
    { length: preset.petalStyle.count },
    (_, index) => {
      const innerWhorl = index % 2 === 1;
      const angle =
        baseRotation +
        (index * Math.PI * 2) / preset.petalStyle.count +
        random.range(-0.04, 0.04);
      return {
        center: {
          x: center.x + Math.cos(angle) * (innerWhorl ? 14 : 18),
          y: center.y + Math.sin(angle) * (innerWhorl ? 12 : 16),
        },
        angle,
        length: random.range(innerWhorl ? 182 : 198, innerWhorl ? 198 : 214),
        width: random.range(innerWhorl ? 132 : 146, innerWhorl ? 148 : 162),
        visible: true,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: innerWhorl ? 1 : 0.9,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      };
    },
  );

  return {
    type: "poppy",
    seed,
    center,
    boundingRadius: calculatePoppyCrownRadius(petals, 0.55),
    hue,
    saturation,
    depth: 0,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    stigmaColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.09,
    petals,
    animation: preset.animation,
    centerProfile: {
      radius: 76,
      positionYFactor: 0.42,
      scale: [0.85, 0.55, 0.85],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.15,
      stamenColors: [centerStamen],
      stamenCount: 38,
    },
    stem: {
      start: { x: center.x, y: center.y + 22 },
      control1: { x: center.x + random.range(-36, 36), y: center.y + 180 },
      control2: { x: center.x + random.range(-44, 44), y: 740 },
      end: { x: center.x + random.range(-24, 24), y: 950 },
      width: 24,
      color: random.choice(["#3a7d34", "#468c3e", "#2f6b2b"]),
    },
  };
}

function drawPoppyStem(context: CanvasRenderingContext2D, map: FlowerMap): void {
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

  context.fillStyle = "#316e2d";
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(map.center.x, map.center.y + 245);
    context.bezierCurveTo(
      map.center.x + side * 58,
      map.center.y + 205,
      map.center.x + side * 125,
      map.center.y + 165,
      map.center.x + side * 150,
      map.center.y + 205,
    );
    context.bezierCurveTo(
      map.center.x + side * 105,
      map.center.y + 220,
      map.center.x + side * 48,
      map.center.y + 245,
      map.center.x,
      map.center.y + 265,
    );
    context.fill();
  }
}

function drawPoppyPetal2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
): void {
  const halfWidth = petal.width * (innerWhorl ? 0.96 : 1.06);
  context.save();
  context.translate(petal.center.x, petal.center.y);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(0, 0, petal.length, 0);
  gradient.addColorStop(0, map.petalThroatColor ?? "#421218");
  gradient.addColorStop(0.18, map.petalBaseColor ?? "#a81308");
  gradient.addColorStop(0.68, map.petalColor ?? "#e62812");
  gradient.addColorStop(1, map.petalTipColor ?? "#ff6b4a");

  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -halfWidth * 0.1);
  context.bezierCurveTo(
    petal.length * 0.25,
    -halfWidth * 0.72,
    petal.length * 0.72,
    -halfWidth * 1.08,
    petal.length,
    -halfWidth * 0.36,
  );
  context.quadraticCurveTo(
    petal.length * 1.06,
    0,
    petal.length,
    halfWidth * 0.36,
  );
  context.bezierCurveTo(
    petal.length * 0.72,
    halfWidth * 1.08,
    petal.length * 0.25,
    halfWidth * 0.72,
    0,
    halfWidth * 0.1,
  );
  context.closePath();
  context.fill();

  // Basal dark blotch
  context.save();
  context.clip();
  context.fillStyle = map.petalSpotColor ?? "#1a0a10";
  context.globalAlpha = 0.88;
  context.beginPath();
  context.ellipse(
    petal.length * 0.15,
    0,
    petal.length * 0.16,
    halfWidth * 0.34,
    0,
    0,
    Math.PI * 2,
  );
  context.fill();

  // Subtle radiating veins
  context.strokeStyle = map.petalBaseColor ?? "#a81308";
  context.globalAlpha = 0.24;
  context.lineWidth = 1.6;
  for (let vein = -4; vein <= 4; vein += 1) {
    const spread = (vein / 4) * halfWidth * 0.76;
    context.beginPath();
    context.moveTo(petal.length * 0.08, spread * 0.12);
    context.quadraticCurveTo(
      petal.length * 0.52,
      spread * 0.58,
      petal.length * 0.94,
      spread,
    );
    context.stroke();
  }
  context.restore();
  context.restore();
}

function drawPoppyCenter2D(context: CanvasRenderingContext2D, map: FlowerMap): void {
  const { center, centerProfile } = map;
  const stamenColor = centerProfile?.stamenColors[0] ?? "#241d2e";
  const coreColor = centerProfile?.color ?? "#6d8f44";
  const stigmaColor = map.stigmaColor ?? "#36182c";
  const stamenCount = centerProfile?.stamenCount ?? 38;

  // Dense ring of stamens with dark filaments and anthers
  for (let index = 0; index < stamenCount; index += 1) {
    const angle = (index * Math.PI * 2) / stamenCount;
    const innerRing = index % 2 === 0;
    const reach = innerRing ? 48 : 62;
    const tipX = center.x + Math.cos(angle) * reach;
    const tipY = center.y + Math.sin(angle) * reach * 0.9;

    context.strokeStyle = stamenColor;
    context.lineWidth = 2.6;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(center.x + Math.cos(angle) * 20, center.y + Math.sin(angle) * 18);
    context.lineTo(tipX, tipY);
    context.stroke();

    context.fillStyle = stamenColor;
    context.beginPath();
    context.ellipse(tipX, tipY, 5.5, 4, angle, 0, Math.PI * 2);
    context.fill();
  }

  // Central seed capsule & flat-topped stigmatic disc
  context.fillStyle = coreColor;
  context.beginPath();
  context.arc(center.x, center.y, 28, 0, Math.PI * 2);
  context.fill();

  // Radiating stigmatic rays
  context.strokeStyle = stigmaColor;
  context.lineWidth = 3.2;
  context.lineCap = "round";
  const rayCount = 10;
  for (let ray = 0; ray < rayCount; ray += 1) {
    const rayAngle = (ray * Math.PI * 2) / rayCount;
    context.beginPath();
    context.moveTo(center.x, center.y);
    context.lineTo(
      center.x + Math.cos(rayAngle) * 25,
      center.y + Math.sin(rayAngle) * 25,
    );
    context.stroke();
  }
}

export function renderPoppy(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the poppy canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }

  context.scale(size / SIZE, size / SIZE);
  if (layer === "stem" || layer === "all") {
    drawPoppyStem(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (const innerPass of [false, true]) {
      map.petals.forEach((petal, index) => {
        if (petal.visible === false || (index % 2 === 1) !== innerPass) {
          return;
        }
        drawPoppyPetal2D(context, petal, map, innerPass);
      });
    }
  }
  if (layer === "center" || layer === "all") {
    drawPoppyCenter2D(context, map);
  }
  return context.getImageData(0, 0, size, size);
}

export const poppyGenerator: FlowerGenerator = {
  type: "poppy",
  bouquetProfile: {
    scale: 0.64,
    role: "secondary",
    visualWeight: 1,
    spacingMultiplier: 1.06,
    heightOffset: 0,
  },
  bouquetCenterScale: 0.64,
  createMap: (seed: number) => createPoppyMap(seed, POPPY_PRESET),
  render: renderPoppy,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderPoppy(map, size, layer),
};
