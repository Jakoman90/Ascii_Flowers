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
  computeCornflowerPetalLocalPoint,
  CORNFLOWER_PETAL_ACROSS_SEGMENTS,
  CORNFLOWER_PETAL_AXIAL_SEGMENTS,
  CORNFLOWER_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

export function createCornflowerPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the cornflower petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#191F7A");
  const mainColor = new Color(map.petalColor ?? "#2C62E8");
  const tipColor = new Color(map.petalTipColor ?? "#8CD4FF");
  const throatColor = new Color(map.petalThroatColor ?? "#DDE3FF");
  const veinColor = new Color(map.petalSpotColor ?? "#102475");
  const random = new SeededRandom(map.seed ^ 0x3e9b51);
  const tipStart = random.range(0.64, 0.72);

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Layer 1: Deep indigo tubular claw -> electric cobalt-blue blade -> bright sky/ice-blue tips
      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.08, 0.42, axial));
      working.lerp(tipColor, smoothRange(tipStart, 0.95, axial) * 0.84);

      // Layer 2: Luminous pale violet-white throat flare inside the trumpet neck
      const throatBand =
        smoothRange(0.03, 0.14, axial) * (1 - smoothRange(0.24, 0.48, axial));
      const throatLateral = 1 - smoothRange(0.18, 0.78, absAcross) * 0.62;
      working.lerp(throatColor, Math.min(1, throatBand * throatLateral * 0.9));

      // Layer 3: Deep sapphire radial veins leading into each of the 5 apical teeth
      const toothAxis = Math.max(0, Math.cos(across * Math.PI * 5));
      const primaryVeins =
        toothAxis ** 4 *
        smoothRange(0.16, 0.34, axial) *
        (1 - smoothRange(0.84, 0.98, axial));
      const cleftShade =
        Math.max(0, -Math.cos(across * Math.PI * 5)) ** 2.6 *
        smoothRange(0.46, 0.74, axial) *
        (1 - smoothRange(0.9, 0.99, axial)) *
        0.42;
      working.lerp(veinColor, Math.min(0.82, primaryVeins * 0.65 + cleftShade));

      // Layer 4: Crisp tip-edge highlights on the 5 teeth & flared margins for ASCII contrast
      const toothTipWave = toothAxis ** 1.4;
      const tipEdgeHighlight = Math.max(
        smoothRange(0.8, 0.97, axial) * (0.52 + 0.48 * toothTipWave),
        smoothRange(0.76, 0.96, absAcross) *
          smoothRange(0.42, 0.86, axial) *
          0.68,
      );
      working.lerp(tipColor, Math.min(1, tipEdgeHighlight * 0.92));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded silky radial sheen flecks along the cobalt trumpet blade
  const sheenColor = map.petalTipColor ?? "#8CD4FF";
  context.strokeStyle = sheenColor;
  context.lineCap = "round";
  for (let index = 0; index < 44; index += 1) {
    const axial = random.range(0.28, 0.86);
    const across = random.range(-0.84, 0.84);
    const px = (across + 1) * 0.5 * size;
    const py = axial * size;
    const fleckLen = random.range(6, 15);
    context.lineWidth = random.range(0.8, 1.6);
    context.globalAlpha = random.range(0.09, 0.22);
    context.beginPath();
    context.moveTo(px - across * 1.4, py - fleckLen * 0.5);
    context.lineTo(px + across * 1.4, py + fleckLen * 0.5);
    context.stroke();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

export function createCornflowerPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: CORNFLOWER_PETAL_AXIAL_SEGMENTS,
    acrossSegments: CORNFLOWER_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeCornflowerPetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      const throatShade = 0.78 + 0.24 * smoothstep(Math.min(1, axial / 0.32));
      const rimLift = 1 + Math.abs(across) ** 2.0 * 0.08;
      const depthShade = 0.9 + 0.1 * depth;
      return Math.min(1.08, throatShade * rimLift * depthShade);
    },
    texture,
    emissiveColor: map.petalColor ?? "#2C62E8",
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.05,
    roughness: 0.4,
    metalness: 0.02,
  });
}

export function createCornflowerLeaf(
  seed: number,
  index: number,
  cfScale: number,
): Mesh {
  const axialSegments = 16;
  const acrossSegments = 6;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const directionX = Math.sin(angle);
  const directionZ = Math.cos(angle);
  const startY = (-0.58 - index * 0.42) * cfScale;
  const length = (0.95 + (index % 2) * 0.16) * cfScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    // Narrow linear-lanceolate cauline leaf silhouette
    const lanceEnvelope =
      Math.sin(axial ** 0.72 * Math.PI) ** 0.85 * (1 - 0.18 * axial);
    const width = 0.085 * cfScale * lanceEnvelope;
    const reach = 0.03 * cfScale + length * axial;
    const archY =
      startY +
      (0.22 * Math.sin(axial * Math.PI * 0.72) - 0.26 * axial ** 2.0) *
        cfScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vGroove = across * across * 0.018 * cfScale;
      vertices.push(
        directionX * reach - directionZ * lateral,
        archY + vGroove,
        directionZ * reach + directionX * lateral,
      );
      // Silvery-green tomentose foliage tint
      const silverBoost = 0.78 + axial * 0.14 + (1 - Math.abs(across)) * 0.08;
      colors.push(0.28 * silverBoost, 0.48 * silverBoost, 0.34 * silverBoost);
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
      emissive: "#16291a",
      emissiveIntensity: 0.06,
      roughness: 0.66,
      side: DoubleSide,
    }),
  );
}

export function createCornflowerCenter(
  head: Group,
  map: FlowerMap,
  cfScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x8a42c7);
  const coreColor = map.centerProfile?.color ?? "#24114A";
  const antherColor = map.centerProfile?.stamenColors[0] ?? "#EBE6FC";
  const phyllaryTrimColor = map.stigmaColor ?? "#48233B";
  const throatTint = map.petalThroatColor ?? "#DDE3FF";

  // 1. Urn-shaped (ovoid-campanulate) silvery-green involucre cradling the florets
  const involucreMaterial = new MeshStandardMaterial({
    color: "#4F7D50",
    emissive: "#1E3620",
    emissiveIntensity: 0.1,
    roughness: 0.64,
  });
  const involucreBelly = new Mesh(
    new SphereGeometry(0.18 * cfScale, 16, 12),
    involucreMaterial,
  );
  involucreBelly.scale.set(1, 1.24, 1);
  involucreBelly.position.y = -0.19 * cfScale;
  head.add(involucreBelly);

  const involucreNeck = new Mesh(
    new CylinderGeometry(0.16 * cfScale, 0.11 * cfScale, 0.16 * cfScale, 12),
    involucreMaterial,
  );
  involucreNeck.position.y = -0.32 * cfScale;
  head.add(involucreNeck);

  // 2. Imbricate rows of ovate-oblong green phyllary scales with dark fringed (pectinate) tips
  const phyllaryBodyMaterial = new MeshStandardMaterial({
    color: "#5C8C58",
    emissive: "#1E3620",
    emissiveIntensity: 0.08,
    roughness: 0.62,
    side: DoubleSide,
  });
  const phyllaryTrimMaterial = new MeshStandardMaterial({
    color: phyllaryTrimColor,
    emissive: phyllaryTrimColor,
    emissiveIntensity: 0.08,
    roughness: 0.56,
    side: DoubleSide,
  });

  const phyllaryTiers = [
    { count: 8, radius: 0.155, y: -0.28, scaleHeight: 0.12, tilt: 0.24 },
    { count: 10, radius: 0.182, y: -0.2, scaleHeight: 0.135, tilt: 0.28 },
    { count: 12, radius: 0.192, y: -0.11, scaleHeight: 0.14, tilt: 0.34 },
  ];

  for (let tierIndex = 0; tierIndex < phyllaryTiers.length; tierIndex += 1) {
    const tier = phyllaryTiers[tierIndex];
    for (let i = 0; i < tier.count; i += 1) {
      const angle =
        (i * Math.PI * 2) / tier.count +
        tierIndex * (Math.PI / tier.count) +
        random.range(-0.04, 0.04);
      const scaleGroup = new Group();
      scaleGroup.position.set(
        Math.cos(angle) * tier.radius * cfScale,
        tier.y * cfScale,
        -Math.sin(angle) * tier.radius * cfScale,
      );
      scaleGroup.rotation.order = "YXZ";
      scaleGroup.rotation.y = angle + Math.PI * 0.5;
      scaleGroup.rotation.x = tier.tilt;

      const bractBody = new Mesh(
        new SphereGeometry(0.046 * cfScale, 7, 6),
        phyllaryBodyMaterial,
      );
      bractBody.scale.set(1, tier.scaleHeight / 0.09, 0.28);
      scaleGroup.add(bractBody);

      // Dark scarious fringed (pectinate-ciliate) phyllary appendage
      for (const fringeOffset of [-0.022, 0, 0.022]) {
        const tooth = new Mesh(
          new ConeGeometry(0.012 * cfScale, 0.042 * cfScale, 4),
          phyllaryTrimMaterial,
        );
        tooth.scale.set(1, 1, 0.35);
        tooth.position.set(
          fringeOffset * cfScale,
          (tier.scaleHeight * 0.52 + (fringeOffset === 0 ? 0.012 : 0.004)) *
            cfScale,
          0.006 * cfScale,
        );
        tooth.rotation.z = -fringeOffset * 7.5;
        scaleGroup.add(tooth);
      }
      head.add(scaleGroup);
    }
  }

  // 3. Fibonacci domed cluster of dark royal-violet tubular disc florets
  const discRadius = 0.19 * cfScale;
  const discCore = new Mesh(
    new SphereGeometry(discRadius, 20, 14),
    new MeshStandardMaterial({
      color: coreColor,
      emissive: coreColor,
      emissiveIntensity: 0.12,
      roughness: 0.54,
    }),
  );
  discCore.scale.set(1, 0.58, 1);
  discCore.position.y = 0.04 * cfScale;
  head.add(discCore);

  const goldenAngle = 2.399963229728653;
  const floretCorollaMaterial = new MeshStandardMaterial({
    color: coreColor,
    emissive: coreColor,
    emissiveIntensity: 0.16,
    roughness: 0.48,
  });
  const antherTubeMaterial = new MeshStandardMaterial({
    color: antherColor,
    emissive: antherColor,
    emissiveIntensity: 0.34,
    roughness: 0.36,
  });
  const stigmaMaterial = new MeshStandardMaterial({
    color: throatTint,
    emissive: antherColor,
    emissiveIntensity: 0.28,
    roughness: 0.38,
  });

  // Inner unopened royal-violet 5-lobed tubular buds (12 florets)
  const budCount = 12;
  for (let index = 0; index < budCount; index += 1) {
    const t = Math.sqrt((index + 0.5) / budCount);
    const radius = (0.015 + t * 0.075) * cfScale;
    const angle = index * goldenAngle + random.range(-0.05, 0.05);
    const domeY =
      (0.11 * Math.sqrt(Math.max(0, 1 - (radius / discRadius) ** 2)) + 0.045) *
      cfScale;

    const bud = new Mesh(
      new SphereGeometry(0.02 * cfScale, 6, 5),
      floretCorollaMaterial,
    );
    bud.scale.set(1, 1.45, 1);
    bud.position.set(
      Math.cos(angle) * radius,
      domeY + 0.012 * cfScale,
      -Math.sin(angle) * radius,
    );
    head.add(bud);
  }

  // Outer open bisexual tubular disc florets with bright exerted silvery-lavender anther tubes & stigmas (22 florets)
  const openDiscCount = 22;
  for (let index = 0; index < openDiscCount; index += 1) {
    const t = index / openDiscCount;
    const radius = (0.08 + t * 0.095) * cfScale;
    const angle = index * goldenAngle + random.range(-0.04, 0.04);
    const domeY =
      (0.11 * Math.sqrt(Math.max(0, 1 - (radius / discRadius) ** 2)) + 0.04) *
      cfScale;

    const floretGroup = new Group();
    floretGroup.position.set(
      Math.cos(angle) * radius,
      domeY,
      -Math.sin(angle) * radius,
    );
    floretGroup.rotation.order = "YXZ";
    floretGroup.rotation.y = angle + Math.PI * 0.5;
    floretGroup.rotation.x = 0.14 + t * 0.28;

    const corollaTube = new Mesh(
      new CylinderGeometry(
        0.014 * cfScale,
        0.009 * cfScale,
        0.068 * cfScale,
        5,
      ),
      floretCorollaMaterial,
    );
    corollaTube.position.y = 0.03 * cfScale;
    floretGroup.add(corollaTube);

    // Exerted fused staminal anther tube
    const antherTube = new Mesh(
      new CylinderGeometry(
        0.0075 * cfScale,
        0.0085 * cfScale,
        0.044 * cfScale,
        6,
      ),
      antherTubeMaterial,
    );
    antherTube.position.y = 0.072 * cfScale;
    floretGroup.add(antherTube);

    // Exerted pale stigma tip
    const stigmaTip = new Mesh(
      new SphereGeometry(0.0095 * cfScale, 6, 4),
      stigmaMaterial,
    );
    stigmaTip.scale.set(1.15, 0.85, 1.15);
    stigmaTip.position.y = 0.098 * cfScale;
    floretGroup.add(stigmaTip);

    head.add(floretGroup);
  }

  return discCore;
}

export const cornflower3DBuilder: Flower3DBuilder = {
  referencePetalLength: CORNFLOWER_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale: number) => 0.34 * scale,
  createLeaves(
    group: Group,
    map: FlowerMap,
    scale: number,
    isBouquet: boolean,
  ): void {
    if (!isBouquet) {
      for (let leafIndex = 0; leafIndex < 4; leafIndex += 1) {
        group.add(createCornflowerLeaf(map.seed, leafIndex, scale));
      }
    }
  },
  createPetals(
    head: Group,
    map: FlowerMap,
    _geometryProfile: PetalGeometryProfile,
  ): Mesh[] {
    const petalMeshes: Mesh[] = [];
    const texture = createCornflowerPetalTexture(map);
    for (const [petalIndex, petal] of map.petals.entries()) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createCornflowerPetal(
        petal,
        map,
        petalIndex % 2 === 1,
        texture,
      );
      head.add(petalMesh);
      petalMeshes.push(petalMesh);
    }
    return petalMeshes;
  },
  createCenter(head: Group, map: FlowerMap, scale: number): Mesh {
    return createCornflowerCenter(head, map, scale);
  },
};
