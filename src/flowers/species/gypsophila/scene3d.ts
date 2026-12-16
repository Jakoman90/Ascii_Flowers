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
  computeGypsophilaBranchletTip,
  computeGypsophilaPetalLocalPoint,
  GYPSOPHILA_PETAL_ACROSS_SEGMENTS,
  GYPSOPHILA_PETAL_AXIAL_SEGMENTS,
  GYPSOPHILA_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

export function createGypsophilaPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the gypsophila petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#edefe8");
  const mainColor = new Color(map.petalColor ?? "#fcfcfa");
  const tipColor = new Color(map.petalTipColor ?? "#ffffff");
  const throatColor = new Color(map.petalThroatColor ?? "#e5ecc6");
  const stripeColor = new Color(map.petalSpotColor ?? "#354f38");
  const cleftTint = baseColor.clone().lerp(stripeColor, 0.14);

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const lobeAngle = 5 * across * Math.PI;
      const lobeWave = 0.5 + 0.5 * Math.cos(lobeAngle);
      const cleftMask = (1 - lobeWave) ** 2.2;

      // Layer 1: Radial snow/ivory/blush floret gradient from base to luminous rim
      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.14, 0.58, axial));
      const tipBlend = smoothRange(0.7, 0.96, axial) * (0.65 + 0.35 * lobeWave);
      working.lerp(tipColor, tipBlend);

      // Layer 2: 5 inter-petal cleft shadows & delicate double-whorl terrace shading
      const outerCleft = cleftMask * smoothRange(0.28, 0.85, axial);
      const innerWhorlShadow =
        Math.exp(-(((axial - 0.47) / 0.055) ** 2)) * (0.45 + 0.55 * cleftMask);
      working.lerp(cleftTint, clamp01(outerCleft * 0.42 + innerWhorlShadow * 0.35));

      // Layer 3: Pale chartreuse-ivory throat glow inside the floret cup
      const throatMask = 1 - smoothRange(0.03, 0.24, axial);
      working.lerp(throatColor, throatMask * 0.85);

      // Layer 4: Delicate radiating petal veins along each of the 5 petal centers
      const veinPulse = Math.max(0, Math.cos(lobeAngle)) ** 8;
      const veinAxial =
        smoothRange(0.12, 0.3, axial) * (1 - smoothRange(0.74, 0.94, axial));
      working.lerp(baseColor, veinPulse * veinAxial * 0.22);

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded luminous silky micro-highlights across petal lobes
  const fleckRandom = new SeededRandom(map.seed ^ 0x62a9d1);
  context.fillStyle = map.petalTipColor ?? "#ffffff";
  for (let index = 0; index < 24; index += 1) {
    const px = fleckRandom.range(0.08, 0.92) * size;
    const py = fleckRandom.range(0.32, 0.9) * size;
    context.globalAlpha = fleckRandom.range(0.18, 0.38);
    context.beginPath();
    context.ellipse(
      px,
      py,
      fleckRandom.range(1.4, 2.8),
      fleckRandom.range(2.0, 4.2),
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

function createGypsophilaPetal(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: GYPSOPHILA_PETAL_AXIAL_SEGMENTS,
    acrossSegments: GYPSOPHILA_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeGypsophilaPetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      // Soft cup throat AO + luminous double-whorl terrace & outer rim lift
      const throatShade = 0.82 + 0.2 * smoothstep(Math.min(1, axial / 0.32));
      const lobeCrest = 0.5 + 0.5 * Math.cos(5 * across * Math.PI);
      const rimLift = 1 + axial ** 1.4 * (0.04 + 0.04 * lobeCrest);
      const tierShade = 0.92 + 0.08 * depth;
      return Math.min(1.08, throatShade * rimLift * tierShade);
    },
    texture,
    emissiveColor: new Color(map.petalColor ?? "#fcfcfa"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.07,
    roughness: 0.42,
    metalness: 0.02,
  });
}

function createGypsophilaLeaf(
  seed: number,
  index: number,
  gypScale: number,
): Mesh {
  const axialSegments = 14;
  const acrossSegments = 5;
  const side = index % 2 === 0 ? 1 : -1;
  const pairIndex = Math.floor(index / 2);
  const seedPhase = ((seed >>> 0) % 997) / 997;
  // Opposite decussate linear-lanceolate stem leaves along lower stem
  const angle =
    seedPhase * Math.PI * 2 +
    pairIndex * (Math.PI * 0.5) +
    (side < 0 ? Math.PI : 0);
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const startY = (-0.36 - pairIndex * 0.44) * gypScale;
  const length = (0.72 + (pairIndex % 2) * 0.1) * gypScale;
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= axialSegments; axialIndex += 1) {
    const axial = axialIndex / axialSegments;
    // Narrow linear-lanceolate blade tapering to acute apex
    const width =
      0.046 * gypScale * Math.sin(axial ** 0.55 * Math.PI) ** 0.72 * (1 - 0.25 * axial);
    const reach = 0.024 * gypScale + length * axial;
    const archY =
      startY +
      (0.18 * Math.sin(axial * Math.PI * 0.72) - 0.12 * axial ** 2) * gypScale;

    for (let acrossIndex = 0; acrossIndex <= acrossSegments; acrossIndex += 1) {
      const across = (acrossIndex / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vGroove = across * across * 0.014 * gypScale;
      vertices.push(
        dirX * reach - dirZ * lateral,
        archY + vGroove,
        dirZ * reach + dirX * lateral,
      );
      const midveinLift = 1 + (1 - Math.abs(across)) * 0.14;
      const shade = (0.76 + 0.22 * axial) * midveinLift;
      colors.push(0.36 * shade, 0.5 * shade, 0.35 * shade);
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
      emissive: "#1a2819",
      emissiveIntensity: 0.08,
      roughness: 0.68,
      side: DoubleSide,
    }),
  );
}

function addFloretCalyxAndMicroParts(
  head: Group,
  tipPos: Vector3,
  tipNormal: Vector3,
  petalAngle: number,
  floretAngle: number,
  gypScale: number,
  scariousMaterial: MeshStandardMaterial,
  stripeMaterial: MeshStandardMaterial,
  antherMaterial: MeshStandardMaterial,
  stigmaMaterial: MeshStandardMaterial,
  random: SeededRandom,
): void {
  // Orient a local group so +Y aligns with tipNormal (outward panicle tilt direction)
  const floretGroup = new Group();
  floretGroup.position.copy(tipPos);
  floretGroup.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), tipNormal);

  // Campanulate scarious-white calyx bell directly underneath the floret cup
  const calyxHeight = 0.095 * gypScale;
  const calyx = new Mesh(
    new CylinderGeometry(
      0.044 * gypScale,
      0.016 * gypScale,
      calyxHeight,
      10,
      1,
      false,
    ),
    scariousMaterial,
  );
  calyx.position.y = -calyxHeight * 0.45;
  floretGroup.add(calyx);

  // 5 dark sage-green sepal rib stripes along the campanulate calyx walls
  for (let rib = 0; rib < 5; rib += 1) {
    const ribAngle = floretAngle + (rib * Math.PI * 2) / 5;
    const ribMesh = new Mesh(
      new CylinderGeometry(
        0.008 * gypScale,
        0.005 * gypScale,
        calyxHeight * 0.96,
        5,
      ),
      stripeMaterial,
    );
    const ribR = 0.028 * gypScale;
    ribMesh.position.set(
      Math.cos(ribAngle) * ribR,
      -calyxHeight * 0.44,
      -Math.sin(ribAngle) * ribR,
    );
    ribMesh.rotation.order = "YXZ";
    ribMesh.rotation.y = ribAngle;
    ribMesh.rotation.z = -0.26;
    floretGroup.add(ribMesh);
  }

  // Micro-stamens (5 tiny golden-cream anthers in floret throat) + twin style tips
  const stamenCount = 5;
  for (let s = 0; s < stamenCount; s += 1) {
    const sAngle = petalAngle + (s * Math.PI * 2) / stamenCount + random.range(-0.15, 0.15);
    const sRadius = random.range(0.022, 0.036) * gypScale;
    const anther = new Mesh(
      new SphereGeometry(0.013 * gypScale, 6, 5),
      antherMaterial,
    );
    anther.position.set(
      Math.cos(sAngle) * sRadius,
      0.036 * gypScale,
      -Math.sin(sAngle) * sRadius,
    );
    floretGroup.add(anther);
  }

  // Twin slender styles characteristic of Caryophyllaceae
  for (const styleSide of [-1, 1] as const) {
    const styleTip = new Mesh(
      new SphereGeometry(0.012 * gypScale, 5, 4),
      stigmaMaterial,
    );
    styleTip.scale.set(0.75, 1.75, 0.75);
    styleTip.position.set(
      styleSide * 0.012 * gypScale,
      0.045 * gypScale,
      0,
    );
    styleTip.rotation.z = -styleSide * 0.25;
    floretGroup.add(styleTip);
  }

  head.add(floretGroup);
}

export function createGypsophilaCenter(
  head: Group,
  map: FlowerMap,
  gypScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x2f8c4e);
  const stemColor = map.centerProfile?.color ?? "#6f8c68";
  const scariousColor = map.petalBaseColor ?? "#edefe8";
  const stripeColor = map.petalSpotColor ?? "#354f38";
  const antherColor = map.centerProfile?.stamenColors[0] ?? "#e8ce6b";
  const stigmaColor = map.stigmaColor ?? "#f5f7ed";

  const stemMaterial = new MeshStandardMaterial({
    color: stemColor,
    emissive: stemColor,
    emissiveIntensity: 0.1,
    roughness: 0.64,
  });
  const scariousMaterial = new MeshStandardMaterial({
    color: scariousColor,
    emissive: scariousColor,
    emissiveIntensity: 0.06,
    roughness: 0.54,
  });
  const stripeMaterial = new MeshStandardMaterial({
    color: stripeColor,
    emissive: stripeColor,
    emissiveIntensity: 0.08,
    roughness: 0.62,
  });
  const antherMaterial = new MeshStandardMaterial({
    color: antherColor,
    emissive: antherColor,
    emissiveIntensity: 0.24,
    roughness: 0.44,
  });
  const stigmaMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.12,
    roughness: 0.45,
  });

  // 1. Slender pale sage-green main panicle rachis up to the apical fork
  const visiblePetals = map.petals.filter((p) => p.visible !== false);
  const tips = visiblePetals.map((petal) => {
    const closure = petal.corollaClosure ?? 0.55;
    const tip = computeGypsophilaBranchletTip(petal, closure);
    const cosA = Math.cos(petal.angle);
    const sinA = Math.sin(petal.angle);
    const tipNormal = new Vector3(
      Math.sin(tip.tilt) * cosA,
      Math.cos(tip.tilt),
      -Math.sin(tip.tilt) * sinA,
    ).normalize();
    return {
      petal,
      tip,
      pos: new Vector3(tip.x, tip.y, tip.z),
      normal: tipNormal,
    };
  });

  const highestForkY =
    tips.length > 0
      ? Math.max(...tips.map((t) => t.pos.y)) - 0.34 * gypScale
      : 0.8 * gypScale;

  const rachisCurve = new THREECurve(
    new Vector3(0, -0.24 * gypScale, 0),
    new Vector3(
      random.range(-0.02, 0.02) * gypScale,
      0.16 * gypScale,
      random.range(-0.02, 0.02) * gypScale,
    ),
    new Vector3(
      random.range(-0.02, 0.02) * gypScale,
      0.52 * gypScale,
      random.range(-0.02, 0.02) * gypScale,
    ),
    new Vector3(0, Math.max(0.2 * gypScale, highestForkY), 0),
  );
  const rachisMesh = new Mesh(
    new TubeGeometry(rachisCurve, 16, 0.021 * gypScale, 6, false),
    stemMaterial,
  );
  head.add(rachisMesh);

  // 2. Dichasial branching forks & filiform pedicels terminating cleanly at exact tips
  for (let i = 0; i < tips.length; i += 2) {
    const first = tips[i];
    const second = tips[i + 1];

    if (second) {
      const avgPos = first.pos.clone().add(second.pos).multiplyScalar(0.5);
      const minY = Math.min(first.pos.y, second.pos.y);
      const forkPos = new Vector3(
        avgPos.x * 0.54,
        Math.max(-0.08 * gypScale, minY - 0.24 * gypScale),
        avgPos.z * 0.54,
      );
      const stemOriginY = Math.max(-0.18 * gypScale, forkPos.y - 0.22 * gypScale);
      const stemT = clamp01(
        (stemOriginY - -0.24 * gypScale) /
          Math.max(0.1 * gypScale, highestForkY - -0.24 * gypScale),
      );
      const stemAnchor = rachisCurve.getPoint(stemT);

      // Primary lateral branch from rachis to dichasial fork node
      const primaryCurve = new THREECurve(
        stemAnchor,
        stemAnchor.clone().lerp(forkPos, 0.42).add(new Vector3(0, 0.04 * gypScale, 0)),
        stemAnchor.clone().lerp(forkPos, 0.78),
        forkPos,
      );
      head.add(
        new Mesh(
          new TubeGeometry(primaryCurve, 8, 0.014 * gypScale, 5, false),
          stemMaterial,
        ),
      );

      // Swollen node joint at the dichasial fork
      const nodeMesh = new Mesh(
        new SphereGeometry(0.02 * gypScale, 6, 5),
        stemMaterial,
      );
      nodeMesh.scale.set(1, 1.25, 1);
      nodeMesh.position.copy(forkPos);
      head.add(nodeMesh);

      // Two filiform pedicels from fork node to exact branchlet tips
      for (const entry of [first, second]) {
        const pedicelEnd = entry.pos
          .clone()
          .addScaledVector(entry.normal, -0.04 * gypScale);
        const mid = forkPos.clone().lerp(pedicelEnd, 0.52);
        mid.y -= 0.04 * gypScale;
        const pedicelCurve = new THREECurve(
          forkPos,
          forkPos.clone().lerp(mid, 0.65),
          mid.clone().lerp(pedicelEnd, 0.55),
          pedicelEnd,
        );
        head.add(
          new Mesh(
            new TubeGeometry(pedicelCurve, 10, 0.01 * gypScale, 5, false),
            stemMaterial,
          ),
        );
      }
    } else {
      // Fallback single branchlet pedicel
      const stemAnchor = rachisCurve.getPoint(0.6);
      const pedicelEnd = first.pos
        .clone()
        .addScaledVector(first.normal, -0.04 * gypScale);
      const pedicelCurve = new THREECurve(
        stemAnchor,
        stemAnchor.clone().lerp(pedicelEnd, 0.4),
        stemAnchor.clone().lerp(pedicelEnd, 0.75),
        pedicelEnd,
      );
      head.add(
        new Mesh(
          new TubeGeometry(pedicelCurve, 10, 0.01 * gypScale, 5, false),
          stemMaterial,
        ),
      );
    }
  }

  // 3. Striped campanulate calyx cups, micro-stamens & twin styles at every branchlet tip
  for (const entry of tips) {
    addFloretCalyxAndMicroParts(
      head,
      entry.pos,
      entry.normal,
      entry.petal.angle,
      entry.petal.noiseOffset * 0.5,
      entry.tip.gypScale,
      scariousMaterial,
      stripeMaterial,
      antherMaterial,
      stigmaMaterial,
      random,
    );
  }

  return rachisMesh;
}

export const gypsophila3DBuilder: Flower3DBuilder = {
  referencePetalLength: GYPSOPHILA_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.2 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 6; i += 1) {
        group.add(createGypsophilaLeaf(map.seed, i, scale));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const texture = createGypsophilaPetalTexture(map);
    const petalMeshes: Mesh[] = [];
    for (const [index, petal] of map.petals.entries()) {
      if (petal.visible === false) continue;
      const mesh = createGypsophilaPetal(petal, map, index % 2 === 1, texture);
      head.add(mesh);
      petalMeshes.push(mesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createGypsophilaCenter(head, map, scale),
};
