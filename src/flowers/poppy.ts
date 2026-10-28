import { SeededRandom } from "./random.ts";
import type {
  FlowerMap,
  FlowerRenderLayer,
  PetalParameters,
  Point,
} from "./types.ts";
import flowerPresets from "./flower-presets.json";
import type { FlowerPreset } from "./types.ts";

const SIZE = 1000;
const POPPY_PRESET = flowerPresets.poppy as FlowerPreset;

function rotate(point: Point, angle: number): Point {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return {
    x: point.x * cosine - point.y * sine,
    y: point.x * sine + point.y * cosine,
  };
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value));
}

function hsvToRgb(hue: number, saturation: number, value: number): string {
  const [red, green, blue] = hsvToRgbValues(hue, saturation, value);
  return `rgb(${Math.round(red * 255)} ${Math.round(green * 255)} ${Math.round(blue * 255)})`;
}

function hsvToRgbValues(
  hue: number,
  saturation: number,
  value: number,
): [number, number, number] {
  const sector = (hue * 6) % 6;
  const index = Math.floor(sector);
  const fraction = sector - index;
  const p = value * (1 - saturation);
  const q = value * (1 - saturation * fraction);
  const t = value * (1 - saturation * (1 - fraction));
  const colors: [number, number, number][] = [
    [value, t, p],
    [q, value, p],
    [p, value, t],
    [p, q, value],
    [t, p, value],
    [value, p, q],
  ];
  return colors[(index + 6) % 6];
}

type Vector3 = [number, number, number];

const FLOWER_LIGHT: Vector3 = [-0.42, -0.58, 0.7];
const VIEW_DIRECTION: Vector3 = [0, 0, 1];

function dot(first: Vector3, second: Vector3): number {
  return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}

function normalize(vector: Vector3): Vector3 {
  const length = Math.hypot(...vector) || 1;
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function surfaceHeight(
  petal: PetalParameters,
  localX: number,
  localY: number,
): number {
  const axial = clamp(localX / Math.max(petal.length, 1));
  const across = clamp(1 - Math.abs(localY) / Math.max(petal.width, 1));
  const cup =
    petal.cup *
    Math.sin(axial * Math.PI) *
    (0.55 + 0.45 * across);
  const fold =
    petal.curl *
    (0.035 * Math.sin(axial * Math.PI * 2 * 3 + petal.noiseOffset) +
      0.022 *
        Math.sin((localY / Math.max(petal.width, 1)) * Math.PI * 2 * 4));
  const edgeLift = (1 - across) ** 1.7 * 0.18;
  return (cup + fold + edgeLift) * 24;
}

function petalNormal(
  petal: PetalParameters,
  localX: number,
  localY: number,
): Vector3 {
  const step = 2;
  const slopeX =
    (surfaceHeight(petal, localX + step, localY) -
      surfaceHeight(petal, localX - step, localY)) /
    (step * 2);
  const slopeY =
    (surfaceHeight(petal, localX, localY + step) -
      surfaceHeight(petal, localX, localY - step)) /
    (step * 2);
  return normalize([-slopeX, -slopeY, 1]);
}

function reflectedLight(normal: Vector3): Vector3 {
  const amount = 2 * dot(normal, FLOWER_LIGHT);
  return normalize([
    amount * normal[0] - FLOWER_LIGHT[0],
    amount * normal[1] - FLOWER_LIGHT[1],
    amount * normal[2] - FLOWER_LIGHT[2],
  ]);
}

function surfaceLighting(normal: Vector3, translucency: number): number {
  const diffuse = Math.max(0, dot(normal, FLOWER_LIGHT));
  const backlight = Math.max(0, dot(normal, [-FLOWER_LIGHT[0], -FLOWER_LIGHT[1], FLOWER_LIGHT[2]]));
  const specular = Math.pow(
    Math.max(0, dot(reflectedLight(normal), VIEW_DIRECTION)),
    24,
  );
  const rim = (1 - Math.max(0, dot(normal, VIEW_DIRECTION))) ** 2;
  return clamp(0.08 + diffuse * 0.82 + backlight * translucency * 0.24 + specular * 0.08 + rim * 0.16);
}

function drawPetalShadow(
  context: CanvasRenderingContext2D,
  polygon: Point[],
  depth: number,
): void {
  context.save();
  context.translate(8 + depth * 2, 14 + depth * 2);
  context.beginPath();
  context.moveTo(polygon[0].x, polygon[0].y);
  for (const point of polygon.slice(1)) {
    context.lineTo(point.x, point.y);
  }
  context.closePath();
  context.fillStyle = `rgba(8, 0, 5, ${0.22 + depth * 0.08})`;
  context.filter = "blur(7px)";
  context.fill();
  context.restore();
}

function createPetalPolygon(petal: PetalParameters): Point[] {
  const points: Point[] = [];
  for (let index = 0; index < petal.samples; index += 1) {
    const theta = (Math.PI * 2 * index) / petal.samples;
    const radial = 0.5 + 0.5 * Math.cos(theta);
    const edgeNoise =
      1 +
      petal.edgeNoise[0] * Math.sin(theta * 7 + petal.noiseOffset) +
      petal.edgeNoise[1] * Math.sin(theta * 13 - petal.noiseOffset * 0.7);
    let localX = petal.length * radial * edgeNoise;
    let localY =
      petal.width * Math.sin(theta) * (0.72 + 0.12 * radial);
    localY +=
      petal.curl *
      petal.width *
      Math.sin(theta * 3 + petal.noiseOffset) *
      radial *
      0.12;
    localX += petal.cup * petal.length * (1 - radial) * 0.035;
    const rotated = rotate({ x: localX, y: localY }, petal.angle);
    points.push({
      x: petal.center.x + rotated.x,
      y: petal.center.y + rotated.y,
    });
  }
  return points;
}

function drawPetal(
  context: CanvasRenderingContext2D,
  petal: PetalParameters,
  hue: number,
  saturationMultiplier: number,
): void {
  const polygon = createPetalPolygon(petal);
  drawPetalShadow(context, polygon, petal.depth);
  context.save();
  context.beginPath();
  context.moveTo(polygon[0].x, polygon[0].y);
  for (const point of polygon.slice(1)) {
    context.lineTo(point.x, point.y);
  }
  context.closePath();
  context.shadowColor = "rgba(22, 2, 8, 0.34)";
  context.shadowBlur = 12;
  context.shadowOffsetX = 6;
  context.shadowOffsetY = 10;
  context.clip();

  const extent = Math.ceil(Math.hypot(petal.length, petal.width)) + 2;
  const left = Math.max(0, Math.floor(petal.center.x - extent));
  const top = Math.max(0, Math.floor(petal.center.y - extent));
  const right = Math.min(1000, Math.ceil(petal.center.x + extent));
  const bottom = Math.min(1000, Math.ceil(petal.center.y + extent));
  const width = right - left;
  const height = bottom - top;
  const pixels = new ImageData(width, height);
  const cosine = Math.cos(petal.angle);
  const sine = Math.sin(petal.angle);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const worldX = left + x;
      const worldY = top + y;
      const localX =
        (worldX - petal.center.x) * cosine +
        (worldY - petal.center.y) * sine;
      const localY =
        -(worldX - petal.center.x) * sine +
        (worldY - petal.center.y) * cosine;
      const axial = clamp(localX / Math.max(petal.length, 1));
      const across = clamp(1 - Math.abs(localY) / Math.max(petal.width, 1));
      const cupHeight = surfaceHeight(petal, localX, localY);
      const fold =
        petal.curl *
        (0.035 * Math.sin(axial * Math.PI * 2 * 3 + petal.noiseOffset) +
          0.022 *
            Math.sin(
              (localY / Math.max(petal.width, 1)) * Math.PI * 2 * 4,
            ));
      const surfaceLight = clamp(
        0.5 +
          0.9 *
            (0.55 -
              (petal.cup * Math.PI * Math.cos(axial * Math.PI) / Math.max(petal.length, 1)) * 0.4 -
              (-petal.cup * Math.sin(axial * Math.PI) * 0.45 / Math.max(petal.width, 1)) * 0.3),
      );
      const foldWave =
        (Math.sin(axial * Math.PI * 2 * 3 + petal.noiseOffset) +
          0.55 *
            Math.sin(
              (localY / Math.max(petal.width, 1)) * Math.PI * 2 * 2.5 -
                petal.noiseOffset,
            )) /
        1.55;
      const light = clamp(0.12 + 0.72 * axial + 0.12 * across + 0.08 * foldWave);
      const baseStain =
        Math.exp(
          -((axial / 0.22) ** 2 + (localY / Math.max(petal.width * 0.34, 1)) ** 2),
        ) *
        (0.82 + 0.18 * Math.sin(petal.noiseOffset + localY * 0.025));
      const direction = 0.5 + 0.5 * Math.cos(petal.angle - 0.7);
      const bodyHue =
        (hue + 0.018 * axial + 0.008 * foldWave + 0.008 * direction) % 1;
      const normal = petalNormal(petal, localX, localY);
      const volumeLight = surfaceLighting(normal, 0.65);
      const value = clamp(
        (0.3 +
          0.42 * volumeLight +
          0.12 * light +
          0.08 * surfaceLight +
          0.035 * (cupHeight + fold) +
          0.06 * direction -
          0.22 * baseStain) *
          petal.depth,
        0.16,
        1,
      );
      const saturation = clamp(
        (0.98 - 0.14 * axial + 0.05 * baseStain) * saturationMultiplier,
      );
      let [red, green, blue] = hsvToRgbValues(bodyHue, saturation, value);
      let edge = clamp((1 - across - 0.68) / 0.32) ** 0.7;
      edge = Math.max(edge, clamp((axial - 0.86) / 0.14));
      const edgeColor = hsvToRgbValues(
        (hue + 0.025) % 1,
        0.72 * saturationMultiplier,
        Math.min(1, petal.depth + 0.18),
      );
      red = red * (1 - edge) + edgeColor[0] * edge;
      green = green * (1 - edge) + edgeColor[1] * edge;
      blue = blue * (1 - edge) + edgeColor[2] * edge;
      const highlight = clamp((light - 0.62) / 0.38) ** 1.7 * (0.35 + 0.65 * (1 - baseStain));
      const offset = (y * width + x) * 4;
      pixels.data[offset] = Math.round(Math.min(1, red * (1 + 0.2 * highlight)) * 255);
      pixels.data[offset + 1] = Math.round(Math.min(1, green * (1 + 0.2 * highlight)) * 255);
      pixels.data[offset + 2] = Math.round(Math.min(1, blue * (1 + 0.2 * highlight)) * 255);
      pixels.data[offset + 3] = 255;
    }
  }
  context.shadowColor = "transparent";
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  layer.getContext("2d")?.putImageData(pixels, 0, 0);
  context.drawImage(layer, left, top);
  context.restore();

  context.save();
  context.beginPath();
  context.moveTo(polygon[0].x, polygon[0].y);
  for (const point of polygon.slice(1)) {
    context.lineTo(point.x, point.y);
  }
  context.closePath();
  context.strokeStyle = hsvToRgb(
    hue,
    0.92 * saturationMultiplier,
    0.34 * petal.depth,
  );
  context.lineWidth = 3;
  context.stroke();
  context.strokeStyle = hsvToRgb(
    (hue + 0.025) % 1,
    0.72 * saturationMultiplier,
    0.9,
  );
  context.globalAlpha = 0.35;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(petal.center.x, petal.center.y);
  context.lineTo(
    petal.center.x + Math.cos(petal.angle) * petal.length * 0.94,
    petal.center.y + Math.sin(petal.angle) * petal.length * 0.94,
  );
  context.stroke();
  context.globalAlpha = 1;
  context.restore();
}

function bezierPoint(
  t: number,
  start: Point,
  control1: Point,
  control2: Point,
  end: Point,
): Point {
  const inverse = 1 - t;
  return {
    x:
      inverse ** 3 * start.x +
      3 * inverse ** 2 * t * control1.x +
      3 * inverse * t ** 2 * control2.x +
      t ** 3 * end.x,
    y:
      inverse ** 3 * start.y +
      3 * inverse ** 2 * t * control1.y +
      3 * inverse * t ** 2 * control2.y +
      t ** 3 * end.y,
  };
}

export function createPoppyMap(
  seed: number,
  preset: FlowerPreset = POPPY_PRESET,
): FlowerMap {
  const random = new SeededRandom(seed);
  const center = {
    x: random.range(480, 520),
    y: random.range(400, 450),
  };
  const hueRange = random.choice(preset.palette.hueRange);
  const hue = random.range(hueRange[0], hueRange[1]);
  const color = random.choice([
    { hue: 0.055, saturation: 1 },
    { hue: 0.14, saturation: 0.92 },
    { hue: 0, saturation: 1 },
    { hue: 0.92, saturation: 0.78 },
    { hue: 0.12, saturation: 0.08 },
    { hue: 0.78, saturation: 0.78 },
  ]);
  const baseLength = random.range(220, 238);
  const baseWidth = random.range(150, 166);
  const baseCup = random.range(preset.petalStyle.cup[0], preset.petalStyle.cup[1]);
  const baseCurl = random.range(preset.petalStyle.curl[0], preset.petalStyle.curl[1]);
  const petals: PetalParameters[] = [];

  for (let index = 0; index < preset.petalStyle.count; index += 1) {
    const angle =
      (index * Math.PI * 2) / preset.petalStyle.count + random.range(-0.07, 0.07);
    petals.push({
      center: {
        x: center.x + Math.cos(angle) * random.range(38, 56) + random.range(-6, 6),
        y: center.y + Math.sin(angle) * random.range(28, 44) + random.range(-5, 5),
      },
      angle,
      length: baseLength * random.range(0.95, 1.05),
      width: baseWidth * random.range(0.95, 1.05),
      noiseOffset: random.range(0, Math.PI * 2),
      depth: 0.82 + index * 0.06,
      cup: baseCup * random.range(0.95, 1.05),
      curl: baseCurl * random.range(0.94, 1.06),
      samples: preset.petalStyle.samples,
      edgeNoise: preset.petalStyle.edgeNoise,
    });
  }

  petals.sort((first, second) => first.center.y - second.center.y);
  const end = { x: random.range(330, 470), y: random.range(900, 960) };
  return {
    type: "poppy",
    seed,
    center,
    hue: color.hue + hue * 0.03,
    saturation: color.saturation,
    depth: 0,
    petals,
    animation: preset.animation,
    stem: {
      start: { x: center.x, y: center.y + 32 },
      control1: { x: center.x + random.range(-115, 115), y: center.y + random.range(145, 235) },
      control2: { x: end.x + random.range(-125, 125), y: end.y - random.range(160, 280) },
      end,
      width: 34,
      color: random.choice(["#26be3e", "#48a530", "#30dc52", "#69b937"]),
    },
  };
}

function translateMap(
  map: FlowerMap,
  offset: Point,
  depth: number,
  scale: number,
): FlowerMap {
  const translatePoint = (point: Point): Point => ({
    x: map.center.x + (point.x - map.center.x) * scale + offset.x,
    y: map.center.y + (point.y - map.center.y) * scale + offset.y,
  });
  return {
    ...map,
    center: translatePoint(map.center),
    depth,
    petals: map.petals.map((petal) => ({
      ...petal,
      center: translatePoint(petal.center),
      length: petal.length * scale,
      width: petal.width * scale,
    })),
    stem: {
      ...map.stem,
      start: translatePoint(map.stem.start),
      control1: translatePoint(map.stem.control1),
      control2: translatePoint(map.stem.control2),
      end: translatePoint(map.stem.end),
    },
  };
}

function createBouquetMap(seed: number, preset: FlowerPreset): FlowerMap {
  const layouts = [
    { x: -292, y: -22, stemX: -30, z: -0.7 },
    { x: -252, y: -116, stemX: -26, z: 0.4 },
    { x: -150, y: -178, stemX: -20, z: -0.4 },
    { x: -18, y: -194, stemX: -10, z: 0.6 },
    { x: 118, y: -176, stemX: 2, z: -0.2 },
    { x: 230, y: -112, stemX: 18, z: 0.5 },
    { x: 286, y: -18, stemX: 30, z: -0.6 },
    { x: 236, y: 66, stemX: 24, z: 0.3 },
    { x: 126, y: 112, stemX: 12, z: -0.3 },
    { x: 0, y: 124, stemX: 0, z: 0.7 },
    { x: -126, y: 112, stemX: -12, z: -0.2 },
    { x: -236, y: 66, stemX: -24, z: 0.5 },
    { x: -136, y: -54, stemX: -14, z: 0.8 },
    { x: -18, y: -72, stemX: -3, z: -0.5 },
    { x: 104, y: -48, stemX: 10, z: 0.4 },
    { x: 132, y: 42, stemX: 14, z: -0.7 },
    { x: 0, y: 56, stemX: 0, z: 0.2 },
    { x: -112, y: 42, stemX: -10, z: -0.4 },
  ];
  const flowers = layouts.map((layout, index) =>
    translateMap(
      createPoppyMap(seed + (index + 1) * 7919, preset),
      layout,
      index,
      0.64,
    ),
  );
  const stemBaseX = 500;
  for (const [index, flower] of flowers.entries()) {
    const startX = flower.stem.start.x;
    const targetX = stemBaseX + layouts[index].stemX;
    flower.stem.control1.x =
      targetX + (startX - targetX) * 0.42;
    flower.stem.control2.x =
      targetX + (flower.stem.end.x - targetX) * 0.18;
    flower.stem.start.x = flower.center.x;
    flower.stem.start.y = flower.center.y + 32;
    flower.stem.end.x = targetX;
    flower.stem.control1.y = Math.max(flower.stem.control1.y, 620);
    flower.stem.control2.y = Math.max(flower.stem.control2.y, 830);
    flower.stem.end.y = 982;
    flower.sceneOffset = {
      x: 0,
      y: 0,
      z: layouts[index].z,
    };
  }
  return {
    ...flowers[flowers.length - 1],
    bouquet: flowers,
    depth: 0,
  };
}

function drawStem(context: CanvasRenderingContext2D, map: FlowerMap): void {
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
  context.strokeStyle = "rgba(190, 255, 150, 0.7)";
  context.lineWidth = stem.width / 5;
  context.beginPath();
  context.moveTo(stem.start.x - 6, stem.start.y);
  context.bezierCurveTo(
    stem.control1.x - 6,
    stem.control1.y,
    stem.control2.x - 6,
    stem.control2.y,
    stem.end.x - 6,
    stem.end.y,
  );
  context.stroke();
}

function drawCenter(
  context: CanvasRenderingContext2D,
  center: Point,
): void {
  const left = Math.max(0, Math.floor(center.x - 112));
  const top = Math.max(0, Math.floor(center.y - 78));
  const width = Math.min(224, 1000 - left);
  const height = Math.min(156, 1000 - top);
  const pixels = new ImageData(width, height);
  const stamens = Array.from({ length: 48 }, (_, index) => {
    const angle = index * (137.5 * Math.PI / 180);
    const radius = 24 + (index % 8) * 8.5;
    return {
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius * 0.62,
      radius: index % 3 === 0 ? 7 : 5,
    };
  });

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const worldX = left + x;
      const worldY = top + y;
      const normalizedX = (worldX - center.x) / 105;
      const normalizedY = (worldY - center.y) / (105 * 0.62);
      const radial = Math.hypot(normalizedX, normalizedY);
      if (radial > 1.03) {
        continue;
      }
      const dome = Math.max(0, 1 - radial ** 2);
      let stamenHeight = 0;
      let nearestStamen = Number.POSITIVE_INFINITY;
      for (const stamen of stamens) {
        const distance = Math.hypot(worldX - stamen.x, worldY - stamen.y);
        nearestStamen = Math.min(nearestStamen, distance);
        stamenHeight = Math.max(
          stamenHeight,
          Math.exp(-((distance / stamen.radius) ** 2)) * 0.38,
        );
      }
      const heightField = dome * 0.75 + stamenHeight;
      const normal = normalize([
        -normalizedX * 0.7,
        -normalizedY * 0.7,
        1 + heightField,
      ]);
      const lighting = surfaceLighting(normal, 0.35);
      const occlusion = clamp(nearestStamen / 16);
      const amount = clamp(0.18 + lighting * 0.82 - (1 - occlusion) * 0.12);
      const red = Math.round((105 + 150 * amount) * (0.72 + heightField * 0.28));
      const green = Math.round((20 + 110 * amount) * (0.72 + heightField * 0.28));
      const blue = Math.round((8 + 30 * amount) * (0.72 + heightField * 0.28));
      const offset = (y * width + x) * 4;
      pixels.data[offset] = Math.min(255, red);
      pixels.data[offset + 1] = Math.min(255, green);
      pixels.data[offset + 2] = Math.min(255, blue);
      pixels.data[offset + 3] = 255;
    }
  }
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  layer.getContext("2d")?.putImageData(pixels, 0, 0);
  context.drawImage(layer, left, top);

  for (let index = 0; index < 48; index += 1) {
    const stamen = stamens[index];
    context.fillStyle = ["#fff22d", "#ff9619", "#ffffb4"][index % 3];
    context.shadowColor = "rgba(60, 10, 0, 0.7)";
    context.shadowBlur = 5;
    context.shadowOffsetX = 2;
    context.shadowOffsetY = 3;
    context.beginPath();
    context.arc(stamen.x, stamen.y, stamen.radius, 0, Math.PI * 2);
    context.fill();
  }
  context.shadowColor = "transparent";
}

function drawScaledCenter(
  context: CanvasRenderingContext2D,
  center: Point,
  scale: number,
): void {
  context.save();
  context.translate(center.x, center.y);
  context.scale(scale, scale);
  context.translate(-center.x, -center.y);
  drawCenter(context, center);
  context.restore();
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
  const scale = size / SIZE;
  context.scale(scale, scale);
  const flowers = [...(map.bouquet ?? [map])].sort(
    (first, second) => first.depth - second.depth,
  );
  if (map.bouquet && layer !== "all") {
    return context.getImageData(0, 0, size, size);
  }
  if (map.bouquet) {
    for (const flower of flowers) {
      drawStem(context, flower);
      for (const petal of flower.petals) {
        drawPetal(context, petal, flower.hue, flower.saturation);
      }
      drawScaledCenter(context, flower.center, 0.64);
    }
    return context.getImageData(0, 0, size, size);
  }
  if (layer === "stem" || layer === "all") {
    drawStem(context, map);
  }
  if (layer === "petals" || layer === "all") {
    for (const petal of map.petals) {
      drawPetal(context, petal, map.hue, map.saturation);
    }
  }
  if (layer === "center" || layer === "all") {
    drawCenter(context, map.center);
  }
  return context.getImageData(0, 0, size, size);
}

export const poppyGenerator = {
  type: "poppy",
  createMap: (seed: number) => createBouquetMap(seed, POPPY_PRESET),
  render: renderPoppy,
  renderLayer: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => renderPoppy(map, size, layer),
};
