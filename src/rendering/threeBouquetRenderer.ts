import {
  AmbientLight,
  Color,
  Curve,
  DirectionalLight,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import type { FlowerMap, PetalParameters, Point } from "../flowers/types.ts";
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
  const baseColor = flowerColor(map, 0.48 + petal.depth * 0.22);
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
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
      colors.push(
        Math.min(1, baseColor.r * factor),
        Math.min(1, baseColor.g * factor),
        Math.min(1, baseColor.b * factor),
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
  const normDist = Math.min(1, radialDistance / 335);
  const tiltScale = TILT_SCALE * (map.sceneOffset?.tiltScale ?? 1);
  const outwardTilt = isBouquet
    ? normDist ** 1.15 * MAX_OUTWARD_TILT * tiltScale
    : 0;
  return { radialX, radialZ, radialDistance, outwardTilt };
}

function createStem(map: FlowerMap, isBouquet: boolean): Mesh {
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
    const neckOffset = 0.28;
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
    curve = new THREECurve(
      point(stem.start),
      point(stem.control1),
      point(stem.control2),
      point(stem.end),
    );
  }
  const material = new MeshStandardMaterial({
    color: new Color(stem.color),
    roughness: 0.85,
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
  if (map.sceneOffset) {
    group.position.z = map.sceneOffset.z;
  }
  const scale =
    map.petals.reduce((sum, petal) => sum + petal.length, 0) /
    Math.max(1, map.petals.length) /
    230;
  group.add(createStem(map, isBouquet));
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
  for (const petal of map.petals) {
    if (petal.visible === false) {
      continue;
    }
    const petalMesh = createPetal(petal, map, geometryProfile);
    head.add(petalMesh);
  }
  const centerMaterial = new MeshStandardMaterial({
    color: new Color("#5b260d"),
    emissive: new Color("#ff8a00"),
    emissiveIntensity: 0.28,
    roughness: 0.48,
  });
  const centerRadius = 72 * scale * WORLD_SCALE;
  const center = new Mesh(
    new SphereGeometry(centerRadius, 24, 16),
    centerMaterial,
  );
  // Seat the receptacle cleanly inside the petal cup so its underside never protrudes below the petals
  center.scale.set(0.82, 0.46, 0.74);
  center.position.set(0, centerRadius * 0.45, 0);
  head.add(center);
  const petalMeshes: Mesh[] = [];
  for (const petalMesh of head.children) {
    if (petalMesh instanceof Mesh && petalMesh !== center) {
      petalMeshes.push(petalMesh);
    }
  }
  for (let index = 0; index < 24; index += 1) {
    const angle = index * (137.5 * Math.PI / 180);
    const radius = (20 + (index % 7) * 7) * scale * WORLD_SCALE * 0.84;
    const stamen = new Mesh(
      new SphereGeometry((index % 3 === 0 ? 5 : 3.5) * scale * WORLD_SCALE, 8, 6),
      new MeshStandardMaterial({
        color: index % 2 === 0 ? "#fff22d" : "#ff9619",
        roughness: 0.48,
      }),
    );
    stamen.position.set(
      Math.cos(angle) * radius,
      centerRadius * 0.45 + centerRadius * 0.48,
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

export class ThreeBouquetRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly camera: PerspectiveCamera;
  private readonly renderer: WebGLRenderer;
  private readonly captureCanvas = document.createElement("canvas");
  private readonly captureContext: CanvasRenderingContext2D;
  private readonly scene = new Scene();
  private readonly bouquet = new Group();

  // Camera side view parameters
  cameraDistance = 17.5;
  cameraElevation = 0.40; // ~23° side angle showing full side profile of the dome
  cameraTargetY = 0.7;
  bouquetRotation = 0;

  constructor(map: FlowerMap, width = 1024, height = 768) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.captureCanvas.width = width;
    this.captureCanvas.height = height;
    const captureContext = this.captureCanvas.getContext("2d");
    if (!captureContext) {
      throw new Error("Unable to create the Three.js capture canvas.");
    }
    this.captureContext = captureContext;
    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.scene.background = new Color("#000000");
    this.scene.add(new AmbientLight(0xffffff, 1.6));
    const keyLight = new DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(-4, 12, 14);
    this.scene.add(keyLight);
    // Fill light from opposite angle to illuminate shaded petal facets and soften dark seams
    const fillLight = new DirectionalLight(0xffeedd, 1.2);
    fillLight.position.set(8, 8, -10);
    this.scene.add(fillLight);
    this.camera = new PerspectiveCamera(38, width / height, 0.1, 100);
    this.updateCamera();

    const sceneBuild = buildBouquetScene(map);
    this.bouquet.add(sceneBuild.group);
    this.scene.add(this.bouquet);
  }

  updateCamera(): void {
    const y = this.cameraDistance * Math.sin(this.cameraElevation);
    const z = this.cameraDistance * Math.cos(this.cameraElevation);
    this.camera.position.set(0, y, z);
    this.camera.lookAt(0, this.cameraTargetY, 0);
  }

  resetView(): void {
    this.cameraDistance = 17.5;
    this.cameraElevation = 0.40;
    this.cameraTargetY = 0.7;
    this.updateCamera();
  }

  initControls(domElement: HTMLElement): void {
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;

    domElement.addEventListener("pointerdown", (event) => {
      isDragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      try {
        domElement.setPointerCapture(event.pointerId);
      } catch {}
    });

    domElement.addEventListener("pointermove", (event) => {
      if (!isDragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;

      // Dragging horizontally directly spins the bouquet
      this.bouquetRotation += dx * 0.008;
      // Dragging vertically tilts camera elevation (showing more side vs top)
      this.cameraElevation = Math.max(0.12, Math.min(1.15, this.cameraElevation + dy * 0.005));
      this.updateCamera();
    });

    const stopDrag = (event: PointerEvent) => {
      if (isDragging) {
        isDragging = false;
        try {
          domElement.releasePointerCapture(event.pointerId);
        } catch {}
      }
    };

    domElement.addEventListener("pointerup", stopDrag);
    domElement.addEventListener("pointercancel", stopDrag);

    domElement.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        this.cameraDistance = Math.max(
          10,
          Math.min(36, this.cameraDistance * (event.deltaY > 0 ? 1.06 : 0.94)),
        );
        this.updateCamera();
      },
      { passive: false },
    );
  }

  render(spinDelta = 0.005): ImageData {
    this.bouquetRotation += spinDelta;
    this.bouquet.rotation.y = this.bouquetRotation;
    this.renderer.render(this.scene, this.camera);
    this.captureContext.drawImage(this.canvas, 0, 0);
    return this.captureContext.getImageData(
      0,
      0,
      this.canvas.width,
      this.canvas.height,
    );
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
