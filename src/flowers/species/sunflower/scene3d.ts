import {
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
} from "three";
import { SeededRandom } from "../../core/random.ts";
import type {
  Flower3DBuilder,
  FlowerMap,
  PetalParameters,
} from "../../core/types.ts";
import {
  buildBotanicalPetalMesh,
  clamp01,
  finalizeCanvasTexture,
  smoothRange,
  smoothstep,
} from "../../../rendering/threeHelpers.ts";
import {
  computeSunflowerPetalLocalPoint,
  SUNFLOWER_PETAL_ACROSS_SEGMENTS,
  SUNFLOWER_PETAL_AXIAL_SEGMENTS,
  SUNFLOWER_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

export function createSunflowerPetalTexture(map: FlowerMap): CanvasTexture {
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

  return finalizeCanvasTexture(canvas);
}

export function createSunflowerPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: SUNFLOWER_PETAL_AXIAL_SEGMENTS,
    acrossSegments: SUNFLOWER_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeSunflowerPetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      const throatShade = 0.84 + 0.18 * smoothstep(Math.min(1, axial / 0.32));
      const rimLift = 1 + Math.abs(across) ** 2.0 * 0.08;
      const depthShade = 0.92 + 0.08 * depth;
      return Math.min(1.1, throatShade * rimLift * depthShade);
    },
    texture,
    emissiveColor: map.petalColor ?? "#FFCA28",
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.07,
    roughness: 0.48,
    metalness: 0.01,
  });
}

export function createSunflowerLeaf(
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

export function createSunflowerCenter(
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
      (0.18 *
        Math.sqrt(Math.max(0, 1 - (radius / (0.74 * sunflowerScale)) ** 2)) +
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
      (0.18 *
        Math.sqrt(Math.max(0, 1 - (radius / (0.74 * sunflowerScale)) ** 2)) +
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
      (0.18 *
        Math.sqrt(Math.max(0, 1 - (radius / (0.74 * sunflowerScale)) ** 2)) +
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

export const sunflower3DBuilder: Flower3DBuilder = {
  referencePetalLength: SUNFLOWER_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.24 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 4; i += 1) {
        group.add(createSunflowerLeaf(map.seed, i, scale, false));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const petalMeshes: Mesh[] = [];
    const sunflowerTexture = createSunflowerPetalTexture(map);
    for (const [petalIndex, petal] of map.petals.entries()) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createSunflowerPetal(
        petal,
        map,
        petalIndex % 2 === 1,
        sunflowerTexture,
      );
      head.add(petalMesh);
      petalMeshes.push(petalMesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createSunflowerCenter(head, map, scale),
};
