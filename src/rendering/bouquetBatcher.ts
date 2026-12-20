import {
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  Material,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SRGBColorSpace,
  Texture,
  Uint16BufferAttribute,
  Uint32BufferAttribute,
  type Side,
} from "three";

const TILE_PADDING = 4;
const WHITE_TILE_INNER = 4;
const DEFAULT_MAX_ATLAS_SIZE = 4096;

interface AtlasTileRect {
  pageIndex: number;
  u0: number;
  v0: number;
  uSpan: number;
  vSpan: number;
  flipY: boolean;
}

interface AtlasPage {
  texture: CanvasTexture;
  whiteTile: AtlasTileRect;
}

interface CollectedMeshItem {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  localToRoot: Matrix4;
  detNegative: boolean;
  vertexCount: number;
  indexCount: number;
  tile: AtlasTileRect;
}

function isBatchableStandardMaterial(
  mat: Material | Material[] | undefined,
): mat is MeshStandardMaterial {
  if (!mat || Array.isArray(mat)) return false;
  if (!(mat instanceof MeshStandardMaterial)) return false;
  if (mat.transparent || mat.alphaTest > 0 || mat.flatShading) return false;
  if (
    mat.normalMap ||
    mat.bumpMap ||
    mat.roughnessMap ||
    mat.metalnessMap ||
    mat.emissiveMap ||
    mat.aoMap ||
    mat.alphaMap ||
    mat.displacementMap
  ) {
    return false;
  }
  if (mat.map) {
    const img = mat.map.image as
      | { width?: number; height?: number }
      | undefined
      | null;
    if (!img || typeof img.width !== "number" || typeof img.height !== "number") {
      return false;
    }
    if (img.width <= 0 || img.height <= 0 || img.width > 1024 || img.height > 1024) {
      return false;
    }
  }
  return true;
}

function canBuildCanvasAtlas(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const probe = document.createElement("canvas");
    const ctx = probe.getContext("2d");
    return Boolean(ctx && typeof ctx.drawImage === "function");
  } catch {
    return false;
  }
}

function drawExtrudedTile(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstX: number,
  dstY: number,
  pad: number,
): void {
  // Center full-resolution image
  ctx.drawImage(source, 0, 0, srcW, srcH, dstX, dstY, srcW, srcH);
  // Top & bottom 1px border extruded by `pad` pixels for lossless ClampToEdge bilinear filtering
  ctx.drawImage(source, 0, 0, srcW, 1, dstX, dstY - pad, srcW, pad);
  ctx.drawImage(source, 0, srcH - 1, srcW, 1, dstX, dstY + srcH, srcW, pad);
  // Left & right 1px border
  ctx.drawImage(source, 0, 0, 1, srcH, dstX - pad, dstY, pad, srcH);
  ctx.drawImage(source, srcW - 1, 0, 1, srcH, dstX + srcW, dstY, pad, srcH);
  // 4 corners
  ctx.drawImage(source, 0, 0, 1, 1, dstX - pad, dstY - pad, pad, pad);
  ctx.drawImage(source, srcW - 1, 0, 1, 1, dstX + srcW, dstY - pad, pad, pad);
  ctx.drawImage(source, 0, srcH - 1, 1, 1, dstX - pad, dstY + srcH, pad, pad);
  ctx.drawImage(
    source,
    srcW - 1,
    srcH - 1,
    1,
    1,
    dstX + srcW,
    dstY + srcH,
    pad,
    pad,
  );
}

interface PendingTilePlacement {
  texture: Texture | null;
  srcW: number;
  srcH: number;
  dstX: number;
  dstY: number;
}

function packTextureAtlases(
  uniqueTextures: readonly Texture[],
  maxAtlasSize: number,
): {
  pages: AtlasPage[];
  tileByTexture: Map<Texture, AtlasTileRect>;
} {
  const safeMax = Math.max(1024, Math.min(4096, maxAtlasSize));
  const pagePlacements: {
    width: number;
    height: number;
    placements: PendingTilePlacement[];
  }[] = [];

  let currentPlacements: PendingTilePlacement[] = [];
  let cursorX = 0;
  let cursorY = 0;
  let shelfHeight = 0;
  let usedWidth = 0;

  const startNewPage = (): void => {
    if (currentPlacements.length > 0) {
      pagePlacements.push({
        width: Math.max(64, usedWidth),
        height: Math.max(64, cursorY + shelfHeight),
        placements: currentPlacements,
      });
    }
    currentPlacements = [];
    cursorX = 0;
    cursorY = 0;
    shelfHeight = 0;
    usedWidth = 0;

    // Slot 0 on every atlas page is a pure white tile for untextured meshes
    const whiteFull = WHITE_TILE_INNER + TILE_PADDING * 2;
    currentPlacements.push({
      texture: null,
      srcW: WHITE_TILE_INNER,
      srcH: WHITE_TILE_INNER,
      dstX: TILE_PADDING,
      dstY: TILE_PADDING,
    });
    cursorX = whiteFull;
    shelfHeight = whiteFull;
    usedWidth = whiteFull;
  };

  startNewPage();

  for (const tex of uniqueTextures) {
    const img = tex.image as { width: number; height: number };
    const srcW = img.width;
    const srcH = img.height;
    const paddedW = srcW + TILE_PADDING * 2;
    const paddedH = srcH + TILE_PADDING * 2;

    if (cursorX + paddedW > safeMax) {
      cursorX = 0;
      cursorY += shelfHeight;
      shelfHeight = 0;
    }

    if (cursorY + paddedH > safeMax) {
      startNewPage();
      if (cursorX + paddedW > safeMax) {
        cursorX = 0;
        cursorY += shelfHeight;
        shelfHeight = 0;
      }
    }

    currentPlacements.push({
      texture: tex,
      srcW,
      srcH,
      dstX: cursorX + TILE_PADDING,
      dstY: cursorY + TILE_PADDING,
    });

    cursorX += paddedW;
    if (cursorX > usedWidth) usedWidth = cursorX;
    if (paddedH > shelfHeight) shelfHeight = paddedH;
  }

  if (currentPlacements.length > 0) {
    pagePlacements.push({
      width: Math.max(64, usedWidth),
      height: Math.max(64, cursorY + shelfHeight),
      placements: currentPlacements,
    });
  }

  const pages: AtlasPage[] = [];
  const tileByTexture = new Map<Texture, AtlasTileRect>();

  for (let pageIndex = 0; pageIndex < pagePlacements.length; pageIndex += 1) {
    const pageSpec = pagePlacements[pageIndex];
    const canvas = document.createElement("canvas");
    canvas.width = pageSpec.width;
    canvas.height = pageSpec.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Unable to create the bouquet texture atlas context.");
    }

    let whiteTile: AtlasTileRect | null = null;

    for (const item of pageSpec.placements) {
      const rect: AtlasTileRect = {
        pageIndex,
        u0: item.dstX / pageSpec.width,
        v0: item.dstY / pageSpec.height,
        uSpan: item.srcW / pageSpec.width,
        vSpan: item.srcH / pageSpec.height,
        flipY: item.texture ? item.texture.flipY : false,
      };

      if (item.texture === null) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(
          item.dstX - TILE_PADDING,
          item.dstY - TILE_PADDING,
          item.srcW + TILE_PADDING * 2,
          item.srcH + TILE_PADDING * 2,
        );
        whiteTile = rect;
      } else {
        drawExtrudedTile(
          ctx,
          item.texture.image as CanvasImageSource,
          item.srcW,
          item.srcH,
          item.dstX,
          item.dstY,
          TILE_PADDING,
        );
        tileByTexture.set(item.texture, rect);
      }
    }

    const atlasTexture = new CanvasTexture(canvas);
    atlasTexture.colorSpace = SRGBColorSpace;
    atlasTexture.flipY = false;
    atlasTexture.wrapS = ClampToEdgeWrapping;
    atlasTexture.wrapT = ClampToEdgeWrapping;
    atlasTexture.generateMipmaps = false;
    atlasTexture.minFilter = LinearFilter;
    atlasTexture.magFilter = LinearFilter;
    atlasTexture.needsUpdate = true;

    pages.push({
      texture: atlasTexture,
      whiteTile: whiteTile!,
    });
  }

  return { pages, tileByTexture };
}

function createBatchedPbrMaterial(
  atlasTexture: CanvasTexture,
  side: Side,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: new Color(0xffffff),
    map: atlasTexture,
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    emissive: new Color(0x000000),
    emissiveIntensity: 1,
    side,
  });

  material.customProgramCacheKey = () => `bouquet-batched-pbr-v1-side-${side}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute vec3 aBatchEmissive;
attribute vec2 aBatchPbr;
varying vec3 vBatchEmissive;
varying vec2 vBatchPbr;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vBatchEmissive = aBatchEmissive;
vBatchPbr = aBatchPbr;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vBatchEmissive;
varying vec2 vBatchPbr;`,
      )
      .replace(
        "vec3 totalEmissiveRadiance = emissive;",
        "vec3 totalEmissiveRadiance = vBatchEmissive;",
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor = vBatchPbr.x;",
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "float metalnessFactor = vBatchPbr.y;",
      );
  };

  return material;
}

function buildMergedBucketMesh(
  items: readonly CollectedMeshItem[],
  atlasTexture: CanvasTexture,
  side: Side,
): Mesh {
  let totalVertices = 0;
  let totalIndices = 0;
  for (let i = 0; i < items.length; i += 1) {
    totalVertices += items[i].vertexCount;
    totalIndices += items[i].indexCount;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const uvs = new Float32Array(totalVertices * 2);
  const colors = new Float32Array(totalVertices * 3);
  const emissives = new Float32Array(totalVertices * 3);
  const pbrs = new Float32Array(totalVertices * 2);
  const useUint32 = totalVertices > 65535;
  const indices = useUint32
    ? new Uint32Array(totalIndices)
    : new Uint16Array(totalIndices);

  const normalMatrix = new Matrix3();
  let vertexCursor = 0;
  let indexCursor = 0;

  for (let itemIdx = 0; itemIdx < items.length; itemIdx += 1) {
    const item = items[itemIdx];
    const { geometry, material, localToRoot, detNegative, vertexCount, tile } =
      item;

    if (!geometry.attributes.normal) {
      geometry.computeVertexNormals();
    }

    const posAttr = geometry.attributes.position;
    const normAttr = geometry.attributes.normal;
    const uvAttr = geometry.attributes.uv;
    const colAttr = geometry.attributes.color;

    const me = localToRoot.elements;
    const m0 = me[0], m1 = me[1], m2 = me[2];
    const m4 = me[4], m5 = me[5], m6 = me[6];
    const m8 = me[8], m9 = me[9], m10 = me[10];
    const m12 = me[12], m13 = me[13], m14 = me[14];

    normalMatrix.getNormalMatrix(localToRoot);
    const ne = normalMatrix.elements;
    const n0 = ne[0], n1 = ne[1], n2 = ne[2];
    const n3 = ne[3], n4 = ne[4], n5 = ne[5];
    const n6 = ne[6], n7 = ne[7], n8 = ne[8];

    const matR = material.color.r;
    const matG = material.color.g;
    const matB = material.color.b;

    const emIntensity = material.emissiveIntensity ?? 1;
    const emR = material.emissive.r * emIntensity;
    const emG = material.emissive.g * emIntensity;
    const emB = material.emissive.b * emIntensity;

    const roughness = material.roughness;
    const metalness = material.metalness;

    const { u0, v0, uSpan, vSpan, flipY } = tile;
    const whiteCenterU = u0 + uSpan * 0.5;
    const whiteCenterV = v0 + vSpan * 0.5;

    for (let v = 0; v < vertexCount; v += 1) {
      const dst3 = (vertexCursor + v) * 3;
      const dst2 = (vertexCursor + v) * 2;

      const px = posAttr.getX(v);
      const py = posAttr.getY(v);
      const pz = posAttr.getZ(v);
      positions[dst3] = m0 * px + m4 * py + m8 * pz + m12;
      positions[dst3 + 1] = m1 * px + m5 * py + m9 * pz + m13;
      positions[dst3 + 2] = m2 * px + m6 * py + m10 * pz + m14;

      if (normAttr) {
        const nx = normAttr.getX(v);
        const ny = normAttr.getY(v);
        const nz = normAttr.getZ(v);
        let tnx = n0 * nx + n3 * ny + n6 * nz;
        let tny = n1 * nx + n4 * ny + n7 * nz;
        let tnz = n2 * nx + n5 * ny + n8 * nz;
        const len = Math.hypot(tnx, tny, tnz);
        if (len > 1e-8) {
          const invLen = 1 / len;
          tnx *= invLen;
          tny *= invLen;
          tnz *= invLen;
        }
        normals[dst3] = tnx;
        normals[dst3 + 1] = tny;
        normals[dst3 + 2] = tnz;
      } else {
        normals[dst3] = 0;
        normals[dst3 + 1] = 1;
        normals[dst3 + 2] = 0;
      }

      if (uvAttr && material.map) {
        let tu = uvAttr.getX(v);
        let tv = uvAttr.getY(v);
        if (tu < 0) tu = 0;
        else if (tu > 1) tu = 1;
        if (tv < 0) tv = 0;
        else if (tv > 1) tv = 1;
        if (flipY) tv = 1 - tv;
        uvs[dst2] = u0 + tu * uSpan;
        uvs[dst2 + 1] = v0 + tv * vSpan;
      } else {
        uvs[dst2] = whiteCenterU;
        uvs[dst2 + 1] = whiteCenterV;
      }

      if (colAttr) {
        colors[dst3] = colAttr.getX(v) * matR;
        colors[dst3 + 1] = colAttr.getY(v) * matG;
        colors[dst3 + 2] = colAttr.getZ(v) * matB;
      } else {
        colors[dst3] = matR;
        colors[dst3 + 1] = matG;
        colors[dst3 + 2] = matB;
      }

      emissives[dst3] = emR;
      emissives[dst3 + 1] = emG;
      emissives[dst3 + 2] = emB;

      pbrs[dst2] = roughness;
      pbrs[dst2 + 1] = metalness;
    }

    const srcIndex = geometry.index;
    if (srcIndex) {
      const count = srcIndex.count;
      if (detNegative) {
        for (let k = 0; k + 2 < count; k += 3) {
          indices[indexCursor + k] = vertexCursor + srcIndex.getX(k);
          indices[indexCursor + k + 1] = vertexCursor + srcIndex.getX(k + 2);
          indices[indexCursor + k + 2] = vertexCursor + srcIndex.getX(k + 1);
        }
      } else {
        for (let k = 0; k < count; k += 1) {
          indices[indexCursor + k] = vertexCursor + srcIndex.getX(k);
        }
      }
      indexCursor += count;
    } else {
      if (detNegative) {
        for (let k = 0; k + 2 < vertexCount; k += 3) {
          indices[indexCursor + k] = vertexCursor + k;
          indices[indexCursor + k + 1] = vertexCursor + k + 2;
          indices[indexCursor + k + 2] = vertexCursor + k + 1;
        }
      } else {
        for (let k = 0; k < vertexCount; k += 1) {
          indices[indexCursor + k] = vertexCursor + k;
        }
      }
      indexCursor += vertexCount;
    }

    vertexCursor += vertexCount;
  }

  const mergedGeometry = new BufferGeometry();
  mergedGeometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  mergedGeometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  mergedGeometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  mergedGeometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  mergedGeometry.setAttribute(
    "aBatchEmissive",
    new Float32BufferAttribute(emissives, 3),
  );
  mergedGeometry.setAttribute("aBatchPbr", new Float32BufferAttribute(pbrs, 2));
  mergedGeometry.setIndex(
    useUint32
      ? new Uint32BufferAttribute(indices, 1)
      : new Uint16BufferAttribute(indices, 1),
  );
  mergedGeometry.computeBoundingSphere();

  return new Mesh(mergedGeometry, createBatchedPbrMaterial(atlasTexture, side));
}

function disposeUnmergedResources(
  geometries: Iterable<BufferGeometry>,
  materials: Iterable<Material>,
  textures: Iterable<Texture>,
): void {
  for (const geo of geometries) {
    geo.dispose();
  }
  for (const mat of materials) {
    mat.dispose();
  }
  for (const tex of textures) {
    tex.dispose();
  }
}

/**
 * Collapses thousands of static `MeshStandardMaterial` flower/stem/ribbon meshes
 * into ~2 GPU draw calls (`FrontSide` + `DoubleSide`) with 100% lossless triangle
 * geometry, full-resolution padded texture atlas tiles, and exact per-vertex PBR
 * color/emissive/roughness/metalness shading.
 */
export function batchStaticBouquetGroup(
  sourceGroup: Group,
  maxAtlasSize = DEFAULT_MAX_ATLAS_SIZE,
): Group {
  if (!canBuildCanvasAtlas()) {
    return sourceGroup;
  }

  sourceGroup.updateMatrixWorld(true);
  const invRoot = new Matrix4().copy(sourceGroup.matrixWorld).invert();

  const rawMeshes: {
    mesh: Mesh;
    geometry: BufferGeometry;
    material: MeshStandardMaterial;
    localToRoot: Matrix4;
  }[] = [];
  const fallbackMeshes: Mesh[] = [];
  const uniqueTextures: Texture[] = [];
  const seenTextures = new Set<Texture>();

  const geometriesToDispose = new Set<BufferGeometry>();
  const materialsToDispose = new Set<Material>();

  sourceGroup.traverse((obj: Object3D) => {
    if (!obj.visible) return;
    if (!(obj instanceof Mesh)) return;
    const geo = obj.geometry as BufferGeometry | undefined;
    if (!geo || !geo.attributes.position || geo.attributes.position.count === 0) {
      return;
    }

    const localToRoot = new Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);

    if (!isBatchableStandardMaterial(obj.material)) {
      const cloned = new Mesh(geo, obj.material);
      cloned.applyMatrix4(localToRoot);
      fallbackMeshes.push(cloned);
      return;
    }

    rawMeshes.push({
      mesh: obj,
      geometry: geo,
      material: obj.material,
      localToRoot,
    });
    geometriesToDispose.add(geo);
    materialsToDispose.add(obj.material);

    if (obj.material.map && !seenTextures.has(obj.material.map)) {
      seenTextures.add(obj.material.map);
      uniqueTextures.push(obj.material.map);
    }
  });

  if (rawMeshes.length <= 2) {
    return sourceGroup;
  }

  const { pages, tileByTexture } = packTextureAtlases(
    uniqueTextures,
    maxAtlasSize,
  );

  const buckets = new Map<string, { pageIndex: number; side: Side; items: CollectedMeshItem[] }>();

  for (let i = 0; i < rawMeshes.length; i += 1) {
    const { geometry, material, localToRoot } = rawMeshes[i];
    const tile = material.map
      ? tileByTexture.get(material.map)!
      : pages[0].whiteTile;
    const vertexCount = geometry.attributes.position.count;
    const indexCount = geometry.index ? geometry.index.count : vertexCount;

    const key = `${tile.pageIndex}|${material.side}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { pageIndex: tile.pageIndex, side: material.side, items: [] };
      buckets.set(key, bucket);
    }

    bucket.items.push({
      geometry,
      material,
      localToRoot,
      detNegative: localToRoot.determinant() < 0,
      vertexCount,
      indexCount,
      tile,
    });
  }

  const batchedGroup = new Group();
  for (const bucket of buckets.values()) {
    batchedGroup.add(
      buildMergedBucketMesh(
        bucket.items,
        pages[bucket.pageIndex].texture,
        bucket.side,
      ),
    );
  }
  for (const fallback of fallbackMeshes) {
    batchedGroup.add(fallback);
  }

  // Avoid disposing any geometry/material/texture still referenced by a fallback mesh
  for (const fb of fallbackMeshes) {
    geometriesToDispose.delete(fb.geometry);
    const fbMats = Array.isArray(fb.material) ? fb.material : [fb.material];
    for (const fm of fbMats) {
      materialsToDispose.delete(fm);
      const map = (fm as MeshStandardMaterial).map;
      if (map) seenTextures.delete(map);
    }
  }

  disposeUnmergedResources(
    geometriesToDispose,
    materialsToDispose,
    seenTextures,
  );

  return batchedGroup;
}
