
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
  transparentBackground?: boolean;
}

function brightness(red: number, green: number, blue: number): number {
  const luma = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  const peak = Math.max(red, green, blue) / 255;
  return 0.55 * luma + 0.45 * peak;
}

function characterForLuminance(value: number): string {
  const adjusted = Math.max(0, Math.min(1, value)) ** 0.72;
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
): [number, number, number] {
  const avg = (red + green + blue) / 3;
  const saturationBoost = 1.38;
  const brightnessBoost = 1.25;
  return [
    Math.min(255, Math.max(0, Math.round((avg + (red - avg) * saturationBoost) * brightnessBoost))),
    Math.min(255, Math.max(0, Math.round((avg + (green - avg) * saturationBoost) * brightnessBoost))),
    Math.min(255, Math.max(0, Math.round((avg + (blue - avg) * saturationBoost) * brightnessBoost))),
  ];
}

export function renderAscii(
  pixelBuffer: ImageData,
  options: AsciiRenderOptions = {},
): HTMLCanvasElement {
  return new AsciiRenderer(options).render(pixelBuffer);
}

export class AsciiRenderer {
  private readonly columns: number;
  private readonly rows: number;
  private readonly cellWidth: number;
  private readonly cellHeight: number;
  private readonly transparentBackground: boolean;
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
    this.transparentBackground = options.transparentBackground ?? false;

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.columns * this.cellWidth;
    this.canvas.height = (this.rows - 1) * ROW_ADVANCE + this.cellHeight;
    const context = this.canvas.getContext("2d");
    if (!context) {
      throw new Error("Unable to create the ASCII canvas context.");
    }
    this.context = context;
    this.context.font = `bold ${this.cellHeight}px Consolas, monospace`;
    this.context.textBaseline = "top";

    this.source = document.createElement("canvas");
    const sourceContext = this.source.getContext("2d");
    if (!sourceContext) {
      throw new Error("Unable to create the source canvas context.");
    }
    this.sourceContext = sourceContext;

    this.resized = document.createElement("canvas");
    this.resized.width = this.columns;
    this.resized.height = this.rows;
    const resizedContext = this.resized.getContext("2d", {
      willReadFrequently: true,
    });
    if (!resizedContext) {
      throw new Error("Unable to create the sampling canvas context.");
    }
    this.resizedContext = resizedContext;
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

        const character = characterForLuminance(
          brightness(red, green, blue) + this.noise[row * this.columns + column],
        );
        const [vividR, vividG, vividB] = vividRgb(red, green, blue);
        this.context.fillStyle = `rgb(${vividR} ${vividG} ${vividB})`;
        this.context.fillText(
          character,
          column * this.cellWidth,
          row * ROW_ADVANCE,
        );
      }
    }

    return this.canvas;
  }
}
