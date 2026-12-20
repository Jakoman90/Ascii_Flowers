import {
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  Curve,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import type {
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

interface BotanicalPetalMeshOptions {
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
