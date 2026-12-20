import {
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  Curve,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import { COROLLA_CLOSURE, MAX_TUCK_BEND } from "../flowers/bouquet/config.ts";
import type {
  FlowerMap,
  PetalGeometryProfile,
  PetalParameters,
  Point,
  TepalLocalPoint,
} from "../flowers/core/types.ts";

export const WORLD_SCALE = 0.01;
export const BOUQUET_BASE_HEIGHT = -4.2;
export const BOUQUET_CENTER_X = 500;
export const BOUQUET_CENTER_Y = 500;

export function worldPoint(point: Point, z: number): Vector3 {
  return new Vector3(
    (point.x - 500) * WORLD_SCALE,
    (500 - point.y) * WORLD_SCALE,
    z,
  );
}

export function flowerColor(map: FlowerMap, lightness: number): Color {
  return new Color().setHSL(map.hue, Math.min(1, map.saturation), lightness);
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function smoothstep(value: number): number {
  const clamped = clamp01(value);
  return clamped * clamped * (3 - 2 * clamped);
}

export function smoothRange(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  return smoothstep((x - edge0) / (edge1 - edge0));
}

export class THREECurve extends Curve<Vector3> {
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

const SRGB_LUT_STEPS = 16384;
const LINEAR_TO_SRGB_BYTE_LUT = (() => {
  const lut = new Uint8Array(SRGB_LUT_STEPS + 1);
  const linear = new Color();
  const srgb = new Color();
  for (let i = 0; i <= SRGB_LUT_STEPS; i += 1) {
    linear.setRGB(i / SRGB_LUT_STEPS, 0, 0);
    linear.getRGB(srgb, SRGBColorSpace);
    lut[i] = Math.round(clamp01(srgb.r) * 255);
  }
  return lut;
})();

/**
 * Writes a Three.js linear-sRGB `Color` into an `ImageData` RGBA buffer at `offset`
 * using a 14-bit precomputed sRGB transfer LUT (exact to the 0..255 byte, ~40x faster
 * than calling `color.getRGB(out, SRGBColorSpace)` per pixel).
 */
export function writeLinearColorToRgba(
  data: Uint8ClampedArray,
  offset: number,
  color: Color,
): void {
  const rIdx =
    color.r <= 0
      ? 0
      : color.r >= 1
        ? SRGB_LUT_STEPS
        : (color.r * SRGB_LUT_STEPS + 0.5) | 0;
  const gIdx =
    color.g <= 0
      ? 0
      : color.g >= 1
        ? SRGB_LUT_STEPS
        : (color.g * SRGB_LUT_STEPS + 0.5) | 0;
  const bIdx =
    color.b <= 0
      ? 0
      : color.b >= 1
        ? SRGB_LUT_STEPS
        : (color.b * SRGB_LUT_STEPS + 0.5) | 0;
  data[offset] = LINEAR_TO_SRGB_BYTE_LUT[rIdx];
  data[offset + 1] = LINEAR_TO_SRGB_BYTE_LUT[gIdx];
  data[offset + 2] = LINEAR_TO_SRGB_BYTE_LUT[bIdx];
  data[offset + 3] = 255;
}

export function finalizeCanvasTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

export interface BotanicalPetalMeshOptions {
  petal: PetalParameters;
  innerWhorl: boolean;
  axialSegments: number;
  acrossSegments: number;
  computeLocalPoint: (
    axial: number,
    across: number,
    petal: PetalParameters,
    innerWhorl: boolean,
    closure: number,
  ) => TepalLocalPoint;
  computeVertexShade: (axial: number, across: number, depth: number) => number;
  texture: CanvasTexture;
  emissiveColor: Color | string;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
}

export function buildBotanicalPetalMesh({
  petal,
  innerWhorl,
  axialSegments,
  acrossSegments,
  computeLocalPoint,
  computeVertexShade,
  texture,
  emissiveColor,
  emissiveIntensity,
  roughness,
  metalness,
}: BotanicalPetalMeshOptions): Mesh {
  const vertexCount = (axialSegments + 1) * (acrossSegments + 1);
  const quadCount = axialSegments * acrossSegments;
  const vertices = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = new Uint16Array(quadCount * 6);
  const cosA = Math.cos(petal.angle);
  const sinA = Math.sin(petal.angle);
  const closure = petal.corollaClosure ?? 0.55;

  let vOffset = 0;
  let uvOffset = 0;
  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    for (
      let acrossIndex = 0;
      acrossIndex <= acrossSegments;
      acrossIndex += 1
    ) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const local = computeLocalPoint(
        axial,
        across,
        petal,
        innerWhorl,
        closure,
      );
      vertices[vOffset] = local.radial * cosA + local.lateral * sinA;
      vertices[vOffset + 1] = local.height;
      vertices[vOffset + 2] = -local.radial * sinA + local.lateral * cosA;

      const factor = computeVertexShade(axial, across, petal.depth);
      colors[vOffset] = factor;
      colors[vOffset + 1] = factor;
      colors[vOffset + 2] = factor;
      vOffset += 3;

      uvs[uvOffset] = (across + 1) * 0.5;
      uvs[uvOffset + 1] = axial;
      uvOffset += 2;
    }
  }

  let idxOffset = 0;
  const row = acrossSegments + 1;
  for (let axialIndex = 0; axialIndex < axialSegments; axialIndex += 1) {
    const rowBase = axialIndex * row;
    for (let acrossIndex = 0; acrossIndex < acrossSegments; acrossIndex += 1) {
      const current = rowBase + acrossIndex;
      const next = current + row;
      indices[idxOffset] = current;
      indices[idxOffset + 1] = next;
      indices[idxOffset + 2] = current + 1;
      indices[idxOffset + 3] = next;
      indices[idxOffset + 4] = next + 1;
      indices[idxOffset + 5] = current + 1;
      idxOffset += 6;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(new Uint16BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  const material = new MeshStandardMaterial({
    map: texture,
    vertexColors: true,
    emissive:
      emissiveColor instanceof Color ? emissiveColor : new Color(emissiveColor),
    emissiveIntensity,
    roughness,
    metalness,
    side: DoubleSide,
  });
  return new Mesh(geometry, material);
}

export function computePetalVertices(petal: PetalParameters): Float32Array {
  return computePetalVerticesForProfile(petal, "current");
}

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
      petal.edgeNoise[1] *
        Math.sin(axial * Math.PI * 13 - petal.noiseOffset * 0.7);
    const halfWidth =
      width *
      Math.sin(axial * Math.PI * 0.92) ** 0.58 *
      edgeNoise *
      (0.72 + 0.28 * axial);

    const coneRise =
      profile === "site"
        ? 0
        : coneRiseFactor *
          (0.08 + 1.05 * petal.cup) *
          axial ** 1.5 *
          WORLD_SCALE *
          100;
    const bowlRise =
      Math.sin(axial * Math.PI * 0.86) ** 0.8 *
      (profile === "site"
        ? 0.12 + 0.1 * petal.curl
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

export function createGenericPetal(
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
      const radialLum = 0.82 + 0.26 * axial ** 1.3;
      const edgeLum = 1 + Math.abs(across) ** 2.2 * 0.18;
      const factor = Math.min(1.4, radialLum * edgeLum);
      const innerBlend = 1 - smoothstep(Math.min(1, axial / 0.2));
      const vertexColor = baseColor.clone().lerp(innerColor, innerBlend);
      vertexColor.lerp(
        tipColor,
        smoothstep(Math.max(0, (axial - 0.72) / 0.28)),
      );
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

export function createGenericCenter(
  head: Group,
  map: FlowerMap,
  scale: number,
): Mesh {
  const centerProfile = map.centerProfile;
  const centerMaterial = new MeshStandardMaterial({
    color: new Color(centerProfile?.color ?? "#5b260d"),
    emissive: new Color(centerProfile?.emissive ?? "#ff8a00"),
    emissiveIntensity: centerProfile?.emissiveIntensity ?? 0.28,
    roughness: 0.48,
  });
  const centerRadius = (centerProfile?.radius ?? 72) * scale * WORLD_SCALE;
  const center = new Mesh(
    new SphereGeometry(centerRadius, 24, 16),
    centerMaterial,
  );
  // Seat the receptacle cleanly inside the petal cup so its underside never protrudes below the petals
  center.scale.set(...(centerProfile?.scale ?? [0.82, 0.46, 0.74]));
  const centerPositionY = centerProfile
    ? centerRadius * centerProfile.positionYFactor
    : centerRadius * 0.45;
  center.position.set(0, centerPositionY, 0);
  head.add(center);

  const stamenColors = centerProfile?.stamenColors ?? ["#fff22d", "#ff9619"];
  const stamenHeight = centerProfile
    ? centerPositionY + centerRadius * centerProfile.scale[1] * 0.9
    : centerRadius * 0.45 + centerRadius * 0.48;
  const stamenCount = centerProfile?.stamenCount ?? 24;
  for (let index = 0; index < stamenCount; index += 1) {
    const angle = index * ((137.5 * Math.PI) / 180);
    const radius = (20 + (index % 7) * 7) * scale * WORLD_SCALE * 0.84;
    const stamen = new Mesh(
      new SphereGeometry(
        (index % 3 === 0 ? 5 : 3.5) * scale * WORLD_SCALE,
        8,
        6,
      ),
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
  return center;
}
