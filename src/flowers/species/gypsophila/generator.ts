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
  calculateGypsophilaCrownRadius,
  computeGypsophilaBranchletTip,
} from "./geometry.ts";

const SIZE = 1000;

const GYPSOPHILA_PRESET: FlowerPreset = normalizeFlowerPreset(
  rawPreset,
  "gypsophila",
);

/** 7 dichasial pairs (2 apical + 4 upper-mid + 4 mid + 4 outer skirt = 14 branchlet florets). */
const DICHASIAL_PAIR_TIERS = [0, 1, 1, 2, 2, 3, 3] as const;

export function createGypsophilaMap(
  seed: number,
  preset: FlowerPreset = GYPSOPHILA_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center: Point = {
    x: 500 + random.range(-10, 10),
    y: 440 + random.range(-10, 10),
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
  } = resolveBotanicalPalette(random, preset, "Gypsophila");

  const [hue, saturation] = rgbToHsl(hexToRgb(petalColor));
  const baseRotation = random.range(0, Math.PI * 2);

  // Opposite-decussate primary branch angles for the 7 dichasial pairs
  const pairBaseAngles = [
    baseRotation,
    baseRotation + Math.PI * 0.25,
    baseRotation + Math.PI * 1.25,
    baseRotation + Math.PI * 0.72,
    baseRotation + Math.PI * 1.72,
    baseRotation + Math.PI * 0.48,
    baseRotation + Math.PI * 1.48,
  ];

  const petals: PetalParameters[] = [];
  for (let pairIndex = 0; pairIndex < DICHASIAL_PAIR_TIERS.length; pairIndex += 1) {
    const tier = DICHASIAL_PAIR_TIERS[pairIndex];
    const forkHalfAngle = tier === 0 ? 1.45 : tier === 1 ? 0.44 : tier === 2 ? 0.36 : 0.32;
    const tierScale = tier === 0 ? 0.94 : tier === 1 ? 0.99 : tier === 2 ? 1.02 : 1.04;

    for (const side of [-1, 1] as const) {
      const angle =
        pairBaseAngles[pairIndex] +
        side * forkHalfAngle +
        random.range(-0.1, 0.1);
      const length = random.range(103, 115) * tierScale;
      const width = random.range(34, 41) * (tier === 0 ? 0.94 : 1.02);
      const noiseOffset = random.range(0, Math.PI * 2);
      const tip = computeGypsophilaBranchletTip(
        { whorl: tier, angle, length, noiseOffset },
        0.55,
      );

      petals.push({
        center: {
          x: center.x + tip.x * 100,
          y: center.y - tip.y * 52 + tip.z * 75,
        },
        angle,
        length,
        width,
        visible: true,
        whorl: tier,
        noiseOffset,
        depth: 1 - tier * 0.22,
        cup: random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]),
        curl: random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]),
        samples: preset.petalStyle.samples,
        edgeNoise: preset.petalStyle.edgeNoise,
      });
    }
  }

  return {
    type: "gypsophila",
    seed,
    center,
    boundingRadius: calculateGypsophilaCrownRadius(petals, 0.55),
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
      radius: 16,
      positionYFactor: 0.1,
      scale: [0.85, 1.15, 0.85],
      color: centerCore,
      emissive: centerCore,
      emissiveIntensity: 0.1,
      stamenColors: [centerStamen],
      stamenCount: 5,
    },
    stem: {
      start: { x: center.x, y: center.y + 18 },
      control1: { x: center.x + random.range(-18, 18), y: center.y + 190 },
      control2: { x: center.x + random.range(-24, 24), y: 760 },
      end: { x: center.x + random.range(-14, 14), y: 952 },
      width: 14,
      color: centerCore,
    },
  };
}

function drawGypsophilaFloret2D(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  map: FlowerMap,
): void {
  context.save();
  context.translate(x, y);
  context.rotate(rotation);

  // Outer 5-lobed starry white/blush rosette
  const gradient = context.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius);
  gradient.addColorStop(0, map.petalThroatColor ?? "#e5ecc6");
  gradient.addColorStop(0.32, map.petalBaseColor ?? "#edefe8");
  gradient.addColorStop(0.75, map.petalColor ?? "#fcfcfa");
  gradient.addColorStop(1, map.petalTipColor ?? "#ffffff");
  context.fillStyle = gradient;

  for (let lobe = 0; lobe < 5; lobe += 1) {
    const angle = (lobe * Math.PI * 2) / 5;
    context.save();
    context.rotate(angle);
    context.beginPath();
    context.ellipse(radius * 0.52, 0, radius * 0.5, radius * 0.34, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  // Inner double-whorl floret puff
  context.fillStyle = map.petalTipColor ?? "#ffffff";
  context.beginPath();
  context.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
  context.fill();

  context.restore();
}

function drawGypsophilaLayer(
  context: CanvasRenderingContext2D,
  map: FlowerMap,
  layer: FlowerRenderLayer,
  scale: number,
): void {
  if (layer === "stem" || layer === "all") {
    context.save();
    context.strokeStyle = map.stem.color;
    context.lineCap = "round";

    // Main stem
    context.lineWidth = map.stem.width * scale;
    context.beginPath();
    context.moveTo(map.stem.start.x * scale, map.stem.start.y * scale);
    context.bezierCurveTo(
      map.stem.control1.x * scale,
      map.stem.control1.y * scale,
      map.stem.control2.x * scale,
      map.stem.control2.y * scale,
      map.stem.end.x * scale,
      map.stem.end.y * scale,
    );
    context.stroke();

    // Branching filiform pedicels fanning from stem neck to each floret tip
    context.lineWidth = Math.max(2, map.stem.width * 0.34) * scale;
    for (const petal of map.petals) {
      if (petal.visible === false) continue;
      const midX = (map.center.x + petal.center.x) * 0.5;
      const midY = (map.center.y + petal.center.y) * 0.5 + 14;
      context.beginPath();
      context.moveTo(map.center.x * scale, (map.center.y + 12) * scale);
      context.quadraticCurveTo(
        midX * scale,
        midY * scale,
        petal.center.x * scale,
        petal.center.y * scale,
      );
      context.stroke();
    }
    context.restore();
  }

  if (layer === "petals" || layer === "all") {
    const sorted = [...map.petals].sort((a, b) => a.depth - b.depth);
    for (const petal of sorted) {
      if (petal.visible === false) continue;
      drawGypsophilaFloret2D(
        context,
        petal.center.x * scale,
        petal.center.y * scale,
        petal.width * 0.54 * scale,
        petal.angle + petal.noiseOffset,
        map,
      );
    }
  }

  if (layer === "center" || layer === "all") {
    const stamenColor = map.centerProfile?.stamenColors[0] ?? "#e8ce6b";
    const calyxStripeColor = map.petalSpotColor ?? "#354f38";
    for (const petal of map.petals) {
      if (petal.visible === false) continue;
      const cx = petal.center.x * scale;
      const cy = petal.center.y * scale;
      context.save();
      // Subtle calyx shadow base & bright micro-stamen center
      context.fillStyle = calyxStripeColor;
      context.beginPath();
      context.arc(cx, cy + 2 * scale, 4.2 * scale, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = stamenColor;
      context.beginPath();
      context.arc(cx, cy, 3.2 * scale, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }
}

export function renderGypsophila(
  map: FlowerMap,
  size = SIZE,
  layer: FlowerRenderLayer = "all",
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the gypsophila canvas context.");
  }
  if (layer === "all") {
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
  } else {
    context.clearRect(0, 0, size, size);
  }
  drawGypsophilaLayer(context, map, layer, size / SIZE);
  return context.getImageData(0, 0, size, size);
}

export const gypsophilaGenerator: FlowerGenerator = {
  type: "gypsophila",
  bouquetProfile: {
    scale: 0.68,
    role: "filler",
    visualWeight: 0.5,
    spacingMultiplier: 1.12,
    heightOffset: 0.06,
  },
  bouquetCenterScale: 0.9,
  calculateCrownRadius: calculateGypsophilaCrownRadius,
  createMap: createGypsophilaMap,
  render: (map, size) => renderGypsophila(map, size, "all"),
  renderLayer: (map, layer, size) => renderGypsophila(map, size, layer),
};
