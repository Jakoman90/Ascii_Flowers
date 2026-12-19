
const ASCII_SCALE = ".:-=+*#%@";
const DEFAULT_COLUMNS = 260;
const DEFAULT_ROWS = 155;
const CELL_WIDTH = 6.4;
const CELL_HEIGHT = 10;
const ROW_ADVANCE = 8.2;

export interface AsciiRenderOptions {
  columns?: number;
  rows?: number;
  cellWidth?: number;
  cellHeight?: number;
  rowAdvance?: number;
  transparentBackground?: boolean;
  brightnessBoost?: number;
  saturationBoost?: number;
  luminanceGamma?: number;
  /** Luminance contrast multiplier around 0.5 (1 = unchanged desktop default). */
  contrast?: number;
  /** Subtle per-cell color fill under each glyph (0 on desktop; helps mobile legibility). */
  cellFillAlpha?: number;
  /** Optional font family override for crisp locally-bundled ASCII rendering. */
  fontFamily?: string;
  /** Render as colored botanical ink on light cotton paper instead of glowing glyphs on black. */
  paperInk?: boolean;
}

function brightness(red: number, green: number, blue: number): number {
  const luma = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  const peak = Math.max(red, green, blue) / 255;
  return 0.55 * luma + 0.45 * peak;
}

function characterForLuminance(
  value: number,
  gamma: number,
  contrast: number,
): string {
  const clamped = Math.max(0, Math.min(1, value));
  const contrasted =
    contrast === 1
      ? clamped
      : Math.max(0, Math.min(1, (clamped - 0.5) * contrast + 0.5));
  const adjusted = contrasted ** gamma;
  const index = Math.min(
    ASCII_SCALE.length - 1,
    Math.floor(adjusted * ASCII_SCALE.length),
  );
  return ASCII_SCALE[index];
}

function vividRgb(
  red: number,
  green: number,
  blue: number,
  saturationBoost: number,
  brightnessBoost: number,
): [number, number, number] {
  const avg = (red + green + blue) / 3;
  return [
    Math.min(255, Math.max(0, Math.round((avg + (red - avg) * saturationBoost) * brightnessBoost))),
    Math.min(255, Math.max(0, Math.round((avg + (green - avg) * saturationBoost) * brightnessBoost))),
    Math.min(255, Math.max(0, Math.round((avg + (blue - avg) * saturationBoost) * brightnessBoost))),
  ];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hp < 1) { r1 = c; g1 = x; }
  else if (hp < 2) { r1 = x; g1 = c; }
  else if (hp < 3) { g1 = c; b1 = x; }
  else if (hp < 4) { g1 = x; b1 = c; }
  else if (hp < 5) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  const m = l - c / 2;
  return [
    Math.round(Math.max(0, Math.min(255, (r1 + m) * 255))),
    Math.round(Math.max(0, Math.min(255, (g1 + m) * 255))),
    Math.round(Math.max(0, Math.min(255, (b1 + m) * 255))),
  ];
}

function botanicalInkColor(
  red: number,
  green: number,
  blue: number,
): { rgb: [number, number, number]; whiteWashAlpha: number; luma: number } {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const delta = maxC - minC;
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const sat = maxC > 0 ? delta / maxC : 0;

  let hue = 0;
  if (delta > 0.0001) {
    if (maxC === r) hue = 60 * (((g - b) / delta) % 6);
    else if (maxC === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
    if (hue < 0) hue += 360;
  }

  // Pale/white petals: subtle luminous ivory wash under delicate warm-graphite engraving ink
  if (sat < 0.24 && luma > 0.42) {
    const wash = Math.min(0.82, Math.max(0, (luma - 0.42) * 1.45));
    const inkL = 0.26 + Math.min(1, luma) * 0.28;
    return {
      rgb: hslToRgb(34, 0.14, inkL),
      whiteWashAlpha: wash,
      luma,
    };
  }

  // Warm-shift bright yellows slightly into golden marigold/ochre so they stay crisp on cream paper
  const isYellowBand = hue >= 36 && hue <= 76;
  const adjustedHue = isYellowBand ? hue - 7 : hue;
  const inkSat = Math.min(0.92, Math.max(0.28, sat * 1.32));
  const maxLightness = isYellowBand ? 0.43 : 0.48;
  const inkLightness = Math.min(maxLightness, 0.16 + luma * 0.36);

  return {
    rgb: hslToRgb(adjustedHue, inkSat, inkLightness),
    whiteWashAlpha: 0,
    luma,
  };
}

export function renderAscii(
  pixelBuffer: ImageData,
  options: AsciiRenderOptions = {},
): HTMLCanvasElement {
  return new AsciiRenderer(options).render(pixelBuffer);
}

export class AsciiRenderer {
  private columns: number;
  private rows: number;
  private cellWidth: number;
  private cellHeight: number;
  private rowAdvance: number;
  private readonly transparentBackground: boolean;
  private brightnessBoost: number;
  private saturationBoost: number;
  private luminanceGamma: number;
  private contrast: number;
  private cellFillAlpha: number;
  private fontFamily: string;
  private paperInk: boolean;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly source: HTMLCanvasElement;
  private readonly sourceContext: CanvasRenderingContext2D;
  private readonly resized: HTMLCanvasElement;
  private readonly resizedContext: CanvasRenderingContext2D;
  private noise: Float64Array;

  constructor(options: AsciiRenderOptions = {}) {
    this.columns = options.columns ?? DEFAULT_COLUMNS;
    this.rows = options.rows ?? DEFAULT_ROWS;
    this.cellWidth = options.cellWidth ?? CELL_WIDTH;
    this.cellHeight = options.cellHeight ?? CELL_HEIGHT;
    this.rowAdvance = options.rowAdvance ?? ROW_ADVANCE;
    this.transparentBackground = options.transparentBackground ?? false;
    this.brightnessBoost = options.brightnessBoost ?? 1.25;
    this.saturationBoost = options.saturationBoost ?? 1.38;
    this.luminanceGamma = options.luminanceGamma ?? 0.72;
    this.contrast = options.contrast ?? 1;
    this.cellFillAlpha = options.cellFillAlpha ?? 0;
    this.fontFamily =
      options.fontFamily ?? 'Consolas, "SF Mono", Menlo, monospace';
    this.paperInk = options.paperInk ?? false;

    this.canvas = document.createElement("canvas");
    const context = this.canvas.getContext("2d");
    if (!context) {
      throw new Error("Unable to create the ASCII canvas context.");
    }
    this.context = context;

    this.source = document.createElement("canvas");
    const sourceContext = this.source.getContext("2d");
    if (!sourceContext) {
      throw new Error("Unable to create the source canvas context.");
    }
    this.sourceContext = sourceContext;

    this.resized = document.createElement("canvas");
    const resizedContext = this.resized.getContext("2d", {
      willReadFrequently: true,
    });
    if (!resizedContext) {
      throw new Error("Unable to create the sampling canvas context.");
    }
    this.resizedContext = resizedContext;

    this.noise = new Float64Array(0);
    this.applyGridDimensions();
  }

  reconfigure(options: AsciiRenderOptions): void {
    const nextColumns = options.columns ?? DEFAULT_COLUMNS;
    const nextRows = options.rows ?? DEFAULT_ROWS;
    const nextCellWidth = options.cellWidth ?? CELL_WIDTH;
    const nextCellHeight = options.cellHeight ?? CELL_HEIGHT;
    const nextRowAdvance = options.rowAdvance ?? ROW_ADVANCE;
    this.brightnessBoost = options.brightnessBoost ?? 1.25;
    this.saturationBoost = options.saturationBoost ?? 1.38;
    this.luminanceGamma = options.luminanceGamma ?? 0.72;
    this.contrast = options.contrast ?? 1;
    this.cellFillAlpha = options.cellFillAlpha ?? 0;
    this.fontFamily =
      options.fontFamily ?? 'Consolas, "SF Mono", Menlo, monospace';
    this.paperInk = options.paperInk ?? false;

    const dimsChanged =
      nextColumns !== this.columns ||
      nextRows !== this.rows ||
      nextCellWidth !== this.cellWidth ||
      nextCellHeight !== this.cellHeight ||
      nextRowAdvance !== this.rowAdvance;

    if (dimsChanged) {
      this.columns = nextColumns;
      this.rows = nextRows;
      this.cellWidth = nextCellWidth;
      this.cellHeight = nextCellHeight;
      this.rowAdvance = nextRowAdvance;
      this.applyGridDimensions();
    }
  }

  private applyGridDimensions(): void {
    this.canvas.width = Math.round(this.columns * this.cellWidth);
    this.canvas.height = Math.round(
      (this.rows - 1) * this.rowAdvance + this.cellHeight,
    );
    this.context.font = `bold ${this.cellHeight}px ${this.fontFamily}`;
    this.context.textBaseline = "top";

    this.resized.width = this.columns;
    this.resized.height = this.rows;
    this.resizedContext.imageSmoothingEnabled = false;

    this.noise = new Float64Array(this.columns * this.rows);
    for (let row = 0; row < this.rows; row += 1) {
      for (let column = 0; column < this.columns; column += 1) {
        this.noise[row * this.columns + column] =
          0.035 *
          (Math.sin(column * 2.399 + row * 0.731) +
            0.5 * Math.sin(column * 0.917 - row * 1.673));
      }
    }
  }

  render(pixelBuffer: ImageData, revealProgress = 1): HTMLCanvasElement {
    if (
      this.source.width !== pixelBuffer.width ||
      this.source.height !== pixelBuffer.height
    ) {
      this.source.width = pixelBuffer.width;
      this.source.height = pixelBuffer.height;
    }
    this.sourceContext.putImageData(pixelBuffer, 0, 0);
    this.resizedContext.drawImage(
      this.source,
      0,
      0,
      this.columns,
      this.rows,
    );
    const sampled = this.resizedContext.getImageData(
      0,
      0,
      this.columns,
      this.rows,
    );

    if (this.transparentBackground) {
      this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    } else {
      this.context.fillStyle = "#000";
      this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    const isRevealing = revealProgress < 1;
    const clampedReveal = Math.max(0, Math.min(1, revealProgress));
    const halfCols = this.columns * 0.5;
    const halfRows = this.rows * 0.5;

    for (let row = 0; row < this.rows; row += 1) {
      for (let column = 0; column < this.columns; column += 1) {
        const offset = (row * this.columns + column) * 4;
        const red = sampled.data[offset];
        const green = sampled.data[offset + 1];
        const blue = sampled.data[offset + 2];
        const alpha = sampled.data[offset + 3] / 255;
        if (alpha === 0 || (red === 0 && green === 0 && blue === 0)) {
          continue;
        }

        const cellIndex = row * this.columns + column;
        const noiseValue = this.noise[cellIndex];
        let localScale = 1;
        if (isRevealing) {
          const dx = (column - halfCols) / Math.max(1, halfCols);
          const dy = (row - halfRows) / Math.max(1, halfRows);
          const radial = Math.min(1, Math.hypot(dx, dy) * 0.85);
          const cellStart = radial * 0.45 + (noiseValue + 0.06) * 1.4;
          localScale = Math.max(
            0,
            Math.min(1, (clampedReveal - cellStart) / 0.48),
          );
          if (localScale <= 0.02) {
            continue;
          }
        }

        const cellX = column * this.cellWidth;
        const cellY = row * this.rowAdvance;

        if (this.paperInk) {
          const { rgb, whiteWashAlpha, luma } = botanicalInkColor(
            red,
            green,
            blue,
          );
          // Subtractive botanical engraving: darker shadows get denser ink glyphs; highlights stay airy
          const inkDensity = Math.max(
            0.14,
            Math.min(1, (1 - luma) * 0.86 + 0.16 + noiseValue),
          );
          const inkIndex = Math.min(
            ASCII_SCALE.length - 1,
            Math.floor(inkDensity * ASCII_SCALE.length),
          );
          const character = ASCII_SCALE[inkIndex];

          if (whiteWashAlpha > 0) {
            this.context.fillStyle = `rgba(255, 253, 248, ${whiteWashAlpha.toFixed(3)})`;
            this.context.fillRect(
              cellX,
              cellY,
              this.cellWidth + 0.6,
              this.rowAdvance + 0.6,
            );
          } else if (this.cellFillAlpha > 0) {
            this.context.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${this.cellFillAlpha})`;
            this.context.fillRect(
              cellX,
              cellY,
              this.cellWidth + 0.5,
              this.rowAdvance + 0.5,
            );
          }

          this.context.fillStyle = `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
          this.context.fillText(character, cellX, cellY);
          continue;
        }

        const rawCharacter = characterForLuminance(
          brightness(red, green, blue) + noiseValue,
          this.luminanceGamma,
          this.contrast,
        );
        const character = isRevealing
          ? ASCII_SCALE[
              Math.min(
                ASCII_SCALE.indexOf(rawCharacter),
                Math.floor(localScale * ASCII_SCALE.length),
              )
            ]
          : rawCharacter;
        const [vividR, vividG, vividB] = vividRgb(
          red,
          green,
          blue,
          this.saturationBoost,
          this.brightnessBoost * (isRevealing ? 0.55 + 0.45 * localScale : 1),
        );
        if (this.cellFillAlpha > 0) {
          this.context.fillStyle = `rgba(${vividR}, ${vividG}, ${vividB}, ${this.cellFillAlpha * localScale})`;
          this.context.fillRect(
            cellX,
            cellY,
            this.cellWidth + 0.5,
            this.rowAdvance + 0.5,
          );
        }
        this.context.fillStyle = `rgb(${vividR} ${vividG} ${vividB})`;
        this.context.fillText(character, cellX, cellY);
      }
    }

    return this.canvas;
  }
}
