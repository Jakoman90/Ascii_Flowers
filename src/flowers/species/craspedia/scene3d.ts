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
  PetalParameters,
} from "../../core/types.ts";
import {
  computeCraspediaPetalLocalPoint,
  CRASPEDIA_PETAL_ACROSS_SEGMENTS,
  CRASPEDIA_PETAL_AXIAL_SEGMENTS,
  CRASPEDIA_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

export function createCraspediaPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the craspedia texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#c98a06");
  const mainColor = new Color(map.petalColor ?? "#ffd00a");
  const tipColor = new Color(map.petalTipColor ?? "#fff066");
  const throatColor = new Color(map.petalThroatColor ?? "#9e6404");
  const coreColor = new Color(map.centerProfile?.color ?? "#788552");

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;

      // Layer 1: Pole-to-pole golden gradient (warm ochre underside -> sunlit lemon crown)
      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.12, 0.52, axial));
      working.lerp(tipColor, smoothRange(0.68, 0.98, axial));

      // Layer 2: Cellular partial-capitula crevice grid (ochre shadows between floret tufts)
      const cellWave =
        Math.cos(axial * Math.PI * 14) * Math.cos(across * Math.PI * 6);
      const creviceMask = smoothRange(-0.15, -0.75, cellWave);
      working.lerp(throatColor, creviceMask * 0.52);

      // Layer 3: Sunlit floret tuft tips
      const tuftPeak = smoothRange(0.25, 0.85, cellWave);
      working.lerp(tipColor, tuftPeak * 0.34);

      // Layer 4: Herbaceous basal involucre collar right at the stem neck
      const neckMask = 1 - smoothRange(0.02, 0.1, axial);
      working.lerp(coreColor, clamp01(neckMask * 0.85));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded pollen & ochre micro-dots for velvety pom-pom ASCII grain
  const dotRandom = new SeededRandom(map.seed ^ 0x3f8c21);
  for (let index = 0; index < 65; index += 1) {
    const px = dotRandom.range(0.04, 0.96) * size;
    const py = dotRandom.range(0.12, 0.94) * size;
    const isHighlight = index % 2 === 0;
    context.fillStyle = isHighlight
      ? (map.centerProfile?.stamenColors[0] ?? "#ffe63b")
      : (map.petalSpotColor ?? "#b57806");
    context.globalAlpha = dotRandom.range(0.32, 0.64);
    context.beginPath();
    context.arc(px, py, dotRandom.range(1.6, 3.4), 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

function createCraspediaPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: CRASPEDIA_PETAL_AXIAL_SEGMENTS,
    acrossSegments: CRASPEDIA_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeCraspediaPetalLocalPoint,
    computeVertexShade: (axial, _across, depth) => {
      const undersideShade = 0.78 + 0.28 * smoothstep(Math.min(1, axial / 0.65));
      const depthShade = 0.94 + 0.06 * depth;
      return Math.min(1.1, undersideShade * depthShade);
    },
    texture,
    emissiveColor: new Color(map.petalColor ?? "#ffd00a"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.08,
    roughness: 0.56,
    metalness: 0.01,
  });
}

function createCraspediaLeaf(
  seed: number,
  index: number,
  crasScale: number,
): Mesh {
  const axialSegments = 14;
  const acrossSegments = 6;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const startY = (-1.15 - index * 0.24) * crasScale;
  const length = (0.95 + (index % 2) * 0.16) * crasScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    const width = 0.095 * crasScale * Math.sin(axial ** 0.65 * Math.PI) ** 0.75;
    const reach = 0.04 * crasScale + length * axial;
    const archY =
      startY +
      (0.22 * Math.sin(axial * Math.PI * 0.65) - 0.16 * axial ** 2) * crasScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      vertices.push(
        dirX * reach - dirZ * lateral,
        archY,
        dirZ * reach + dirX * lateral,
      );
      const shade = 0.78 + 0.22 * axial;
      colors.push(0.42 * shade, 0.5 * shade, 0.34 * shade);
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
      emissive: "#222918",
      emissiveIntensity: 0.08,
      roughness: 0.74,
      side: DoubleSide,
    }),
  );
}

function createCraspediaCenter(
  head: Group,
  map: FlowerMap,
  crasScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x6a9d47);
  const neckColor = map.centerProfile?.color ?? "#788552";
  const floretColor = map.petalColor ?? "#ffd00a";
  const pollenColor = map.centerProfile?.stamenColors[0] ?? "#ffe63b";
  const stigmaColor = map.stigmaColor ?? "#e8a80c";

  const globeRadius = 0.54 * crasScale;
  const centerY = globeRadius * 0.96;

  // 1. Basal woolly involucre collar connecting the straight scape to the globe
  const neckCollar = new Mesh(
    new CylinderGeometry(
      0.14 * crasScale,
      0.065 * crasScale,
      0.14 * crasScale,
      10,
    ),
    new MeshStandardMaterial({
      color: neckColor,
      emissive: neckColor,
      emissiveIntensity: 0.12,
      roughness: 0.72,
    }),
  );
  neckCollar.position.y = -0.02 * crasScale;
  head.add(neckCollar);

  // 2. 110 protruding 3D partial-head floret tufts via Fibonacci spherical spiral
  const tuftMaterial = new MeshStandardMaterial({
    color: floretColor,
    emissive: floretColor,
    emissiveIntensity: 0.14,
    roughness: 0.56,
  });
  const pollenMaterial = new MeshStandardMaterial({
    color: pollenColor,
    emissive: pollenColor,
    emissiveIntensity: 0.24,
    roughness: 0.48,
  });
  const stigmaMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.12,
    roughness: 0.58,
  });

  const tuftCount = map.centerProfile?.stamenCount ?? 110;
  const goldenAngle = 2.399963229728653;

  for (let index = 0; index < tuftCount; index += 1) {
    // Fibonacci sphere distribution from north pole down to just above stem neck
    const yNorm = 1 - (2 * (index + 0.5)) / (tuftCount * 1.04);
    if (yNorm < -0.88) continue;
    const ringR = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = index * goldenAngle + random.range(-0.06, 0.06);

    const dirX = Math.cos(theta) * ringR;
    const dirY = yNorm;
    const dirZ = -Math.sin(theta) * ringR;

    const surfaceR = globeRadius * random.range(0.99, 1.07);
    const mat =
      index % 4 === 0
        ? pollenMaterial
        : index % 5 === 0
          ? stigmaMaterial
          : tuftMaterial;
    const tuftSize = random.range(0.056, 0.076) * crasScale;
    const tuft = new Mesh(new SphereGeometry(tuftSize, 6, 5), mat);
    tuft.scale.set(0.95, 1.28, 0.95);
    tuft.position.set(
      dirX * surfaceR,
      centerY + dirY * surfaceR,
      dirZ * surfaceR,
    );
    head.add(tuft);
  }

  return neckCollar;
}

export const craspedia3DBuilder: Flower3DBuilder = {
  referencePetalLength: CRASPEDIA_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.08 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 4; i += 1) {
        group.add(createCraspediaLeaf(map.seed, i, scale));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const texture = createCraspediaPetalTexture(map);
    const petalMeshes: Mesh[] = [];
    for (const [index, petal] of map.petals.entries()) {
      if (petal.visible === false) continue;
      const mesh = createCraspediaPetal(petal, map, index % 2 === 1, texture);
      head.add(mesh);
      petalMeshes.push(mesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createCraspediaCenter(head, map, scale),
};
