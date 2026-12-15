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
  computeSnapdragonPetalLocalPoint,
  SNAPDRAGON_PETAL_ACROSS_SEGMENTS,
  SNAPDRAGON_PETAL_AXIAL_SEGMENTS,
  SNAPDRAGON_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

export function createSnapdragonPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the snapdragon petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#d95f8c");
  const mainColor = new Color(map.petalColor ?? "#f7a8c4");
  const tipColor = new Color(map.petalTipColor ?? "#ffd9e8");
  const throatColor = new Color(map.petalThroatColor ?? "#ffb84d");
  const spotColor = new Color(map.petalSpotColor ?? "#b83b6b");

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Layer 1: Tube base -> silky main -> luminous bilabiate lip edge
      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.1, 0.44, axial));
      const marginBlend =
        smoothRange(0.62, 0.94, absAcross) * smoothRange(0.28, 0.72, axial);
      const tipBlend = smoothRange(0.72, 0.96, axial);
      working.lerp(tipColor, Math.max(marginBlend * 0.78, tipBlend));

      // Layer 2: Luminous golden-orange palate spot inside the bilabiate throat
      const palateAxial =
        smoothRange(0.18, 0.34, axial) * (1 - smoothRange(0.5, 0.7, axial));
      const palateLateral = 1 - smoothRange(0.16, 0.44, absAcross);
      working.lerp(throatColor, clamp01(palateAxial * palateLateral * 1.15));

      // Layer 3: Longitudinal corolla tube venation
      const veinWave = 0.5 + 0.5 * Math.cos(across * Math.PI * 8);
      const veinMask =
        veinWave ** 3 *
        smoothRange(0.06, 0.22, axial) *
        (1 - smoothRange(0.75, 0.94, axial));
      working.lerp(spotColor, veinMask * 0.24);

      // Layer 4: Tube base anchor shadow
      const tubeShadow =
        (1 - smoothRange(0.02, 0.14, axial)) *
        (1 - smoothRange(0.3, 0.75, absAcross) * 0.4);
      working.lerp(spotColor, clamp01(tubeShadow * 0.7));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded fine nectar guide streaks radiating from the palate
  const streakRandom = new SeededRandom(map.seed ^ 0x8d5b31);
  context.strokeStyle = map.petalSpotColor ?? "#b83b6b";
  context.lineCap = "round";
  for (let index = 0; index < 16; index += 1) {
    const startAcross = streakRandom.range(-0.32, 0.32);
    const startAxial = streakRandom.range(0.12, 0.28);
    const endAxial = Math.min(0.84, startAxial + streakRandom.range(0.24, 0.44));
    context.globalAlpha = streakRandom.range(0.14, 0.3);
    context.lineWidth = streakRandom.range(1.1, 2.2);
    context.beginPath();
    context.moveTo((startAcross + 1) * 0.5 * size, startAxial * size);
    context.lineTo((startAcross * 1.3 + 1) * 0.5 * size, endAxial * size);
    context.stroke();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

function createSnapdragonPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: SNAPDRAGON_PETAL_AXIAL_SEGMENTS,
    acrossSegments: SNAPDRAGON_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeSnapdragonPetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      const throatShade = 0.84 + 0.18 * smoothstep(Math.min(1, axial / 0.28));
      const rimLift = 1 + Math.abs(across) ** 2.0 * 0.06;
      const tierShade = 0.92 + 0.08 * depth;
      return Math.min(1.08, throatShade * rimLift * tierShade);
    },
    texture,
    emissiveColor: new Color(map.petalColor ?? "#f7a8c4"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.07,
    roughness: 0.4,
    metalness: 0.02,
  });
}

function createSnapdragonLeaf(
  seed: number,
  index: number,
  snapScale: number,
): Mesh {
  const axialSegments = 16;
  const acrossSegments = 6;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const startY = (-0.28 - index * 0.42) * snapScale;
  const length = (0.85 + (index % 2) * 0.14) * snapScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    const width = 0.13 * snapScale * Math.sin(axial ** 0.65 * Math.PI) ** 0.8;
    const reach = 0.04 * snapScale + length * axial;
    const archY =
      startY +
      (0.16 * Math.sin(axial * Math.PI * 0.72) - 0.28 * axial ** 2) * snapScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vGroove = across * across * 0.022 * snapScale;
      vertices.push(
        dirX * reach - dirZ * lateral,
        archY + vGroove,
        dirZ * reach + dirX * lateral,
      );
      const shade = 0.8 + 0.2 * axial;
      colors.push(0.24 * shade, 0.48 * shade, 0.18 * shade);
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
      emissive: "#16300e",
      emissiveIntensity: 0.08,
      roughness: 0.64,
      side: DoubleSide,
    }),
  );
}

function createSnapdragonCenter(
  head: Group,
  map: FlowerMap,
  snapScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x5c3a91);
  const greenColor = map.centerProfile?.color ?? "#6b9e3e";
  const palateColor = map.petalThroatColor ?? "#ffb84d";
  const budPetalColor = map.petalBaseColor ?? "#d95f8c";
  const stamenColor = map.centerProfile?.stamenColors[0] ?? "#f5d254";
  const stigmaColor = map.stigmaColor ?? "#e8b8c8";

  // 1. Central raceme rachis rising through the tall vertical spike
  const rachisCurve = new THREECurve(
    new Vector3(0, -0.3 * snapScale, 0),
    new Vector3(random.range(-0.04, 0.04) * snapScale, 0.72 * snapScale, 0),
    new Vector3(0, 1.82 * snapScale, random.range(-0.04, 0.04) * snapScale),
    new Vector3(0, 2.75 * snapScale, 0),
  );
  const rachisMaterial = new MeshStandardMaterial({
    color: greenColor,
    emissive: greenColor,
    emissiveIntensity: 0.12,
    roughness: 0.58,
  });
  const rachis = new Mesh(
    new TubeGeometry(rachisCurve, 20, 0.052 * snapScale, 8, false),
    rachisMaterial,
  );
  head.add(rachis);

  // 2. Calyxes, glowing palate cushions, 4 didynamous stamens & pistil on open florets
  const palateMaterial = new MeshStandardMaterial({
    color: palateColor,
    emissive: palateColor,
    emissiveIntensity: 0.24,
    roughness: 0.42,
  });
  const stamenMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.26,
    roughness: 0.45,
  });
  const pistilMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.16,
    roughness: 0.44,
  });

  for (let index = 0; index < map.petals.length; index += 1) {
    const petal = map.petals[index];
    const cosA = Math.cos(petal.angle);
    const sinA = Math.sin(petal.angle);
    const tierNorm = Math.max(0, Math.min(1, petal.depth));
    const tierHeight = (-0.28 + tierNorm * 2.15) * snapScale;
    const calyxRadius = (0.11 + (1 - tierNorm) * 0.06) * snapScale;

    const calyx = new Mesh(
      new SphereGeometry(0.062 * snapScale, 6, 5),
      rachisMaterial,
    );
    calyx.scale.set(1.2, 0.85, 0.9);
    calyx.position.set(cosA * calyxRadius, tierHeight - 0.02 * snapScale, -sinA * calyxRadius);
    head.add(calyx);

    // Palate cushion inside lower-to-mid open florets
    if (tierNorm < 0.86) {
      const palateReach = calyxRadius + 0.28 * snapScale;
      const palate = new Mesh(
        new SphereGeometry(0.082 * snapScale, 8, 6),
        palateMaterial,
      );
      palate.scale.set(1.15, 0.78, 1.05);
      palate.position.set(
        cosA * palateReach,
        tierHeight + 0.16 * snapScale,
        -sinA * palateReach,
      );
      head.add(palate);

      // 4 didynamous stamens + central pistil inside lower focal florets
      if (index < 6) {
        const organBase = calyxRadius + 0.16 * snapScale;
        for (let s = 0; s < 4; s += 1) {
          const offsetSide = (s - 1.5) * 0.026 * snapScale;
          const isLongPair = s === 1 || s === 2;
          const reach = organBase + (isLongPair ? 0.14 : 0.09) * snapScale;
          const anther = new Mesh(
            new SphereGeometry(0.022 * snapScale, 6, 5),
            stamenMaterial,
          );
          anther.position.set(
            cosA * reach + sinA * offsetSide,
            tierHeight + 0.15 * snapScale,
            -sinA * reach + cosA * offsetSide,
          );
          head.add(anther);
        }
        const stigma = new Mesh(
          new SphereGeometry(0.024 * snapScale, 6, 5),
          pistilMaterial,
        );
        stigma.position.set(
          cosA * (organBase + 0.15 * snapScale),
          tierHeight + 0.17 * snapScale,
          -sinA * (organBase + 0.15 * snapScale),
        );
        head.add(stigma);
      }
    }
  }

  // 3. Upper unopened rosy buds transitioning to green terminal apical buds
  const rosyBudMaterial = new MeshStandardMaterial({
    color: budPetalColor,
    emissive: budPetalColor,
    emissiveIntensity: 0.12,
    roughness: 0.46,
  });
  const goldenAngle = 2.399963229728653;
  for (let budIndex = 0; budIndex < 14; budIndex += 1) {
    const t = budIndex / 13;
    const angle = budIndex * goldenAngle + random.range(-0.14, 0.14);
    const yPos = (1.68 + t * 1.04) * snapScale;
    const radius = (0.16 - t * 0.11) * snapScale;
    const budSize = (0.105 - t * 0.055) * snapScale;
    const isGreenTip = budIndex >= 5;
    const bud = new Mesh(
      new SphereGeometry(budSize, 8, 6),
      isGreenTip ? rachisMaterial : rosyBudMaterial,
    );
    bud.scale.set(0.85, 1.38, 0.85);
    bud.position.set(
      Math.cos(angle) * radius,
      yPos,
      -Math.sin(angle) * radius,
    );
    bud.rotation.z = Math.cos(angle) * 0.25;
    head.add(bud);
  }

  return rachis;
}

export const snapdragon3DBuilder: Flower3DBuilder = {
  referencePetalLength: SNAPDRAGON_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.22 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 4; i += 1) {
        group.add(createSnapdragonLeaf(map.seed, i, scale));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const texture = createSnapdragonPetalTexture(map);
    const petalMeshes: Mesh[] = [];
    for (const [index, petal] of map.petals.entries()) {
      if (petal.visible === false) continue;
      const mesh = createSnapdragonPetal(petal, map, index % 2 === 1, texture);
      head.add(mesh);
      petalMeshes.push(mesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createSnapdragonCenter(head, map, scale),
};
