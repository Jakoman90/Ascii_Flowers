import { SeededRandom } from "./random.ts";
import type { FlowerGenerator, FlowerMap, FlowerRenderLayer, Point } from "./types.ts";

interface BouquetLayout {
  x: number;
  y: number;
  stemX: number;
  z: number;
  height: number;
  stemBaseX: number;
  stemBaseZ: number;
}

function renderBouquet(
  map: FlowerMap,
  flowerGenerator: FlowerGenerator,
  size = 1000,
): ImageData {
  if (!flowerGenerator.renderLayer) {
    throw new Error(
      `Flower generator "${flowerGenerator.type}" must support render layers for bouquets.`,
    );
  }

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the bouquet canvas context.");
  }
  context.fillStyle = "#000";
  context.fillRect(0, 0, size, size);

  const flowers = [...(map.bouquet ?? [map])].sort(
    (first, second) => first.center.y - second.center.y,
  );
  for (const flower of flowers) {
    for (const layer of ["stem", "petals", "center"] as const) {
      const layerCanvas = document.createElement("canvas");
      layerCanvas.width = size;
      layerCanvas.height = size;
      const layerContext = layerCanvas.getContext("2d");
      if (!layerContext) {
        throw new Error("Unable to create the bouquet layer context.");
      }
      const layerImage = flowerGenerator.renderLayer(flower, layer, size);
      if (layer === "center" && flowerGenerator.bouquetCenterScale) {
        const sourceCanvas = document.createElement("canvas");
        sourceCanvas.width = size;
        sourceCanvas.height = size;
        sourceCanvas.getContext("2d")?.putImageData(layerImage, 0, 0);
        const centerScale = flowerGenerator.bouquetCenterScale;
        layerContext.save();
        layerContext.translate(
          flower.center.x * (size / 1000),
          flower.center.y * (size / 1000),
        );
        layerContext.scale(centerScale, centerScale);
        layerContext.translate(
          -flower.center.x * (size / 1000),
          -flower.center.y * (size / 1000),
        );
        layerContext.drawImage(sourceCanvas, 0, 0);
        layerContext.restore();
      } else {
        layerContext.putImageData(layerImage, 0, 0);
      }
      context.drawImage(layerCanvas, 0, 0);
    }
  }

  return context.getImageData(0, 0, size, size);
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

function createLayouts(seed: number, flowerCount: number): BouquetLayout[] {
  const random = new SeededRandom(seed ^ 0x6d2b79f5);
  const ringCounts = [1, 6, 8, 9];
  const ringRadii = [0, 118, 208, 286];
  const layouts: BouquetLayout[] = [];
  let created = 0;

  for (let ring = 0; ring < ringCounts.length && created < flowerCount; ring += 1) {
    const count = Math.min(ringCounts[ring], flowerCount - created);
    const ringRotation = random.range(0, Math.PI * 2);
    const radius = ringRadii[ring];
    for (let index = 0; index < count; index += 1) {
      const angle =
        ringRotation +
        (index * Math.PI * 2) / count +
        random.range(-0.08, 0.08);
      const radialJitter = ring === 0 ? 0 : random.range(-10, 10);
      const positionRadius = radius + radialJitter;
      const x = Math.cos(angle) * positionRadius;
      const y = Math.sin(angle) * positionRadius;
      const baseAngle = random.range(0, Math.PI * 2);
      const baseRadius = random.range(0, 42);
      layouts.push({
        x,
        y,
        stemX: x * 0.1 + random.range(-8, 8),
        z: random.range(-0.85, 0.85),
        height:
          1.2 * (1 - positionRadius / ringRadii[ringRadii.length - 1]) +
          random.range(-0.08, 0.08),
        stemBaseX: 500 + Math.cos(baseAngle) * baseRadius,
        stemBaseZ: 500 + Math.sin(baseAngle) * baseRadius,
      });
    }
    created += count;
  }

  return layouts;
}

export function createBouquetMap(
  seed: number,
  flowerGenerator: FlowerGenerator,
  flowerCount = 24,
): FlowerMap {
  const layouts = createLayouts(seed, flowerCount);
  const flowers = layouts.map((layout, index) =>
    translateMap(
      flowerGenerator.createMap(seed + (index + 1) * 7919),
      layout,
      index,
      0.64,
    ),
  );
  const stemBaseX = 500;

  for (const [index, flower] of flowers.entries()) {
    const layout = layouts[index];
    const startX = flower.stem.start.x;
    const targetX = stemBaseX + layout.stemX;
    flower.stem.control1.x = targetX + (startX - targetX) * 0.42;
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
      y: layout.height,
      z: layout.z,
      stemBaseX: layout.stemBaseX,
      stemBaseZ: layout.stemBaseZ,
    };
  }

  const representative = flowers[flowers.length - 1];
  if (!representative) {
    throw new Error("A bouquet must contain at least one flower.");
  }

  return {
    ...representative,
    bouquet: flowers,
    depth: 0,
  };
}

export function createBouquetGenerator(
  flowerGenerator: FlowerGenerator,
  flowerCount = 24,
): FlowerGenerator {
  return {
    type: flowerGenerator.type,
    createMap: (seed) =>
      createBouquetMap(seed, flowerGenerator, flowerCount),
    render: (map, size) => renderBouquet(map, flowerGenerator, size),
    renderLayer: flowerGenerator.renderLayer
      ? (map: FlowerMap, layer: FlowerRenderLayer, size?: number) =>
          flowerGenerator.renderLayer?.(map, layer, size) ??
          flowerGenerator.render(map, size)
      : undefined,
  };
}
