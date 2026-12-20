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
  /** Subtle per-cell color fill under each glyph (used on postcards / mobile contrast). */
  cellFillAlpha?: number;
  /** Optional font family override for crisp locally-bundled ASCII rendering. */
  fontFamily?: string;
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

function clampByte(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

/**
 * Offline 2D-canvas ASCII rasterizer used by `postcardRenderer.ts` to produce
 * downloadable PNG gift postcards. Real-time viewport rendering runs on GPU via `GpuAsciiPass`.
 */
export class AsciiRenderer {
  private readonly columns: number;
  private readonly rows: number;
  private readonly cellWidth: number;
  private readonly cellHeight: number;
  private readonly rowAdvance: number;
  private readonly transparentBackground: boolean;
  private readonly brightnessBoost: number;
  private readonly saturationBoost: number;
  private readonly luminanceGamma: number;
  private readonly contrast: number;
  private readonly cellFillAlpha: number;
  private readonly fontFamily: string;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly source: HTMLCanvasElement;
  private readonly sourceContext: CanvasRenderingContext2D;
  private readonly resized: HTMLCanvasElement;
  private readonly resizedContext: CanvasRenderingContext2D;
  private readonly noise: Float64Array;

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

  render(pixelBuffer: ImageData): HTMLCanvasElement {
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

    const data = sampled.data;
    const satBoost = this.saturationBoost;
    const briBoost = this.brightnessBoost;

    for (let row = 0; row < this.rows; row += 1) {
      const cellY = row * this.rowAdvance;
      const rowBase = row * this.columns;
      for (let column = 0; column < this.columns; column += 1) {
        const cellIndex = rowBase + column;
        const offset = cellIndex * 4;
        const red = data[offset];
        const green = data[offset + 1];
        const blue = data[offset + 2];
        if (data[offset + 3] === 0 || (red === 0 && green === 0 && blue === 0)) {
          continue;
        }

        const cellX = column * this.cellWidth;
        const character = characterForLuminance(
          brightness(red, green, blue) + this.noise[cellIndex],
          this.luminanceGamma,
          this.contrast,
        );

        const avg = (red + green + blue) / 3;
        const vividR = clampByte((avg + (red - avg) * satBoost) * briBoost);
        const vividG = clampByte((avg + (green - avg) * satBoost) * briBoost);
        const vividB = clampByte((avg + (blue - avg) * satBoost) * briBoost);

        if (this.cellFillAlpha > 0) {
          this.context.fillStyle = `rgba(${vividR}, ${vividG}, ${vividB}, ${this.cellFillAlpha})`;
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
