import {
  BufferGeometry,
  Color,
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
import type { CanvasTexture } from "three";
import {
  buildBotanicalPetalMesh,
  clamp01,
  finalizeCanvasTexture,
  smoothRange,
  smoothstep,
  THREECurve,
} from "../../../rendering/threeHelpers.ts";
import { SeededRandom } from "../../core/random.ts";
import type {
  Flower3DBuilder,
  FlowerMap,
  PetalParameters,
} from "../../core/types.ts";
import {
  computeLavenderPetalLocalPoint,
  LAVENDER_PETAL_ACROSS_SEGMENTS,
  LAVENDER_PETAL_AXIAL_SEGMENTS,
  LAVENDER_PETAL_REFERENCE_LENGTH,
  LAVENDER_VERTICIL_COUNT,
  LAVENDER_VERTICIL_HEIGHTS,
} from "./geometry.ts";

export function createLavenderPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the lavender petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#6e38c2");
  const mainColor = new Color(map.petalColor ?? "#a262f5");
  const tipColor = new Color(map.petalTipColor ?? "#d4b3ff");
  const throatColor = new Color(map.petalThroatColor ?? "#e6d4ff");
  const spotColor = new Color(map.petalSpotColor ?? "#5a448c");

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Layer 1: Violet corolla tube -> lilac body -> luminous pale-lavender lobe rim
      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.1, 0.42, axial));
      const rimBlend =
        smoothRange(0.58, 0.92, absAcross) * smoothRange(0.24, 0.72, axial);
      const tipBlend = smoothRange(0.68, 0.96, axial);
      working.lerp(tipColor, Math.max(rimBlend * 0.75, tipBlend));

      // Layer 2: Bright pubescent throat guide for ASCII luminance separation
      const throatAxial =
        smoothRange(0.2, 0.36, axial) * (1 - smoothRange(0.54, 0.74, axial));
      const throatLateral = 1 - smoothRange(0.14, 0.42, absAcross);
      working.lerp(throatColor, clamp01(throatAxial * throatLateral * 0.9));

      // Layer 3: Fine longitudinal venation along the corolla tube
      const veinWave = 0.5 + 0.5 * Math.cos(across * Math.PI * 10);
      const veinMask =
        veinWave ** 3 *
        smoothRange(0.06, 0.24, axial) *
        (1 - smoothRange(0.76, 0.94, axial));
      working.lerp(spotColor, veinMask * 0.22);

      // Layer 4: Velvety base anchor where corolla exits the ribbed calyx
      const baseShadow =
        (1 - smoothRange(0.02, 0.16, axial)) *
        (1 - smoothRange(0.32, 0.78, absAcross) * 0.4);
      working.lerp(spotColor, clamp01(baseShadow * 0.68));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded fine silvery-velvet glandular highlights
  const fleckRandom = new SeededRandom(map.seed ^ 0x4b7e93);
  context.fillStyle = map.petalTipColor ?? "#d4b3ff";
  for (let index = 0; index < 18; index += 1) {
    const px = fleckRandom.range(0.2, 0.8) * size;
    const py = fleckRandom.range(0.18, 0.82) * size;
    context.globalAlpha = fleckRandom.range(0.16, 0.34);
    context.beginPath();
    context.ellipse(
      px,
      py,
      fleckRandom.range(1.2, 2.4),
      fleckRandom.range(2.2, 4.4),
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

function createLavenderPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: LAVENDER_PETAL_AXIAL_SEGMENTS,
    acrossSegments: LAVENDER_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeLavenderPetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      const throatShade = 0.85 + 0.17 * smoothstep(Math.min(1, axial / 0.28));
      const rimLift = 1 + Math.abs(across) ** 2.0 * 0.07;
      const tierShade = 0.92 + 0.08 * depth;
      return Math.min(1.09, throatShade * rimLift * tierShade);
    },
    texture,
    emissiveColor: new Color(map.petalColor ?? "#a262f5"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.08,
    roughness: 0.46,
    metalness: 0.02,
  });
}

function createLavenderLeaf(
  seed: number,
  index: number,
  lavScale: number,
): Mesh {
  const axialSegments = 14;
  const acrossSegments = 5;
  const side = index % 2 === 0 ? 1 : -1;
  const pairIndex = Math.floor(index / 2);
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + pairIndex * Math.PI * 0.5 + (side < 0 ? Math.PI : 0);
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const startY = (-0.42 - pairIndex * 0.48) * lavScale;
  const length = (0.78 + (pairIndex % 2) * 0.12) * lavScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    // Narrow linear silvery-green foliage characteristic of Lavandula angustifolia
    const width = 0.055 * lavScale * Math.sin(axial ** 0.6 * Math.PI) ** 0.65;
    const reach = 0.03 * lavScale + length * axial;
    const archY =
      startY +
      (0.24 * Math.sin(axial * Math.PI * 0.72) - 0.12 * axial ** 2) * lavScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      vertices.push(
        dirX * reach - dirZ * lateral,
        archY,
        dirZ * reach + dirX * lateral,
      );
      const shade = 0.78 + 0.22 * axial;
      colors.push(0.42 * shade, 0.56 * shade, 0.4 * shade);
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
      emissive: "#1f2e1d",
      emissiveIntensity: 0.08,
      roughness: 0.72,
      side: DoubleSide,
    }),
  );
}

function createLavenderCenter(
  head: Group,
  map: FlowerMap,
  lavScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x91e34a);
  const stemColor = map.centerProfile?.color ?? "#7e9c6e";
  const calyxColor = map.petalSpotColor ?? "#5a448c";
  const budHighlightColor = map.petalBaseColor ?? "#6e38c2";
  const stamenColor = map.centerProfile?.stamenColors[0] ?? "#f2d272";

  // 1. Slender upright tetragonal silvery-sage rachis
  const rachisCurve = new THREECurve(
    new Vector3(0, -0.26 * lavScale, 0),
    new Vector3(random.range(-0.025, 0.025) * lavScale, 0.45 * lavScale, 0),
    new Vector3(0, 1.25 * lavScale, random.range(-0.025, 0.025) * lavScale),
    new Vector3(0, 1.88 * lavScale, 0),
  );
  const rachisMaterial = new MeshStandardMaterial({
    color: stemColor,
    emissive: stemColor,
    emissiveIntensity: 0.12,
    roughness: 0.68,
  });
  const rachis = new Mesh(
    new TubeGeometry(rachisCurve, 18, 0.032 * lavScale, 4, false),
    rachisMaterial,
  );
  head.add(rachis);

  // 2. Spaced verticillasters: velvety ribbed ovate-tubular calyxes, bracts & buds
  const calyxMaterial = new MeshStandardMaterial({
    color: calyxColor,
    emissive: calyxColor,
    emissiveIntensity: 0.18,
    roughness: 0.62,
  });
  const upperBudMaterial = new MeshStandardMaterial({
    color: budHighlightColor,
    emissive: budHighlightColor,
    emissiveIntensity: 0.16,
    roughness: 0.56,
  });
  const stamenMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.24,
    roughness: 0.45,
  });

  for (let verticil = 0; verticil < LAVENDER_VERTICIL_COUNT; verticil += 1) {
    const tierNorm = verticil / (LAVENDER_VERTICIL_COUNT - 1);
    const yBase = LAVENDER_VERTICIL_HEIGHTS[verticil] * lavScale;
    const calyxCount = verticil === LAVENDER_VERTICIL_COUNT - 1 ? 6 : 7;
    const ringRadius = (0.095 - tierNorm * 0.024) * lavScale;

    // Two opposite papery calyx bracts underneath each verticillaster
    for (let bractIndex = 0; bractIndex < 2; bractIndex += 1) {
      const bractAngle = verticil * 1.15 + bractIndex * Math.PI;
      const bract = new Mesh(
        new SphereGeometry(0.052 * lavScale, 6, 5),
        rachisMaterial,
      );
      bract.scale.set(1.2, 0.55, 0.75);
      bract.position.set(
        Math.cos(bractAngle) * (ringRadius * 0.85),
        yBase - 0.05 * lavScale,
        -Math.sin(bractAngle) * (ringRadius * 0.85),
      );
      bract.rotation.y = bractAngle;
      head.add(bract);
    }

    // Velvety ovate-tubular calyx buds clustered around the node
    for (let index = 0; index < calyxCount; index += 1) {
      const angle =
        verticil * 0.9 +
        (index * Math.PI * 2) / calyxCount +
        random.range(-0.14, 0.14);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const budScale = (1 - tierNorm * 0.18) * lavScale;
      const calyx = new Mesh(
        new SphereGeometry(0.054 * budScale, 7, 6),
        index % 3 === 0 ? upperBudMaterial : calyxMaterial,
      );
      calyx.scale.set(0.76, 1.55, 0.76);
      calyx.position.set(
        cosA * ringRadius,
        yBase + random.range(-0.02, 0.05) * lavScale,
        -sinA * ringRadius,
      );
      calyx.rotation.order = "YXZ";
      calyx.rotation.y = angle;
      calyx.rotation.z = -0.34 - random.range(-0.08, 0.08);
      head.add(calyx);
    }

    // Tiny golden pollen tips peeking from open lower/mid verticillasters
    if (verticil < 4) {
      const pollenAngle = verticil * 1.35 + random.range(-0.2, 0.2);
      const pollen = new Mesh(
        new SphereGeometry(0.018 * lavScale, 5, 4),
        stamenMaterial,
      );
      pollen.position.set(
        Math.cos(pollenAngle) * (ringRadius + 0.11 * lavScale),
        yBase + 0.08 * lavScale,
        -Math.sin(pollenAngle) * (ringRadius + 0.11 * lavScale),
      );
      head.add(pollen);
    }
  }

  // 3. Compact rounded terminal apical bud cluster
  for (let tipIndex = 0; tipIndex < 5; tipIndex += 1) {
    const angle = tipIndex * 2.39996;
    const t = tipIndex / 4;
    const tipBud = new Mesh(
      new SphereGeometry((0.052 - t * 0.014) * lavScale, 7, 6),
      tipIndex % 2 === 0 ? upperBudMaterial : calyxMaterial,
    );
    tipBud.scale.set(0.78, 1.48, 0.78);
    tipBud.position.set(
      Math.cos(angle) * (0.048 - t * 0.032) * lavScale,
      (1.74 + t * 0.16) * lavScale,
      -Math.sin(angle) * (0.048 - t * 0.032) * lavScale,
    );
    head.add(tipBud);
  }

  return rachis;
}

export const lavender3DBuilder: Flower3DBuilder = {
  referencePetalLength: LAVENDER_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.22 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 6; i += 1) {
        group.add(createLavenderLeaf(map.seed, i, scale));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const texture = createLavenderPetalTexture(map);
    const petalMeshes: Mesh[] = [];
    for (const [index, petal] of map.petals.entries()) {
      if (petal.visible === false) continue;
      const mesh = createLavenderPetal(petal, map, index % 2 === 1, texture);
      head.add(mesh);
      petalMeshes.push(mesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createLavenderCenter(head, map, scale),
};
