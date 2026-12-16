import {
  BufferGeometry,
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
import type { CanvasTexture } from "three";
import {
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
  computeRanunculusPetalLocalPoint,
  RANUNCULUS_PETAL_ACROSS_SEGMENTS,
  RANUNCULUS_PETAL_AXIAL_SEGMENTS,
  RANUNCULUS_PETAL_REFERENCE_LENGTH,
  RANUNCULUS_WHORL_MAX_INDEX,
} from "./geometry.ts";

export function createRanunculusPetalTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the ranunculus petal texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#e08900");
  const mainColor = new Color(map.petalColor ?? "#ffbc05");
  const tipColor = new Color(map.petalTipColor ?? "#fff185");
  const throatColor = new Color(map.petalThroatColor ?? "#8a4200");
  const veinColor = new Color(map.petalSpotColor ?? "#cc7400");
  const spotHex = map.petalSpotColor ?? "#cc7400";

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();
  const sheenTint = tipColor.clone().lerp(new Color("#ffffff"), 0.18);

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Layer 1: Deep crevice-to-lamina transition (base -> main) + crisp luminous upper rim band
      // The sharp bright rim band on axial 0.82..1.0 defines every concentric ring clearly in 3D & ASCII!
      working.copy(baseColor);
      const bodyBlend = smoothRange(0.24, 0.68, axial);
      working.lerp(mainColor, bodyBlend);

      const upperRimBand = smoothRange(0.84, 0.98, axial);
      const sharpEdgeHalo = smoothRange(0.93, 1.0, axial) * 0.3;
      const lateralRim =
        smoothRange(0.74, 0.97, absAcross) * smoothRange(0.48, 0.86, axial) * 0.36;
      working.lerp(tipColor, clamp01(Math.max(upperRimBand * 0.86, lateralRim)));
      working.lerp(sheenTint, sharpEdgeHalo);

      // Layer 2: Fine fan-shaped silky striations (characteristic translucent crepe venation of Ranunculus)
      const fanAngle = across / (0.22 + axial * 0.88);
      const fineVeins = Math.abs(Math.sin(fanAngle * Math.PI * 16)) ** 5;
      const microCrepe = Math.abs(Math.sin(fanAngle * Math.PI * 31 + 0.4)) ** 4;
      const veinMask =
        (fineVeins * 0.65 + microCrepe * 0.35) *
        smoothRange(0.18, 0.38, axial) *
        (1 - smoothRange(0.86, 0.98, axial));
      working.lerp(veinColor, veinMask * 0.28);

      // Layer 3: Subtle translucent backlit glow just below the upper rim
      const backlitGlow =
        smoothRange(0.68, 0.88, axial) *
        (1 - smoothRange(0.92, 1.0, axial)) *
        (1 - absAcross * 0.35) *
        0.12;
      working.lerp(sheenTint, backlitGlow);

      // Layer 4: Deep shadowed interior canyon & basal nectariferous pit (creates dark gap between whorls)
      const canyonShadow = 1 - smoothRange(0.06, 0.48, axial);
      working.lerp(throatColor, clamp01(canyonShadow * 0.96));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded delicate radial papery fiber streaks
  const streakRandom = new SeededRandom(map.seed ^ 0x7a3d51);
  context.strokeStyle = spotHex;
  context.lineCap = "round";
  for (let index = 0; index < 32; index += 1) {
    const startAcross = streakRandom.range(-0.55, 0.55);
    const startAxial = streakRandom.range(0.14, 0.42);
    const endAxial = Math.min(0.92, startAxial + streakRandom.range(0.24, 0.46));
    const endAcross = startAcross * streakRandom.range(1.12, 1.44);
    context.globalAlpha = streakRandom.range(0.06, 0.16);
    context.lineWidth = streakRandom.range(0.9, 2.2);
    context.beginPath();
    context.moveTo((startAcross + 1) * 0.5 * size, startAxial * size);
    context.lineTo((endAcross + 1) * 0.5 * size, endAxial * size);
    context.stroke();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

export function createRanunculusPetal(
  petal: PetalParameters,
  map: FlowerMap,
  texture: CanvasTexture,
): Mesh {
  const whorlIndex = petal.whorl ?? 0;
  const innerT = whorlIndex / RANUNCULUS_WHORL_MAX_INDEX;
  const innerWhorl = whorlIndex >= 5;
  const closure = petal.corollaClosure ?? 0.55;
  const cosA = Math.cos(petal.angle);
  const sinA = Math.sin(petal.angle);

  // Innermost 3 whorls pick up a subtle natural heart tint (chartreuse-green / warm cream undertone)
  const heartTintColor = new Color(map.stigmaColor ?? "#a4c93e").lerp(
    new Color(map.petalTipColor ?? "#ffffff"),
    0.58,
  );
  const heartWeight = innerT ** 2.6 * 0.24;

  const vertices: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let axialIndex = 0; axialIndex <= RANUNCULUS_PETAL_AXIAL_SEGMENTS; axialIndex += 1) {
    const axial = axialIndex / RANUNCULUS_PETAL_AXIAL_SEGMENTS;
    for (let acrossIndex = 0; acrossIndex <= RANUNCULUS_PETAL_ACROSS_SEGMENTS; acrossIndex += 1) {
      const across = (acrossIndex / RANUNCULUS_PETAL_ACROSS_SEGMENTS) * 2 - 1;
      const local = computeRanunculusPetalLocalPoint(
        axial,
        across,
        petal,
        innerWhorl,
        closure,
      );

      vertices.push(
        local.radial * cosA + local.lateral * sinA,
        local.height,
        -local.radial * sinA + local.lateral * cosA,
      );
      uvs.push((across + 1) * 0.5, axial);

      // Strong baked crevice AO between concentric shells + crisp luminous upper rim
      // Because Three.js lights have no self-shadowing, this luminance separation is what makes
      // all 10 concentric layers read cleanly in both WebGL and ASCII!
      const creviceAO = 0.42 + 0.58 * smoothstep(Math.min(1, axial / 0.76));
      const rimHighlight =
        1 +
        smoothRange(0.84, 0.99, axial) * (0.18 + 0.06 * innerT) +
        Math.abs(across) ** 2.4 * smoothRange(0.58, 0.92, axial) * 0.05;
      // Subtle alternating ring depth contrast so concentric arcs separate effortlessly
      const ringCadence = whorlIndex % 2 === 0 ? 0.97 : 1.03;
      const depthLift = 0.92 + 0.1 * petal.depth;
      const shade = Math.min(1.16, creviceAO * rimHighlight * ringCadence * depthLift);

      // Mix a delicate warm/chartreuse tint only in the very innermost tight heart whorls
      const r = shade * (1 - heartWeight + heartWeight * (0.78 + 0.32 * heartTintColor.r));
      const g = shade * (1 - heartWeight + heartWeight * (0.78 + 0.32 * heartTintColor.g));
      const b = shade * (1 - heartWeight + heartWeight * (0.78 + 0.32 * heartTintColor.b));
      colors.push(r, g, b);
    }
  }

  for (let axialIndex = 0; axialIndex < RANUNCULUS_PETAL_AXIAL_SEGMENTS; axialIndex += 1) {
    for (let acrossIndex = 0; acrossIndex < RANUNCULUS_PETAL_ACROSS_SEGMENTS; acrossIndex += 1) {
      const row = RANUNCULUS_PETAL_ACROSS_SEGMENTS + 1;
      const current = axialIndex * row + acrossIndex;
      const next = current + row;
      indices.push(current, next, current + 1, next, next + 1, current + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return new Mesh(
    geometry,
    new MeshStandardMaterial({
      map: texture,
      vertexColors: true,
      emissive: new Color(map.petalColor ?? "#ffbc05"),
      emissiveIntensity: map.petalEmissiveIntensity ?? 0.05,
      roughness: 0.44,
      metalness: 0.01,
      side: DoubleSide,
    }),
  );
}

function createRanunculusLeaflet(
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
    const lobeWave = 1 + 0.2 * Math.sin(axial * Math.PI * 3.5);
    const width =
      maxWidth * Math.sin(axial ** 0.7 * Math.PI) ** 0.78 * lobeWave;
    const reach = length * axial;
    const archY =
      (0.15 * Math.sin(axial * Math.PI * 0.82) - droop * axial ** 1.85) * length;

    for (let c = 0; c <= acrossSegments; c += 1) {
      const across = (c / acrossSegments) * 2 - 1;
      const lateral = width * across;
      const vCup = across * across * 0.035 * length;
      vertices.push(
        baseX + dirX * reach - dirZ * lateral,
        baseY + archY + vCup,
        baseZ + dirZ * reach + dirX * lateral,
      );
      const shade = 0.66 + axial * 0.22 + (1 - Math.abs(across)) * 0.14;
      colors.push(0.16 * shade, 0.42 * shade, 0.15 * shade);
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
      emissive: "#0c220a",
      emissiveIntensity: 0.08,
      roughness: 0.48,
      side: DoubleSide,
    }),
  );
}

export function createRanunculusLeafCluster(
  seed: number,
  index: number,
  ranunculusScale: number,
): Group {
  const cluster = new Group();
  const seedPhase = ((seed >>> 0) % 977) / 977;
  const mainAngle = seedPhase * Math.PI * 2 + index * 2.39996;
  const startY = (-0.52 - index * 0.62) * ranunculusScale;
  const petioleReach = 0.18 * ranunculusScale;
  const baseX = Math.sin(mainAngle) * petioleReach;
  const baseZ = Math.cos(mainAngle) * petioleReach;

  cluster.add(
    createRanunculusLeaflet(
      baseX,
      startY,
      baseZ,
      mainAngle,
      0.78 * ranunculusScale,
      0.19 * ranunculusScale,
      0.34,
    ),
  );
  for (const side of [-1, 1]) {
    cluster.add(
      createRanunculusLeaflet(
        baseX * 0.7,
        startY + 0.02 * ranunculusScale,
        baseZ * 0.7,
        mainAngle + side * 0.68,
        0.62 * ranunculusScale,
        0.16 * ranunculusScale,
        0.38,
      ),
    );
  }
  return cluster;
}

export function createRanunculusCenter(
  head: Group,
  map: FlowerMap,
  ranunculusScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x4b7e19);
  const coreColor = map.centerProfile?.color ?? "#668c22";
  const stamenColor = map.centerProfile?.stamenColors[0] ?? "#2c3316";
  const stigmaColor = map.stigmaColor ?? "#a4c93e";

  // 1. Conical floral receptacle seated cleanly underneath the nested petal globe
  const receptacle = new Mesh(
    new CylinderGeometry(
      0.2 * ranunculusScale,
      0.1 * ranunculusScale,
      0.2 * ranunculusScale,
      12,
    ),
    new MeshStandardMaterial({
      color: "#4a7326",
      emissive: "#162909",
      emissiveIntensity: 0.06,
      roughness: 0.56,
    }),
  );
  receptacle.position.y = -0.38 * ranunculusScale;
  head.add(receptacle);

  // 2. Calyx: 5 pointed, slightly reflexed green sepals peeking from beneath the round globe
  const sepalMaterial = new MeshStandardMaterial({
    color: "#527d2b",
    emissive: "#1b300d",
    emissiveIntensity: 0.06,
    roughness: 0.56,
    side: DoubleSide,
  });
  for (let s = 0; s < 5; s += 1) {
    const sepalAngle = (s * Math.PI * 2) / 5 + random.range(-0.1, 0.1);
    const sepal = new Mesh(
      new ConeGeometry(0.11 * ranunculusScale, 0.34 * ranunculusScale, 6, 1),
      sepalMaterial,
    );
    sepal.scale.set(1.1, 1, 0.28);
    sepal.position.set(
      Math.cos(sepalAngle) * 0.32 * ranunculusScale,
      -0.44 * ranunculusScale,
      -Math.sin(sepalAngle) * 0.32 * ranunculusScale,
    );
    sepal.rotation.order = "YXZ";
    sepal.rotation.y = sepalAngle + Math.PI * 0.5;
    sepal.rotation.x = 1.92; // reflexed outward & slightly down like photos 1 & 3
    head.add(sepal);
  }

  // 3. Tight green conical carpel eye (gynoecium) recessed inside the innermost petal vortex
  const eyeY = 0.42 * ranunculusScale;
  const carpelCore = new Mesh(
    new ConeGeometry(0.088 * ranunculusScale, 0.15 * ranunculusScale, 10, 1),
    new MeshStandardMaterial({
      color: coreColor,
      emissive: coreColor,
      emissiveIntensity: 0.1,
      roughness: 0.48,
    }),
  );
  carpelCore.position.y = eyeY + 0.06 * ranunculusScale;
  head.add(carpelCore);

  // Spiraled carpellary beads along the green conical eye
  const carpelBeadMaterial = new MeshStandardMaterial({
    color: stigmaColor,
    emissive: stigmaColor,
    emissiveIntensity: 0.12,
    roughness: 0.46,
  });
  const carpelCount = 14;
  for (let i = 0; i < carpelCount; i += 1) {
    const t = (i + 0.5) / carpelCount;
    const angle = i * 2.39996;
    const coneRadius = 0.085 * (1 - t * 0.72) * ranunculusScale;
    const bead = new Mesh(
      new SphereGeometry(0.018 * ranunculusScale, 6, 5),
      carpelBeadMaterial,
    );
    bead.position.set(
      Math.cos(angle) * coneRadius,
      eyeY + (0.01 + t * 0.11) * ranunculusScale,
      Math.sin(angle) * coneRadius,
    );
    head.add(bead);
  }

  // 4. Compact dark ring of 18 tiny micro-anthers tucked strictly around the base of the green eye
  // Creates the dark pinhole shadow rim visible in the magenta & blush photos without protruding
  const antherMaterial = new MeshStandardMaterial({
    color: stamenColor,
    emissive: stamenColor,
    emissiveIntensity: 0.06,
    roughness: 0.62,
  });
  const stamenCount = 18;
  for (let i = 0; i < stamenCount; i += 1) {
    const angle = (i * Math.PI * 2) / stamenCount + random.range(-0.08, 0.08);
    const radius = random.range(0.095, 0.122) * ranunculusScale;
    const anther = new Mesh(
      new SphereGeometry(0.02 * ranunculusScale, 6, 5),
      antherMaterial,
    );
    anther.scale.set(0.85, 1.35, 0.75);
    anther.position.set(
      Math.cos(angle) * radius,
      eyeY + random.range(0.0, 0.03) * ranunculusScale,
      -Math.sin(angle) * radius,
    );
    head.add(anther);
  }

  return receptacle;
}

export const ranunculus3DBuilder: Flower3DBuilder = {
  referencePetalLength: RANUNCULUS_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.42 * scale,
  createLeaves: (group, map, scale, isBouquet) => {
    if (!isBouquet) {
      for (let i = 0; i < 3; i += 1) {
        group.add(createRanunculusLeafCluster(map.seed, i, scale));
      }
    }
  },
  createPetals: (head, map, _geometryProfile) => {
    const ranunculusTexture = createRanunculusPetalTexture(map);
    const petalMeshes: Mesh[] = [];
    for (const petal of map.petals) {
      if (petal.visible === false) {
        continue;
      }
      const petalMesh = createRanunculusPetal(petal, map, ranunculusTexture);
      head.add(petalMesh);
      petalMeshes.push(petalMesh);
    }
    return petalMeshes;
  },
  createCenter: (head, map, scale) => createRanunculusCenter(head, map, scale),
};
