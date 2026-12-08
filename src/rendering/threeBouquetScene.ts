import {
  Color,
  Curve,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { FlowerMap, PetalParameters, Point } from "../flowers/types.ts";
import {
  calculateTulipTepalRadius,
  TULIP_PETAL_ACROSS_SEGMENTS,
  TULIP_PETAL_AXIAL_SEGMENTS,
  TULIP_PETAL_RADIAL_SCALE,
  TULIP_PETAL_REFERENCE_LENGTH,
} from "../flowers/geometry.ts";
import {
  COROLLA_CLOSURE,
  ENABLE_REPULSION_TILT,
  MAX_OUTWARD_TILT,
  MAX_TUCK_BEND,
  REPULSION_TILT,
  STEM_WAIST_RATIO,
  TILT_SCALE,
} from "../flowers/bouquetConfig.ts";

const WORLD_SCALE = 0.01;
const BOUQUET_BASE_HEIGHT = -4.2;
const BOUQUET_CENTER_X = 500;
const BOUQUET_CENTER_Y = 500;
const TULIP_BUTTON_RADIUS = 0.128;
const TULIP_BUTTON_VERTICAL_SCALE = 0.34;
const TULIP_BUTTON_OFFSET = 0.104;

function worldPoint(point: Point, z: number): Vector3 {
  return new Vector3(
    (point.x - 500) * WORLD_SCALE,
    (500 - point.y) * WORLD_SCALE,
    z,
  );
}

function flowerColor(map: FlowerMap, lightness: number): Color {
  return new Color().setHSL(map.hue, Math.min(1, map.saturation), lightness);
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}

export function computePetalVertices(petal: PetalParameters): Float32Array {
  return computePetalVerticesForProfile(petal, "current");
}

export type PetalGeometryProfile = "current" | "site";

export function computePetalVerticesForProfile(
  petal: PetalParameters,
  profile: PetalGeometryProfile,
): Float32Array {
  const radialSegments = 18;
  const acrossSegments = 8;
  const length = petal.length * WORLD_SCALE;
  const width = petal.width * WORLD_SCALE;
  const flowerScale = petal.length / 230;
  const baseDrop = -92 * flowerScale * WORLD_SCALE * 0.56;
  const coneRiseFactor = petal.coneRiseFactor ?? 1;

  // STEP 2: Corolla closure & tuck net angle
  // Net angle = closure - tuck, where tuck in [0, MAX_TUCK_BEND]
  const closure = petal.corollaClosure ?? COROLLA_CLOSURE;
  const tuck = Math.max(0, Math.min(MAX_TUCK_BEND, petal.tuckBend ?? 0));
  const netClosure = closure - tuck;

  const rowSpines: Vector3[] = [];
  const rowThetas: number[] = [];
  const rowWidths: number[] = [];
  let previousSpine = new Vector3(0, baseDrop, 0);
  let previousBase = new Vector3(0, baseDrop, 0);

  for (let radialIndex = 0; radialIndex <= radialSegments; radialIndex += 1) {
    const axial = radialIndex / radialSegments;
    const edgeNoise =
      1 +
      petal.edgeNoise[0] * Math.sin(axial * Math.PI * 7 + petal.noiseOffset) +
      petal.edgeNoise[1] * Math.sin(axial * Math.PI * 13 - petal.noiseOffset * 0.7);
    const halfWidth =
      width *
      Math.sin(axial * Math.PI * 0.92) ** 0.58 *
      edgeNoise *
      (0.72 + 0.28 * axial);

    const coneRise = profile === "site"
      ? 0
      : coneRiseFactor *
        (0.08 + 1.05 * petal.cup) *
        axial ** 1.5 *
        WORLD_SCALE *
        100;
    const bowlRise =
      Math.sin(axial * Math.PI * 0.86) ** 0.8 *
      (profile === "site"
        ? 0.12 + 0.10 * petal.curl
        : 0.22 + 0.16 * petal.curl) *
      WORLD_SCALE *
      55;
    const tipDroop =
      axial > 0.75
        ? Math.sin(((axial - 0.75) / 0.25) * Math.PI * 0.5) ** 1.8 *
          WORLD_SCALE *
          34
        : 0;

    const base = new Vector3(
      length * axial,
      baseDrop + coneRise + bowlRise - tipDroop,
      0,
    );

    const theta = netClosure * smoothstep(axial);
    rowThetas.push(theta);

    if (radialIndex === 0) {
      previousBase.copy(base);
      previousSpine.copy(base);
    } else {
      const segment = base.clone().sub(previousBase);
      const cosine = Math.cos(theta);
      const sine = Math.sin(theta);
      const rotatedX = segment.x * cosine - segment.y * sine;
      const rotatedY = segment.x * sine + segment.y * cosine;
      previousSpine.add(new Vector3(rotatedX, rotatedY, 0));
      previousBase.copy(base);
    }
    rowSpines.push(previousSpine.clone());
    rowWidths.push(halfWidth);
  }

  const vertices: number[] = [];
  for (let radialIndex = 0; radialIndex <= radialSegments; radialIndex += 1) {
    const axial = radialIndex / radialSegments;
    const spine = rowSpines[radialIndex];
    const theta = rowThetas[radialIndex];
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const halfWidth = rowWidths[radialIndex];

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const fold =
        Math.sin(axial * Math.PI * 3 + petal.noiseOffset) *
        Math.sin((across + 1) * Math.PI * 2) *
        petal.curl *
        WORLD_SCALE *
        7;
      const edgeLift =
        Math.abs(across) ** 1.7 *
        (0.06 + 0.24 * axial) *
        WORLD_SCALE *
        45;

      const h = fold + edgeLift;
      // Normal to the spine in XY plane is (-sinT, cosT, 0)
      vertices.push(
        spine.x - h * sinT,
        spine.y + h * cosT,
        halfWidth * across,
      );
    }
  }
  return new Float32Array(vertices);
}

function createPetal(
  petal: PetalParameters,
  map: FlowerMap,
  geometryProfile: PetalGeometryProfile,
): Mesh {
  if (map.type === "tulip") {
    return createTulipTepal(petal, map);
  }
  const baseColor = map.petalColor
    ? new Color(map.petalColor)
    : flowerColor(map, map.petalLightness ?? 0.48 + petal.depth * 0.22);
  const innerColor = map.petalBaseColor
    ? new Color(map.petalBaseColor)
    : map.innerPetalColor
    ? new Color(map.innerPetalColor)
    : baseColor;
  const tipColor = map.petalTipColor ? new Color(map.petalTipColor) : baseColor;
  const material = new MeshStandardMaterial({
    vertexColors: true,
    emissive: baseColor,
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.06,
    roughness: 0.58,
    metalness: 0.02,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const radialSegments = 18;
  const acrossSegments = 8;
  const vertices = computePetalVerticesForProfile(petal, geometryProfile);
  const colors: number[] = [];
  const indices: number[] = [];
  for (let radialIndex = 0; radialIndex <= radialSegments; radialIndex += 1) {
    const axial = radialIndex / radialSegments;
    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      // Shading gradient: deeper at the base, luminous and highlighted at the rim
      // This visually separates overlapping layers clearly instead of showing dark seams
      const radialLum = 0.82 + 0.26 * (axial ** 1.3);
      const edgeLum = 1 + (Math.abs(across) ** 2.2) * 0.18;
      const factor = Math.min(1.4, radialLum * edgeLum);
      const innerBlend = 1 - smoothstep(Math.min(1, axial / 0.2));
      const vertexColor = baseColor.clone().lerp(innerColor, innerBlend);
      vertexColor.lerp(tipColor, smoothstep(Math.max(0, (axial - 0.72) / 0.28)));
      colors.push(
        Math.min(1, vertexColor.r * factor),
        Math.min(1, vertexColor.g * factor),
        Math.min(1, vertexColor.b * factor),
      );
    }
  }

  for (let radialIndex = 0; radialIndex < radialSegments; radialIndex += 1) {
    for (let acrossIndex = 0; acrossIndex < acrossSegments; acrossIndex += 1) {
      const row = acrossSegments + 1;
      const current = radialIndex * row + acrossIndex;
      const next = current + row;
      indices.push(current, next, current + 1, next, next + 1, current + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.position.set(0, 0, 0);
  mesh.rotation.order = "YXZ";
  mesh.rotation.y = petal.angle;
  mesh.rotation.x = -0.04 + petal.cup * 0.012;
  return mesh;
}

function createTulipTepal(petal: PetalParameters, map: FlowerMap): Mesh {
  const axialSegments = TULIP_PETAL_AXIAL_SEGMENTS;
  const acrossSegments = TULIP_PETAL_ACROSS_SEGMENTS;
  const height = petal.length * WORLD_SCALE;
  const petalScale = petal.length / TULIP_PETAL_REFERENCE_LENGTH;
  const angularWidth = Math.PI / 6 + 0.16;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const baseColor = new Color(map.petalColor ?? "#f5b800");
  const petalBaseColor = new Color(map.petalBaseColor ?? baseColor);
  const petalTipColor = new Color(map.petalTipColor ?? baseColor);

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const angle = petal.angle + across * angularWidth;
      const tipLift =
        axial ** 6 * (1 - Math.abs(across)) ** 1.5 * 0.12 * petalScale;
      const surfaceRadius =
        calculateTulipTepalRadius(axial, across, petal.noiseOffset) *
        petalScale *
        TULIP_PETAL_RADIAL_SCALE;
      const colorFactor =
        0.8 +
        axial * 0.19 +
        (1 - Math.abs(across)) * 0.07 +
        0.1 * Math.exp(-((across / 0.16) ** 2));
      const baseBlend = smoothstep(Math.min(1, axial / 0.18));
      const tipBlend = smoothstep(Math.max(0, (axial - 0.72) / 0.28));
      const vertexColor = petalBaseColor.clone().lerp(baseColor, baseBlend);
      vertexColor.lerp(petalTipColor, tipBlend);
      vertices.push(
        Math.sin(angle) * surfaceRadius,
        -0.16 * petalScale + axial * height + tipLift,
        Math.cos(angle) * surfaceRadius,
      );
      const depthLift = 0.5 + 0.5 * petal.depth;
      colors.push(
        Math.min(1, vertexColor.r * colorFactor * depthLift),
        Math.min(1, vertexColor.g * colorFactor * depthLift),
        Math.min(1, vertexColor.b * colorFactor * depthLift),
      );
    }
  }

  for (let axialIndex = 0; axialIndex < axialSegments; axialIndex += 1) {
    for (let acrossIndex = 0; acrossIndex < acrossSegments; acrossIndex += 1) {
      const row = acrossSegments + 1;
      const current = axialIndex * row + acrossIndex;
      const next = current + row;
      indices.push(current, next, current + 1, next, next + 1, current + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new MeshStandardMaterial({
    vertexColors: true,
    emissive: baseColor,
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.05,
    roughness: 0.42,
    side: DoubleSide,
  });
  return new Mesh(geometry, material);
}

function createTulipLeaf(seed: number, index: number, scale: number): Mesh {
  const axialSegments = 20;
  const acrossSegments = 8;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * Math.PI * 0.92;
  const directionX = Math.sin(angle);
  const directionZ = Math.cos(angle);
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    const width = 0.22 * Math.sin(Math.PI * axial) ** 0.82;
    const reach = 0.08 + 0.42 * axial ** 1.35;
    const height = -2.55 + axial * 2.45 + 0.12 * Math.sin(axial * Math.PI);

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const ridge = (1 - across * across) * 0.045;
      vertices.push(
        directionX * reach - directionZ * lateral,
        height + ridge,
        directionZ * reach + directionX * lateral,
      );
      const colorFactor = 0.72 + axial * 0.16 + (1 - Math.abs(across)) * 0.12;
      colors.push(0.24 * colorFactor, 0.64 * colorFactor, 0.27 * colorFactor);
    }
  }

  for (let axialIndex = 0; axialIndex < axialSegments; axialIndex += 1) {
    for (let acrossIndex = 0; acrossIndex < acrossSegments; acrossIndex += 1) {
      const row = acrossSegments + 1;
      const current = axialIndex * row + acrossIndex;
      const next = current + row;
      indices.push(current, next, current + 1, next, next + 1, current + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const leaf = new Mesh(
    geometry,
    new MeshStandardMaterial({
      vertexColors: true,
      emissive: "#0c2b10",
      emissiveIntensity: 0.1,
      roughness: 0.68,
      side: DoubleSide,
    }),
  );
  leaf.scale.setScalar(scale);
  return leaf;
}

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

function createStem(
  map: FlowerMap,
  isBouquet: boolean,
  tulipScale: number,
): Mesh {
  const { stem } = map;
  let curve: THREECurve;
  if (isBouquet) {
    const { radialX, radialZ, radialDistance, outwardTilt } =
      computeHeadOutwardTilt(map, true);
    const dirX = radialDistance > 1 ? radialX / radialDistance : 0;
    const dirZ = radialDistance > 1 ? radialZ / radialDistance : 0;
    const headX = radialX * WORLD_SCALE;
    const headY = 0.8 + (map.sceneOffset?.y ?? 0);
    const headZ = radialZ * WORLD_SCALE;

    // Attach along the tilted underside axis (-Y of the rotated head)
    const neckOffset =
      map.type === "tulip"
        ? (TULIP_BUTTON_OFFSET +
            TULIP_BUTTON_RADIUS * TULIP_BUTTON_VERTICAL_SCALE) *
          tulipScale
        : 0.28;
    const start = new Vector3(
      headX - dirX * Math.sin(outwardTilt) * neckOffset,
      headY - Math.cos(outwardTilt) * neckOffset,
      headZ - dirZ * Math.sin(outwardTilt) * neckOffset,
    );
    const baseX = ((map.sceneOffset?.stemBaseX ?? BOUQUET_CENTER_X) - BOUQUET_CENTER_X) * WORLD_SCALE;
    const baseZ = ((map.sceneOffset?.stemBaseZ ?? BOUQUET_CENTER_Y) - BOUQUET_CENTER_Y) * WORLD_SCALE;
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
    curve = new THREECurve(start, control1, control2, end);
  } else {
    const point = (value: Point) => worldPoint(value, map.depth * 0.08);
    const startPoint = point(stem.start);
    if (map.type === "tulip") {
      const neckOffset =
        (TULIP_BUTTON_OFFSET +
          TULIP_BUTTON_RADIUS * TULIP_BUTTON_VERTICAL_SCALE) *
        tulipScale;
      startPoint.y = (500 - map.center.y) * WORLD_SCALE - neckOffset;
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

class THREECurve extends Curve<Vector3> {
  constructor(
    private readonly start: Vector3,
    private readonly control1: Vector3,
    private readonly control2: Vector3,
    private readonly end: Vector3,
  ) {
    super();
  }

  getPoint(t: number, target = new Vector3()): Vector3 {
    const inverse = 1 - t;
    return target.set(
      inverse ** 3 * this.start.x +
        3 * inverse ** 2 * t * this.control1.x +
        3 * inverse * t ** 2 * this.control2.x +
        t ** 3 * this.end.x,
      inverse ** 3 * this.start.y +
        3 * inverse ** 2 * t * this.control1.y +
        3 * inverse * t ** 2 * this.control2.y +
        t ** 3 * this.end.y,
      inverse ** 3 * this.start.z +
        3 * inverse ** 2 * t * this.control1.z +
        3 * inverse * t ** 2 * this.control2.z +
        t ** 3 * this.end.z,
    );
  }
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
  const averagePetalLength =
    map.petals.reduce((sum, petal) => sum + petal.length, 0) /
    Math.max(1, map.petals.length);
  const scale = averagePetalLength / 230;
  const tulipScale = averagePetalLength / 130;
  if (map.sceneOffset) {
    group.position.z = map.sceneOffset.z;
  }
  if (map.type === "tulip") {
    group.add(
      createTulipLeaf(map.seed, 0, tulipScale),
      createTulipLeaf(map.seed, 1, tulipScale),
    );
  }
  group.add(createStem(map, isBouquet, tulipScale));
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

  head.rotation.x = radialZ / Math.max(radialDistance, 1) * outwardTilt;
  // Solution 2: Apply calculated gear-mesh roll angle
  head.rotation.y = map.sceneOffset?.rollAngle ?? Math.cos(map.seed * 0.11) * 0.18;
  head.rotation.z = -radialX / Math.max(radialDistance, 1) * outwardTilt;
  if (isBouquet && ENABLE_REPULSION_TILT) {
    const repulsionX = map.sceneOffset?.repulsionX ?? 0;
    const repulsionZ = map.sceneOffset?.repulsionZ ?? 0;
    head.rotation.x += repulsionZ * REPULSION_TILT * tiltScale;
    head.rotation.z -= repulsionX * REPULSION_TILT * tiltScale;
  }
  const petalMeshes: Mesh[] = [];
  for (const petal of map.petals) {
    if (petal.visible === false) {
      continue;
    }
    const petalMesh = createPetal(petal, map, geometryProfile);
    head.add(petalMesh);
    petalMeshes.push(petalMesh);
  }
  const centerProfile = map.centerProfile;
  if (map.type === "tulip") {
    const pistilHeight = 0.34 * tulipScale;
    const centerButtonRadius = TULIP_BUTTON_RADIUS * tulipScale;
    const centerButton = new Mesh(
      new SphereGeometry(centerButtonRadius, 16, 12),
      new MeshStandardMaterial({
        color: "#5a3928",
        emissive: "#2b170a",
        emissiveIntensity: 0.35,
        roughness: 0.72,
      }),
    );
    centerButton.scale.y = TULIP_BUTTON_VERTICAL_SCALE;
    centerButton.position.y = -TULIP_BUTTON_OFFSET * tulipScale;
    const pistil = new Mesh(
      new ConeGeometry(0.045 * tulipScale, pistilHeight, 8),
      new MeshStandardMaterial({ color: "#d5c96b", roughness: 0.55 }),
    );
    pistil.position.y =
      centerButton.position.y +
      centerButtonRadius * centerButton.scale.y +
      pistilHeight / 2;
    head.add(centerButton, pistil);

    const stamenMaterial = new MeshStandardMaterial({
      color: "#f2d76c",
      roughness: 0.45,
    });
    for (let index = 0; index < 6; index += 1) {
      const angle = (index * Math.PI) / 3;
      const radius = 0.14 * tulipScale;
      const filament = new Mesh(
        new CylinderGeometry(
          0.009 * tulipScale,
          0.012 * tulipScale,
          0.42 * tulipScale,
          6,
        ),
        stamenMaterial,
      );
      filament.position.set(
        Math.sin(angle) * radius,
        0.16 * tulipScale,
        Math.cos(angle) * radius,
      );
      const anther = new Mesh(
        new SphereGeometry(0.035 * tulipScale, 8, 6),
        stamenMaterial,
      );
      anther.scale.set(0.7, 1.5, 0.7);
      anther.position.set(
        Math.sin(angle) * radius,
        0.38 * tulipScale,
        Math.cos(angle) * radius,
      );
      head.add(filament, anther);
    }
    group.add(head);
    onRecord?.({
      flowerIndex,
      flower: map,
      group,
      head,
      petalMeshes,
      centerMesh: pistil,
    });
    return group;
  }
  const centerMaterial = new MeshStandardMaterial({
    color: new Color(centerProfile?.color ?? "#5b260d"),
    emissive: new Color(centerProfile?.emissive ?? "#ff8a00"),
    emissiveIntensity: centerProfile?.emissiveIntensity ?? 0.28,
    roughness: 0.48,
  });
  const centerRadius =
    (centerProfile?.radius ?? 72) * scale * WORLD_SCALE;
  const center = new Mesh(
    new SphereGeometry(centerRadius, 24, 16),
    centerMaterial,
  );
  // Seat the receptacle cleanly inside the petal cup so its underside never protrudes below the petals
  center.scale.set(
    ...(centerProfile?.scale ?? [0.82, 0.46, 0.74]),
  );
  const centerPositionY = centerProfile
    ? centerRadius * centerProfile.positionYFactor
    : centerRadius * 0.45;
  center.position.set(0, centerPositionY, 0);
  head.add(center);
  const stamenColors = centerProfile?.stamenColors ?? [
    "#fff22d",
    "#ff9619",
  ];
  const stamenHeight = centerProfile
    ? centerPositionY + centerRadius * centerProfile.scale[1] * 0.9
    : centerRadius * 0.45 + centerRadius * 0.48;
  const stamenCount = centerProfile?.stamenCount ?? 24;
  for (let index = 0; index < stamenCount; index += 1) {
    const angle = index * (137.5 * Math.PI / 180);
    const radius = (20 + (index % 7) * 7) * scale * WORLD_SCALE * 0.84;
    const stamen = new Mesh(
      new SphereGeometry((index % 3 === 0 ? 5 : 3.5) * scale * WORLD_SCALE, 8, 6),
      new MeshStandardMaterial({
        color: stamenColors[index % stamenColors.length],
        roughness: 0.48,
      }),
    );
    stamen.position.set(
      Math.cos(angle) * radius,
      stamenHeight,
      Math.sin(angle) * radius * 0.62,
    );
    head.add(stamen);
  }
  group.add(head);
  onRecord?.({
    flowerIndex,
    flower: map,
    group,
    head,
    petalMeshes,
    centerMesh: center,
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

  for (const [flowerIndex, flower] of (map.bouquet ?? [map]).entries()) {
    group.add(createFlower(
      flower,
      isBouquet,
      flowerIndex,
      (record) => records.push(record),
      geometryProfile,
    ));
  }

  group.updateMatrixWorld(true);
  return { group, records };
}

