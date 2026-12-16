import {
  BufferGeometry,
  Color,
  ConeGeometry,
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
  computeRosePetalLocalPoint,
  ROSE_PETAL_ACROSS_SEGMENTS,
  ROSE_PETAL_AXIAL_SEGMENTS,
  ROSE_PETAL_REFERENCE_LENGTH,
  ROSE_WHORL_MAX_INDEX,
} from "./geometry.ts";

/**
 * Generates three tonal tiers (outer guard pink -> mid rosette blend -> glowing coral/peach/berry inner heart)
 * with strong luminance separation between each petal's deep trough and its crisp bright rolled upper rim
 * so the concentric rose spirals read unmistakably in ASCII.
 */
function buildRosePetalTexture(
  map: FlowerMap,
  tier: "outer" | "mid" | "inner",
): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the garden rose petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#f55b78");
  const mainColor = new Color(map.petalColor ?? "#f28ab8");
  const tipColor = new Color(map.petalTipColor ?? "#ffd1e6");
  const throatColor = new Color(map.petalThroatColor ?? "#c72a58");
  const spotColor = new Color(map.petalSpotColor ?? "#e8436e");

  const clawTone =
    tier === "inner"
      ? throatColor
      : tier === "mid"
        ? throatColor.clone().lerp(baseColor, 0.45)
        : baseColor.clone().lerp(throatColor, 0.25);

  const bodyTone =
    tier === "inner"
      ? baseColor
      : tier === "mid"
        ? mainColor.clone().lerp(baseColor, 0.48)
        : mainColor;

  const rimTone =
    tier === "inner"
      ? tipColor.clone().lerp(baseColor, 0.18)
      : tipColor;

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Layer 1: Deep saturated petal trough -> rich body -> crisp luminous rolled upper edge
      working.copy(clawTone);
      working.lerp(bodyTone, smoothRange(0.12, 0.56, axial));

      // Crisp upper-lip highlight band (gives unmistakable concentric rose spiral rings in ASCII)
      const lipBand = smoothRange(0.74, 0.96, axial);
      const sideEdge =
        smoothRange(0.68, 0.96, absAcross) * smoothRange(0.32, 0.8, axial);
      working.lerp(rimTone, Math.max(lipBand, sideEdge * 0.65));

      // Layer 2: Deep inner-cup trough shadow for layered rosette depth
      const troughMask =
        (1 - smoothRange(0.06, 0.46, axial)) *
        (1 - smoothRange(0.35, 0.88, absAcross) * 0.35);
      working.lerp(throatColor, clamp01(troughMask * (tier === "inner" ? 0.85 : 0.55)));

      // Layer 3: Subtle silky longitudinal venation
      const fanCoord = across / (0.34 + 0.66 * axial);
      const veinWave = 0.5 + 0.5 * Math.cos(fanCoord * Math.PI * 10);
      const veinMask =
        veinWave ** 4 *
        smoothRange(0.12, 0.3, axial) *
        (1 - smoothRange(0.8, 0.96, axial));
      working.lerp(spotColor, veinMask * 0.18);

      // Layer 4: Delicate sunlit rolled-edge sheen (tinted, never bleached gray-white)
      const edgeCatch = smoothRange(0.88, 0.99, axial);
      working.lerp(new Color("#ffffff"), edgeCatch * (tier === "outer" ? 0.08 : 0.06));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded delicate satin shading streaks
  const tierSalt = tier === "inner" ? 0x5e2b7a : tier === "mid" ? 0x5e2b7b : 0x5e2b7c;
  const streakRandom = new SeededRandom(map.seed ^ tierSalt);
  context.strokeStyle = map.petalSpotColor ?? "#e8436e";
  context.lineCap = "round";
  for (let index = 0; index < 14; index += 1) {
    const startAcross = streakRandom.range(-0.45, 0.45);
    const startAxial = streakRandom.range(0.12, 0.34);
    const endAxial = Math.min(0.82, startAxial + streakRandom.range(0.2, 0.4));
    context.globalAlpha = streakRandom.range(0.08, 0.18);
    context.lineWidth = streakRandom.range(1.2, 2.4);
    context.beginPath();
    context.moveTo((startAcross + 1) * 0.5 * size, startAxial * size);
    context.lineTo((startAcross * 1.2 + 1) * 0.5 * size, endAxial * size);
    context.stroke();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

function createRosePetal(
  petal: PetalParameters,
  map: FlowerMap,
  texture: CanvasTexture,
): Mesh {
  const whorlT = (petal.whorl ?? 0) / ROSE_WHORL_MAX_INDEX;
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl: (petal.whorl ?? 0) >= 3,
    axialSegments: ROSE_PETAL_AXIAL_SEGMENTS,
    acrossSegments: ROSE_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeRosePetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      // Deep AO inside the concentric petal troughs -> crisp luminous rolled rim
      const troughAO = 0.62 + 0.4 * smoothstep(Math.min(1, axial / 0.58));
      const rimGlow =
        1 +
        smoothRange(0.74, 1, axial) * 0.1 +
        Math.abs(across) ** 2.2 * 0.04;
      const depthShade = 0.9 + 0.1 * depth;
      return Math.min(1.1, troughAO * rimGlow * depthShade);
    },
    texture,
    emissiveColor: new Color(
      whorlT >= 0.45
        ? (map.petalBaseColor ?? "#ff5e7e")
        : (map.petalColor ?? "#f586b6"),
    ),
    emissiveIntensity:
      (map.petalEmissiveIntensity ?? 0.09) + (whorlT >= 0.6 ? 0.08 : 0),
    roughness: 0.38,
    metalness: 0.02,
  });
}

function createRoseLeaflet(
  baseX: number,
  baseY: number,
  baseZ: number,
  angle: number,
  length: number,
  maxWidth: number,
  droop: number,
): Mesh {
  const axialSegments = 12;
  const acrossSegments = 6;
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let a = 0; a <= axialSegments; a += 1) {
    const axial = a / axialSegments;
    const serration = 1 + 0.06 * Math.sin(axial * Math.PI * 10);
    const width = maxWidth * Math.sin(axial ** 0.7 * Math.PI) ** 0.76 * serration;
    const reach = length * axial;
    const y = baseY + (0.08 * Math.sin(axial * Math.PI * 0.8) - droop * axial ** 2);

    for (let c = 0; c <= acrossSegments; c += 1) {
      const across = (c / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vGroove = Math.abs(across) * 0.018;
      vertices.push(
        baseX + dirX * reach - dirZ * lateral,
        y + vGroove,
        baseZ + dirZ * reach + dirX * lateral,
      );
      const shade = 0.76 + 0.24 * axial;
      colors.push(0.18 * shade, 0.42 * shade, 0.14 * shade);
    }
  }

  for (let a = 0; a < axialSegments; a += 1) {
    for (let c = 0; c < acrossSegments; c += 1) {
      const row = acrossSegments + 1;
      const curr = a * row + c;
      const next = curr + row;
      indices.push(curr, next, curr + 1, next, next + 1, curr + 1);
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
      emissive: "#10240b",
      emissiveIntensity: 0.08,
      roughness: 0.44,
      side: DoubleSide,
    }),
  );
}

function createRoseLeafCluster(
  seed: number,
  index: number,
  roseScale: number,
): Group {
  const cluster = new Group();
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const startY = (-0.62 - index * 0.54) * roseScale;
  const petioleLen = 0.48 * roseScale;

  const endX = dirX * petioleLen;
  const endY = startY - 0.1 * roseScale;
  const endZ = dirZ * petioleLen;

  cluster.add(
    createRoseLeaflet(
      endX,
      endY,
      endZ,
      angle,
      0.56 * roseScale,
      0.22 * roseScale,
      0.14 * roseScale,
    ),
    createRoseLeaflet(
      dirX * petioleLen * 0.55,
      startY - 0.05 * roseScale,
      dirZ * petioleLen * 0.55,
      angle + 0.78,
      0.44 * roseScale,
      0.17 * roseScale,
      0.12 * roseScale,
    ),
    createRoseLeaflet(
      dirX * petioleLen * 0.55,
      startY - 0.05 * roseScale,
      dirZ * petioleLen * 0.55,
      angle - 0.78,
      0.44 * roseScale,
      0.17 * roseScale,
      0.12 * roseScale,
    ),
  );
  return cluster;
}

function createRoseCenter(
  head: Group,
  map: FlowerMap,
  roseScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x7a41d9);
  const greenColor = map.centerProfile?.color ?? "#4a7832";
  const heartColor = map.petalBaseColor ?? "#f55b78";
  const rimColor = map.petalTipColor ?? "#ffd1e6";
  const stamenColor = map.centerProfile?.stamenColors[0] ?? "#ffd95c";

  // 1. Urn-shaped green hypanthium (rose hip cup) underneath the corolla
  const hypanthium = new Mesh(
    new SphereGeometry(0.28 * roseScale, 14, 10),
    new MeshStandardMaterial({
      color: greenColor,
      emissive: greenColor,
      emissiveIntensity: 0.1,
      roughness: 0.58,
    }),
  );
  hypanthium.scale.set(1, 0.88, 1);
  hypanthium.position.y = -0.36 * roseScale;
  head.add(hypanthium);

  // 2. 5 reflexed green sepals radiating below the outer guard petals
  const sepalMaterial = new MeshStandardMaterial({
    color: greenColor,
    emissive: greenColor,
    emissiveIntensity: 0.1,
    roughness: 0.56,
    side: DoubleSide,
  });
  for (let i = 0; i < 5; i += 1) {
    const angle = (i * Math.PI * 2) / 5 + random.range(-0.08, 0.08);
    const sepal = new Mesh(
      new ConeGeometry(0.12 * roseScale, 0.48 * roseScale, 5),
      sepalMaterial,
    );
    sepal.scale.set(1, 1, 0.25);
    sepal.position.set(
      Math.cos(angle) * 0.38 * roseScale,
      -0.36 * roseScale,
      -Math.sin(angle) * 0.38 * roseScale,
    );
    sepal.rotation.order = "YXZ";
    sepal.rotation.y = angle + Math.PI * 0.5;
    sepal.rotation.x = Math.PI * 0.62;
    head.add(sepal);
  }

  // 3. Tightly furled central rosebud vortex (luminous coral/peach/rose heart)
  const vortexMaterial = new MeshStandardMaterial({
    color: heartColor,
    emissive: heartColor,
    emissiveIntensity: 0.24,
    roughness: 0.38,
    side: DoubleSide,
  });
  const vortexRimMaterial = new MeshStandardMaterial({
    color: rimColor,
    emissive: heartColor,
    emissiveIntensity: 0.18,
    roughness: 0.36,
  });

  // 4 quartered inner petaloid swirls tucked right in the heart of the rose
  for (let q = 0; q < 4; q += 1) {
    const qAngle = (q * Math.PI) / 2 + random.range(-0.18, 0.18);
    const swirl = new Mesh(
      new SphereGeometry(0.16 * roseScale, 10, 8),
      q % 2 === 0 ? vortexMaterial : vortexRimMaterial,
    );
    swirl.scale.set(0.65, 1.38, 0.95);
    swirl.position.set(
      Math.cos(qAngle) * 0.085 * roseScale,
      0.34 * roseScale,
      -Math.sin(qAngle) * 0.085 * roseScale,
    );
    swirl.rotation.order = "YXZ";
    swirl.rotation.y = qAngle + 0.55;
    swirl.rotation.z = 0.22;
    head.add(swirl);
  }

  // Subtle tiny golden pollen glint tucked deep in the quartered seam (barely visible, true to English roses)
  const pollenMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.28,
    roughness: 0.44,
  });
  for (let index = 0; index < 8; index += 1) {
    const angle = (index * Math.PI * 2) / 8 + random.range(-0.12, 0.12);
    const dot = new Mesh(new SphereGeometry(0.022 * roseScale, 6, 5), pollenMaterial);
    dot.position.set(
      Math.cos(angle) * 0.05 * roseScale,
      0.38 * roseScale,
      -Math.sin(angle) * 0.05 * roseScale,
    );
    head.add(dot);
  }

  return hypanthium;
}

export const rose3DBuilder: Flower3DBuilder = {
  referencePetalLength: ROSE_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.42 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 3; i += 1) {
        group.add(createRoseLeafCluster(map.seed, i, scale));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const outerTexture = buildRosePetalTexture(map, "outer");
    const midTexture = buildRosePetalTexture(map, "mid");
    const innerTexture = buildRosePetalTexture(map, "inner");
    const petalMeshes: Mesh[] = [];
    for (const petal of map.petals) {
      if (petal.visible === false) continue;
      const whorl = petal.whorl ?? 0;
      const texture =
        whorl <= 1 ? outerTexture : whorl <= 3 ? midTexture : innerTexture;
      const mesh = createRosePetal(petal, map, texture);
      head.add(mesh);
      petalMeshes.push(mesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createRoseCenter(head, map, scale),
};
