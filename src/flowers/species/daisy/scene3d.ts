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
  computeDaisyPetalLocalPoint,
  DAISY_PETAL_ACROSS_SEGMENTS,
  DAISY_PETAL_AXIAL_SEGMENTS,
  DAISY_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

export function createDaisyPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the daisy petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#B6BBC2");
  const mainColor = new Color(map.petalColor ?? "#D2D6DC");
  const tipColor = new Color(map.petalTipColor ?? "#E6E9EE");
  const throatColor = new Color(map.petalThroatColor ?? "#C4BE74");
  const veinColor = new Color(map.petalSpotColor ?? "#9EA4AE");
  const random = new SeededRandom(map.seed ^ 0x6c4e29);
  const tipStart = random.range(0.62, 0.72);

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Layer 1: soft light-grey base -> pearl-white main -> crisp light tip
      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.08, 0.36, axial));
      const tipBlend = Math.max(
        smoothRange(tipStart, 0.95, axial),
        smoothRange(0.72, 0.96, absAcross) * smoothRange(0.52, 0.88, axial) * 0.45,
      );
      working.lerp(tipColor, tipBlend);

      // Layer 2: fresh chartreuse-gold throat collar at receptacle base
      const throatMask =
        (1 - smoothRange(0.03, 0.22, axial)) *
        (1 - smoothRange(0.4, 0.92, absAcross) * 0.35);
      working.lerp(throatColor, Math.min(1, throatMask * 0.9));

      // Layer 3: 4 subtle parallel longitudinal vascular veins for tonal depth
      const innerVein = Math.exp(-(((absAcross - 0.16) / 0.045) ** 2));
      const outerVein = Math.exp(-(((absAcross - 0.48) / 0.05) ** 2));
      const veinMask =
        Math.max(innerVein, outerVein * 0.85) *
        smoothRange(0.08, 0.22, axial) *
        (1 - smoothRange(0.74, 0.95, axial));
      working.lerp(veinColor, veinMask * 0.45);

      // Layer 4: gentle central longitudinal groove shading so petals aren't flat white
      const grooveMask =
        Math.exp(-((absAcross / 0.1) ** 2)) *
        smoothRange(0.14, 0.32, axial) *
        (1 - smoothRange(0.7, 0.94, axial));
      working.lerp(veinColor, grooveMask * 0.22);

      // Layer 5: delicate apical notch definition
      const apexNotchMask =
        smoothRange(0.84, 0.99, axial) * Math.exp(-((absAcross / 0.2) ** 2));
      working.lerp(tipColor, apexNotchMask * 0.35);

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

export function createDaisyPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: DAISY_PETAL_AXIAL_SEGMENTS,
    acrossSegments: DAISY_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeDaisyPetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      const throatShade = 0.78 + 0.22 * smoothstep(Math.min(1, axial / 0.34));
      const rimLift = 1 + Math.abs(across) ** 2.2 * 0.06;
      const depthShade = 0.9 + 0.1 * depth;
      return Math.min(1.06, throatShade * rimLift * depthShade);
    },
    texture,
    emissiveColor: map.petalColor ?? "#D2D6DC",
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.03,
    roughness: 0.46,
    metalness: 0.01,
  });
}

export function createDaisyLeaf(
  seed: number,
  index: number,
  daisyScale: number,
  isBouquet: boolean,
): Mesh {
  const axialSegments = 16;
  const acrossSegments = 8;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const directionX = Math.sin(angle);
  const directionZ = Math.cos(angle);
  const leafScale = daisyScale * (isBouquet ? 0.65 : 1);
  const startY = (-0.52 - index * 0.42) * daisyScale;
  const length = (0.88 + (index % 2) * 0.14) * leafScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    const spatulateEnvelope =
      Math.sin(axial ** 1.18 * Math.PI) ** 0.72 * (0.38 + 0.62 * axial);
    const width = 0.24 * leafScale * spatulateEnvelope;
    const reach = 0.04 * daisyScale + length * axial;
    const archY =
      startY +
      (0.18 * Math.sin(axial * Math.PI * 0.76) - 0.32 * axial ** 2.1) *
        leafScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vGroove = across * across * 0.03 * leafScale;
      vertices.push(
        directionX * reach - directionZ * lateral,
        archY + vGroove,
        directionZ * reach + directionX * lateral,
      );
      const shade = 0.74 + axial * 0.18 + (1 - Math.abs(across)) * 0.1;
      colors.push(0.16 * shade, 0.46 * shade, 0.18 * shade);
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
      emissive: "#0b240c",
      emissiveIntensity: 0.06,
      roughness: 0.62,
      side: DoubleSide,
    }),
  );
}

export function createDaisyCenter(
  head: Group,
  map: FlowerMap,
  daisyScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x4d8b37);
  const coreColor = map.centerProfile?.color ?? "#DC780A";
  const stamenColor = map.centerProfile?.stamenColors[0] ?? "#FFAA24";
  const stigmaColor = map.stigmaColor ?? "#B85506";

  // Two-row involucre of herbaceous green phyllaries underneath the button
  const bractMaterial = new MeshStandardMaterial({
    color: "#3F8736",
    emissive: "#1B4216",
    emissiveIntensity: 0.12,
    roughness: 0.64,
    side: DoubleSide,
  });
  for (let ring = 0; ring < 2; ring += 1) {
    const count = ring === 0 ? 10 : 8;
    const radius = (ring === 0 ? 0.34 : 0.28) * daisyScale;
    const yPos = (ring === 0 ? -0.1 : -0.07) * daisyScale;
    for (let index = 0; index < count; index += 1) {
      const angle = (index * Math.PI * 2) / count + ring * (Math.PI / count);
      const bract = new Mesh(
        new ConeGeometry(0.068 * daisyScale, 0.2 * daisyScale, 5),
        bractMaterial,
      );
      bract.scale.set(1, 1, 0.34);
      bract.position.set(
        Math.cos(angle) * radius,
        yPos,
        -Math.sin(angle) * radius,
      );
      bract.rotation.order = "YXZ";
      bract.rotation.y = angle + Math.PI * 0.5;
      bract.rotation.x = Math.PI * (ring === 0 ? 0.62 : 0.52);
      head.add(bract);
    }
  }

  // Cheerful domed sunny-yellow button (distinct from sunflower's wide flat brown disc)
  const discRadius = 0.32 * daisyScale;
  const discCore = new Mesh(
    new SphereGeometry(discRadius, 24, 16),
    new MeshStandardMaterial({
      color: coreColor,
      emissive: coreColor,
      emissiveIntensity: 0.24,
      roughness: 0.5,
    }),
  );
  discCore.scale.set(1, 0.52, 1);
  discCore.position.y = 0.05 * daisyScale;
  head.add(discCore);

  const goldenAngle = 2.399963229728653;

  // Inner warm honey-yellow unopened tubular buds
  const budMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: coreColor,
    emissiveIntensity: 0.22,
    roughness: 0.52,
  });
  for (let index = 0; index < 30; index += 1) {
    const t = Math.sqrt((index + 0.5) / 30);
    const radius = (0.02 + t * 0.17) * daisyScale;
    const angle = index * goldenAngle + random.range(-0.04, 0.04);
    const domeY =
      (0.165 * Math.sqrt(Math.max(0, 1 - (radius / discRadius) ** 2)) + 0.05) *
      daisyScale;
    const bud = new Mesh(
      new SphereGeometry(0.024 * daisyScale, 6, 5),
      budMaterial,
    );
    bud.scale.set(1, 1.28, 1);
    bud.position.set(
      Math.cos(angle) * radius,
      domeY,
      -Math.sin(angle) * radius,
    );
    head.add(bud);
  }

  // Outer ring of bright lemon-yellow open tubular florets
  const corollaMaterial = new MeshStandardMaterial({
    color: coreColor,
    emissive: coreColor,
    emissiveIntensity: 0.22,
    roughness: 0.48,
  });
  const pollenMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.34,
    roughness: 0.4,
  });
  for (let index = 0; index < 22; index += 1) {
    const t = index / 22;
    const radius = (0.18 + t * 0.11) * daisyScale;
    const angle = index * goldenAngle;
    const domeY =
      (0.165 * Math.sqrt(Math.max(0, 1 - (radius / discRadius) ** 2)) + 0.05) *
      daisyScale;
    const floretX = Math.cos(angle) * radius;
    const floretZ = -Math.sin(angle) * radius;

    const tube = new Mesh(
      new CylinderGeometry(
        0.016 * daisyScale,
        0.012 * daisyScale,
        0.048 * daisyScale,
        6,
      ),
      corollaMaterial,
    );
    tube.position.set(floretX, domeY + 0.02 * daisyScale, floretZ);
    head.add(tube);

    const pollenCrown = new Mesh(
      new SphereGeometry(0.024 * daisyScale, 7, 5),
      pollenMaterial,
    );
    pollenCrown.scale.set(1.12, 0.86, 1.12);
    pollenCrown.position.set(floretX, domeY + 0.05 * daisyScale, floretZ);
    head.add(pollenCrown);
  }

  return discCore;
}

export const daisy3DBuilder: Flower3DBuilder = {
  referencePetalLength: DAISY_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale: number) => 0.18 * scale,
  createLeaves(
    group: Group,
    map: FlowerMap,
    scale: number,
    isBouquet: boolean,
  ): void {
    if (!isBouquet) {
      for (let leafIndex = 0; leafIndex < 3; leafIndex += 1) {
        group.add(createDaisyLeaf(map.seed, leafIndex, scale, false));
      }
    }
  },
  createPetals(
    head: Group,
    map: FlowerMap,
    _geometryProfile: PetalGeometryProfile,
  ): Mesh[] {
    const petalMeshes: Mesh[] = [];
    const texture = createDaisyPetalTexture(map);
    for (const [petalIndex, petal] of map.petals.entries()) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createDaisyPetal(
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
    return createDaisyCenter(head, map, scale);
  },
};
