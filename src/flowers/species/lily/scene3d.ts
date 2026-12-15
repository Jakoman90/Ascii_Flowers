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
  computeLilyTepalLocalPoint,
  LILY_PETAL_ACROSS_SEGMENTS,
  LILY_PETAL_AXIAL_SEGMENTS,
  LILY_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

export function createLilyTepalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the lily tepal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#b50b42");
  const mainColor = new Color(map.petalColor ?? "#f3edf2");
  const tipColor = new Color(map.petalTipColor ?? "#ffffff");
  const throatColor = new Color(map.petalThroatColor ?? "#b4d148");
  const spotColor = map.petalSpotColor ?? "#6b0627";

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();
  const midribTint = baseColor.clone().lerp(new Color("#ffffff"), 0.28);

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Start from main tepal tone and blend crisp white/picotee margins and tip
      working.copy(mainColor);
      const marginBlend = smoothRange(0.54, 0.88, absAcross);
      const tipBlend = smoothRange(0.7, 0.94, axial);
      working.lerp(tipColor, Math.max(marginBlend, tipBlend));

      // Bold Stargazer / Oriental central crimson-magenta flame along the midrib
      const flameHalfWidth = 0.62 * Math.max(0, 1 - axial ** 1.1) + 0.08;
      const flameLateral =
        1 - smoothRange(flameHalfWidth * 0.34, flameHalfWidth, absAcross);
      const flameAxial =
        smoothRange(0.02, 0.14, axial) *
        (1 - smoothRange(0.52, 0.86, axial));
      const flameStrength = Math.min(1, flameLateral * flameAxial * 1.15);
      working.lerp(baseColor, flameStrength);

      // Subtle luminous central keel vein line
      const veinMask =
        Math.exp(-((absAcross / 0.036) ** 2)) *
        smoothRange(0.02, 0.18, axial) *
        (1 - smoothRange(0.68, 0.9, axial));
      working.lerp(midribTint, veinMask * 0.26);

      // Chartreuse-lime nectar star radiating strictly from the throat
      const throatMask =
        (1 - smoothRange(0.04, 0.24, axial)) *
        (1 - smoothRange(0.12, 0.44, absAcross));
      working.lerp(throatColor, Math.min(1, throatMask * 1.1));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Raised burgundy/ruby papillae spots scattered over the lower-to-mid blade
  const spotRandom = new SeededRandom(map.seed ^ 0x51a7c3);
  context.fillStyle = spotColor;
  for (let index = 0; index < 58; index += 1) {
    const axial = spotRandom.range(0.14, 0.64);
    const maxSpread = 0.68 * (1 - axial * 0.45);
    const across =
      (spotRandom.next() > 0.5 ? 1 : -1) * spotRandom.range(0.06, maxSpread);
    const px = (across + 1) * 0.5 * size;
    const py = axial * size;
    const radiusX = spotRandom.range(1.6, 3.2);
    const radiusY = spotRandom.range(2.4, 4.8);
    context.globalAlpha = spotRandom.range(0.75, 0.96);
    context.beginPath();
    context.ellipse(px, py, radiusX, radiusY, across * 0.2, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

export function createLilyTepal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: LILY_PETAL_AXIAL_SEGMENTS,
    acrossSegments: LILY_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeLilyTepalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      // Gentle throat AO and rim luminosity to accentuate 3D funnel depth
      const throatShade = 0.78 + 0.24 * smoothstep(Math.min(1, axial / 0.35));
      const rimLift = 1 + Math.abs(across) ** 2.2 * 0.06;
      const depthShade = 0.92 + 0.08 * depth;
      return Math.min(1.08, throatShade * rimLift * depthShade);
    },
    texture,
    emissiveColor: new Color(map.petalColor ?? "#f3edf2"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.05,
    roughness: 0.36,
    metalness: 0.02,
  });
}

export function createLilyLeaf(
  seed: number,
  index: number,
  lilyScale: number,
  isBouquet: boolean,
): Mesh {
  const axialSegments = 18;
  const acrossSegments = 8;
  const seedPhase = ((seed >>> 0) % 997) / 997;
  const angle = seedPhase * Math.PI * 2 + index * 2.39996;
  const directionX = Math.sin(angle);
  const directionZ = Math.cos(angle);
  const leafScale = lilyScale * (isBouquet ? 0.72 : 1);
  const startY = (0.08 - index * 0.42) * lilyScale;
  const length = (0.95 + (index % 2) * 0.14) * leafScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    const width =
      0.16 * leafScale * Math.sin(axial ** 0.75 * Math.PI) ** 0.82;
    const reach = 0.04 * lilyScale + length * axial;
    const archY =
      startY +
      (0.24 * Math.sin(axial * Math.PI * 0.78) - 0.36 * axial ** 2.1) *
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
      const shade = 0.72 + axial * 0.18 + (1 - Math.abs(across)) * 0.12;
      colors.push(0.15 * shade, 0.44 * shade, 0.18 * shade);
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
      emissive: "#0a240d",
      emissiveIntensity: 0.08,
      roughness: 0.44,
      side: DoubleSide,
    }),
  );
}

export function createLilyCenter(
  head: Group,
  map: FlowerMap,
  lilyScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x3b91a2);
  const ovaryColor = map.centerProfile?.color ?? "#9db84c";
  const filamentColor = map.petalThroatColor ?? "#d4e09b";
  const antherColor = map.centerProfile?.stamenColors[0] ?? "#cc4414";
  const stigmaColor = map.stigmaColor ?? "#dec0c8";

  const ovary = new Mesh(
    new CylinderGeometry(
      0.044 * lilyScale,
      0.06 * lilyScale,
      0.24 * lilyScale,
      8,
    ),
    new MeshStandardMaterial({
      color: ovaryColor,
      emissive: ovaryColor,
      emissiveIntensity: 0.08,
      roughness: 0.52,
    }),
  );
  ovary.position.y = -0.24 * lilyScale;
  head.add(ovary);

  // Central pistil: gently curving chartreuse style + 3-lobed stigma
  const styleLeanAngle = random.range(0, Math.PI * 2);
  const styleCurve = new THREECurve(
    new Vector3(0, -0.14 * lilyScale, 0),
    new Vector3(
      Math.cos(styleLeanAngle) * 0.02 * lilyScale,
      0.22 * lilyScale,
      -Math.sin(styleLeanAngle) * 0.02 * lilyScale,
    ),
    new Vector3(
      Math.cos(styleLeanAngle) * 0.06 * lilyScale,
      0.56 * lilyScale,
      -Math.sin(styleLeanAngle) * 0.06 * lilyScale,
    ),
    new Vector3(
      Math.cos(styleLeanAngle) * 0.1 * lilyScale,
      0.84 * lilyScale,
      -Math.sin(styleLeanAngle) * 0.1 * lilyScale,
    ),
  );
  const styleMaterial = new MeshStandardMaterial({
    color: filamentColor,
    emissive: filamentColor,
    emissiveIntensity: 0.08,
    roughness: 0.45,
  });
  const styleMesh = new Mesh(
    new TubeGeometry(styleCurve, 12, 0.022 * lilyScale, 7, false),
    styleMaterial,
  );
  head.add(styleMesh);

  const stigmaGroup = new Group();
  stigmaGroup.position.copy(styleCurve.getPoint(1));
  const stigmaMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.08,
    roughness: 0.5,
  });
  for (let lobe = 0; lobe < 3; lobe += 1) {
    const lobeAngle = (lobe * Math.PI * 2) / 3 + styleLeanAngle;
    const lobeMesh = new Mesh(
      new SphereGeometry(0.044 * lilyScale, 8, 6),
      stigmaMaterial,
    );
    lobeMesh.scale.set(1, 0.78, 1);
    lobeMesh.position.set(
      Math.cos(lobeAngle) * 0.03 * lilyScale,
      0.016 * lilyScale,
      -Math.sin(lobeAngle) * 0.03 * lilyScale,
    );
    stigmaGroup.add(lobeMesh);
  }
  head.add(stigmaGroup);

  // Six prominent curved stamens with versatile rust-orange anthers
  const antherMaterial = new MeshStandardMaterial({
    color: antherColor,
    emissive: antherColor,
    emissiveIntensity: 0.26,
    roughness: 0.56,
  });

  for (let index = 0; index < 6; index += 1) {
    const angle = map.petals[index]?.angle ?? (index * Math.PI) / 3;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const reach = random.range(0.38, 0.48) * lilyScale;
    const tipY = random.range(0.62, 0.76) * lilyScale;

    const filamentCurve = new THREECurve(
      new Vector3(
        cosA * 0.04 * lilyScale,
        -0.18 * lilyScale,
        -sinA * 0.04 * lilyScale,
      ),
      new Vector3(
        cosA * 0.14 * lilyScale,
        0.18 * lilyScale,
        -sinA * 0.14 * lilyScale,
      ),
      new Vector3(cosA * (reach * 0.76), tipY * 0.8, -sinA * (reach * 0.76)),
      new Vector3(cosA * reach, tipY, -sinA * reach),
    );
    const filament = new Mesh(
      new TubeGeometry(filamentCurve, 12, 0.015 * lilyScale, 6, false),
      styleMaterial,
    );
    head.add(filament);

    const anther = new Mesh(
      new SphereGeometry(0.062 * lilyScale, 10, 8),
      antherMaterial,
    );
    anther.scale.set(0.65, 2.35, 0.58);
    anther.position.copy(filamentCurve.getPoint(1));
    anther.rotation.order = "YXZ";
    anther.rotation.y = angle + random.range(-0.22, 0.22);
    anther.rotation.z = Math.PI * 0.42 + random.range(-0.14, 0.14);
    anther.rotation.x = random.range(-0.18, 0.18);
    head.add(anther);
  }

  return ovary;
}

export const lily3DBuilder: Flower3DBuilder = {
  referencePetalLength: LILY_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.34 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 5; i += 1) {
        group.add(createLilyLeaf(map.seed, i, scale, false));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const lilyTexture = createLilyTepalTexture(map);
    const petalMeshes: Mesh[] = [];
    for (const [petalIndex, petal] of map.petals.entries()) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createLilyTepal(
        petal,
        map,
        petalIndex % 2 === 1,
        lilyTexture,
      );
      head.add(petalMesh);
      petalMeshes.push(petalMesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createLilyCenter(head, map, scale),
};
