import flowerPresets from "./flower-presets.json";
import { adjustHexBrightness, hexToRgb, rgbToHsl } from "./colors.ts";
import { calculateTulipCrownRadius } from "./geometry.ts";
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
  if (
    !variant.throatColor ||
    !variant.spotColor ||
    !variant.centerCore ||
    !variant.centerStamen ||
    !variant.stigmaColor
  ) {
    throw new Error(
      `Tulip color variant "${variant.name}" must define throat, spot, center, stamen, and stigma colors.`,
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
      return {
        center: {
          x: center.x + Math.cos(angle) * (innerWhorl ? 10 : 14),
          y: center.y + Math.sin(angle) * (innerWhorl ? 8 : 12),
        },
        angle,
        length: random.range(innerWhorl ? 178 : 168, innerWhorl ? 194 : 184),
        width: random.range(86, 100),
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
    petalThroatColor,
    petalSpotColor,
    stigmaColor,
    petalEmissiveIntensity: variant.emissiveIntensity ?? 0.08,
    petals,
    animation: preset.animation,
    centerProfile: {
      radius: 36,
      positionYFactor: -0.1,
      scale: [0.85, 1.4, 0.85],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.14,
      stamenColors: [centerStamen],
      stamenCount: 6,
    },
    stem: {
      start: { x: center.x, y: center.y + 12 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 150 },
      control2: { x: center.x + random.range(-30, 30), y: 760 },
      end: { x: center.x + random.range(-20, 20), y: 860 },
      width: 26,
      color: random.choice(["#3d813e", "#357538", "#448a44"]),
    },
  };
}

function drawTulipStem(context: CanvasRenderingContext2D, map: FlowerMap): void {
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

function drawTulipTepal2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
): void {
  const halfWidth = petal.width * (innerWhorl ? 1.08 : 0.94);
  context.save();
  context.translate(petal.center.x, petal.center.y);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(0, 0, petal.length, 0);
  gradient.addColorStop(0, map.petalThroatColor ?? "#261438");
  gradient.addColorStop(0.18, map.petalBaseColor ?? "#a8102e");
  gradient.addColorStop(0.65, map.petalColor ?? "#f5efe2");
  gradient.addColorStop(1, map.petalTipColor ?? "#fffdf8");

  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -halfWidth * 0.22);
  context.bezierCurveTo(
    petal.length * 0.25,
    -halfWidth * 0.96,
    petal.length * 0.72,
    -halfWidth * 0.98,
    petal.length,
    0,
  );
  context.bezierCurveTo(
    petal.length * 0.72,
    halfWidth * 0.98,
    petal.length * 0.25,
    halfWidth * 0.96,
    0,
    halfWidth * 0.22,
  );
  context.closePath();
  context.fill();

  context.strokeStyle = map.petalSpotColor ?? "#6e081c";
  context.globalAlpha = 0.55;
  context.lineWidth = halfWidth * 0.26;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(petal.length * 0.16, 0);
  context.lineTo(petal.length * 0.68, 0);
  context.stroke();

  const featherRandom = new SeededRandom(Math.round(petal.noiseOffset * 10000));
  context.lineWidth = 2.4;
  context.globalAlpha = 0.48;
  for (let index = 0; index < 8; index += 1) {
    const startAxial = featherRandom.range(0.18, 0.35);
    const endAxial = featherRandom.range(0.58, 0.86);
    const spread = (index % 2 === 0 ? 1 : -1) * featherRandom.range(0.14, 0.52);
    context.beginPath();
    context.moveTo(startAxial * petal.length, spread * halfWidth * 0.35);
    context.quadraticCurveTo(
      ((startAxial + endAxial) * 0.5) * petal.length,
      spread * halfWidth * 0.68,
      endAxial * petal.length,
      spread * halfWidth * 0.76,
    );
    context.stroke();
  }
  context.globalAlpha = 1;
  context.restore();
}

function drawTulipCenter2D(context: CanvasRenderingContext2D, map: FlowerMap): void {
  const { center, centerProfile } = map;
  const stamenColor = centerProfile?.stamenColors[0] ?? "#2e1a36";
  const filamentColor = map.petalThroatColor ?? "#261438";

  for (let index = 0; index < 6; index += 1) {
    const angle = (index * Math.PI) / 3 + (map.petals[0]?.angle ?? 0);
    const reach = index % 2 === 1 ? 30 : 25;
    const tipX = center.x + Math.cos(angle) * reach;
    const tipY = center.y + Math.sin(angle) * reach;

    context.strokeStyle = filamentColor;
    context.lineWidth = 4.5;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(center.x, center.y);
    context.lineTo(tipX, tipY);
    context.stroke();

    context.save();
    context.translate(tipX, tipY);
    context.rotate(angle + Math.PI * 0.5);
    context.fillStyle = stamenColor;
    context.beginPath();
    context.ellipse(0, 0, 10, 4.5, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  context.fillStyle = centerProfile?.color ?? "#9ab354";
  context.beginPath();
  context.arc(center.x, center.y, 9, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = map.stigmaColor ?? "#dce3b8";
  for (let lobe = 0; lobe < 3; lobe += 1) {
    const lobeAngle = (lobe * Math.PI * 2) / 3;
    context.beginPath();
    context.ellipse(
      center.x + Math.cos(lobeAngle) * 5.5,
      center.y + Math.sin(lobeAngle) * 5.5,
      6.5,
      4.2,
      lobeAngle,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
}

export function renderTulip(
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
    drawTulipStem(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (const innerPass of [false, true]) {
      map.petals.forEach((petal, index) => {
        if (petal.visible === false || (index % 2 === 1) !== innerPass) {
          return;
        }
        drawTulipTepal2D(context, petal, map, innerPass);
      });
    }
  }
  if (layer === "center" || layer === "all") {
    drawTulipCenter2D(context, map);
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
