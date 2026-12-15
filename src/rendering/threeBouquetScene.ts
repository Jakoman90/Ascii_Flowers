import {
  CanvasTexture,
  ClampToEdgeWrapping,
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
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from "three";
import type { FlowerMap, PetalParameters, Point } from "../flowers/types.ts";
import { SeededRandom } from "../flowers/random.ts";
import {
  computeLilyTepalLocalPoint,
  computePoppyPetalLocalPoint,
  computeSunflowerPetalLocalPoint,
  computeTulipTepalLocalPoint,
  LILY_PETAL_ACROSS_SEGMENTS,
  LILY_PETAL_AXIAL_SEGMENTS,
  LILY_PETAL_REFERENCE_LENGTH,
  POPPY_PETAL_ACROSS_SEGMENTS,
  POPPY_PETAL_AXIAL_SEGMENTS,
  POPPY_PETAL_REFERENCE_LENGTH,
  SUNFLOWER_PETAL_ACROSS_SEGMENTS,
  SUNFLOWER_PETAL_AXIAL_SEGMENTS,
  SUNFLOWER_PETAL_REFERENCE_LENGTH,
  TULIP_PETAL_ACROSS_SEGMENTS,
  TULIP_PETAL_AXIAL_SEGMENTS,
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

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value: number): number {
  const clamped = clamp01(value);
  return clamped * clamped * (3 - 2 * clamped);
}

function smoothRange(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  return smoothstep((x - edge0) / (edge1 - edge0));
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

function createLilyTepalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the lily tepal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#b50b42");
  const mainColor = new Color(map.petalColor ?? "#f3edf2");
  const tipColor = new Color(map.petalTipColor ?? "#ffffff");
  const throatColor = new Color(map.petalThroatColor ?? "#b4d148");
  const spotColor = map.petalSpotColor ?? "#6b0627";

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();
  const midribTint = baseColor.clone().lerp(new Color("#ffffff"), 0.28);

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Start from main tepal tone and blend crisp white/picotee margins and tip
      working.copy(mainColor);
      const marginBlend = smoothRange(0.54, 0.88, absAcross);
      const tipBlend = smoothRange(0.7, 0.94, axial);
      working.lerp(tipColor, Math.max(marginBlend, tipBlend));

      // Bold Stargazer / Oriental central crimson-magenta flame along the midrib
      const flameHalfWidth = 0.62 * Math.max(0, 1 - axial ** 1.1) + 0.08;
      const flameLateral =
        1 - smoothRange(flameHalfWidth * 0.34, flameHalfWidth, absAcross);
      const flameAxial =
        smoothRange(0.02, 0.14, axial) *
        (1 - smoothRange(0.52, 0.86, axial));
      const flameStrength = Math.min(1, flameLateral * flameAxial * 1.15);
      working.lerp(baseColor, flameStrength);

      // Subtle luminous central keel vein line
      const veinMask =
        Math.exp(-((absAcross / 0.036) ** 2)) *
        smoothRange(0.02, 0.18, axial) *
        (1 - smoothRange(0.68, 0.9, axial));
      working.lerp(midribTint, veinMask * 0.26);

      // Chartreuse-lime nectar star radiating strictly from the throat
      const throatMask =
        (1 - smoothRange(0.04, 0.24, axial)) *
        (1 - smoothRange(0.12, 0.44, absAcross));
      working.lerp(throatColor, Math.min(1, throatMask * 1.1));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Raised burgundy/ruby papillae spots scattered over the lower-to-mid blade
  const spotRandom = new SeededRandom(map.seed ^ 0x51a7c3);
  context.fillStyle = spotColor;
  for (let index = 0; index < 58; index += 1) {
    const axial = spotRandom.range(0.14, 0.64);
    const maxSpread = 0.68 * (1 - axial * 0.45);
    const across =
      (spotRandom.next() > 0.5 ? 1 : -1) * spotRandom.range(0.06, maxSpread);
    const px = ((across + 1) * 0.5) * size;
    const py = axial * size;
    const radiusX = spotRandom.range(1.6, 3.2);
    const radiusY = spotRandom.range(2.4, 4.8);
    context.globalAlpha = spotRandom.range(0.75, 0.96);
    context.beginPath();
    context.ellipse(px, py, radiusX, radiusY, across * 0.2, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createLilyTepal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  const axialSegments = LILY_PETAL_AXIAL_SEGMENTS;
  const acrossSegments = LILY_PETAL_ACROSS_SEGMENTS;
  const vertices: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cosA = Math.cos(petal.angle);
  const sinA = Math.sin(petal.angle);
  const closure = petal.corollaClosure ?? 0.55;

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const local = computeLilyTepalLocalPoint(
        axial,
        across,
        petal,
        innerWhorl,
        closure,
      );
      vertices.push(
        local.radial * cosA + local.lateral * sinA,
        local.height,
        -local.radial * sinA + local.lateral * cosA,
      );
      uvs.push((across + 1) * 0.5, axial);

      // Gentle throat AO and rim luminosity to accentuate 3D funnel depth
      const throatShade = 0.78 + 0.24 * smoothstep(Math.min(1, axial / 0.35));
      const rimLift = 1 + Math.abs(across) ** 2.2 * 0.06;
      const depthShade = 0.92 + 0.08 * petal.depth;
      const factor = Math.min(1.08, throatShade * rimLift * depthShade);
      colors.push(factor, factor, factor);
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
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new MeshStandardMaterial({
    map: texture,
    vertexColors: true,
    emissive: new Color(map.petalColor ?? "#f3edf2"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.05,
    roughness: 0.36,
    metalness: 0.02,
    side: DoubleSide,
  });
  return new Mesh(geometry, material);
}

function createLilyLeaf(
  seed: number,
  index: number,
  lilyScale: number,
  isBouquet: boolean,
): Mesh {
  const axialSegments = 18;
  const acrossSegments = 8;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const directionX = Math.sin(angle);
  const directionZ = Math.cos(angle);
  const leafScale = lilyScale * (isBouquet ? 0.72 : 1);
  const startY = (0.08 - index * 0.42) * lilyScale;
  const length = (0.95 + (index % 2) * 0.14) * leafScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    const width =
      0.16 * leafScale * Math.sin(axial ** 0.75 * Math.PI) ** 0.82;
    const reach = 0.04 * lilyScale + length * axial;
    const archY =
      startY +
      (0.24 * Math.sin(axial * Math.PI * 0.78) - 0.36 * axial ** 2.1) *
        leafScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vGroove = across * across * 0.03 * leafScale;
      vertices.push(
        directionX * reach - directionZ * lateral,
        archY + vGroove,
        directionZ * reach + directionX * lateral,
      );
      const shade = 0.72 + axial * 0.18 + (1 - Math.abs(across)) * 0.12;
      colors.push(0.15 * shade, 0.44 * shade, 0.18 * shade);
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

  return new Mesh(
    geometry,
    new MeshStandardMaterial({
      vertexColors: true,
      emissive: "#0a240d",
      emissiveIntensity: 0.08,
      roughness: 0.44,
      side: DoubleSide,
    }),
  );
}

function createLilyCenter(
  head: Group,
  map: FlowerMap,
  lilyScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x3b91a2);
  const ovaryColor = map.centerProfile?.color ?? "#9db84c";
  const filamentColor = map.petalThroatColor ?? "#d4e09b";
  const antherColor = map.centerProfile?.stamenColors[0] ?? "#cc4414";
  const stigmaColor = map.stigmaColor ?? "#dec0c8";

  const ovary = new Mesh(
    new CylinderGeometry(0.044 * lilyScale, 0.06 * lilyScale, 0.24 * lilyScale, 8),
    new MeshStandardMaterial({
      color: ovaryColor,
      emissive: ovaryColor,
      emissiveIntensity: 0.08,
      roughness: 0.52,
    }),
  );
  ovary.position.y = -0.24 * lilyScale;
  head.add(ovary);

  // Central pistil: gently curving chartreuse style + 3-lobed stigma
  const styleLeanAngle = random.range(0, Math.PI * 2);
  const styleCurve = new THREECurve(
    new Vector3(0, -0.14 * lilyScale, 0),
    new Vector3(
      Math.cos(styleLeanAngle) * 0.02 * lilyScale,
      0.22 * lilyScale,
      -Math.sin(styleLeanAngle) * 0.02 * lilyScale,
    ),
    new Vector3(
      Math.cos(styleLeanAngle) * 0.06 * lilyScale,
      0.56 * lilyScale,
      -Math.sin(styleLeanAngle) * 0.06 * lilyScale,
    ),
    new Vector3(
      Math.cos(styleLeanAngle) * 0.1 * lilyScale,
      0.84 * lilyScale,
      -Math.sin(styleLeanAngle) * 0.1 * lilyScale,
    ),
  );
  const styleMaterial = new MeshStandardMaterial({
    color: filamentColor,
    emissive: filamentColor,
    emissiveIntensity: 0.08,
    roughness: 0.45,
  });
  const styleMesh = new Mesh(
    new TubeGeometry(styleCurve, 12, 0.022 * lilyScale, 7, false),
    styleMaterial,
  );
  head.add(styleMesh);

  const stigmaGroup = new Group();
  stigmaGroup.position.copy(styleCurve.getPoint(1));
  const stigmaMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.08,
    roughness: 0.5,
  });
  for (let lobe = 0; lobe < 3; lobe += 1) {
    const lobeAngle = (lobe * Math.PI * 2) / 3 + styleLeanAngle;
    const lobeMesh = new Mesh(
      new SphereGeometry(0.044 * lilyScale, 8, 6),
      stigmaMaterial,
    );
    lobeMesh.scale.set(1, 0.78, 1);
    lobeMesh.position.set(
      Math.cos(lobeAngle) * 0.03 * lilyScale,
      0.016 * lilyScale,
      -Math.sin(lobeAngle) * 0.03 * lilyScale,
    );
    stigmaGroup.add(lobeMesh);
  }
  head.add(stigmaGroup);

  // Six prominent curved stamens with versatile rust-orange anthers
  const antherMaterial = new MeshStandardMaterial({
    color: antherColor,
    emissive: antherColor,
    emissiveIntensity: 0.26,
    roughness: 0.56,
  });

  for (let index = 0; index < 6; index += 1) {
    const angle = map.petals[index]?.angle ?? (index * Math.PI) / 3;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const reach = random.range(0.38, 0.48) * lilyScale;
    const tipY = random.range(0.62, 0.76) * lilyScale;

    const filamentCurve = new THREECurve(
      new Vector3(cosA * 0.04 * lilyScale, -0.18 * lilyScale, -sinA * 0.04 * lilyScale),
      new Vector3(cosA * 0.14 * lilyScale, 0.18 * lilyScale, -sinA * 0.14 * lilyScale),
      new Vector3(cosA * (reach * 0.76), tipY * 0.8, -sinA * (reach * 0.76)),
      new Vector3(cosA * reach, tipY, -sinA * reach),
    );
    const filament = new Mesh(
      new TubeGeometry(filamentCurve, 12, 0.015 * lilyScale, 6, false),
      styleMaterial,
    );
    head.add(filament);

    const anther = new Mesh(
      new SphereGeometry(0.062 * lilyScale, 10, 8),
      antherMaterial,
    );
    anther.scale.set(0.65, 2.35, 0.58);
    anther.position.copy(filamentCurve.getPoint(1));
    anther.rotation.order = "YXZ";
    anther.rotation.y = angle + random.range(-0.22, 0.22);
    anther.rotation.z = Math.PI * 0.42 + random.range(-0.14, 0.14);
    anther.rotation.x = random.range(-0.18, 0.18);
    head.add(anther);
  }

  return ovary;
}

function createPetal(
  petal: PetalParameters,
  map: FlowerMap,
  geometryProfile: PetalGeometryProfile,
): Mesh {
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

function createTulipTepalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the tulip tepal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#c9183d");
  const mainColor = new Color(map.petalColor ?? "#faf5eb");
  const tipColor = new Color(map.petalTipColor ?? "#ffffff");
  const throatColor = new Color(map.petalThroatColor ?? "#4a246b");
  const spotColor = new Color(map.petalSpotColor ?? "#9e0e2c");

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();
  const midribTint = mainColor.clone().lerp(new Color("#ffffff"), 0.28);

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      const baseBodyBlend = smoothRange(0.08, 0.36, axial);
      working.copy(baseColor).lerp(mainColor, baseBodyBlend);
      const marginBlend = smoothRange(0.58, 0.92, absAcross);
      const tipBlend = smoothRange(0.68, 0.95, axial);
      working.lerp(tipColor, Math.max(marginBlend * 0.78, tipBlend));

      const flameHalfWidth = 0.42 * Math.max(0, 1 - axial ** 1.15) + 0.05;
      const flameLateral =
        1 - smoothRange(flameHalfWidth * 0.28, flameHalfWidth, absAcross);
      const flameAxial =
        smoothRange(0.1, 0.22, axial) *
        (1 - smoothRange(0.5, 0.84, axial));
      const flameStrength = Math.min(1, flameLateral * flameAxial * 0.92);
      working.lerp(spotColor, flameStrength * 0.75);

      const midribMask =
        (1 - smoothRange(0.04, 0.28, absAcross)) *
        smoothRange(0.14, 0.3, axial) *
        (1 - smoothRange(0.76, 0.96, axial));
      working.lerp(midribTint, midribMask * 0.16);

      const blotchMask =
        (1 - smoothRange(0.1, 0.24, axial)) *
        (1 - smoothRange(0.32, 0.68, absAcross));
      working.lerp(throatColor, Math.min(1, blotchMask * 1.1));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  const featherRandom = new SeededRandom(map.seed ^ 0x7a3e91);
  context.strokeStyle = map.petalSpotColor ?? "#9e0e2c";
  context.lineCap = "round";
  for (let index = 0; index < 16; index += 1) {
    const side = index % 2 === 0 ? 1 : -1;
    const startAxial = featherRandom.range(0.18, 0.36);
    const endAxial = featherRandom.range(0.56, 0.86);
    const startAcross = side * featherRandom.range(0.04, 0.28);
    const endAcross = side * featherRandom.range(0.16, 0.68);
    context.globalAlpha = featherRandom.range(0.24, 0.44);
    context.lineWidth = featherRandom.range(1.4, 2.5);
    context.beginPath();
    context.moveTo(((startAcross + 1) * 0.5) * size, startAxial * size);
    context.quadraticCurveTo(
      ((endAcross * 0.7 + 1) * 0.5) * size,
      ((startAxial + endAxial) * 0.5) * size,
      ((endAcross + 1) * 0.5) * size,
      endAxial * size,
    );
    context.stroke();
  }
  context.globalAlpha = 1;

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createTulipTepal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  const axialSegments = TULIP_PETAL_AXIAL_SEGMENTS;
  const acrossSegments = TULIP_PETAL_ACROSS_SEGMENTS;
  const vertices: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cosA = Math.cos(petal.angle);
  const sinA = Math.sin(petal.angle);
  const closure = petal.corollaClosure ?? 0.55;

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const local = computeTulipTepalLocalPoint(
        axial,
        across,
        petal,
        innerWhorl,
        closure,
      );
      vertices.push(
        local.radial * cosA + local.lateral * sinA,
        local.height,
        -local.radial * sinA + local.lateral * cosA,
      );
      uvs.push((across + 1) * 0.5, axial);

      const throatShade = 0.85 + 0.16 * smoothstep(Math.min(1, axial / 0.28));
      const rimLift = 1 + Math.abs(across) ** 2.1 * 0.05;
      const depthShade = 0.94 + 0.06 * petal.depth;
      const factor = Math.min(1.08, throatShade * rimLift * depthShade);
      colors.push(factor, factor, factor);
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
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new MeshStandardMaterial({
    map: texture,
    vertexColors: true,
    emissive: new Color(map.petalColor ?? "#faf5eb"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.08,
    roughness: 0.36,
    metalness: 0.02,
    side: DoubleSide,
  });
  return new Mesh(geometry, material);
}

function createTulipCenter(
  head: Group,
  map: FlowerMap,
  tulipScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x2c84d5);
  const ovaryColor = map.centerProfile?.color ?? "#a8c45e";
  const filamentColor = map.petalThroatColor ?? "#4a246b";
  const antherColor = map.centerProfile?.stamenColors[0] ?? "#593268";
  const stigmaColor = map.stigmaColor ?? "#e8efc8";

  const ovary = new Mesh(
    new CylinderGeometry(
      0.052 * tulipScale,
      0.064 * tulipScale,
      0.36 * tulipScale,
      3,
    ),
    new MeshStandardMaterial({
      color: ovaryColor,
      emissive: ovaryColor,
      emissiveIntensity: 0.16,
      roughness: 0.44,
    }),
  );
  ovary.position.y = 0.08 * tulipScale;
  ovary.rotation.y = map.petals[0]?.angle ?? 0;
  head.add(ovary);

  const stigmaGroup = new Group();
  stigmaGroup.position.set(0, 0.27 * tulipScale, 0);
  const stigmaMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.18,
    roughness: 0.42,
  });
  for (let lobe = 0; lobe < 3; lobe += 1) {
    const lobeAngle = (lobe * Math.PI * 2) / 3 + (map.petals[0]?.angle ?? 0);
    const lobeMesh = new Mesh(
      new SphereGeometry(0.042 * tulipScale, 8, 6),
      stigmaMaterial,
    );
    lobeMesh.scale.set(1.15, 0.62, 0.85);
    lobeMesh.position.set(
      Math.cos(lobeAngle) * 0.036 * tulipScale,
      0.012 * tulipScale,
      -Math.sin(lobeAngle) * 0.036 * tulipScale,
    );
    lobeMesh.rotation.y = lobeAngle;
    stigmaGroup.add(lobeMesh);
  }
  head.add(stigmaGroup);

  const filamentMaterial = new MeshStandardMaterial({
    color: filamentColor,
    emissive: filamentColor,
    emissiveIntensity: 0.14,
    roughness: 0.42,
  });
  const antherMaterial = new MeshStandardMaterial({
    color: antherColor,
    emissive: antherColor,
    emissiveIntensity: 0.26,
    roughness: 0.45,
  });

  for (let index = 0; index < 6; index += 1) {
    const innerWhorl = index % 2 === 1;
    const angle = map.petals[index]?.angle ?? (index * Math.PI) / 3;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const radius = (innerWhorl ? 0.138 : 0.115) * tulipScale;
    const filamentHeight = random.range(0.22, 0.26) * tulipScale;

    const filament = new Mesh(
      new CylinderGeometry(
        0.011 * tulipScale,
        0.02 * tulipScale,
        filamentHeight,
        6,
      ),
      filamentMaterial,
    );
    filament.scale.set(1.35, 1, 0.65);
    filament.position.set(
      cosA * radius,
      -0.06 * tulipScale + filamentHeight * 0.5,
      -sinA * radius,
    );
    filament.rotation.y = angle;
    head.add(filament);

    const anther = new Mesh(
      new SphereGeometry(0.036 * tulipScale, 8, 6),
      antherMaterial,
    );
    anther.scale.set(0.58, 2.4, 0.52);
    anther.position.set(
      cosA * radius,
      -0.06 * tulipScale + filamentHeight + 0.065 * tulipScale,
      -sinA * radius,
    );
    anther.rotation.y = angle;
    head.add(anther);
  }

  return ovary;
}

function createSunflowerPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the sunflower petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#F57C14");
  const mainColor = new Color(map.petalColor ?? "#FFCA28");
  const tipColor = new Color(map.petalTipColor ?? "#FFE86B");
  const throatColor = new Color(map.petalThroatColor ?? "#E05A0B");
  const veinColor = new Color(map.petalSpotColor ?? "#EE7818");

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.16, 0.54, axial));
      working.lerp(tipColor, smoothRange(0.68, 0.96, axial));

      const throatMask =
        (1 - smoothRange(0.06, 0.34, axial)) *
        (1 - smoothRange(0.32, 0.85, absAcross) * 0.38);
      working.lerp(throatColor, Math.min(1, throatMask * 0.82));

      const rimMask =
        smoothRange(0.62, 0.94, absAcross) * smoothRange(0.24, 0.82, axial);
      working.lerp(tipColor, rimMask * 0.34);

      const centerVein = Math.exp(-((absAcross / 0.045) ** 2));
      const sideVein = Math.exp(-(((absAcross - 0.28) / 0.045) ** 2));
      const veinMask =
        Math.max(centerVein, sideVein * 0.8) *
        smoothRange(0.08, 0.24, axial) *
        (1 - smoothRange(0.62, 0.9, axial));
      working.lerp(veinColor, veinMask * 0.32);

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createSunflowerPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  const axialSegments = SUNFLOWER_PETAL_AXIAL_SEGMENTS;
  const acrossSegments = SUNFLOWER_PETAL_ACROSS_SEGMENTS;
  const vertices: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cosA = Math.cos(petal.angle);
  const sinA = Math.sin(petal.angle);
  const closure = petal.corollaClosure ?? 0.55;

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const local = computeSunflowerPetalLocalPoint(
        axial,
        across,
        petal,
        innerWhorl,
        closure,
      );
      vertices.push(
        local.radial * cosA + local.lateral * sinA,
        local.height,
        -local.radial * sinA + local.lateral * cosA,
      );
      uvs.push((across + 1) * 0.5, axial);

      const throatShade = 0.84 + 0.18 * smoothstep(Math.min(1, axial / 0.32));
      const rimLift = 1 + Math.abs(across) ** 2.0 * 0.08;
      const depthShade = 0.92 + 0.08 * petal.depth;
      const factor = Math.min(1.1, throatShade * rimLift * depthShade);
      colors.push(factor, factor, factor);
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
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new MeshStandardMaterial({
    map: texture,
    vertexColors: true,
    emissive: new Color(map.petalColor ?? "#FFCA28"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.07,
    roughness: 0.48,
    metalness: 0.01,
    side: DoubleSide,
  });
  return new Mesh(geometry, material);
}

function createSunflowerLeaf(
  seed: number,
  index: number,
  sunflowerScale: number,
  isBouquet: boolean,
): Mesh {
  const axialSegments = 18;
  const acrossSegments = 8;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const directionX = Math.sin(angle);
  const directionZ = Math.cos(angle);
  const leafScale = sunflowerScale * (isBouquet ? 0.68 : 1);
  const startY = (-0.25 - index * 0.52) * sunflowerScale;
  const length = (1.15 + (index % 2) * 0.16) * leafScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    const width =
      0.34 * leafScale * Math.sin(axial ** 0.58 * Math.PI) ** 0.78;
    const reach = 0.06 * sunflowerScale + length * axial;
    const archY =
      startY +
      (0.28 * Math.sin(axial * Math.PI * 0.76) - 0.42 * axial ** 2.0) *
        leafScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vGroove = across * across * 0.045 * leafScale;
      vertices.push(
        directionX * reach - directionZ * lateral,
        archY + vGroove,
        directionZ * reach + directionX * lateral,
      );
      const shade = 0.7 + axial * 0.18 + (1 - Math.abs(across)) * 0.12;
      colors.push(0.16 * shade, 0.42 * shade, 0.14 * shade);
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

  return new Mesh(
    geometry,
    new MeshStandardMaterial({
      vertexColors: true,
      emissive: "#0c2208",
      emissiveIntensity: 0.06,
      roughness: 0.68,
      side: DoubleSide,
    }),
  );
}

function createSunflowerCenter(
  head: Group,
  map: FlowerMap,
  sunflowerScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x2c8f5d);
  const coreColor = map.centerProfile?.color ?? "#7A481E";
  const stamenColor = map.centerProfile?.stamenColors[0] ?? "#FFE042";
  const stigmaColor = map.stigmaColor ?? "#A8682A";
  const throatColor = map.petalThroatColor ?? "#B85A0E";

  const bractMaterial = new MeshStandardMaterial({
    color: "#3F8232",
    emissive: "#1F4718",
    emissiveIntensity: 0.14,
    roughness: 0.65,
    side: DoubleSide,
  });
  for (let ring = 0; ring < 2; ring += 1) {
    const count = ring === 0 ? 14 : 12;
    const radius = (ring === 0 ? 0.84 : 0.74) * sunflowerScale;
    const yPos = (ring === 0 ? -0.14 : -0.1) * sunflowerScale;
    for (let index = 0; index < count; index += 1) {
      const angle = (index * Math.PI * 2) / count + ring * (Math.PI / count);
      const bract = new Mesh(
        new ConeGeometry(0.11 * sunflowerScale, 0.34 * sunflowerScale, 5),
        bractMaterial,
      );
      bract.scale.set(1, 1, 0.35);
      bract.position.set(
        Math.cos(angle) * radius,
        yPos,
        -Math.sin(angle) * radius,
      );
      bract.rotation.order = "YXZ";
      bract.rotation.y = angle + Math.PI * 0.5;
      bract.rotation.x = Math.PI * (ring === 0 ? 0.64 : 0.54);
      head.add(bract);
    }
  }

  const discCore = new Mesh(
    new SphereGeometry(0.74 * sunflowerScale, 24, 16),
    new MeshStandardMaterial({
      color: coreColor,
      emissive: coreColor,
      emissiveIntensity: 0.16,
      roughness: 0.68,
    }),
  );
  discCore.scale.set(1, 0.24, 1);
  discCore.position.y = 0.02 * sunflowerScale;
  head.add(discCore);

  const goldenAngle = 2.399963229728653;
  const budMaterial = new MeshStandardMaterial({
    color: throatColor,
    emissive: coreColor,
    emissiveIntensity: 0.16,
    roughness: 0.66,
  });
  for (let index = 0; index < 55; index += 1) {
    const t = Math.sqrt((index + 0.5) / 55);
    const radius = (0.04 + t * 0.44) * sunflowerScale;
    const angle = index * goldenAngle + random.range(-0.04, 0.04);
    const domeY =
      (0.18 * Math.sqrt(Math.max(0, 1 - (radius / (0.74 * sunflowerScale)) ** 2)) +
        0.02) *
      sunflowerScale;
    const bud = new Mesh(
      new SphereGeometry(0.036 * sunflowerScale, 6, 5),
      budMaterial,
    );
    bud.scale.set(1, 1.35, 1);
    bud.position.set(
      Math.cos(angle) * radius,
      domeY,
      -Math.sin(angle) * radius,
    );
    head.add(bud);
  }

  const corollaMaterial = new MeshStandardMaterial({
    color: throatColor,
    emissive: coreColor,
    emissiveIntensity: 0.12,
    roughness: 0.64,
  });
  const pollenMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.28,
    roughness: 0.48,
  });
  for (let index = 0; index < 34; index += 1) {
    const t = index / 34;
    const radius = (0.45 + t * 0.23) * sunflowerScale;
    const angle = index * goldenAngle;
    const domeY =
      (0.18 * Math.sqrt(Math.max(0, 1 - (radius / (0.74 * sunflowerScale)) ** 2)) +
        0.02) *
      sunflowerScale;
    const floretX = Math.cos(angle) * radius;
    const floretZ = -Math.sin(angle) * radius;

    const tube = new Mesh(
      new CylinderGeometry(
        0.024 * sunflowerScale,
        0.018 * sunflowerScale,
        0.075 * sunflowerScale,
        6,
      ),
      corollaMaterial,
    );
    tube.position.set(floretX, domeY + 0.03 * sunflowerScale, floretZ);
    head.add(tube);

    const antherCrown = new Mesh(
      new SphereGeometry(0.032 * sunflowerScale, 7, 5),
      pollenMaterial,
    );
    antherCrown.scale.set(1.1, 0.82, 1.1);
    antherCrown.position.set(floretX, domeY + 0.075 * sunflowerScale, floretZ);
    head.add(antherCrown);
  }

  const stigmaMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.18,
    roughness: 0.56,
  });
  for (let index = 0; index < 16; index += 1) {
    const radius = (0.48 + (index % 5) * 0.038) * sunflowerScale;
    const angle = index * goldenAngle * 2;
    const domeY =
      (0.18 * Math.sqrt(Math.max(0, 1 - (radius / (0.74 * sunflowerScale)) ** 2)) +
        0.09) *
      sunflowerScale;
    const stigma = new Mesh(
      new SphereGeometry(0.02 * sunflowerScale, 6, 5),
      stigmaMaterial,
    );
    stigma.scale.set(0.65, 1.9, 0.65);
    stigma.position.set(
      Math.cos(angle) * radius,
      domeY,
      -Math.sin(angle) * radius,
    );
    stigma.rotation.z = random.range(-0.35, 0.35);
    head.add(stigma);
  }

  return discCore;
}

function createPoppyPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the poppy petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#d62412");
  const mainColor = new Color(map.petalColor ?? "#ff3b1f");
  const tipColor = new Color(map.petalTipColor ?? "#ff8a6b");
  const throatColor = new Color(map.petalThroatColor ?? "#6e1b24");
  const spotColor = new Color(map.petalSpotColor ?? "#3d1426");
  const veinTint = baseColor.clone().lerp(new Color("#000000"), 0.14);

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.1, 0.44, axial));
      const tipBlend = Math.max(
        smoothRange(0.72, 0.95, axial),
        smoothRange(0.68, 0.94, absAcross) * smoothRange(0.3, 0.68, axial),
      );
      working.lerp(tipColor, tipBlend);

      const fanCoord = across / (0.28 + 0.72 * axial);
      const veinWave = 0.5 + 0.5 * Math.cos(fanCoord * Math.PI * 14);
      const veinMask =
        veinWave ** 4 *
        smoothRange(0.08, 0.24, axial) *
        (1 - smoothRange(0.84, 0.98, axial));
      working.lerp(veinTint, veinMask * 0.18);

      const crepe =
        Math.sin(across * Math.PI * 10 + axial * 4.0) *
        Math.sin(axial * Math.PI) *
        0.04;
      if (crepe > 0) {
        working.lerp(tipColor, crepe);
      } else {
        working.lerp(veinTint, -crepe);
      }

      const blotchReach = 0.24 + 0.04 * Math.cos(fanCoord * Math.PI * 8);
      const blotchAxial = 1 - smoothRange(blotchReach * 0.68, blotchReach, axial);
      const blotchLateral = 1 - smoothRange(0.32, 0.6, absAcross);
      const blotchMask = Math.min(1, blotchAxial * blotchLateral * 1.25);
      working.lerp(spotColor, blotchMask * 0.92);

      const throatMask =
        (1 - smoothRange(0.02, 0.09, axial)) *
        (1 - smoothRange(0.16, 0.44, absAcross));
      working.lerp(throatColor, throatMask * 0.82);

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createPoppyPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  const axialSegments = POPPY_PETAL_AXIAL_SEGMENTS;
  const acrossSegments = POPPY_PETAL_ACROSS_SEGMENTS;
  const vertices: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cosA = Math.cos(petal.angle);
  const sinA = Math.sin(petal.angle);
  const closure = petal.corollaClosure ?? 0.55;

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const local = computePoppyPetalLocalPoint(
        axial,
        across,
        petal,
        innerWhorl,
        closure,
      );
      vertices.push(
        local.radial * cosA + local.lateral * sinA,
        local.height,
        -local.radial * sinA + local.lateral * cosA,
      );
      uvs.push((across + 1) * 0.5, axial);

      const throatShade = 0.84 + 0.18 * smoothstep(Math.min(1, axial / 0.34));
      const rimLift = 1 + Math.abs(across) ** 2.0 * 0.08;
      const depthShade = 0.94 + 0.06 * petal.depth;
      const factor = Math.min(1.1, throatShade * rimLift * depthShade);
      colors.push(factor, factor, factor);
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
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new MeshStandardMaterial({
    map: texture,
    vertexColors: true,
    emissive: new Color(map.petalColor ?? "#ff3b1f"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.09,
    roughness: 0.42,
    metalness: 0.02,
    side: DoubleSide,
  });
  return new Mesh(geometry, material);
}

function createPoppyLeaf(
  seed: number,
  index: number,
  poppyScale: number,
  isBouquet: boolean,
): Mesh {
  const axialSegments = 16;
  const acrossSegments = 8;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const directionX = Math.sin(angle);
  const directionZ = Math.cos(angle);
  const leafScale = poppyScale * (isBouquet ? 0.65 : 1);
  const startY = (-0.18 - index * 0.36) * poppyScale;
  const length = (0.78 + (index % 2) * 0.14) * leafScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    const lobeWave = 0.68 + 0.32 * Math.abs(Math.sin(axial * Math.PI * 3.5));
    const width =
      0.17 * leafScale * Math.sin(axial ** 0.7 * Math.PI) ** 0.8 * lobeWave;
    const reach = 0.04 * poppyScale + length * axial;
    const archY =
      startY +
      (0.18 * Math.sin(axial * Math.PI * 0.72) - 0.34 * axial ** 2) *
        leafScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vGroove = across * across * 0.025 * leafScale;
      vertices.push(
        directionX * reach - directionZ * lateral,
        archY + vGroove,
        directionZ * reach + directionX * lateral,
      );
      const shade = 0.82 + 0.18 * axial;
      colors.push(0.2 * shade, 0.44 * shade, 0.18 * shade);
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
  return new Mesh(
    geometry,
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.02,
      side: DoubleSide,
    }),
  );
}

function createPoppyCenter(
  head: Group,
  map: FlowerMap,
  poppyScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x9c3a51);
  const capsuleColor = map.centerProfile?.color ?? "#8cb554";
  const stamenColor = map.centerProfile?.stamenColors[0] ?? "#4e3454";
  const stigmaColor = map.stigmaColor ?? "#6e3558";
  const stamenCount = map.centerProfile?.stamenCount ?? 38;

  const capsule = new Mesh(
    new CylinderGeometry(
      0.115 * poppyScale,
      0.072 * poppyScale,
      0.22 * poppyScale,
      12,
    ),
    new MeshStandardMaterial({
      color: capsuleColor,
      emissive: capsuleColor,
      emissiveIntensity: 0.15,
      roughness: 0.54,
    }),
  );
  capsule.position.y = 0.04 * poppyScale;
  head.add(capsule);

  const disc = new Mesh(
    new CylinderGeometry(
      0.138 * poppyScale,
      0.116 * poppyScale,
      0.036 * poppyScale,
      14,
    ),
    new MeshStandardMaterial({
      color: capsuleColor,
      emissive: capsuleColor,
      emissiveIntensity: 0.14,
      roughness: 0.5,
    }),
  );
  disc.position.y = 0.16 * poppyScale;
  head.add(disc);

  const rayMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.18,
    roughness: 0.58,
  });
  const rayCount = 10;
  for (let rayIndex = 0; rayIndex < rayCount; rayIndex += 1) {
    const rayAngle = (rayIndex * Math.PI * 2) / rayCount;
    const ray = new Mesh(
      new SphereGeometry(0.016 * poppyScale, 6, 5),
      rayMaterial,
    );
    ray.scale.set(4.1, 0.72, 0.78);
    ray.position.set(
      Math.cos(rayAngle) * 0.066 * poppyScale,
      0.182 * poppyScale,
      -Math.sin(rayAngle) * 0.066 * poppyScale,
    );
    ray.rotation.y = rayAngle;
    head.add(ray);
  }

  const filamentMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.15,
    roughness: 0.5,
  });
  const antherMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.22,
    roughness: 0.54,
  });

  for (let index = 0; index < stamenCount; index += 1) {
    const innerRing = index % 2 === 0;
    const angle =
      (index * Math.PI * 2) / stamenCount + random.range(-0.04, 0.04);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const baseReach = (innerRing ? 0.095 : 0.125) * poppyScale;
    const tipReach =
      random.range(innerRing ? 0.2 : 0.26, innerRing ? 0.25 : 0.33) *
      poppyScale;
    const tipY =
      random.range(innerRing ? 0.16 : 0.11, innerRing ? 0.22 : 0.18) *
      poppyScale;

    const filamentCurve = new THREECurve(
      new Vector3(cosA * baseReach, -0.06 * poppyScale, -sinA * baseReach),
      new Vector3(
        cosA * (baseReach + 0.05 * poppyScale),
        0.05 * poppyScale,
        -sinA * (baseReach + 0.05 * poppyScale),
      ),
      new Vector3(
        cosA * (tipReach * 0.85),
        tipY * 0.88,
        -sinA * (tipReach * 0.85),
      ),
      new Vector3(cosA * tipReach, tipY, -sinA * tipReach),
    );
    const filament = new Mesh(
      new TubeGeometry(filamentCurve, 8, 0.008 * poppyScale, 5, false),
      filamentMaterial,
    );
    head.add(filament);

    const anther = new Mesh(
      new SphereGeometry(0.024 * poppyScale, 7, 6),
      antherMaterial,
    );
    anther.scale.set(0.75, 1.45, 0.65);
    anther.position.copy(filamentCurve.getPoint(1));
    anther.rotation.order = "YXZ";
    anther.rotation.y = angle + random.range(-0.2, 0.2);
    anther.rotation.z = Math.PI * 0.35 + random.range(-0.15, 0.15);
    head.add(anther);
  }

  return capsule;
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
  lilyScale: number,
  sunflowerScale: number,
  poppyScale: number,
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
        ? 0.34 * tulipScale
        : map.type === "lily"
        ? 0.34 * lilyScale
        : map.type === "sunflower"
        ? 0.24 * sunflowerScale
        : map.type === "poppy"
        ? 0.18 * poppyScale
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
      startPoint.y = (500 - map.center.y) * WORLD_SCALE - 0.34 * tulipScale;
    } else if (map.type === "lily") {
      startPoint.y = (500 - map.center.y) * WORLD_SCALE - 0.34 * lilyScale;
    } else if (map.type === "sunflower") {
      startPoint.y = (500 - map.center.y) * WORLD_SCALE - 0.24 * sunflowerScale;
    } else if (map.type === "poppy") {
      startPoint.y = (500 - map.center.y) * WORLD_SCALE - 0.18 * poppyScale;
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
  const tulipScale = averagePetalLength / TULIP_PETAL_REFERENCE_LENGTH;
  const lilyScale = averagePetalLength / LILY_PETAL_REFERENCE_LENGTH;
  const sunflowerScale = averagePetalLength / SUNFLOWER_PETAL_REFERENCE_LENGTH;
  const poppyScale = averagePetalLength / POPPY_PETAL_REFERENCE_LENGTH;
  if (map.sceneOffset) {
    group.position.z = map.sceneOffset.z;
  }
  if (map.type === "tulip" && !isBouquet) {
    group.add(
      createTulipLeaf(map.seed, 0, tulipScale),
      createTulipLeaf(map.seed, 1, tulipScale),
    );
  } else if (map.type === "lily" && !isBouquet) {
    for (let leafIndex = 0; leafIndex < 5; leafIndex += 1) {
      group.add(createLilyLeaf(map.seed, leafIndex, lilyScale, false));
    }
  } else if (map.type === "sunflower" && !isBouquet) {
    for (let leafIndex = 0; leafIndex < 4; leafIndex += 1) {
      group.add(createSunflowerLeaf(map.seed, leafIndex, sunflowerScale, false));
    }
  } else if (map.type === "poppy" && !isBouquet) {
    for (let leafIndex = 0; leafIndex < 3; leafIndex += 1) {
      group.add(createPoppyLeaf(map.seed, leafIndex, poppyScale, false));
    }
  }
  group.add(
    createStem(
      map,
      isBouquet,
      tulipScale,
      lilyScale,
      sunflowerScale,
      poppyScale,
    ),
  );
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
  const lilyTexture = map.type === "lily" ? createLilyTepalTexture(map) : null;
  const tulipTexture = map.type === "tulip" ? createTulipTepalTexture(map) : null;
  const sunflowerTexture =
    map.type === "sunflower" ? createSunflowerPetalTexture(map) : null;
  const poppyTexture = map.type === "poppy" ? createPoppyPetalTexture(map) : null;
  for (const [petalIndex, petal] of map.petals.entries()) {
    if (petal.visible === false) {
      continue;
    }
    const petalMesh =
      map.type === "lily" && lilyTexture
        ? createLilyTepal(petal, map, petalIndex % 2 === 1, lilyTexture)
        : map.type === "tulip" && tulipTexture
        ? createTulipTepal(petal, map, petalIndex % 2 === 1, tulipTexture)
        : map.type === "sunflower" && sunflowerTexture
        ? createSunflowerPetal(petal, map, petalIndex % 2 === 1, sunflowerTexture)
        : map.type === "poppy" && poppyTexture
        ? createPoppyPetal(petal, map, petalIndex % 2 === 1, poppyTexture)
        : createPetal(petal, map, geometryProfile);
    head.add(petalMesh);
    petalMeshes.push(petalMesh);
  }
  const centerProfile = map.centerProfile;
  if (map.type === "lily") {
    const lilyOvary = createLilyCenter(head, map, lilyScale);
    group.add(head);
    onRecord?.({
      flowerIndex,
      flower: map,
      group,
      head,
      petalMeshes,
      centerMesh: lilyOvary,
    });
    return group;
  }
  if (map.type === "sunflower") {
    const sunflowerDisc = createSunflowerCenter(head, map, sunflowerScale);
    group.add(head);
    onRecord?.({
      flowerIndex,
      flower: map,
      group,
      head,
      petalMeshes,
      centerMesh: sunflowerDisc,
    });
    return group;
  }
  if (map.type === "poppy") {
    const poppyCapsule = createPoppyCenter(head, map, poppyScale);
    group.add(head);
    onRecord?.({
      flowerIndex,
      flower: map,
      group,
      head,
      petalMeshes,
      centerMesh: poppyCapsule,
    });
    return group;
  }
  if (map.type === "tulip") {
    const tulipOvary = createTulipCenter(head, map, tulipScale);
    group.add(head);
    onRecord?.({
      flowerIndex,
      flower: map,
      group,
      head,
      petalMeshes,
      centerMesh: tulipOvary,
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

