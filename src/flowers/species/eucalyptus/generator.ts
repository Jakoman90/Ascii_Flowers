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
import {
  calculateEucalyptusCrownRadius,
  computeEucalyptusStemNode,
  EUCALYPTUS_PAIR_COUNT,
  EUCALYPTUS_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

const SIZE = 1000;

const EUCALYPTUS_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "eucalyptus",
);

export function createEucalyptusMap(
  seed: number,
  preset: FlowerPreset = EUCALYPTUS_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 450 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Eucalyptus");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(0, Math.PI * 2);

  // Uniform base blade length across all 16 leaves guarantees eucScale === speciesScale
  // so every leaf base locks onto computeEucalyptusStemNode in 3D.
  const baseLength = random.range(78, 86);
  const baseWidth = random.range(34, 42);

  const petals: PetalParameters[] = [];
  for (let pairIndex = 0; pairIndex < EUCALYPTUS_PAIR_COUNT; pairIndex += 1) {
    const tierNorm = pairIndex / (EUCALYPTUS_PAIR_COUNT - 1);
    const pairAngle =
      baseRotation + pairIndex * (Math.PI * 0.44) + random.range(-0.1, 0.1);
    const node = computeEucalyptusStemNode(pairIndex, 1, 0.55);

    for (let side = 0; side < 2; side += 1) {
      const angle = pairAngle + side * Math.PI + random.range(-0.04, 0.04);
      petals.push({
        center: {
          x: center.x + node.x * 100 + Math.cos(angle) * 6,
          y: center.y - node.y * 100 + Math.sin(angle) * 4,
        },
        angle,
        length: baseLength,
        width: baseWidth,
        visible: true,
        whorl: pairIndex,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: 0.25 + tierNorm * 0.75,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "eucalyptus",
    seed,
    center,
    boundingRadius: calculateEucalyptusCrownRadius(petals, 0.55),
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
      radius: 10,
      positionYFactor: -0.04,
      scale: [0.6, 1.3, 0.6],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.07,
      stamenColors: [centerStamen],
      stamenCount: 2,
    },
    stem: {
      start: { x: center.x, y: center.y + 68 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 210 },
      control2: { x: center.x + random.range(-24, 24), y: 780 },
      end: { x: center.x + random.range(-14, 14), y: 954 },
      width: 10,
      color: centerCore,
    },
  };
}

function drawEucalyptusStem2D(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
  scale: number,
): void {
  const { stem } = map;
  context.save();
  context.lineCap = "round";
  context.strokeStyle = stem.color;
  context.lineWidth = stem.width * scale;
  context.beginPath();
  context.moveTo(stem.start.x * scale, stem.start.y * scale);
  context.bezierCurveTo(
    stem.control1.x * scale,
    stem.control1.y * scale,
    stem.control2.x * scale,
    stem.control2.y * scale,
    stem.end.x * scale,
    stem.end.y * scale,
  );
  context.stroke();
  context.restore();
}

function drawEucalyptusLeaf2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
  scale: number,
): void {
  const pairIndex = Math.max(
    0,
    Math.min(EUCALYPTUS_PAIR_COUNT - 1, petal.whorl ?? 0),
  );
  const tierNorm = pairIndex / (EUCALYPTUS_PAIR_COUNT - 1);
  const pairScale = 1.04 - tierNorm * 0.56;
  const eucScale = petal.length / EUCALYPTUS_PETAL_REFERENCE_LENGTH;
  const leafLength = petal.length * 0.66 * pairScale * scale;
  const halfWidth = petal.width * 0.5 * pairScale * scale;

  context.save();
  context.translate(petal.center.x * scale, petal.center.y * scale);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(0, 0, leafLength, 0);
  gradient.addColorStop(0, map.petalBaseColor ?? "#2B5B3F");
  gradient.addColorStop(0.45, map.petalColor ?? "#4E8A63");
  gradient.addColorStop(0.9, map.petalTipColor ?? "#9EC9AC");
  gradient.addColorStop(1, map.petalTipColor ?? "#9EC9AC");

  // Sleek ovate-elliptic blade with subtle basal taper and crisp pointed tip
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, 0);
  context.bezierCurveTo(
    leafLength * 0.22,
    -halfWidth * 1.05,
    leafLength * 0.68,
    -halfWidth * 0.72,
    leafLength,
    0,
  );
  context.bezierCurveTo(
    leafLength * 0.68,
    halfWidth * 0.72,
    leafLength * 0.22,
    halfWidth * 1.05,
    0,
    0,
  );
  context.closePath();
  context.fill();

  // Pale sage midrib
  context.strokeStyle = map.petalThroatColor ?? "#D6EDE0";
  context.globalAlpha = 0.72;
  context.lineWidth = Math.max(1.0, 2.0 * eucScale * scale);
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(leafLength * 0.05, 0);
  context.lineTo(leafLength * 0.88, 0);
  context.stroke();

  // Subtle translucent oil-gland flecks
  context.fillStyle = map.petalSpotColor ?? "#1E422D";
  context.globalAlpha = 0.36;
  const glandRandom = new SeededRandom(Math.round(petal.noiseOffset * 10000));
  for (let index = 0; index < 7; index += 1) {
    const axial = glandRandom.range(0.18, 0.78);
    const across = glandRandom.range(-0.5, 0.5);
    context.beginPath();
    context.arc(
      axial * leafLength,
      across * halfWidth * Math.sin(axial * Math.PI),
      1.3 * scale,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.restore();
}

function drawEucalyptusCenter2D(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
  scale: number,
): void {
  const avgLength =
    map.petals.reduce((sum, p) => sum + p.length, 0) /
    Math.max(1, map.petals.length);
  const eucScale = avgLength / EUCALYPTUS_PETAL_REFERENCE_LENGTH;
  const rachisColor = map.centerProfile?.color ?? "#4A5D3F";
  const sproutColor = map.centerProfile?.stamenColors[0] ?? "#A8D49E";

  context.save();
  // Slender arching rachis from pairIndex -0.6 through all 8 nodes to 7.35
  context.strokeStyle = rachisColor;
  context.lineWidth = 4.4 * eucScale * scale;
  context.lineCap = "round";
  context.beginPath();
  for (let step = 0; step <= 16; step += 1) {
    const pairIndex = -0.6 + (step / 16) * (7.35 - -0.6);
    const node = computeEucalyptusStemNode(pairIndex, eucScale, 0.55);
    const x = (map.center.x + node.x * 100) * scale;
    const y = (map.center.y - node.y * 100) * scale;
    if (step === 0) {
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
    }
  }
  context.stroke();

  // Tiny node collars at the 8 opposite leaf pairs
  context.fillStyle = map.stigmaColor ?? "#7EB092";
  for (let pairIndex = 0; pairIndex < EUCALYPTUS_PAIR_COUNT; pairIndex += 1) {
    const node = computeEucalyptusStemNode(pairIndex, eucScale, 0.55);
    context.beginPath();
    context.arc(
      (map.center.x + node.x * 100) * scale,
      (map.center.y - node.y * 100) * scale,
      2.6 * eucScale * scale,
      0,
      Math.PI * 2,
    );
    context.fill();
  }

  // Two tiny pointed folded apical sprout tips (no bulbous bud cluster)
  const apex = computeEucalyptusStemNode(7.35, eucScale, 0.55);
  context.fillStyle = sproutColor;
  for (const offsetX of [-2.4, 2.4]) {
    context.beginPath();
    context.ellipse(
      (map.center.x + apex.x * 100 + offsetX * eucScale) * scale,
      (map.center.y - apex.y * 100 - 4.5 * eucScale) * scale,
      1.8 * eucScale * scale,
      5.0 * eucScale * scale,
      offsetX * 0.08,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.restore();
}

export function renderEucalyptus(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the eucalyptus canvas context.");
  }

  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }

  const scale = size / SIZE;
  if (layer === "stem" || layer === "all") {
    drawEucalyptusStem2D(context, map, scale);
  }
  if (layer === "petals" || layer === "all") {
    for (const petal of map.petals) {
      if (petal.visible === false) continue;
      drawEucalyptusLeaf2D(context, petal, map, scale);
    }
  }
  if (layer === "center" || layer === "all") {
    drawEucalyptusCenter2D(context, map, scale);
  }

  return context.getImageData(0, 0, size, size);
}

export const eucalyptusGenerator: FlowerGenerator = {
  type: "eucalyptus",
  bouquetProfile: {
    scale: 0.78,
    role: "filler",
    visualWeight: 0.70,
    spacingMultiplier: 1.12,
    heightOffset: 0.16,
  },
  bouquetCenterScale: 0.85,
  calculateCrownRadius: calculateEucalyptusCrownRadius,
  createMap: (seed: number) => createEucalyptusMap(seed, EUCALYPTUS_PRESET),
  render: (map, size) => renderEucalyptus(map, size, "all"),
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderEucalyptus(map, size, layer),
};
