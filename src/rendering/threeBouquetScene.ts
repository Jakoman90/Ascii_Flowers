import {
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  TubeGeometry,
  Vector3,
} from "three";
import {
  ENABLE_REPULSION_TILT,
  MAX_OUTWARD_TILT,
  REPULSION_TILT,
  STEM_WAIST_RATIO,
  TILT_SCALE,
} from "../flowers/bouquet/config.ts";
import { getFlowerModule } from "../flowers/catalog.ts";
import type {
  Flower3DBuilder,
  FlowerMap,
  PetalGeometryProfile,
  Point,
} from "../flowers/core/types.ts";
import { createBouquetRibbon } from "./bouquetRibbon.ts";
import {
  BOUQUET_BASE_HEIGHT,
  BOUQUET_CENTER_X,
  BOUQUET_CENTER_Y,
  computePetalVertices,
  computePetalVerticesForProfile,
  createGenericCenter,
  createGenericPetal,
  THREECurve,
  WORLD_SCALE,
  worldPoint,
} from "./threeHelpers.ts";

export { computePetalVertices, computePetalVerticesForProfile };
export type { PetalGeometryProfile };

function computeHeadOutwardTilt(
  map: FlowerMap,
  isBouquet: boolean,
): {
  radialX: number;
  radialZ: number;
  radialDistance: number;
  outwardTilt: number;
} {
  const radialX = map.center.x - BOUQUET_CENTER_X;
  const radialZ = map.center.y - BOUQUET_CENTER_Y;
  const radialDistance = Math.hypot(radialX, radialZ);
  const maxRadius = Math.max(240, map.sceneOffset?.bouquetRadius ?? 335);
  const normDist = Math.min(1, radialDistance / maxRadius);
  const tiltScale = TILT_SCALE * (map.sceneOffset?.tiltScale ?? 1);
  const outwardTilt = isBouquet
    ? normDist ** 1.15 * MAX_OUTWARD_TILT * tiltScale
    : 0;
  return { radialX, radialZ, radialDistance, outwardTilt };
}

function createBouquetStemCurve(
  map: FlowerMap,
  builder: Flower3DBuilder | undefined,
  speciesScale: number,
): THREECurve {
  const { radialX, radialZ, radialDistance, outwardTilt } =
    computeHeadOutwardTilt(map, true);
  const dirX = radialDistance > 1 ? radialX / radialDistance : 0;
  const dirZ = radialDistance > 1 ? radialZ / radialDistance : 0;
  const headX = radialX * WORLD_SCALE;
  const headY = 0.8 + (map.sceneOffset?.y ?? 0);
  const headZ = radialZ * WORLD_SCALE;

  // Attach along the tilted underside axis (-Y of the rotated head)
  const neckOffset = builder ? builder.getNeckOffset(speciesScale) : 0.28;
  const start = new Vector3(
    headX - dirX * Math.sin(outwardTilt) * neckOffset,
    headY - Math.cos(outwardTilt) * neckOffset,
    headZ - dirZ * Math.sin(outwardTilt) * neckOffset,
  );
  const baseX =
    ((map.sceneOffset?.stemBaseX ?? BOUQUET_CENTER_X) - BOUQUET_CENTER_X) *
    WORLD_SCALE;
  const baseZ =
    ((map.sceneOffset?.stemBaseZ ?? BOUQUET_CENTER_Y) - BOUQUET_CENTER_Y) *
    WORLD_SCALE;
  const ySpan = start.y - BOUQUET_BASE_HEIGHT;

  // Gather swiftly from the tilted corolla underside into a narrow hand-tied stem column
  const control1 = new Vector3(
    headX * 0.18 + baseX * 0.82,
    start.y - ySpan * 0.32,
    headZ * 0.18 + baseZ * 0.82,
  );
  const control2 = new Vector3(
    baseX * STEM_WAIST_RATIO,
    start.y - ySpan * 0.68,
    baseZ * STEM_WAIST_RATIO,
  );
  const end = new Vector3(baseX, BOUQUET_BASE_HEIGHT, baseZ);
  return new THREECurve(start, control1, control2, end);
}

function measureBundleRadiusAtY(flowers: readonly FlowerMap[], targetY: number): number {
  let maxRadius = 0.22;
  const samples = 24;
  for (const flower of flowers) {
    const builder = getFlowerModule(flower.type)?.scene3d;
    const avgPetal =
      flower.petals.reduce((sum, petal) => sum + petal.length, 0) /
      Math.max(1, flower.petals.length);
    const speciesScale = avgPetal / (builder?.referencePetalLength ?? 230);
    const curve = createBouquetStemCurve(flower, builder, speciesScale);
    const tubeRadius = flower.stem.width * WORLD_SCALE * 0.34;
    const zOffset = flower.sceneOffset?.z ?? 0;

    let closestDistY = Number.POSITIVE_INFINITY;
    let radialAtClosest = 0;
    for (let i = 0; i <= samples; i += 1) {
      const pt = curve.getPoint(i / samples);
      const distY = Math.abs(pt.y - targetY);
      if (distY < closestDistY) {
        closestDistY = distY;
        radialAtClosest = Math.hypot(pt.x, pt.z + zOffset) + tubeRadius;
      }
    }
    if (radialAtClosest > maxRadius) {
      maxRadius = radialAtClosest;
    }
  }
  return maxRadius;
}

function createStem(
  map: FlowerMap,
  isBouquet: boolean,
  builder: Flower3DBuilder | undefined,
  speciesScale: number,
): Mesh {
  const { stem } = map;
  let curve: THREECurve;
  if (isBouquet) {
    curve = createBouquetStemCurve(map, builder, speciesScale);
  } else {
    const point = (value: Point) => worldPoint(value, map.depth * 0.08);
    const startPoint = point(stem.start);
    if (builder?.overrideSingleStemStartY) {
      startPoint.y =
        (500 - map.center.y) * WORLD_SCALE - builder.getNeckOffset(speciesScale);
    }
    curve = new THREECurve(
      startPoint,
      point(stem.control1),
      point(stem.control2),
      point(stem.end),
    );
  }
  const stemColor = new Color(stem.color);
  const material = new MeshStandardMaterial({
    color: stemColor,
    emissive: stemColor,
    emissiveIntensity: 0.08,
    roughness: 0.78,
  });
  const tubeScale = isBouquet ? 0.34 : 0.42;
  return new Mesh(
    new TubeGeometry(curve, 32, stem.width * WORLD_SCALE * tubeScale, 8, false),
    material,
  );
}

export interface FlowerSceneRecord {
  flowerIndex: number;
  flower: FlowerMap;
  group: Group;
  head: Group;
  petalMeshes: Mesh[];
  centerMesh: Mesh;
}

export interface BouquetScene {
  group: Group;
  records: FlowerSceneRecord[];
}

export function createFlower(
  map: FlowerMap,
  isBouquet: boolean,
  flowerIndex = 0,
  onRecord?: (record: FlowerSceneRecord) => void,
  geometryProfile: PetalGeometryProfile = "current",
): Group {
  const group = new Group();
  const builder = getFlowerModule(map.type)?.scene3d;
  const averagePetalLength =
    map.petals.reduce((sum, petal) => sum + petal.length, 0) /
    Math.max(1, map.petals.length);
  const speciesScale =
    averagePetalLength / (builder?.referencePetalLength ?? 230);

  if (map.sceneOffset) {
    group.position.z = map.sceneOffset.z;
  }

  builder?.createLeaves?.(group, map, speciesScale, isBouquet);
  group.add(createStem(map, isBouquet, builder, speciesScale));

  const head = new Group();
  head.position.copy(
    isBouquet
      ? new Vector3(
          (map.center.x - 500) * WORLD_SCALE,
          0.8 + (map.sceneOffset?.y ?? 0),
          (map.center.y - 500) * WORLD_SCALE,
        )
      : worldPoint(map.center, map.depth * 0.08),
  );
  head.rotation.order = "XZY";
  const { radialX, radialZ, radialDistance, outwardTilt } =
    computeHeadOutwardTilt(map, isBouquet);
  const tiltScale = TILT_SCALE * (map.sceneOffset?.tiltScale ?? 1);

  head.rotation.x = (radialZ / Math.max(radialDistance, 1)) * outwardTilt;
  // Solution 2: Apply calculated gear-mesh roll angle
  head.rotation.y =
    map.sceneOffset?.rollAngle ?? Math.cos(map.seed * 0.11) * 0.18;
  head.rotation.z = (-radialX / Math.max(radialDistance, 1)) * outwardTilt;
  if (isBouquet && ENABLE_REPULSION_TILT) {
    const repulsionX = map.sceneOffset?.repulsionX ?? 0;
    const repulsionZ = map.sceneOffset?.repulsionZ ?? 0;
    head.rotation.x += repulsionZ * REPULSION_TILT * tiltScale;
    head.rotation.z -= repulsionX * REPULSION_TILT * tiltScale;
  }

  let petalMeshes: Mesh[];
  if (builder) {
    petalMeshes = builder.createPetals(head, map, geometryProfile);
  } else {
    petalMeshes = [];
    for (const petal of map.petals) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createGenericPetal(petal, map, geometryProfile);
      head.add(petalMesh);
      petalMeshes.push(petalMesh);
    }
  }

  const centerMesh = builder
    ? builder.createCenter(head, map, speciesScale)
    : createGenericCenter(head, map, speciesScale);

  group.add(head);
  onRecord?.({
    flowerIndex,
    flower: map,
    group,
    head,
    petalMeshes,
    centerMesh,
  });
  return group;
}

export function buildBouquetScene(
  map: FlowerMap,
  geometryProfile: PetalGeometryProfile = "current",
): BouquetScene {
  const group = new Group();
  const records: FlowerSceneRecord[] = [];
  const isBouquet = Boolean(map.bouquet);

  const flowers = map.bouquet ?? [map];
  for (const [flowerIndex, flower] of flowers.entries()) {
    group.add(
      createFlower(
        flower,
        isBouquet,
        flowerIndex,
        (record) => records.push(record),
        geometryProfile,
      ),
    );
  }

  if (isBouquet && flowers.length > 0) {
    const waistY = BOUQUET_BASE_HEIGHT + 1.55;
    const bundleRadius = measureBundleRadiusAtY(flowers, waistY);
    group.add(createBouquetRibbon({ waistY, bundleRadius }));
  }

  group.updateMatrixWorld(true);
  return { group, records };
}
