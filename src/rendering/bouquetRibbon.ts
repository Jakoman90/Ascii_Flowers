import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { STEM_BUNDLE_BASE_RADIUS, STEM_WAIST_RATIO } from "../flowers/bouquet/config.ts";
import { BOUQUET_BASE_HEIGHT, WORLD_SCALE } from "./threeHelpers.ts";

export interface BouquetRibbonOptions {
  /** World Y position where the ribbon wraps the gathered stems. */
  waistY?: number;
  /** Measured outer radius of the stem bundle at waistY (world units). */
  bundleRadius?: number;
}

/**
 * Builds a closed 3D satin ribbon strip swept along a 3D curve.
 * Unlike TubeGeometry, this keeps a flat wide ribbon cross-section with a soft
 * pillowed profile and optional dovetail V-notch at the end tip.
 */
function createRibbonStripGeometry(
  curve: CatmullRomCurve3,
  options: {
    lengthSegments: number;
    widthProfile: (t: number) => number;
    thickness: number;
    binormalHint: (t: number, tangent: Vector3) => Vector3;
    dovetailEnd?: boolean;
  },
): BufferGeometry {
  const { lengthSegments, widthProfile, thickness, binormalHint, dovetailEnd } = options;
  const widthSegments = 6;
  const ringVerts = widthSegments * 2; // top face (0..widthSegments) + bottom face back

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSegments; i += 1) {
    const t = i / lengthSegments;
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();

    const hint = binormalHint(t, tangent).clone();
    // Side vector (across ribbon width) orthogonal to tangent
    const side = new Vector3().crossVectors(tangent, hint);
    if (side.lengthSq() < 1e-6) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    // Normal vector (across ribbon thickness)
    const normal = new Vector3().crossVectors(side, tangent).normalize();

    const halfWidth = widthProfile(t) * 0.5;
    const halfThick = thickness * 0.5;

    for (let j = 0; j < ringVerts; j += 1) {
      // Perimeter around cross-section: top face left->right, bottom face right->left
      const isTop = j <= widthSegments;
      const uFrac = isTop
        ? j / widthSegments
        : (ringVerts - j) / widthSegments;
      const across = (uFrac - 0.5) * 2; // -1 .. +1

      // Soft pillowed edge profile
      const edgeArch = Math.sqrt(Math.max(0.08, 1 - across * across * 0.85));
      const nOffset = (isTop ? 1 : -1) * halfThick * edgeArch;

      // Optional dovetail V-notch at the very tip of hanging tails
      let notchBack = 0;
      if (dovetailEnd && t > 0.86) {
        const tipBlend = (t - 0.86) / 0.14;
        const centerFactor = 1 - Math.abs(across);
        notchBack = tipBlend * centerFactor * halfWidth * 1.15;
      }

      const px =
        center.x +
        side.x * (across * halfWidth) +
        normal.x * nOffset -
        tangent.x * notchBack;
      const py =
        center.y +
        side.y * (across * halfWidth) +
        normal.y * nOffset -
        tangent.y * notchBack;
      const pz =
        center.z +
        side.z * (across * halfWidth) +
        normal.z * nOffset -
        tangent.z * notchBack;

      positions.push(px, py, pz);
      uvs.push(uFrac, t);
    }
  }

  for (let i = 0; i < lengthSegments; i += 1) {
    const rowA = i * ringVerts;
    const rowB = (i + 1) * ringVerts;
    for (let j = 0; j < ringVerts; j += 1) {
      const nextJ = (j + 1) % ringVerts;
      const a = rowA + j;
      const b = rowA + nextJ;
      const c = rowB + nextJ;
      const d = rowB + j;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a helical satin ribbon wrap hugging the cylindrical stem bundle.
 */
function createWrapBandGeometry(
  radius: number,
  height: number,
  turns: number,
  thickness: number,
): BufferGeometry {
  const segments = 96;
  const points: Vector3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const angle = -Math.PI * 0.5 + t * Math.PI * 2 * turns;
    // Slight hourglass pinch right at the center of the wrap
    const waistFactor = 1 - Math.sin(t * Math.PI) * 0.05;
    const r = radius * waistFactor;
    const y = (t - 0.5) * height;
    points.push(new Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }
  const curve = new CatmullRomCurve3(points);
  const stripWidth = (height / Math.max(1, turns)) * 1.18;

  return createRibbonStripGeometry(curve, {
    lengthSegments: 100,
    widthProfile: () => stripWidth,
    thickness,
    binormalHint: (_t, tangent) => {
      // Point outward radially so the flat ribbon face lies tangent to the stem bundle
      const radial = new Vector3(-tangent.z, 0, tangent.x);
      return radial.lengthSq() > 1e-6 ? radial.normalize() : new Vector3(0, 0, 1);
    },
  });
}

/**
 * Builds one bow loop (left = -1, right = +1) emerging from the central knot.
 */
function createBowLoopGeometry(
  sideSign: -1 | 1,
  knotZ: number,
  scale: number,
): BufferGeometry {
  const s = sideSign;
  const points = [
    new Vector3(s * 0.04 * scale, 0.03 * scale, knotZ),
    new Vector3(s * 0.42 * scale, 0.34 * scale, knotZ + 0.14 * scale),
    new Vector3(s * 0.96 * scale, 0.38 * scale, knotZ + 0.06 * scale),
    new Vector3(s * 1.08 * scale, 0.04 * scale, knotZ - 0.1 * scale),
    new Vector3(s * 0.82 * scale, -0.26 * scale, knotZ - 0.04 * scale),
    new Vector3(s * 0.36 * scale, -0.18 * scale, knotZ + 0.04 * scale),
    new Vector3(s * 0.04 * scale, -0.04 * scale, knotZ - 0.01 * scale),
  ];
  const curve = new CatmullRomCurve3(points);

  return createRibbonStripGeometry(curve, {
    lengthSegments: 52,
    widthProfile: (t) => {
      // Narrow/pinched at the knot, full and plump along the outer ear of the bow
      const arch = Math.sin(t * Math.PI);
      return (0.14 + 0.3 * Math.pow(arch, 0.65)) * scale;
    },
    thickness: 0.055 * scale,
    binormalHint: (t) => {
      // Tilt the ribbon plane slightly forward/outward so the wide face catches key light
      const lift = Math.sin(t * Math.PI) * 0.25;
      return new Vector3(s * 0.18, lift, 1).normalize();
    },
  });
}

/**
 * Builds one hanging ribbon tail with a gentle wave and dovetail V-notch tip.
 */
function createBowTailGeometry(
  sideSign: -1 | 1,
  knotZ: number,
  scale: number,
  lengthMultiplier: number,
): BufferGeometry {
  const s = sideSign;
  const len = 1.48 * scale * lengthMultiplier;
  const points = [
    new Vector3(s * 0.06 * scale, -0.04 * scale, knotZ + 0.02 * scale),
    new Vector3(s * 0.22 * scale, -len * 0.28, knotZ + 0.16 * scale),
    new Vector3(s * 0.44 * scale, -len * 0.62, knotZ + 0.08 * scale),
    new Vector3(s * 0.56 * scale, -len * 0.86, knotZ + 0.2 * scale),
    new Vector3(s * 0.68 * scale, -len, knotZ + 0.14 * scale),
  ];
  const curve = new CatmullRomCurve3(points);

  return createRibbonStripGeometry(curve, {
    lengthSegments: 36,
    widthProfile: (t) => (0.14 + 0.18 * Math.min(1, t * 2.2)) * scale,
    thickness: 0.045 * scale,
    binormalHint: (t) =>
      new Vector3(s * 0.22, -0.1, 1 - t * 0.15).normalize(),
    dovetailEnd: true,
  });
}

/**
 * Creates a red satin ribbon wrapped around the stem pinch point of a bouquet,
 * complete with central knot, twin sculpted bow loops, and flowing dovetail tails.
 */
export function createBouquetRibbon(options: BouquetRibbonOptions = {}): Group {
  const ribbonGroup = new Group();
  ribbonGroup.name = "bouquet-ribbon";

  const defaultRadius = Math.max(
    0.26,
    STEM_BUNDLE_BASE_RADIUS * WORLD_SCALE * (0.68 + STEM_WAIST_RATIO * 0.45),
  );
  const bandRadius = Math.max(0.24, options.bundleRadius ?? defaultRadius);
  const waistY = options.waistY ?? BOUQUET_BASE_HEIGHT + 1.55;
  const bowScale = Math.max(0.88, Math.min(1.22, bandRadius * 2.55));

  ribbonGroup.position.set(0, waistY, 0);

  // Satin red materials: deeper crimson for the wrap/knot, brighter scarlet for loops & tails
  const wrapMaterial = new MeshStandardMaterial({
    color: new Color("#c8192a"),
    emissive: new Color("#8a0e1b"),
    emissiveIntensity: 0.3,
    roughness: 0.36,
    metalness: 0.08,
    side: DoubleSide,
  });

  const bowMaterial = new MeshStandardMaterial({
    color: new Color("#eb283a"),
    emissive: new Color("#a81424"),
    emissiveIntensity: 0.34,
    roughness: 0.3,
    metalness: 0.08,
    side: DoubleSide,
  });

  // 1. Helical satin wrap band hugging the gathered stems
  const wrapHeight = 0.62 * bowScale;
  const wrapMesh = new Mesh(
    createWrapBandGeometry(bandRadius + 0.04, wrapHeight, 2.35, 0.055),
    wrapMaterial,
  );
  wrapMesh.name = "ribbon-wrap";
  ribbonGroup.add(wrapMesh);

  // 2. Central knot cushion on the front (+Z) of the wrap
  const knotZ = bandRadius + 0.11;
  const knotGeo = new SphereGeometry(0.17 * bowScale, 16, 12);
  knotGeo.scale(1.25, 1.12, 0.78);
  const knotMesh = new Mesh(knotGeo, wrapMaterial);
  knotMesh.position.set(0, 0, knotZ);
  knotMesh.name = "ribbon-knot";
  ribbonGroup.add(knotMesh);

  // 3. Left & right bow loops
  const leftLoop = new Mesh(createBowLoopGeometry(-1, knotZ, bowScale), bowMaterial);
  leftLoop.name = "ribbon-loop-left";
  ribbonGroup.add(leftLoop);

  const rightLoop = new Mesh(createBowLoopGeometry(1, knotZ, bowScale), bowMaterial);
  rightLoop.name = "ribbon-loop-right";
  ribbonGroup.add(rightLoop);

  // 4. Flowing asymmetric tails with V-notched dovetail ends
  const leftTail = new Mesh(
    createBowTailGeometry(-1, knotZ, bowScale, 1.06),
    bowMaterial,
  );
  leftTail.name = "ribbon-tail-left";
  ribbonGroup.add(leftTail);

  const rightTail = new Mesh(
    createBowTailGeometry(1, knotZ, bowScale, 0.92),
    bowMaterial,
  );
  rightTail.name = "ribbon-tail-right";
  ribbonGroup.add(rightTail);

  return ribbonGroup;
}
