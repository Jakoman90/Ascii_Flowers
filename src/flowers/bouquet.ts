import { SeededRandom } from "./random.ts";
import {
  calculateBoxOverlapRatio,
  calculatePetalBounds,
  updateFlowerBoundingRadius,
} from "./geometry.ts";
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
  layout: BouquetLayout,
  depth: number,
  scale: number,
): FlowerMap {
  const targetCenterX = 500 + layout.x;
  const targetCenterY = 500 + layout.y;
  const translatePoint = (point: Point): Point => ({
    x: targetCenterX + (point.x - map.center.x) * scale,
    y: targetCenterY + (point.y - map.center.y) * scale,
  });

  return {
    ...map,
    center: { x: targetCenterX, y: targetCenterY },
    boundingRadius: map.boundingRadius * scale,
    depth,
    petals: map.petals.map((petal) => ({
      ...petal,
      center: translatePoint(petal.center),
      length: petal.length * scale,
      width: petal.width * scale,
      visible: true,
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

/**
 * Creates optimal flower layouts for the bouquet using circle-packing and
 * a relaxation pass.
 *
 * Spacing rule:
 * - Center: 1 tall crown flower at the top (height ~2.6)
 * - Intermediate layer: 6 flowers at radius ~198 px with expanded spacing (height ~1.65)
 * - Perimeter skirt: 10 flowers at radius ~350 px (height ~0.50)
 *
 * The strong vertical tiering (delta Y ~ 0.95 - 1.15) ensures that petals on
 * different layers occupy distinct vertical planes, preventing visual and geometric collisions.
 */
function createLayouts(seed: number, flowerCount = 17): BouquetLayout[] {
  const random = new SeededRandom(seed ^ 0x6d2b79f5);
  const MAX_RADIUS = 360;

  const pts: { x: number; y: number; tier: number }[] = [{ x: 0, y: 0, tier: 0 }];
  const baseRot = random.range(0, Math.PI * 2);

  const remaining = flowerCount - 1;
  const countRing1 = Math.min(6, remaining);
  const countRing2 = Math.max(0, remaining - countRing1);

  // Intermediate layer: expanded radius ~198 px for extra breathing room between flowers
  const r1 = 198;
  for (let i = 0; i < countRing1; i += 1) {
    const angle = baseRot + (i * Math.PI * 2) / countRing1 + random.range(-0.02, 0.02);
    const rad = r1 + random.range(-3, 3);
    pts.push({ x: Math.cos(angle) * rad, y: Math.sin(angle) * rad, tier: 1 });
  }

  // Outer perimeter layer: 10 flowers at radius ~350 px
  const r2 = 350;
  const stagger = countRing2 > 0 ? Math.PI / countRing2 : 0;
  for (let i = 0; i < countRing2; i += 1) {
    const angle = baseRot + stagger + (i * Math.PI * 2) / countRing2 + random.range(-0.02, 0.02);
    const rad = r2 + random.range(-3, 3);
    pts.push({ x: Math.cos(angle) * rad, y: Math.sin(angle) * rad, tier: 2 });
  }

  // Relaxation pass: enforce generous clearance, especially within the intermediate tier
  for (let iter = 0; iter < 50; iter += 1) {
    for (let i = 1; i < pts.length; i += 1) {
      let fx = 0;
      let fy = 0;
      for (let j = 0; j < pts.length; j += 1) {
        if (i === j) continue;
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        const d = Math.hypot(dx, dy) || 0.1;
        // Intermediate tier requires 194 px spacing to eliminate petal overlap
        const reqDist = (pts[i].tier === 1 && pts[j].tier === 1) ? 194 : 176;
        if (d < reqDist) {
          const force = (reqDist - d) / d;
          fx += dx * force * 0.25;
          fy += dy * force * 0.25;
        }
      }
      pts[i].x += fx;
      pts[i].y += fy;
      const currR = Math.hypot(pts[i].x, pts[i].y);
      if (currR > MAX_RADIUS) {
        pts[i].x = (pts[i].x / currR) * MAX_RADIUS;
        pts[i].y = (pts[i].y / currR) * MAX_RADIUS;
      }
    }
  }

  return pts.map((pt) => {
    const posRadius = Math.hypot(pt.x, pt.y);
    const normR = Math.min(1, posRadius / 365);
    // Lowered, harmonious dome: center crowns gently at ~1.40, intermediate at ~1.08, edge at ~0.52
    const domeHeight = 0.88 * (1 - normR ** 1.6) + 0.52;
    const baseAngle = random.range(0, Math.PI * 2);
    const baseRingRadius = random.range(0, 36);

    return {
      x: pt.x,
      y: pt.y,
      stemX: pt.x * 0.08 + random.range(-6, 6),
      z: random.range(-0.35, 0.35),
      height: domeHeight + random.range(-0.03, 0.03),
      stemBaseX: 500 + Math.cos(baseAngle) * baseRingRadius,
      stemBaseZ: 500 + Math.sin(baseAngle) * baseRingRadius,
    };
  });
}

/**
 * Verifies 3D & 2D petal collisions between flowers in the bouquet.
 * When a strong intersection occurs between two petals, BOTH petals are slightly
 * and symmetrically reduced in size (length and width).
 *
 * This keeps both flowers balanced and natural (neither petal is hidden or stunted),
 * while cleanly alleviating the collision.
 */
function reduceMutualPetalCollisions(flowers: FlowerMap[]): void {
  for (let i = 0; i < flowers.length; i += 1) {
    const flowerA = flowers[i];
    const heightA = flowerA.sceneOffset?.y ?? 0;

    for (let j = i + 1; j < flowers.length; j += 1) {
      const flowerB = flowers[j];
      const heightB = flowerB.sceneOffset?.y ?? 0;

      // Vertical separation in bouquet pixel units (WORLD_SCALE = 0.01)
      const deltaHeightPx = Math.abs(heightA - heightB) * 100;
      // If the flowers are in substantially different vertical tiers, their petals
      // pass above/below each other in 3D without colliding.
      if (deltaHeightPx > 40) {
        continue;
      }

      // Broad-phase: check XZ distance against combined bounding radii
      const distXZ = Math.hypot(
        flowerA.center.x - flowerB.center.x,
        flowerA.center.y - flowerB.center.y,
      );
      if (distXZ >= flowerA.boundingRadius + flowerB.boundingRadius) {
        continue;
      }

      // Narrow-phase: check individual petal bounding boxes
      for (const petalA of flowerA.petals) {
        if (petalA.visible === false) continue;
        const boundsA = calculatePetalBounds(petalA);

        for (const petalB of flowerB.petals) {
          if (petalB.visible === false) continue;
          const boundsB = calculatePetalBounds(petalB);

          const overlap = calculateBoxOverlapRatio(boundsA, boundsB);
          // If there is a strong collision, slightly reduce BOTH petals
          if (overlap > 0.16) {
            const shrink = Math.max(0.88, 1 - overlap * 0.16);
            petalA.length *= shrink;
            petalA.width *= shrink;
            petalB.length *= shrink;
            petalB.width *= shrink;
          }
        }
      }

      updateFlowerBoundingRadius(flowerA);
      updateFlowerBoundingRadius(flowerB);
    }
  }
}

export function createBouquetMap(
  seed: number,
  flowerGenerator: FlowerGenerator,
  flowerCount = 17,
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

  // Mutually shrink any petals that still strongly collide after layout
  reduceMutualPetalCollisions(flowers);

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
  flowerCount = 17,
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
