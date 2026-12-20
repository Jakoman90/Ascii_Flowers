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
  calculateRanunculusCrownRadius,
  getRanunculusWhorlLengthFactor,
  RANUNCULUS_PETAL_REFERENCE_LENGTH,
  RANUNCULUS_WHORL_COUNTS,
  RANUNCULUS_WHORL_MAX_INDEX,
} from "./geometry.ts";

const SIZE = 1000;

const RANUNCULUS_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "ranunculus",
);

export function createRanunculusMap(
  seed: number,
  preset: FlowerPreset = RANUNCULUS_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 430 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Ranunculus");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalBaseColor));
  const baseRotation = random.range(-0.35, 0.35);

  const petals: PetalParameters[] = [];
  const goldenAngle = 2.399963229728653; // ~137.508° botanical spiral divergence

  for (let whorl = 0; whorl < RANUNCULUS_WHORL_COUNTS.length; whorl += 1) {
    const count = RANUNCULUS_WHORL_COUNTS[whorl];
    const innerT = whorl / RANUNCULUS_WHORL_MAX_INDEX;
    const nominalLength =
      RANUNCULUS_PETAL_REFERENCE_LENGTH * getRanunculusWhorlLengthFactor(whorl);
    const originRadius = 22 * (1 - 0.78 * innerT);
    const depth = 0.68 + 0.32 * innerT;

    // Golden-angle whorl stagger creates authentic Ranunculus parastichy spirals
    const whorlPhase =
      baseRotation + whorl * goldenAngle + (whorl % 2 === 1 ? Math.PI / count : 0);

    for (let slot = 0; slot < count; slot += 1) {
      const angle =
        whorlPhase +
        (slot * Math.PI * 2) / count +
        random.range(-0.055, 0.055);
      const length = nominalLength * random.range(0.965, 1.035);
      const width = length * random.range(0.54, 0.62);

      petals.push({
        center: {
          x: center.x + Math.cos(angle) * originRadius,
          y: center.y + Math.sin(angle) * originRadius * 0.92,
        },
        angle,
        length,
        width,
        visible: true,
        whorl,
        noiseOffset: random.range(0, Math.PI * 2),
        depth,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "ranunculus",
    seed,
    center,
    boundingRadius: calculateRanunculusCrownRadius(petals, 0.55),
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
      radius: 22,
      positionYFactor: 0.2,
      scale: [0.88, 1.05, 0.88],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.08,
      stamenColors: [centerStamen],
      stamenCount: 18,
    },
    stem: {
      start: { x: center.x, y: center.y + 34 },
      control1: { x: center.x + random.range(-22, 22), y: center.y + 195 },
      control2: { x: center.x + random.range(-28, 28), y: 745 },
      end: { x: center.x + random.range(-16, 16), y: 952 },
      width: 26,
      color: random.choice(["#3d782e", "#468534", "#346927"]),
    },
  };
}

function drawRanunculusStem2D(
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

  context.fillStyle = "#2f6626";
  for (const side of [-1, 1]) {
    for (const [offsetY, reach, angleBias] of [
      [215, 130, -0.28],
      [280, 114, 0.14],
    ] as const) {
      context.save();
      context.translate(map.center.x, map.center.y + offsetY);
      context.rotate(side * angleBias);
      context.beginPath();
      context.moveTo(0, 0);
      context.bezierCurveTo(
        side * reach * 0.38,
        -32,
        side * reach * 0.78,
        -22,
        side * reach,
        6,
      );
      context.bezierCurveTo(
        side * reach * 0.65,
        34,
        side * reach * 0.28,
        26,
        0,
        12,
      );
      context.closePath();
      context.fill();
      context.restore();
    }
  }
}

function drawRanunculusPetal2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
): void {
  const innerT = (petal.whorl ?? 0) / RANUNCULUS_WHORL_MAX_INDEX;
  const shellR = 24 + 132 * (1 - innerT) ** 1.12;
  const halfSpan = Math.max(20, shellR * (0.58 + 0.14 * innerT));

  context.save();
  context.translate(map.center.x, map.center.y);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(shellR * 0.18, 0, shellR, 0);
  gradient.addColorStop(0, map.petalThroatColor ?? "#8a4200");
  gradient.addColorStop(0.32, map.petalBaseColor ?? "#e08900");
  gradient.addColorStop(0.76, map.petalColor ?? "#ffbc05");
  gradient.addColorStop(1, map.petalTipColor ?? "#fff185");

  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(shellR * 0.18, -halfSpan * 0.25);
  context.bezierCurveTo(
    shellR * 0.52,
    -halfSpan * 0.98,
    shellR * 0.96,
    -halfSpan * 0.84,
    shellR,
    0,
  );
  context.bezierCurveTo(
    shellR * 0.96,
    halfSpan * 0.84,
    shellR * 0.52,
    halfSpan * 0.98,
    shellR * 0.18,
    halfSpan * 0.25,
  );
  context.closePath();
  context.fill();

  context.strokeStyle = map.petalTipColor ?? "#fff185";
  context.globalAlpha = 0.42;
  context.lineWidth = 1.6;
  context.stroke();
  context.globalAlpha = 1;
  context.restore();
}

function drawRanunculusCenter2D(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
): void {
  const { center, centerProfile } = map;
  const coreColor = centerProfile?.color ?? "#668c22";
  const stamenColor = centerProfile?.stamenColors[0] ?? "#2c3316";
  const stigmaColor = map.stigmaColor ?? "#a4c93e";

  // Dark narrow shadow ring of tiny micro-anthers hugging the green eye
  context.fillStyle = stamenColor;
  context.beginPath();
  context.arc(center.x, center.y, 17, 0, Math.PI * 2);
  context.fill();

  // Tight conical chartreuse-green carpel button
  context.fillStyle = coreColor;
  context.beginPath();
  context.arc(center.x, center.y, 11, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = stigmaColor;
  for (let i = 0; i < 8; i += 1) {
    const angle = i * 2.39996;
    const radius = Math.sqrt((i + 0.5) / 8) * 7.5;
    context.beginPath();
    context.arc(
      center.x + Math.cos(angle) * radius,
      center.y + Math.sin(angle) * radius,
      2.0,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
}

export function renderRanunculus(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the ranunculus canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }

  context.scale(size / SIZE, size / SIZE);
  if (layer === "stem" || layer === "all") {
    drawRanunculusStem2D(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (let whorl = 0; whorl <= RANUNCULUS_WHORL_MAX_INDEX; whorl += 1) {
      for (const petal of map.petals) {
        if (petal.visible === false || (petal.whorl ?? 0) !== whorl) {
          continue;
        }
        drawRanunculusPetal2D(context, petal, map);
      }
    }
  }
  if (layer === "center" || layer === "all") {
    drawRanunculusCenter2D(context, map);
  }
  return context.getImageData(0, 0, size, size);
}

export const ranunculusGenerator: FlowerGenerator = {
  type: "ranunculus",
  bouquetProfile: {
    scale: 0.6,
    role: "secondary",
    visualWeight: 1.5,
    spacingMultiplier: 1.18,
    heightOffset: 0.04,
  },
  bouquetCenterScale: 0.64,
  calculateCrownRadius: calculateRanunculusCrownRadius,
  createMap: (seed: number) => createRanunculusMap(seed, RANUNCULUS_PRESET),
  render: renderRanunculus,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderRanunculus(map, size, layer),
};
