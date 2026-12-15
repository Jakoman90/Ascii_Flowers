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
  computePeonyPetalLocalPoint,
  PEONY_PETAL_ACROSS_SEGMENTS,
  PEONY_PETAL_AXIAL_SEGMENTS,
  PEONY_PETAL_REFERENCE_LENGTH,
  PEONY_WHORL_MAX_INDEX,
} from "./geometry.ts";

export function createPeonyPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the peony petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#b8293d");
  const mainColor = new Color(map.petalColor ?? "#f5c49b");
  const tipColor = new Color(map.petalTipColor ?? "#fdf0e2");
  const throatColor = new Color(map.petalThroatColor ?? "#7d1026");
  const veinColor = new Color(map.petalSpotColor ?? "#d96e68");
  const spotHex = map.petalSpotColor ?? "#d96e68";

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();
  const sheenTint = tipColor.clone().lerp(new Color("#ffffff"), 0.25);

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Layer 1: Silky main petal tone blending to luminous ruffled rim & apical edge
      working.copy(mainColor);
      const marginBlend = smoothRange(0.62, 0.94, absAcross) * smoothRange(0.22, 0.68, axial);
      const tipBlend = smoothRange(0.74, 0.96, axial);
      working.lerp(tipColor, Math.max(marginBlend * 0.82, tipBlend));

      // Layer 2: Feathered peony basal flare radiating upward from the claw
      const fanAngle = across / (0.28 + axial * 0.82);
      const flareFeather =
        0.5 +
        0.3 * Math.sin(fanAngle * 14) +
        0.2 * Math.cos(fanAngle * 27 + 0.7);
      const flareReach = 0.26 + 0.24 * flareFeather;
      const flareAxial =
        smoothRange(0.02, 0.1, axial) *
        (1 - smoothRange(flareReach * 0.55, flareReach, axial));
      const flareLateral = 1 - smoothRange(0.28, 0.82, absAcross);
      working.lerp(baseColor, clamp01(flareAxial * flareLateral * 1.05));

      // Layer 3: Fine radial silky venation & subtle crinkle sheen
      const veinWave = Math.abs(Math.sin(fanAngle * Math.PI * 10.5));
      const veinSharp = veinWave ** 6;
      const veinMask =
        veinSharp *
        smoothRange(0.08, 0.24, axial) *
        (1 - smoothRange(0.76, 0.96, axial)) *
        (1 - smoothRange(0.78, 0.98, absAcross));
      working.lerp(veinColor, veinMask * 0.26);

      const creaseSheen =
        (0.5 + 0.5 * Math.sin(across * Math.PI * 5)) *
        smoothRange(0.32, 0.85, axial) *
        0.1;
      working.lerp(sheenTint, creaseSheen);

      // Layer 4: Deep cupped claw/throat shadow
      const throatMask =
        (1 - smoothRange(0.03, 0.22, axial)) *
        (1 - smoothRange(0.2, 0.64, absAcross));
      working.lerp(throatColor, clamp01(throatMask * 1.08));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded delicate radial blush streaks & occasional crimson-rose flecks
  const streakRandom = new SeededRandom(map.seed ^ 0x6c4e29);
  context.strokeStyle = spotHex;
  context.lineCap = "round";
  for (let index = 0; index < 26; index += 1) {
    const startAcross = streakRandom.range(-0.55, 0.55);
    const startAxial = streakRandom.range(0.08, 0.34);
    const endAxial = Math.min(0.88, startAxial + streakRandom.range(0.22, 0.48));
    const endAcross = startAcross * streakRandom.range(1.15, 1.48);
    context.globalAlpha = streakRandom.range(0.08, 0.22);
    context.lineWidth = streakRandom.range(1.2, 3.4);
    context.beginPath();
    context.moveTo((startAcross + 1) * 0.5 * size, startAxial * size);
    context.lineTo((endAcross + 1) * 0.5 * size, endAxial * size);
    context.stroke();
  }

  context.fillStyle = map.petalBaseColor ?? "#b8293d";
  for (let index = 0; index < 14; index += 1) {
    const axial = streakRandom.range(0.72, 0.93);
    const across = streakRandom.range(-0.68, 0.68);
    context.globalAlpha = streakRandom.range(0.16, 0.36);
    context.beginPath();
    context.ellipse(
      (across + 1) * 0.5 * size,
      axial * size,
      streakRandom.range(1.2, 2.4),
      streakRandom.range(3.0, 6.5),
      across * 0.25,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

export function createPeonyPetal(
  petal: PetalParameters,
  map: FlowerMap,
  texture: CanvasTexture,
): Mesh {
  const whorlT = (petal.whorl ?? 0) / PEONY_WHORL_MAX_INDEX;
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl: (petal.whorl ?? 0) >= 2,
    axialSegments: PEONY_PETAL_AXIAL_SEGMENTS,
    acrossSegments: PEONY_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computePeonyPetalLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      // Deep shadow inside the multi-whorl cup + crisp luminous ruffled rim for ASCII legibility
      const cupAO = 0.68 + 0.34 * smoothstep(Math.min(1, axial / 0.44));
      const rimLift =
        1 +
        Math.abs(across) ** 2.0 * 0.08 +
        smoothRange(0.76, 1, axial) * (0.09 + 0.05 * whorlT);
      const depthShade = 0.88 + 0.14 * depth;
      return Math.min(1.12, cupAO * rimLift * depthShade);
    },
    texture,
    emissiveColor: new Color(map.petalColor ?? "#f5c49b"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.05,
    roughness: 0.42,
    metalness: 0.02,
  });
}

function createPeonyLeaflet(
  baseX: number,
  baseY: number,
  baseZ: number,
  angle: number,
  length: number,
  maxWidth: number,
  droop: number,
): Mesh {
  const axialSegments = 14;
  const acrossSegments = 6;
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let a = 0; a <= axialSegments; a += 1) {
    const axial = a / axialSegments;
    const width = maxWidth * Math.sin(axial ** 0.72 * Math.PI) ** 0.78;
    const reach = length * axial;
    const archY =
      (0.18 * Math.sin(axial * Math.PI * 0.8) - droop * axial ** 1.9) * length;

    for (let c = 0; c <= acrossSegments; c += 1) {
      const across = (c / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vCup = across * across * 0.04 * length;
      vertices.push(
        baseX + dirX * reach - dirZ * lateral,
        baseY + archY + vCup,
        baseZ + dirZ * reach + dirX * lateral,
      );
      const shade = 0.65 + axial * 0.22 + (1 - Math.abs(across)) * 0.14;
      colors.push(0.13 * shade, 0.36 * shade, 0.15 * shade);
    }
  }

  for (let a = 0; a < axialSegments; a += 1) {
    for (let c = 0; c < acrossSegments; c += 1) {
      const row = acrossSegments + 1;
      const cur = a * row + c;
      const next = cur + row;
      indices.push(cur, next, cur + 1, next, next + 1, cur + 1);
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
      emissive: "#081c0a",
      emissiveIntensity: 0.08,
      roughness: 0.38,
      side: DoubleSide,
    }),
  );
}

export function createPeonyLeafCluster(
  seed: number,
  index: number,
  peonyScale: number,
): Group {
  const cluster = new Group();
  const seedPhase = ((seed >>> 0) % 991) / 991;
  const mainAngle = seedPhase * Math.PI * 2 + index * 2.39996;
  const startY = (-0.18 - index * 0.56) * peonyScale;
  const petioleReach = 0.24 * peonyScale;
  const baseX = Math.sin(mainAngle) * petioleReach;
  const baseZ = Math.cos(mainAngle) * petioleReach;

  // Ternate peony leaf: 1 central leaflet + 2 lateral leaflets
  cluster.add(
    createPeonyLeaflet(
      baseX,
      startY,
      baseZ,
      mainAngle,
      0.92 * peonyScale,
      0.24 * peonyScale,
      0.34,
    ),
  );
  for (const side of [-1, 1]) {
    cluster.add(
      createPeonyLeaflet(
        baseX * 0.7,
        startY + 0.02 * peonyScale,
        baseZ * 0.7,
        mainAngle + side * 0.62,
        0.74 * peonyScale,
        0.2 * peonyScale,
        0.38,
      ),
    );
  }
  return cluster;
}

export function createPeonyCenter(
  head: Group,
  map: FlowerMap,
  peonyScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x2d8a71);
  const carpelColor = map.centerProfile?.color ?? "#5f7a32";
  const stamenColor = map.centerProfile?.stamenColors[0] ?? "#f5b81d";
  const stigmaColor = map.stigmaColor ?? "#b8143a";

  // 1. Thickened floral receptacle seated inside the corolla base
  const receptacle = new Mesh(
    new CylinderGeometry(
      0.16 * peonyScale,
      0.11 * peonyScale,
      0.16 * peonyScale,
      12,
    ),
    new MeshStandardMaterial({
      color: carpelColor,
      emissive: carpelColor,
      emissiveIntensity: 0.06,
      roughness: 0.58,
    }),
  );
  receptacle.position.y = -0.24 * peonyScale;
  head.add(receptacle);

  // 2. Calyx: 5 broad leathery olive-green sepals cradling the outer guard petals
  const sepalMaterial = new MeshStandardMaterial({
    color: "#4f6e28",
    emissive: "#1a2e0c",
    emissiveIntensity: 0.06,
    roughness: 0.56,
    side: DoubleSide,
  });
  for (let s = 0; s < 5; s += 1) {
    const sepalAngle = (s * Math.PI * 2) / 5 + random.range(-0.1, 0.1);
    const sepal = new Mesh(
      new SphereGeometry(0.24 * peonyScale, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
      sepalMaterial,
    );
    sepal.scale.set(0.85, 0.34, 1.32);
    sepal.position.set(
      Math.cos(sepalAngle) * 0.26 * peonyScale,
      -0.31 * peonyScale,
      -Math.sin(sepalAngle) * 0.26 * peonyScale,
    );
    sepal.rotation.order = "YXZ";
    sepal.rotation.y = sepalAngle + Math.PI * 0.5;
    sepal.rotation.x = 0.26;
    head.add(sepal);
  }

  // 3. Gynoecium: 4 free plump green carpels with recurved crimson-magenta stigmas
  const carpelMaterial = new MeshStandardMaterial({
    color: carpelColor,
    emissive: carpelColor,
    emissiveIntensity: 0.08,
    roughness: 0.5,
  });
  const stigmaMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.22,
    roughness: 0.44,
  });

  const carpelCount = 4;
  for (let c = 0; c < carpelCount; c += 1) {
    const angle = (c * Math.PI * 2) / carpelCount + random.range(-0.18, 0.18);
    const radius = 0.075 * peonyScale;
    const carpelGroup = new Group();
    carpelGroup.position.set(
      Math.cos(angle) * radius,
      -0.08 * peonyScale,
      -Math.sin(angle) * radius,
    );
    carpelGroup.rotation.order = "YXZ";
    carpelGroup.rotation.y = angle;
    carpelGroup.rotation.z = -0.18;

    const ovary = new Mesh(
      new SphereGeometry(0.068 * peonyScale, 8, 7),
      carpelMaterial,
    );
    ovary.scale.set(0.76, 1.48, 0.72);
    carpelGroup.add(ovary);

    const stigma = new Mesh(
      new SphereGeometry(0.044 * peonyScale, 7, 6),
      stigmaMaterial,
    );
    stigma.scale.set(1.35, 0.62, 0.72);
    stigma.position.set(0.025 * peonyScale, 0.11 * peonyScale, 0);
    stigma.rotation.z = -0.45;
    carpelGroup.add(stigma);

    head.add(carpelGroup);
  }

  // 4. Androecium: dense golden stamen boss arranged in 2 concentric rings (36 stamens)
  const filamentColor = new Color(stamenColor).lerp(new Color("#fff4c4"), 0.22);
  const filamentMaterial = new MeshStandardMaterial({
    color: filamentColor,
    emissive: filamentColor,
    emissiveIntensity: 0.14,
    roughness: 0.46,
  });
  const antherMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.28,
    roughness: 0.5,
  });

  const stamenRings = [
    { count: 14, baseR: 0.11, reachMin: 0.16, reachMax: 0.22, heightMin: 0.24, heightMax: 0.34 },
    { count: 22, baseR: 0.16, reachMin: 0.26, reachMax: 0.36, heightMin: 0.28, heightMax: 0.42 },
  ] as const;

  for (const [ringIndex, ring] of stamenRings.entries()) {
    for (let i = 0; i < ring.count; i += 1) {
      const angle =
        (i * Math.PI * 2) / ring.count +
        ringIndex * 0.21 +
        random.range(-0.08, 0.08);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const startR = ring.baseR * peonyScale;
      const reach = random.range(ring.reachMin, ring.reachMax) * peonyScale;
      const tipY = random.range(ring.heightMin, ring.heightMax) * peonyScale;

      const filamentCurve = new THREECurve(
        new Vector3(cosA * startR, -0.18 * peonyScale, -sinA * startR),
        new Vector3(
          cosA * (startR + (reach - startR) * 0.45),
          0.02 * peonyScale,
          -sinA * (startR + (reach - startR) * 0.45),
        ),
        new Vector3(
          cosA * (reach * 0.88),
          tipY * 0.78,
          -sinA * (reach * 0.88),
        ),
        new Vector3(cosA * reach, tipY, -sinA * reach),
      );
      const filament = new Mesh(
        new TubeGeometry(filamentCurve, 7, 0.011 * peonyScale, 5, false),
        filamentMaterial,
      );
      head.add(filament);

      const anther = new Mesh(
        new SphereGeometry(0.036 * peonyScale, 7, 6),
        antherMaterial,
      );
      anther.scale.set(0.55, 1.9, 0.52);
      anther.position.copy(filamentCurve.getPoint(1));
      anther.rotation.order = "YXZ";
      anther.rotation.y = angle + random.range(-0.3, 0.3);
      anther.rotation.z = random.range(-0.35, 0.35);
      anther.rotation.x = random.range(-0.25, 0.25);
      head.add(anther);
    }
  }

  return receptacle;
}

export const peony3DBuilder: Flower3DBuilder = {
  referencePetalLength: PEONY_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.32 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 3; i += 1) {
        group.add(createPeonyLeafCluster(map.seed, i, scale));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const peonyTexture = createPeonyPetalTexture(map);
    const petalMeshes: Mesh[] = [];
    for (const petal of map.petals) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createPeonyPetal(petal, map, peonyTexture);
      head.add(petalMesh);
      petalMeshes.push(petalMesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createPeonyCenter(head, map, scale),
};
