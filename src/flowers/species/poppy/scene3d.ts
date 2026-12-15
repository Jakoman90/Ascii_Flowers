import {
  BufferGeometry,
  type CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from "three";
import { SeededRandom } from "../../core/random.ts";
import type {
  Flower3DBuilder,
  FlowerMap,
  PetalGeometryProfile,
  PetalParameters,
} from "../../core/types.ts";
import {
  buildBotanicalPetalMesh,
  clamp01,
  finalizeCanvasTexture,
  smoothRange,
  smoothstep,
  THREECurve,
} from "../../../rendering/threeHelpers.ts";
import {
  computePoppyPetalLocalPoint,
  POPPY_PETAL_ACROSS_SEGMENTS,
  POPPY_PETAL_AXIAL_SEGMENTS,
  POPPY_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

export function createPoppyPetalTexture(map: FlowerMap): CanvasTexture {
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

  return finalizeCanvasTexture(canvas);
}

export function createPoppyPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: POPPY_PETAL_AXIAL_SEGMENTS,
    acrossSegments: POPPY_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computePoppyPetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      const throatShade = 0.84 + 0.18 * smoothstep(Math.min(1, axial / 0.34));
      const rimLift = 1 + Math.abs(across) ** 2.0 * 0.08;
      const depthShade = 0.94 + 0.06 * depth;
      return Math.min(1.1, throatShade * rimLift * depthShade);
    },
    texture,
    emissiveColor: map.petalColor ?? "#ff3b1f",
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.09,
    roughness: 0.42,
    metalness: 0.02,
  });
}

export function createPoppyLeaf(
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

export function createPoppyCenter(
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

export const poppy3DBuilder: Flower3DBuilder = {
  referencePetalLength: POPPY_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale: number) => 0.18 * scale,
  createLeaves: (
    group: Group,
    map: FlowerMap,
    scale: number,
    isBouquet: boolean,
  ) => {
    if (!isBouquet) {
      for (let i = 0; i < 3; i += 1) {
        group.add(createPoppyLeaf(map.seed, i, scale, false));
      }
    }
  },
  createPetals: (
    head: Group,
    map: FlowerMap,
    _geometryProfile: PetalGeometryProfile,
  ) => {
    const poppyTexture = createPoppyPetalTexture(map);
    const petalMeshes: Mesh[] = [];
    for (const [petalIndex, petal] of map.petals.entries()) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createPoppyPetal(
        petal,
        map,
        petalIndex % 2 === 1,
        poppyTexture,
      );
      head.add(petalMesh);
      petalMeshes.push(petalMesh);
    }
    return petalMeshes;
  },
  createCenter: (head: Group, map: FlowerMap, scale: number) =>
    createPoppyCenter(head, map, scale),
};
