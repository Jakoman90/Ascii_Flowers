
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

function luminance(red: number, green: number, blue: number): number {
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
}

function characterForLuminance(value: number): string {
  const adjusted = Math.max(0, Math.min(1, value)) ** 0.9;
  const index = Math.min(
    ASCII_SCALE.length - 1,
    Math.floor(adjusted * ASCII_SCALE.length),
  );
  return ASCII_SCALE[index];
}

export function renderAscii(
  pixelBuffer: ImageData,
  options: AsciiRenderOptions = {},
): HTMLCanvasElement {
  const columns = options.columns ?? DEFAULT_COLUMNS;
  const rows = options.rows ?? DEFAULT_ROWS;
  const cellWidth = options.cellWidth ?? CELL_WIDTH;
  const cellHeight = options.cellHeight ?? CELL_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = columns * cellWidth;
  canvas.height = (rows - 1) * ROW_ADVANCE + cellHeight;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Unable to create the ASCII canvas context.");
  }

  const source = document.createElement("canvas");
  source.width = pixelBuffer.width;
  source.height = pixelBuffer.height;
  const sourceContext = source.getContext("2d");
  if (!sourceContext) {
    throw new Error("Unable to create the source canvas context.");
  }
  sourceContext.imageSmoothingEnabled = false;
  sourceContext.putImageData(pixelBuffer, 0, 0);

  const resized = document.createElement("canvas");
  resized.width = columns;
  resized.height = rows;
  const resizedContext = resized.getContext("2d");
  if (!resizedContext) {
    throw new Error("Unable to create the sampling canvas context.");
  }
  resizedContext.imageSmoothingEnabled = false;
  resizedContext.drawImage(source, 0, 0, columns, rows);
  const sampled = resizedContext.getImageData(0, 0, columns, rows);

  if (!options.transparentBackground) {
    context.fillStyle = "#000";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.font = `${cellHeight}px Consolas, monospace`;
  context.textBaseline = "top";

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const offset = (row * columns + column) * 4;
      const red = sampled.data[offset];
      const green = sampled.data[offset + 1];
      const blue = sampled.data[offset + 2];
      const alpha = sampled.data[offset + 3] / 255;
      if (alpha === 0 || (red === 0 && green === 0 && blue === 0)) {
        continue;
      }

      const noise =
        0.035 *
        (Math.sin(column * 2.399 + row * 0.731) +
          0.5 * Math.sin(column * 0.917 - row * 1.673));
      const character = characterForLuminance(
        luminance(red, green, blue) + noise,
      );
      context.fillStyle = `rgb(${red} ${green} ${blue})`;
      context.fillText(character, column * cellWidth, row * ROW_ADVANCE);
    }
  }

  return canvas;
}
