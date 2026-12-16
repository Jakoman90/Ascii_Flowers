import {
  Color,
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
  computeEucalyptusLeafLocalPoint,
  computeEucalyptusStemNode,
  EUCALYPTUS_PAIR_COUNT,
  EUCALYPTUS_PETAL_ACROSS_SEGMENTS,
  EUCALYPTUS_PETAL_AXIAL_SEGMENTS,
  EUCALYPTUS_PETAL_REFERENCE_LENGTH,
} from "./geometry.ts";

function buildNodeVector(
  pairIndex: number,
  eucScale: number,
  closure: number,
): Vector3 {
  const node = computeEucalyptusStemNode(pairIndex, eucScale, closure);
  return new Vector3(node.x, node.y, node.z);
}

/**
 * Compute cubic Bezier control points (C1, C2) so THREECurve passes exactly
 * through q1 at u=1/3 and q2 at u=2/3 between p0 and p3.
 */
function interpolateCubicBezier(
  p0: Vector3,
  q1: Vector3,
  q2: Vector3,
  p3: Vector3,
): { c1: Vector3; c2: Vector3 } {
  const c1 = new Vector3()
    .addScaledVector(p0, -5 / 6)
    .addScaledVector(q1, 3)
    .addScaledVector(q2, -1.5)
    .addScaledVector(p3, 1 / 3);
  const c2 = new Vector3()
    .addScaledVector(p0, 1 / 3)
    .addScaledVector(q1, -1.5)
    .addScaledVector(q2, 3)
    .addScaledVector(p3, -5 / 6);
  return { c1, c2 };
}

export function createEucalyptusLeafTexture(map: FlowerMap): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to create the eucalyptus leaf texture context.");
  }

  const baseColor = new Color(map.petalBaseColor ?? "#2B5B3F");
  const mainColor = new Color(map.petalColor ?? "#4E8A63");
  const tipColor = new Color(map.petalTipColor ?? "#9EC9AC");
  const midribColor = new Color(map.petalThroatColor ?? "#D6EDE0");
  const veinGlandColor = new Color(map.petalSpotColor ?? "#1E422D");
  const waxTintColor = new Color(map.stigmaColor ?? "#7EB092");

  const image = context.createImageData(size, size);
  const working = new Color();
  const srgbOut = new Color();
  const seedPhase = ((map.seed ^ 0x74c3b5) >>> 0) % 997;

  for (let y = 0; y < size; y += 1) {
    const axial = y / (size - 1);
    for (let x = 0; x < size; x += 1) {
      const across = (x / (size - 1)) * 2 - 1;
      const absAcross = Math.abs(across);

      // Layer 1: Deep botanical forest-sage base -> green lamina -> pale sage rim & tip
      working.copy(baseColor);
      working.lerp(mainColor, smoothRange(0.06, 0.36, axial));
      const rimMask =
        smoothRange(0.58, 0.92, absAcross) * smoothRange(0.14, 0.55, axial);
      const tipMask = smoothRange(0.72, 0.96, axial);
      working.lerp(tipColor, clamp01(Math.max(rimMask * 0.85, tipMask * 0.9)));

      // Layer 2: Soft epicuticular sage bloom mottling across the blade
      const waxWave =
        0.5 +
        0.28 * Math.sin(axial * 11.5 + across * 7.2 + seedPhase * 0.13) +
        0.22 * Math.cos(axial * 19.0 - across * 13.5 + seedPhase * 0.27);
      const waxMask =
        smoothRange(0.38, 0.86, waxWave) *
        smoothRange(0.08, 0.35, axial) *
        (1 - smoothRange(0.84, 0.98, absAcross));
      working.lerp(waxTintColor, clamp01(waxMask * 0.38));

      // Layer 3: Crisp pale sage midrib + arcuate pinnate lateral & intramarginal veins
      const midribMask =
        Math.exp(-((absAcross / 0.036) ** 2)) *
        (1 - smoothRange(0.76, 0.94, axial));
      const lateralPhase =
        (axial - 0.32 * absAcross ** 1.15) * Math.PI * 10.5;
      const lateralRib = Math.max(0, Math.cos(lateralPhase)) ** 10;
      const lateralZone =
        smoothRange(0.07, 0.2, absAcross) *
        (1 - smoothRange(0.72, 0.88, absAcross)) *
        smoothRange(0.08, 0.22, axial) *
        (1 - smoothRange(0.82, 0.95, axial));
      const intramarginalVein =
        Math.exp(-(((absAcross - 0.78) / 0.032) ** 2)) *
        smoothRange(0.16, 0.32, axial) *
        (1 - smoothRange(0.82, 0.94, axial));
      const secondaryVeinMask = clamp01(
        lateralRib * lateralZone * 0.55 + intramarginalVein * 0.36,
      );
      working.lerp(veinGlandColor, secondaryVeinMask * 0.34);
      working.lerp(
        midribColor,
        clamp01(midribMask * 0.88 + secondaryVeinMask * 0.14),
      );

      // Layer 4: Subtle petiole-base depth at blade insertion
      const baseDepth =
        (1 - smoothRange(0.0, 0.14, axial)) *
        (1 - smoothRange(0.18, 0.62, absAcross));
      working.lerp(veinGlandColor, clamp01(baseDepth * 0.42));

      working.getRGB(srgbOut, SRGBColorSpace);
      const offset = (y * size + x) * 4;
      image.data[offset] = Math.round(clamp01(srgbOut.r) * 255);
      image.data[offset + 1] = Math.round(clamp01(srgbOut.g) * 255);
      image.data[offset + 2] = Math.round(clamp01(srgbOut.b) * 255);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Layer 5: Seeded powdery sage mottling & translucent cineole oil-gland dots
  const glandRandom = new SeededRandom(map.seed ^ 0x74c3b5);

  context.fillStyle = map.stigmaColor ?? "#7EB092";
  for (let index = 0; index < 14; index += 1) {
    const px = glandRandom.range(0.18, 0.82) * size;
    const py = glandRandom.range(0.16, 0.84) * size;
    context.globalAlpha = glandRandom.range(0.08, 0.16);
    context.beginPath();
    context.ellipse(
      px,
      py,
      glandRandom.range(10, 22),
      glandRandom.range(8, 16),
      glandRandom.range(0, Math.PI),
      0,
      Math.PI * 2,
    );
    context.fill();
  }

  const darkGlandHex = map.petalSpotColor ?? "#1E422D";
  const brightGlandHex = map.petalThroatColor ?? "#D6EDE0";
  for (let index = 0; index < 56; index += 1) {
    const axial = glandRandom.range(0.1, 0.86);
    const maxSpread = 0.76 * Math.sin(axial * Math.PI * 0.92 + 0.12);
    const across =
      (glandRandom.next() > 0.5 ? 1 : -1) *
      glandRandom.range(0.07, Math.max(0.1, maxSpread));
    const px = (across + 1) * 0.5 * size;
    const py = axial * size;
    const radius = glandRandom.range(1.0, 1.8);

    context.fillStyle = darkGlandHex;
    context.globalAlpha = glandRandom.range(0.3, 0.52);
    context.beginPath();
    context.arc(px, py, radius * 1.25, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = brightGlandHex;
    context.globalAlpha = glandRandom.range(0.32, 0.6);
    context.beginPath();
    context.arc(px, py, radius * 0.6, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  return finalizeCanvasTexture(canvas);
}

export function createEucalyptusLeaf(
  petal: PetalParameters,
  map: FlowerMap,
  innerWhorl: boolean,
  texture: CanvasTexture,
): Mesh {
  return buildBotanicalPetalMesh({
    petal,
    innerWhorl,
    axialSegments: EUCALYPTUS_PETAL_AXIAL_SEGMENTS,
    acrossSegments: EUCALYPTUS_PETAL_ACROSS_SEGMENTS,
    computeLocalPoint: computeEucalyptusLeafLocalPoint,
    computeVertexShade: (axial, across, depth) => {
      // Gentle basal petiole AO + luminous leaf-edge lift for ASCII silhouette readability
      const baseShade = 0.84 + 0.18 * smoothstep(Math.min(1, axial / 0.28));
      const rimLift = 1 + Math.abs(across) ** 2.0 * 0.08;
      const tierShade = 0.92 + 0.08 * depth;
      return Math.min(1.08, baseShade * rimLift * tierShade);
    },
    texture,
    emissiveColor: new Color(map.petalColor ?? "#4E8A63"),
    emissiveIntensity: map.petalEmissiveIntensity ?? 0.05,
    roughness: 0.58,
    metalness: 0.02,
  });
}

export function createEucalyptusCenter(
  head: Group,
  map: FlowerMap,
  eucScale: number,
): Mesh {
  const random = new SeededRandom(map.seed ^ 0x1d8a73);
  const closure = map.petals[0]?.corollaClosure ?? 0.55;
  const rachisColor = map.centerProfile?.color ?? "#4A5D3F";
  const sproutColor = map.centerProfile?.stamenColors[0] ?? "#A8D49E";
  const waxColor = map.stigmaColor ?? "#7EB092";

  // 1. Slender arching rachis passing through all 8 nodes from pairIndex = -0.6 to 7.35
  const startIdx = -0.6;
  const endIdx = 7.35;
  const span = endIdx - startIdx;
  const p0 = buildNodeVector(startIdx, eucScale, closure);
  const q1 = buildNodeVector(startIdx + span / 3, eucScale, closure);
  const q2 = buildNodeVector(startIdx + (2 * span) / 3, eucScale, closure);
  const p3 = buildNodeVector(endIdx, eucScale, closure);
  const { c1, c2 } = interpolateCubicBezier(p0, q1, q2, p3);
  const rachisCurve = new THREECurve(p0, c1, c2, p3);

  const rachisMaterial = new MeshStandardMaterial({
    color: rachisColor,
    emissive: rachisColor,
    emissiveIntensity: 0.08,
    roughness: 0.72,
  });
  const rachis = new Mesh(
    new TubeGeometry(rachisCurve, 28, 0.022 * eucScale, 8, false),
    rachisMaterial,
  );
  head.add(rachis);

  // 2. Tiny node collars along the rachis
  const nodeColor = new Color(rachisColor).lerp(new Color(waxColor), 0.35);
  const nodeMaterial = new MeshStandardMaterial({
    color: nodeColor,
    emissive: nodeColor,
    emissiveIntensity: 0.07,
    roughness: 0.64,
  });

  for (let pairIndex = 0; pairIndex < EUCALYPTUS_PAIR_COUNT; pairIndex += 1) {
    const node = computeEucalyptusStemNode(pairIndex, eucScale, closure);
    const pairLeadPetal = map.petals[pairIndex * 2];
    const pairAngle = pairLeadPetal?.angle ?? pairIndex * Math.PI * 0.44;

    const collar = new Mesh(
      new SphereGeometry(0.028 * eucScale, 7, 5),
      nodeMaterial,
    );
    collar.scale.set(1.12, 0.78, 0.9);
    collar.position.set(node.x, node.y, node.z);
    collar.rotation.y = pairAngle;
    head.add(collar);
  }

  // 3. Thin short petioles joining every opposite leaf blade cleanly to its node
  const petioleMaterial = new MeshStandardMaterial({
    color: new Color(rachisColor).lerp(
      new Color(map.petalBaseColor ?? "#2B5B3F"),
      0.5,
    ),
    emissive: rachisColor,
    emissiveIntensity: 0.06,
    roughness: 0.64,
  });

  for (let index = 0; index < map.petals.length; index += 1) {
    const petal = map.petals[index];
    if (petal.visible === false) continue;
    const innerWhorl = index % 2 === 1;
    const pairIndex = Math.max(
      0,
      Math.min(
        EUCALYPTUS_PAIR_COUNT - 1,
        petal.whorl ?? (innerWhorl ? 3 : 1),
      ),
    );
    const tierNorm = pairIndex / (EUCALYPTUS_PAIR_COUNT - 1);
    const pairScale = 1.04 - tierNorm * 0.56;
    const node = computeEucalyptusStemNode(pairIndex, eucScale, closure);
    const cosA = Math.cos(petal.angle);
    const sinA = Math.sin(petal.angle);
    const petioleLen = 0.065 * pairScale * eucScale;

    const petioleCurve = new THREECurve(
      new Vector3(node.x, node.y, node.z),
      new Vector3(
        node.x + cosA * petioleLen * 0.35,
        node.y + 0.005 * pairScale * eucScale,
        node.z - sinA * petioleLen * 0.35,
      ),
      new Vector3(
        node.x + cosA * petioleLen * 0.7,
        node.y + 0.004 * pairScale * eucScale,
        node.z - sinA * petioleLen * 0.7,
      ),
      new Vector3(
        node.x + cosA * petioleLen,
        node.y,
        node.z - sinA * petioleLen,
      ),
    );
    const petiole = new Mesh(
      new TubeGeometry(petioleCurve, 6, 0.011 * eucScale, 6, false),
      petioleMaterial,
    );
    head.add(petiole);
  }

  // 4. Clean apical finish: two tiny pointed folded apical sprout tips (no bud cluster)
  const sproutMaterial = new MeshStandardMaterial({
    color: sproutColor,
    emissive: sproutColor,
    emissiveIntensity: 0.1,
    roughness: 0.56,
  });
  const topPairAngle =
    (map.petals[map.petals.length - 2]?.angle ?? 0) + Math.PI * 0.44;
  const apexTip = computeEucalyptusStemNode(endIdx, eucScale, closure);

  for (const side of [-1, 1]) {
    const angle = topPairAngle + (side < 0 ? Math.PI : 0);
    const sproutTip = new Mesh(
      new SphereGeometry(0.026 * eucScale, 6, 5),
      sproutMaterial,
    );
    sproutTip.scale.set(0.45, 1.9, 0.28);
    sproutTip.position.set(
      apexTip.x + Math.cos(angle) * 0.012 * eucScale,
      apexTip.y + 0.03 * eucScale,
      apexTip.z - Math.sin(angle) * 0.012 * eucScale,
    );
    sproutTip.rotation.order = "YXZ";
    sproutTip.rotation.y = angle + random.range(-0.08, 0.08);
    sproutTip.rotation.z = -0.22;
    head.add(sproutTip);
  }

  return rachis;
}

export const eucalyptus3DBuilder: Flower3DBuilder = {
  referencePetalLength: EUCALYPTUS_PETAL_REFERENCE_LENGTH,
  overrideSingleStemStartY: true,
  getNeckOffset: (scale) => 0.72 * scale,
  createPetals: (head, map, _geometryProfile) => {
    const texture = createEucalyptusLeafTexture(map);
    const leafMeshes: Mesh[] = [];
    for (const [index, petal] of map.petals.entries()) {
      if (petal.visible === false) continue;
      const mesh = createEucalyptusLeaf(petal, map, index % 2 === 1, texture);
      head.add(mesh);
      leafMeshes.push(mesh);
    }
    return leafMeshes;
  },
  createCenter: (head, map, scale) => createEucalyptusCenter(head, map, scale),
};
