import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
} from "three";
import type { CanvasTexture } from "three";
import {
  buildBotanicalPetalMesh,
  clamp01,
  finalizeCanvasTexture,
  smoothRange,
  smoothstep,
} from "../../../rendering/threeHelpers.ts";
import { SeededRandom } from "../../core/random.ts";
import type {
  Flower3DBuilder,
  FlowerMap,
  PetalGeometryProfile,
  PetalParameters,
} from "../../core/types.ts";
import {
  TULIP_PETAL_ACROSS_SEGMENTS,
  TULIP_PETAL_AXIAL_SEGMENTS,
  TULIP_PETAL_REFERENCE_LENGTH,
  computeTulipTepalLocalPoint,
} from "./geometry.ts";

export function createTulipTepalTexture(map: FlowerMap): CanvasTexture {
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

  return finalizeCanvasTexture(canvas);
}

export function createTulipTepal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: TULIP_PETAL_AXIAL_SEGMENTS,
    acrossSegments: TULIP_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeTulipTepalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      const throatShade = 0.85 + 0.16 * smoothstep(Math.min(1, axial / 0.28));
      const rimLift = 1 + Math.abs(across) ** 2.1 * 0.05;
      const depthShade = 0.94 + 0.06 * depth;
      return Math.min(1.08, throatShade * rimLift * depthShade);
    },
    texture,
    emissiveColor: map.petalColor ?? "#faf5eb",
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.08,
    roughness: 0.36,
    metalness: 0.02,
  });
}

export function createTulipLeaf(
  seed: number,
  index: number,
  scale: number,
): Mesh {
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

export function createTulipCenter(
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

export const tulip3DBuilder: Flower3DBuilder = {
  referencePetalLength: TULIP_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale: number) => 0.34 * scale,
  createLeaves: (
    group: Group,
    map: FlowerMap,
    scale: number,
    isBouquet: boolean,
  ) => {
    if (!isBouquet) {
      group.add(
        createTulipLeaf(map.seed, 0, scale),
        createTulipLeaf(map.seed, 1, scale),
      );
    }
  },
  createPetals: (
    head: Group,
    map: FlowerMap,
    _geometryProfile: PetalGeometryProfile,
  ) => {
    const petalMeshes: Mesh[] = [];
    const tulipTexture = createTulipTepalTexture(map);
    for (const [petalIndex, petal] of map.petals.entries()) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createTulipTepal(
        petal,
        map,
        petalIndex % 2 === 1,
        tulipTexture,
      );
      head.add(petalMesh);
      petalMeshes.push(petalMesh);
    }
    return petalMeshes;
  },
  createCenter: (head: Group, map: FlowerMap, scale: number) =>
    createTulipCenter(head, map, scale),
};
