import {
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Float32BufferAttribute,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  WebGLRenderer,
} from "three";
import type { AsciiRenderOptions } from "./asciiRenderer.ts";

const ASCII_SCALE = ".:-=+*#%@";
const GLYPH_COUNT = ASCII_SCALE.length; // 9
const DEFAULT_COLUMNS = 260;
const DEFAULT_ROWS = 155;
const DEFAULT_CELL_WIDTH = 6.4;
const DEFAULT_CELL_HEIGHT = 10;
const DEFAULT_ROW_ADVANCE = 8.2;
const DEFAULT_FONT_FAMILY = 'Consolas, "SF Mono", Menlo, monospace';

// 4x supersampled glyph atlas so glyphs remain razor-sharp even on HiDPI / Retina viewports
const ATLAS_SUPERSAMPLE = 4;
const ATLAS_MARGIN_LOGICAL = 2;

const VERTEX_SHADER = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D uSceneTex;
uniform sampler2D uGlyphAtlas;
uniform vec2 uPhysicalSize;
uniform vec2 uLogicalSize;
uniform vec2 uGridSize;
uniform float uCellWidth;
uniform float uRowAdvance;
uniform float uSlotLogicalW;
uniform float uSlotLogicalH;
uniform float uMarginLogical;
uniform float uMaxOverhangX;
uniform float uMaxOverhangY;
uniform float uBrightnessBoost;
uniform float uSaturationBoost;
uniform float uLuminanceGamma;
uniform float uContrast;
uniform float uCellFillAlpha;
uniform float uRevealProgress;

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = clamp(c, 0.0, 1.0);
  vec3 lo = clamped * 12.92;
  vec3 hi = pow(clamped, vec3(1.0 / 2.4)) * 1.055 - vec3(0.055);
  return mix(hi, lo, vec3(lessThanEqual(clamped, vec3(0.0031308))));
}

void compositeCell(
  float col,
  float row,
  float localX,
  float localY,
  inout vec3 outColor
) {
  if (col < 0.0 || col >= uGridSize.x || row < 0.0 || row >= uGridSize.y) {
    return;
  }

  vec2 sceneUv = vec2(
    (col + 0.5) / uGridSize.x,
    1.0 - (row + 0.5) / uGridSize.y
  );
  vec4 texel = texture2D(uSceneTex, sceneUv);
  if (texel.a < 0.002) {
    return;
  }

  vec3 srgb = linearToSrgb(texel.rgb);
  float peak = max(max(srgb.r, srgb.g), srgb.b);
  if (peak < 0.002) {
    return;
  }

  float noiseValue = 0.035 * (
    sin(col * 2.399 + row * 0.731) +
    0.5 * sin(col * 0.917 - row * 1.673)
  );

  float localScale = 1.0;
  bool isRevealing = uRevealProgress < 0.9999;
  if (isRevealing) {
    float halfCols = max(1.0, uGridSize.x * 0.5);
    float halfRows = max(1.0, uGridSize.y * 0.5);
    float dx = (col - uGridSize.x * 0.5) / halfCols;
    float dy = (row - uGridSize.y * 0.5) / halfRows;
    float radial = min(1.0, length(vec2(dx, dy)) * 0.85);
    float cellStart = radial * 0.45 + (noiseValue + 0.06) * 1.4;
    localScale = clamp((uRevealProgress - cellStart) / 0.48, 0.0, 1.0);
    if (localScale <= 0.02) {
      return;
    }
  }

  float luma = 0.2126 * srgb.r + 0.7152 * srgb.g + 0.0722 * srgb.b;
  float lum = clamp(0.55 * luma + 0.45 * peak + noiseValue, 0.0, 1.0);
  float contrasted = (uContrast == 1.0)
    ? lum
    : clamp((lum - 0.5) * uContrast + 0.5, 0.0, 1.0);
  float adjusted = pow(max(contrasted, 0.0), uLuminanceGamma);
  float rawIndex = min(8.0, floor(adjusted * 9.0));
  float glyphIndex = isRevealing
    ? min(rawIndex, floor(localScale * 9.0))
    : rawIndex;

  float avg = (srgb.r + srgb.g + srgb.b) * (1.0 / 3.0);
  float bBoost = uBrightnessBoost * (isRevealing ? (0.55 + 0.45 * localScale) : 1.0);
  vec3 vivid = clamp((vec3(avg) + (srgb - vec3(avg)) * uSaturationBoost) * bBoost, 0.0, 1.0);

  if (
    uCellFillAlpha > 0.0 &&
    localX >= 0.0 &&
    localX <= uCellWidth + 0.5 &&
    localY >= 0.0 &&
    localY <= uRowAdvance + 0.5
  ) {
    outColor = mix(outColor, vivid, clamp(uCellFillAlpha * localScale, 0.0, 1.0));
  }

  float gx = localX + uMarginLogical;
  float gy = localY + uMarginLogical;
  if (gx >= 0.0 && gx < uSlotLogicalW && gy >= 0.0 && gy < uSlotLogicalH) {
    vec2 atlasUv = vec2(
      (glyphIndex * uSlotLogicalW + gx) / (9.0 * uSlotLogicalW),
      gy / uSlotLogicalH
    );
    float glyphAlpha = texture2D(uGlyphAtlas, atlasUv).a;
    if (glyphAlpha > 0.001) {
      outColor = mix(outColor, vivid, glyphAlpha);
    }
  }
}

void main() {
  float px = (gl_FragCoord.x / uPhysicalSize.x) * uLogicalSize.x;
  float py = ((uPhysicalSize.y - gl_FragCoord.y) / uPhysicalSize.y) * uLogicalSize.y;

  float col = floor(px / uCellWidth);
  float row = floor(py / uRowAdvance);
  float localX = px - col * uCellWidth;
  float localY = py - row * uRowAdvance;

  bool checkLeft = localX < uMaxOverhangX;
  bool checkAbove = localY < uMaxOverhangY;

  vec3 outColor = vec3(0.0);

  // Composite in exact row-major painter order so glyph descenders / wide glyphs never clip
  if (checkAbove) {
    if (checkLeft) {
      compositeCell(col - 1.0, row - 1.0, localX + uCellWidth, localY + uRowAdvance, outColor);
    }
    compositeCell(col, row - 1.0, localX, localY + uRowAdvance, outColor);
  }
  if (checkLeft) {
    compositeCell(col - 1.0, row, localX + uCellWidth, localY, outColor);
  }
  compositeCell(col, row, localX, localY, outColor);

  gl_FragColor = vec4(outColor, 1.0);
}
`;

export class GpuAsciiPass {
  private columns: number;
  private rows: number;
  private cellWidth: number;
  private cellHeight: number;
  private rowAdvance: number;
  private fontFamily: string;

  private slotLogicalW = 12;
  private slotLogicalH = 16;

  private glyphAtlas: CanvasTexture;
  private readonly postScene = new Scene();
  private readonly postCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeometry: BufferGeometry;
  private readonly material: ShaderMaterial;

  logicalWidth = 0;
  logicalHeight = 0;

  constructor(options: AsciiRenderOptions = {}) {
    this.columns = options.columns ?? DEFAULT_COLUMNS;
    this.rows = options.rows ?? DEFAULT_ROWS;
    this.cellWidth = options.cellWidth ?? DEFAULT_CELL_WIDTH;
    this.cellHeight = options.cellHeight ?? DEFAULT_CELL_HEIGHT;
    this.rowAdvance = options.rowAdvance ?? DEFAULT_ROW_ADVANCE;
    this.fontFamily = options.fontFamily ?? DEFAULT_FONT_FAMILY;

    this.glyphAtlas = this.buildGlyphAtlas();
    this.updateLogicalDimensions();

    this.material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uSceneTex: { value: null },
        uGlyphAtlas: { value: this.glyphAtlas },
        uPhysicalSize: {
          value: new Vector2(this.logicalWidth, this.logicalHeight),
        },
        uLogicalSize: {
          value: new Vector2(this.logicalWidth, this.logicalHeight),
        },
        uGridSize: { value: new Vector2(this.columns, this.rows) },
        uCellWidth: { value: this.cellWidth },
        uRowAdvance: { value: this.rowAdvance },
        uSlotLogicalW: { value: this.slotLogicalW },
        uSlotLogicalH: { value: this.slotLogicalH },
        uMarginLogical: { value: ATLAS_MARGIN_LOGICAL },
        uMaxOverhangX: {
          value: Math.max(
            0,
            this.slotLogicalW - ATLAS_MARGIN_LOGICAL - this.cellWidth,
          ),
        },
        uMaxOverhangY: {
          value: Math.max(
            0,
            this.slotLogicalH - ATLAS_MARGIN_LOGICAL - this.rowAdvance,
          ),
        },
        uBrightnessBoost: { value: options.brightnessBoost ?? 1.25 },
        uSaturationBoost: { value: options.saturationBoost ?? 1.38 },
        uLuminanceGamma: { value: options.luminanceGamma ?? 0.72 },
        uContrast: { value: options.contrast ?? 1 },
        uCellFillAlpha: { value: options.cellFillAlpha ?? 0 },
        uRevealProgress: { value: 1 },
      },
    });

    // Single full-screen triangle (more GPU cache-friendly than a 2-triangle quad)
    this.quadGeometry = new BufferGeometry();
    this.quadGeometry.setAttribute(
      "position",
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );

    const mesh = new Mesh(this.quadGeometry, this.material);
    mesh.frustumCulled = false;
    this.postScene.add(mesh);
  }

  private updateLogicalDimensions(): void {
    this.logicalWidth = Math.round(this.columns * this.cellWidth);
    this.logicalHeight = Math.round(
      (this.rows - 1) * this.rowAdvance + this.cellHeight,
    );
  }

  private buildGlyphAtlas(): CanvasTexture {
    this.slotLogicalW = Math.ceil(this.cellWidth + ATLAS_MARGIN_LOGICAL * 2 + 2);
    this.slotLogicalH = Math.ceil(
      this.cellHeight + ATLAS_MARGIN_LOGICAL * 2 + 4,
    );

    const slotPxW = this.slotLogicalW * ATLAS_SUPERSAMPLE;
    const slotPxH = this.slotLogicalH * ATLAS_SUPERSAMPLE;
    const canvas = document.createElement("canvas");
    canvas.width = slotPxW * GLYPH_COUNT;
    canvas.height = slotPxH;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Unable to create the GPU ASCII glyph atlas context.");
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${this.cellHeight * ATLAS_SUPERSAMPLE}px ${this.fontFamily}`;
    ctx.textBaseline = "top";

    const padPx = ATLAS_MARGIN_LOGICAL * ATLAS_SUPERSAMPLE;
    for (let i = 0; i < GLYPH_COUNT; i += 1) {
      ctx.fillText(ASCII_SCALE[i], i * slotPxW + padPx, padPx);
    }

    const texture = new CanvasTexture(canvas);
    texture.flipY = false;
    texture.wrapS = ClampToEdgeWrapping;
    texture.wrapT = ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  reconfigure(options: AsciiRenderOptions): void {
    const nextColumns = options.columns ?? DEFAULT_COLUMNS;
    const nextRows = options.rows ?? DEFAULT_ROWS;
    const nextCellWidth = options.cellWidth ?? DEFAULT_CELL_WIDTH;
    const nextCellHeight = options.cellHeight ?? DEFAULT_CELL_HEIGHT;
    const nextRowAdvance = options.rowAdvance ?? DEFAULT_ROW_ADVANCE;
    const nextFontFamily = options.fontFamily ?? DEFAULT_FONT_FAMILY;

    const fontChanged =
      nextCellWidth !== this.cellWidth ||
      nextCellHeight !== this.cellHeight ||
      nextRowAdvance !== this.rowAdvance ||
      nextFontFamily !== this.fontFamily;

    this.columns = nextColumns;
    this.rows = nextRows;
    this.cellWidth = nextCellWidth;
    this.cellHeight = nextCellHeight;
    this.rowAdvance = nextRowAdvance;
    this.fontFamily = nextFontFamily;
    this.updateLogicalDimensions();

    if (fontChanged) {
      this.glyphAtlas.dispose();
      this.glyphAtlas = this.buildGlyphAtlas();
      this.material.uniforms.uGlyphAtlas.value = this.glyphAtlas;
      this.material.uniforms.uSlotLogicalW.value = this.slotLogicalW;
      this.material.uniforms.uSlotLogicalH.value = this.slotLogicalH;
    }

    (this.material.uniforms.uLogicalSize.value as Vector2).set(
      this.logicalWidth,
      this.logicalHeight,
    );
    (this.material.uniforms.uGridSize.value as Vector2).set(
      this.columns,
      this.rows,
    );
    this.material.uniforms.uCellWidth.value = this.cellWidth;
    this.material.uniforms.uRowAdvance.value = this.rowAdvance;
    this.material.uniforms.uMaxOverhangX.value = Math.max(
      0,
      this.slotLogicalW - ATLAS_MARGIN_LOGICAL - this.cellWidth,
    );
    this.material.uniforms.uMaxOverhangY.value = Math.max(
      0,
      this.slotLogicalH - ATLAS_MARGIN_LOGICAL - this.rowAdvance,
    );
    this.material.uniforms.uBrightnessBoost.value =
      options.brightnessBoost ?? 1.25;
    this.material.uniforms.uSaturationBoost.value =
      options.saturationBoost ?? 1.38;
    this.material.uniforms.uLuminanceGamma.value =
      options.luminanceGamma ?? 0.72;
    this.material.uniforms.uContrast.value = options.contrast ?? 1;
    this.material.uniforms.uCellFillAlpha.value = options.cellFillAlpha ?? 0;
  }

  render(
    renderer: WebGLRenderer,
    sceneTexture: Texture,
    physicalWidth: number,
    physicalHeight: number,
    revealProgress = 1,
  ): void {
    this.material.uniforms.uSceneTex.value = sceneTexture;
    (this.material.uniforms.uPhysicalSize.value as Vector2).set(
      physicalWidth,
      physicalHeight,
    );
    this.material.uniforms.uRevealProgress.value = Math.max(
      0,
      Math.min(1, revealProgress),
    );
    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCamera);
  }

  dispose(): void {
    this.glyphAtlas.dispose();
    this.quadGeometry.dispose();
    this.material.dispose();
  }
}
