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
  calculatePeonyCrownRadius,
  PEONY_WHORL_COUNTS,
  PEONY_WHORL_MAX_INDEX,
} from "./geometry.ts";

const SIZE = 1000;

const PEONY_PRESET: FlowerPreset = normalizeFlowerPreset(rawPreset, "peony");

const WHORL_SPECS = [
  { lengthMin: 196, lengthMax: 218, widthMin: 82, widthMax: 96, originRx: 22, originRy: 19, depth: 0.78 },
  { lengthMin: 176, lengthMax: 198, widthMin: 74, widthMax: 88, originRx: 18, originRy: 15, depth: 0.86 },
  { lengthMin: 152, lengthMax: 172, widthMin: 64, widthMax: 78, originRx: 14, originRy: 12, depth: 0.94 },
  { lengthMin: 122, lengthMax: 142, widthMin: 50, widthMax: 64, originRx: 10, originRy: 9, depth: 1.0 },
] as const;

export function createPeonyMap(
  seed: number,
  preset: FlowerPreset = PEONY_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 420 + random.range(-12, 12),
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
  } = resolveBotanicalPalette(random, preset, "Peony");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalBaseColor));
  const baseRotation = random.range(-0.22, 0.22);

  const petals: PetalParameters[] = [];
  for (let whorl = 0; whorl < PEONY_WHORL_COUNTS.length; whorl += 1) {
    const count = PEONY_WHORL_COUNTS[whorl];
    const spec = WHORL_SPECS[whorl];
    // Stagger each whorl by half-step + golden-angle drift so petals shingle organically
    const whorlPhase =
      baseRotation + whorl * 0.48 + (whorl % 2 === 1 ? Math.PI / count : 0);

    for (let slot = 0; slot < count; slot += 1) {
      const angle =
        whorlPhase +
        (slot * Math.PI * 2) / count +
        random.range(-0.085, 0.085);
      petals.push({
        center: {
          x: center.x + Math.cos(angle) * spec.originRx,
          y: center.y + Math.sin(angle) * spec.originRy,
        },
        angle,
        length: random.range(spec.lengthMin, spec.lengthMax),
        width: random.range(spec.widthMin, spec.widthMax),
        visible: true,
        whorl,
        noiseOffset: random.range(0, Math.PI * 2),
        depth: spec.depth,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "peony",
    seed,
    center,
    boundingRadius: calculatePeonyCrownRadius(petals, 0.55),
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
      radius: 52,
      positionYFactor: -0.18,
      scale: [0.95, 0.72, 0.95],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.08,
      stamenColors: [centerStamen],
      stamenCount: 36,
    },
    stem: {
      start: { x: center.x, y: center.y + 24 },
      control1: { x: center.x + random.range(-26, 26), y: center.y + 180 },
      control2: { x: center.x + random.range(-32, 32), y: 750 },
      end: { x: center.x + random.range(-18, 18), y: 952 },
      width: 38,
      color: random.choice(["#356930", "#3e7535", "#2d5c2a"]),
    },
  };
}

function drawPeonyStem2D(context: CanvasRenderingContext2D, map: FlowerMap): void {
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

  // Compound ternate-style glossy dark green leaflets
  context.fillStyle = "#265728";
  for (const side of [-1, 1]) {
    for (const [offsetY, reach, angleBias] of [
      [215, 165, -0.25],
      [265, 145, 0.15],
    ] as const) {
      context.save();
      context.translate(map.center.x, map.center.y + offsetY);
      context.rotate(side * angleBias);
      context.beginPath();
      context.moveTo(0, 0);
      context.bezierCurveTo(
        side * reach * 0.35,
        -38,
        side * reach * 0.78,
        -28,
        side * reach,
        8,
      );
      context.bezierCurveTo(
        side * reach * 0.68,
        42,
        side * reach * 0.28,
        34,
        0,
        14,
      );
      context.closePath();
      context.fill();
      context.restore();
    }
  }
}

function drawPeonyPetal2D(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  map: FlowerMap,
): void {
  const whorlT = (petal.whorl ?? 0) / PEONY_WHORL_MAX_INDEX;
  const halfWidth = petal.width * (1.04 - 0.12 * whorlT);
  context.save();
  context.translate(petal.center.x, petal.center.y);
  context.rotate(petal.angle);

  const gradient = context.createLinearGradient(0, 0, petal.length, 0);
  gradient.addColorStop(0, map.petalThroatColor ?? "#7d1026");
  gradient.addColorStop(0.2, map.petalBaseColor ?? "#b8293d");
  gradient.addColorStop(0.68, map.petalColor ?? "#f5c49b");
  gradient.addColorStop(1, map.petalTipColor ?? "#fdf0e2");

  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, -halfWidth * 0.18);
  context.bezierCurveTo(
    petal.length * 0.34,
    -halfWidth * 1.06,
    petal.length * 0.84,
    -halfWidth * 1.02,
    petal.length * 0.98,
    -halfWidth * 0.22,
  );
  context.quadraticCurveTo(
    petal.length * 0.92,
    0,
    petal.length * 0.98,
    halfWidth * 0.22,
  );
  context.bezierCurveTo(
    petal.length * 0.84,
    halfWidth * 1.02,
    petal.length * 0.34,
    halfWidth * 1.06,
    0,
    halfWidth * 0.18,
  );
  context.closePath();
  context.fill();

  // Subtle radial silky creases
  context.strokeStyle = map.petalSpotColor ?? "#d96e68";
  context.globalAlpha = 0.28;
  context.lineWidth = 2;
  for (const spread of [-0.4, -0.15, 0.15, 0.4]) {
    context.beginPath();
    context.moveTo(petal.length * 0.1, spread * halfWidth * 0.2);
    context.lineTo(petal.length * 0.82, spread * halfWidth * 0.72);
    context.stroke();
  }
  context.globalAlpha = 1;
  context.restore();
}

function drawPeonyCenter2D(context: CanvasRenderingContext2D, map: FlowerMap): void {
  const { center, centerProfile } = map;
  const coreColor = centerProfile?.color ?? "#5f7a32";
  const stamenColor = centerProfile?.stamenColors[0] ?? "#f5b81d";
  const stigmaColor = map.stigmaColor ?? "#b8143a";

  // Dense golden stamen boss
  const stamenCount = 36;
  for (let index = 0; index < stamenCount; index += 1) {
    const ring = index % 2;
    const angle = (index * Math.PI * 2) / stamenCount + ring * 0.12;
    const reach = ring === 0 ? 34 : 52;
    const tipX = center.x + Math.cos(angle) * reach;
    const tipY = center.y + Math.sin(angle) * (reach * 0.88);

    context.strokeStyle = stamenColor;
    context.lineWidth = 3.2;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(center.x, center.y);
    context.lineTo(tipX, tipY);
    context.stroke();

    context.fillStyle = stamenColor;
    context.beginPath();
    context.arc(tipX, tipY, 4.4, 0, Math.PI * 2);
    context.fill();
  }

  // 4 green carpels with crimson recurved stigmas
  for (let carpel = 0; carpel < 4; carpel += 1) {
    const angle = (carpel * Math.PI) / 2 + 0.4;
    const cx = center.x + Math.cos(angle) * 11;
    const cy = center.y + Math.sin(angle) * 10;
    context.fillStyle = coreColor;
    context.beginPath();
    context.arc(cx, cy, 9, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = stigmaColor;
    context.beginPath();
    context.arc(cx + Math.cos(angle) * 3, cy + Math.sin(angle) * 3 - 2, 4.5, 0, Math.PI * 2);
    context.fill();
  }
}

export function renderPeony(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the peony canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }

  context.scale(size / SIZE, size / SIZE);
  if (layer === "stem" || layer === "all") {
    drawPeonyStem2D(context, map);
  }
  if (layer === "petals" || layer === "all") {
    // Draw outer whorls first so inner ruffled whorls overlap naturally
    for (let whorl = 0; whorl <= PEONY_WHORL_MAX_INDEX; whorl += 1) {
      for (const petal of map.petals) {
        if (petal.visible === false || (petal.whorl ?? 0) !== whorl) {
          continue;
        }
        drawPeonyPetal2D(context, petal, map);
      }
    }
  }
  if (layer === "center" || layer === "all") {
    drawPeonyCenter2D(context, map);
  }
  return context.getImageData(0, 0, size, size);
}

export const peonyGenerator: FlowerGenerator = {
  type: "peony",
  bouquetProfile: {
    scale: 0.86,
    role: "hero",
    visualWeight: 3,
    spacingMultiplier: 1.20,
    heightOffset: 0.1,
  },
  bouquetCenterScale: 0.85,
  calculateCrownRadius: calculatePeonyCrownRadius,
  createMap: (seed: number) => createPeonyMap(seed, PEONY_PRESET),
  render: renderPeony,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderPeony(map, size, layer),
};
