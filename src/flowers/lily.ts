import flowerPresets from "./flower-presets.json";
import { adjustHexBrightness, hexToRgb, rgbToHsl } from "./colors.ts";
import { calculateLilyCrownRadius } from "./geometry.ts";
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

const LILY_PRESET: FlowerPreset = {
  ...flowerPresets.lily,
  petalStyle: {
    ...flowerPresets.lily.petalStyle,
    edgeNoise: numberPair(
      flowerPresets.lily.petalStyle.edgeNoise,
      "lily.petalStyle.edgeNoise",
    ),
    curl: numberPair(flowerPresets.lily.petalStyle.curl, "lily.petalStyle.curl"),
    cup: numberPair(flowerPresets.lily.petalStyle.cup, "lily.petalStyle.cup"),
  },
};

export function createLilyMap(
  seed: number,
  preset: FlowerPreset = LILY_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 420 + random.range(-12, 12),
  };

  const variants = preset.palette.variants;
  if (!variants?.length) {
    throw new Error("Lily preset must define at least one weighted color variant.");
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
      `Lily color variant "${variant.name}" must define throat, spot, center, stamen, and stigma colors.`,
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
          x: center.x + Math.cos(angle) * (innerWhorl ? 14 : 18),
          y: center.y + Math.sin(angle) * (innerWhorl ? 12 : 16),
        },
        angle,
        length: random.range(innerWhorl ? 248 : 234, innerWhorl ? 270 : 254),
        width: random.range(56, 66),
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
    type: "lily",
    seed,
    center,
    boundingRadius: calculateLilyCrownRadius(petals, 0.55),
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
      radius: 44,
      positionYFactor: -0.22,
      scale: [0.85, 1.35, 0.85],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.08,
      stamenColors: [centerStamen],
      stamenCount: 6,
    },
    stem: {
      start: { x: center.x, y: center.y + 18 },
      control1: { x: center.x + random.range(-28, 28), y: center.y + 170 },
      control2: { x: center.x + random.range(-36, 36), y: 740 },
      end: { x: center.x + random.range(-18, 18), y: 950 },
      width: 34,
      color: random.choice(["#337c34", "#3b873a", "#2b6e2d"]),
    },
  };
}

function drawLilyStem(context: CanvasRenderingContext2D, map: FlowerMap): void {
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

  context.fillStyle = "#26632a";
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(map.center.x, map.center.y + 230);
    context.bezierCurveTo(
      map.center.x + side * 65,
      map.center.y + 190,
      map.center.x + side * 135,
      map.center.y + 145,
      map.center.x + side * 170,
      map.center.y + 185,
    );
    context.bezierCurveTo(
      map.center.x + side * 115,
      map.center.y + 198,
      map.center.x + side * 52,
      map.center.y + 225,
      map.center.x,
      map.center.y + 245,
    );
    context.fill();
  }
}

function drawLilyTepal2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
): void {
  const halfWidth = petal.width * (innerWhorl ? 1.12 : 0.92);
  context.save();
  context.translate(petal.center.x, petal.center.y);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(0, 0, petal.length, 0);
  gradient.addColorStop(0, map.petalThroatColor ?? "#b4d148");
  gradient.addColorStop(0.18, map.petalBaseColor ?? "#b50b42");
  gradient.addColorStop(0.68, map.petalColor ?? "#f3EDF2");
  gradient.addColorStop(1, map.petalTipColor ?? "#ffffff");

  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -halfWidth * 0.14);
  context.bezierCurveTo(
    petal.length * 0.28,
    -halfWidth * 1.08,
    petal.length * 0.68,
    -halfWidth * 0.86,
    petal.length,
    0,
  );
  context.bezierCurveTo(
    petal.length * 0.68,
    halfWidth * 0.86,
    petal.length * 0.28,
    halfWidth * 1.08,
    0,
    halfWidth * 0.14,
  );
  context.closePath();
  context.fill();

  context.strokeStyle = map.petalBaseColor ?? "#b50b42";
  context.globalAlpha = 0.72;
  context.lineWidth = halfWidth * 0.34;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(petal.length * 0.14, 0);
  context.lineTo(petal.length * 0.72, 0);
  context.stroke();
  context.globalAlpha = 1;

  context.fillStyle = map.petalSpotColor ?? "#6b0627";
  const spotRandom = new SeededRandom(Math.round(petal.noiseOffset * 10000));
  for (let index = 0; index < 18; index += 1) {
    const axial = spotRandom.range(0.18, 0.64);
    const across = spotRandom.range(-0.46, 0.46);
    context.beginPath();
    context.ellipse(
      axial * petal.length,
      across * halfWidth * Math.sin(axial * Math.PI),
      4.5,
      2.8,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.restore();
}

function drawLilyCenter2D(context: CanvasRenderingContext2D, map: FlowerMap): void {
  const { center, centerProfile } = map;
  const stamenColor = centerProfile?.stamenColors[0] ?? "#cc4414";
  const filamentColor = map.petalThroatColor ?? "#c4da54";

  for (let index = 0; index < 6; index += 1) {
    const angle = (index * Math.PI) / 3 + (map.petals[0]?.angle ?? 0);
    const reach = 74;
    const tipX = center.x + Math.cos(angle) * reach;
    const tipY = center.y + Math.sin(angle) * reach;

    context.strokeStyle = filamentColor;
    context.lineWidth = 5;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(center.x, center.y);
    context.quadraticCurveTo(
      center.x + Math.cos(angle) * reach * 0.55,
      center.y + Math.sin(angle) * reach * 0.55 - 10,
      tipX,
      tipY,
    );
    context.stroke();

    context.save();
    context.translate(tipX, tipY);
    context.rotate(angle + Math.PI * 0.5);
    context.fillStyle = stamenColor;
    context.beginPath();
    context.ellipse(0, 0, 14, 5.5, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  context.fillStyle = map.stigmaColor ?? "#dec0c8";
  for (let lobe = 0; lobe < 3; lobe += 1) {
    const lobeAngle = (lobe * Math.PI * 2) / 3;
    context.beginPath();
    context.arc(
      center.x + Math.cos(lobeAngle) * 5,
      center.y - 6 + Math.sin(lobeAngle) * 5,
      6,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
}

export function renderLily(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the lily canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }

  context.scale(size / SIZE, size / SIZE);
  if (layer === "stem" || layer === "all") {
    drawLilyStem(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (const innerPass of [false, true]) {
      map.petals.forEach((petal, index) => {
        if (petal.visible === false || (index % 2 === 1) !== innerPass) {
          return;
        }
        drawLilyTepal2D(context, petal, map, innerPass);
      });
    }
  }
  if (layer === "center" || layer === "all") {
    drawLilyCenter2D(context, map);
  }
  return context.getImageData(0, 0, size, size);
}

export const lilyGenerator: FlowerGenerator = {
  type: "lily",
  bouquetProfile: {
    scale: 0.82,
    role: "hero",
    visualWeight: 3,
    spacingMultiplier: 1.05,
    heightOffset: 0.12,
  },
  bouquetCenterScale: 0.85,
  createMap: (seed: number) => createLilyMap(seed, LILY_PRESET),
  render: renderLily,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderLily(map, size, layer),
};
