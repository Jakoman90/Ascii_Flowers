import botanicalStampUrl from "../assets/sprites/botanical-stamp.png";
import type { GiftCardData } from "../ui/giftUrl.ts";
import type { Language } from "../ui/i18n.ts";
import { AsciiRenderer } from "./asciiRenderer.ts";
import type { ThreeBouquetRenderer } from "./threeBouquetRenderer.ts";

export type PostcardFormat = "story" | "post";

export interface PostcardRenderParams {
  threeRenderer: ThreeBouquetRenderer;
  seed: number;
  card: GiftCardData;
  format: PostcardFormat;
  language: Language;
  /** Optional pre-rendered ASCII bouquet canvas to keep the pose frozen while editing text. */
  frozenAsciiBouquet?: HTMLCanvasElement;
  /** Optional fixed Y-rotation angle used when capturing a fresh snapshot. */
  frozenRotation?: number;
  date?: Date;
  /** Scale factor relative to 1080×1920 / 1080×1350 logical layout (default 1.5 for Retina export). */
  exportScale?: number;
  /** Optional pre-rendered static base canvas (paper, bouquet, stamp, footer) for instant text redraws. */
  baseCanvas?: HTMLCanvasElement;
  /** Optional existing canvas to draw into without reallocating when dimensions match. */
  targetCanvas?: HTMLCanvasElement;
}

function cropImageDataToBouquet(source: ImageData): ImageData {
  const { width, height, data } = source;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const i = rowOffset + x * 4;
      const a = data[i + 3];
      if (a > 8 && (data[i] > 3 || data[i + 1] > 3 || data[i + 2] > 3)) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return source;
  }

  const pad = 10;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);

  const out = new ImageData(sw, sh);
  for (let y = 0; y < sh; y += 1) {
    const srcStart = ((sy + y) * width + sx) * 4;
    const dstStart = y * sw * 4;
    out.data.set(data.subarray(srcStart, srcStart + sw * 4), dstStart);
  }
  return out;
}

export function capturePostcardAsciiBouquet(
  threeRenderer: ThreeBouquetRenderer,
  format: PostcardFormat,
  rotationY?: number,
): HTMLCanvasElement {
  const isStory = format === "story";
  // Capture wide & high-res so NO outer petal is clipped, then tight-crop the 3D ImageData
  // BEFORE running AsciiRenderer so 100% of the ASCII grid resolution goes into the bouquet itself!
  const captureSize = 1280;
  const captureDistance = Math.max(threeRenderer.cameraDistance * 1.38, 24.5);
  const rawSnapshot = threeRenderer.captureSnapshot(
    captureSize,
    captureSize,
    rotationY,
    captureDistance,
  );
  const croppedSnapshot = cropImageDataToBouquet(rawSnapshot);

  // Match the cropped bouquet's exact aspect ratio with a dense, ultra-detailed ASCII grid
  // (~200 columns directly across the bouquet, native 1:1 glyphs with zero upscaling blur!)
  const cellWidth = 6.4;
  const cellHeight = 10;
  const rowAdvance = 8.2;
  const bouquetAspect = croppedSnapshot.width / Math.max(1, croppedSnapshot.height);

  const maxColumns = isStory ? 196 : 206;
  const maxRows = isStory ? 196 : 148;
  let columns = maxColumns;
  let rows = Math.round((columns * cellWidth) / (bouquetAspect * rowAdvance));
  if (rows > maxRows) {
    rows = maxRows;
    columns = Math.max(
      64,
      Math.round((rows * rowAdvance * bouquetAspect) / cellWidth),
    );
  }

  const asciiRenderer = new AsciiRenderer({
    columns,
    rows,
    cellWidth,
    cellHeight,
    rowAdvance,
    transparentBackground: true,
    brightnessBoost: 1.3,
    saturationBoost: 1.38,
    luminanceGamma: 0.72,
    contrast: 1.2,
    cellFillAlpha: 0.16,
    fontFamily: MONO_FONT,
  });
  return asciiRenderer.render(croppedSnapshot);
}

const SERIF_FONT = '"Instrument Serif", Georgia, serif';
const MONO_FONT = '"IBM Plex Mono", Consolas, monospace';

let cachedStampPromise: Promise<HTMLImageElement | null> | null = null;
let cachedFontsPromise: Promise<void> | null = null;

function ensurePostcardFonts(): Promise<void> {
  if (!cachedFontsPromise) {
    cachedFontsPromise = (async () => {
      if (typeof document !== "undefined" && document.fonts?.ready) {
        try {
          await Promise.all([
            document.fonts.ready,
            document.fonts.load(`400 48px "Instrument Serif"`),
            document.fonts.load(`italic 400 48px "Instrument Serif"`),
            document.fonts.load(`500 20px "IBM Plex Mono"`),
          ]);
        } catch {
          // Proceed even if a specific font load check rejects.
        }
      }
    })();
  }
  return cachedFontsPromise;
}

function loadStampImage(): Promise<HTMLImageElement | null> {
  if (!cachedStampPromise) {
    cachedStampPromise = new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = botanicalStampUrl;
    });
  }
  return cachedStampPromise;
}

function formatDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      if (lines.length > 0 && lines.length < maxLines) {
        lines.push("");
      }
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          if (lines.length >= maxLines) return lines;
        }
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = "";
          for (const char of word) {
            if (ctx.measureText(chunk + char).width > maxWidth && chunk) {
              lines.push(chunk);
              if (lines.length >= maxLines) return lines;
              chunk = char;
            } else {
              chunk += char;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }

    if (currentLine && lines.length < maxLines) {
      lines.push(currentLine);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

function drawPaperTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
): void {
  // Subtle archival cotton-paper dither flecks (deterministic from seed)
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const next = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  for (let i = 0; i < 1600; i += 1) {
    const x = Math.floor(next() * width);
    const y = Math.floor(next() * height);
    const warm = next() > 0.5;
    ctx.fillStyle = warm
      ? "rgba(138, 118, 92, 0.055)"
      : "rgba(255, 252, 245, 0.25)";
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawPostmarkWaves(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
): void {
  ctx.save();
  ctx.strokeStyle = "rgba(74, 58, 46, 0.22)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const y = originY + i * 11;
    ctx.beginPath();
    ctx.moveTo(originX - 68, y);
    ctx.quadraticCurveTo(originX - 50, y - 5, originX - 32, y);
    ctx.quadraticCurveTo(originX - 16, y + 5, originX, y);
    ctx.stroke();
  }
  ctx.restore();
}

export async function renderPostcardBaseCanvas(
  params: Omit<PostcardRenderParams, "card" | "baseCanvas" | "targetCanvas">,
): Promise<HTMLCanvasElement> {
  await ensurePostcardFonts();
  const stampImg = await loadStampImage();
  const isStory = params.format === "story";
  const width = 1080;
  const height = isStory ? 1920 : 1350;
  const exportScale = params.exportScale ?? 1.5;
  const margin = 48;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * exportScale);
  canvas.height = Math.round(height * exportScale);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to create postcard canvas context.");
  }
  ctx.scale(exportScale, exportScale);

  // 1. Tactile archival cotton-paper base (#f2ebdc)
  ctx.fillStyle = "#f2ebdc";
  ctx.fillRect(0, 0, width, height);
  drawPaperTexture(ctx, width, height, params.seed);

  // Double fine archival letterpress border framing the entire print
  ctx.strokeStyle = "rgba(56, 45, 36, 0.20)";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);
  ctx.strokeStyle = "rgba(56, 45, 36, 0.09)";
  ctx.lineWidth = 1;
  ctx.strokeRect(34, 34, width - 68, height - 68);

  // Quiet archival header strip on cotton paper
  const headerY = 66;
  const matLeft = margin + 12;
  const matRight = width - margin - 12;
  ctx.font = `400 19px ${MONO_FONT}`;
  ctx.fillStyle = "#7a6d60";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`n° ${params.seed}`, matLeft, headerY);

  ctx.textAlign = "right";
  ctx.fillText(formatDate(params.date ?? new Date()), matRight, headerY);

  // 2. Recessed warm espresso-cacao photo square inside the unchanged cream postcard
  const plateX = matLeft;
  const plateY = headerY + 26;
  const plateW = matRight - matLeft;
  const plateH = isStory ? 1126 : 732;

  // Deep warm coffee/espresso fill ONLY inside the photo square (#2b211a)
  ctx.fillStyle = "#2b211a";
  ctx.fillRect(plateX, plateY, plateW, plateH);

  // Subtle warm gallery-light vignette so the dark espresso box feels rich, never flat black
  const innerShade = ctx.createRadialGradient(
    plateX + plateW / 2,
    plateY + plateH * 0.46,
    plateW * 0.08,
    plateX + plateW / 2,
    plateY + plateH * 0.48,
    plateW * 0.78,
  );
  innerShade.addColorStop(0, "rgba(78, 60, 46, 0.42)");
  innerShade.addColorStop(1, "rgba(24, 18, 14, 0.42)");
  ctx.fillStyle = innerShade;
  ctx.fillRect(plateX, plateY, plateW, plateH);

  // Subtle tactile paper grain restricted to the espresso photo square
  let speckSeed = (params.seed ^ 0x517cc1b7) >>> 0;
  for (let i = 0; i < 600; i += 1) {
    speckSeed = (Math.imul(speckSeed, 1664525) + 1013904223) >>> 0;
    const sx = plateX + (speckSeed % plateW);
    speckSeed = (Math.imul(speckSeed, 1664525) + 1013904223) >>> 0;
    const sy = plateY + (speckSeed % plateH);
    ctx.fillStyle =
      (speckSeed & 1) === 0
        ? "rgba(242, 235, 220, 0.045)"
        : "rgba(12, 8, 6, 0.14)";
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Crisp inset border framing the espresso photo square
  ctx.strokeStyle = "rgba(44, 33, 25, 0.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(plateX + 1, plateY + 1, plateW - 2, plateH - 2);
  ctx.strokeStyle = "rgba(242, 235, 220, 0.14)";
  ctx.lineWidth = 1;
  ctx.strokeRect(plateX + 10, plateY + 10, plateW - 20, plateH - 20);

  // High-resolution luminous ASCII bouquet (reuses frozen auto-cropped snapshot while editing text)
  const asciiCanvas =
    params.frozenAsciiBouquet ??
    capturePostcardAsciiBouquet(
      params.threeRenderer,
      params.format,
      params.frozenRotation,
    );

  // Fill ~84% of the espresso photo square with comfortable balanced margins on all 4 sides
  const padX = isStory ? 62 : 76;
  const padY = isStory ? 76 : 56;
  const fitScale = Math.min(
    (plateW - padX * 2) / asciiCanvas.width,
    (plateH - padY * 2) / asciiCanvas.height,
  );
  const drawW = Math.round(asciiCanvas.width * fitScale);
  const drawH = Math.round(asciiCanvas.height * fitScale);
  const drawX = Math.round(plateX + (plateW - drawW) / 2);
  const drawY = Math.round(plateY + (plateH - drawH) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(asciiCanvas, drawX, drawY, drawW, drawH);

  // 3. Pixel-art botanical postage stamp in the right corner of the paper mat
  const matTop = plateY + plateH + (isStory ? 44 : 34);
  const footerY = height - margin - 14;
  const stampW = isStory ? 148 : 124;
  const stampH = stampImg
    ? Math.round((stampImg.height / stampImg.width) * stampW)
    : Math.round(stampW * 1.16);
  const stampX = matRight - stampW - 4;
  const stampY = matTop - 4;

  if (stampImg) {
    drawPostmarkWaves(ctx, stampX + 6, stampY + Math.round(stampH * 0.38));
    ctx.save();
    ctx.translate(stampX + stampW / 2, stampY + stampH / 2);
    ctx.rotate(0.055);
    ctx.imageSmoothingEnabled = false;
    ctx.shadowColor = "rgba(38, 28, 20, 0.18)";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(stampImg, -stampW / 2, -stampH / 2, stampW, stampH);
    ctx.restore();
  }

  // 4. Fine archival footer rule
  const ruleY = footerY - 40;
  ctx.strokeStyle = "rgba(42, 34, 28, 0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(matLeft, ruleY);
  ctx.lineTo(matRight, ruleY);
  ctx.stroke();

  ctx.font = `500 22px ${MONO_FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#4d4239";
  ctx.fillText("ascii flowers", matLeft, footerY - 10);

  ctx.font = `400 20px ${MONO_FONT}`;
  ctx.textAlign = "right";
  ctx.fillStyle = "#7a6d60";
  ctx.fillText(
    params.language === "en" ? "botanical plate" : "tavola botanica",
    matRight,
    footerY - 10,
  );

  return canvas;
}

export async function renderPostcardCanvas(
  params: PostcardRenderParams,
): Promise<HTMLCanvasElement> {
  await ensurePostcardFonts();
  const isStory = params.format === "story";
  const width = 1080;
  const height = isStory ? 1920 : 1350;
  const exportScale = params.exportScale ?? 1.5;
  const margin = 48;
  const headerY = 66;
  const matLeft = margin + 12;
  const matRight = width - margin - 12;
  const plateY = headerY + 26;
  const plateH = isStory ? 1126 : 732;
  const matTop = plateY + plateH + (isStory ? 44 : 34);
  const stampW = isStory ? 148 : 124;
  const stampImg = await loadStampImage();
  const stampH = stampImg
    ? Math.round((stampImg.height / stampImg.width) * stampW)
    : Math.round(stampW * 1.16);
  const stampY = matTop - 4;

  const baseCanvas =
    params.baseCanvas ?? (await renderPostcardBaseCanvas(params));

  const targetW = Math.round(width * exportScale);
  const targetH = Math.round(height * exportScale);
  const canvas = params.targetCanvas ?? document.createElement("canvas");
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to create postcard canvas context.");
  }

  // Copy static cached plate cleanly in device pixels
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(baseCanvas, 0, 0);

  // Switch to logical postcard space to draw dynamic dedication typography only
  ctx.setTransform(exportScale, 0, 0, exportScale, 0, 0);

  const hasMessage = Boolean(
    params.card.to || params.card.msg || params.card.from,
  );
  const topTextMaxWidth = matRight - matLeft - stampW - 56;
  const fullTextMaxWidth = matRight - matLeft - 16;
  let cursorY = matTop + 6;

  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  if (hasMessage) {
    if (params.card.to) {
      const toPrefix = params.language === "en" ? "For" : "Per";
      ctx.font = `400 ${isStory ? 68 : 52}px ${SERIF_FONT}`;
      ctx.fillStyle = "#962434";
      ctx.fillText(`${toPrefix} ${params.card.to}`, matLeft, cursorY);
      cursorY += isStory ? 92 : 68;
    }

    if (params.card.msg) {
      const msgSize = isStory ? 56 : 42;
      const lineHeight = isStory ? 72 : 54;
      ctx.font = `italic 400 ${msgSize}px ${SERIF_FONT}`;
      ctx.fillStyle = "#201b17";

      // Use narrower width if message starts alongside the stamp
      const safeWidth =
        cursorY < stampY + stampH ? topTextMaxWidth : fullTextMaxWidth;
      const lines = wrapText(
        ctx,
        params.card.msg,
        safeWidth,
        isStory ? 5 : 4,
      );
      for (const line of lines) {
        if (line) {
          ctx.fillText(line, matLeft, cursorY);
        }
        cursorY += lineHeight;
      }
      cursorY += isStory ? 22 : 12;
    }

    if (params.card.from) {
      ctx.font = `400 ${isStory ? 44 : 34}px ${SERIF_FONT}`;
      ctx.fillStyle = "#62554a";
      ctx.fillText(`— ${params.card.from}`, matLeft, cursorY);
    }
  } else {
    const title =
      params.language === "en" ? "Botanical study" : "Erbario digitale";
    const subtitle =
      params.language === "en"
        ? "Arranged in real-time ASCII art."
        : "Composto dal vivo in caratteri ASCII.";

    ctx.font = `400 ${isStory ? 68 : 54}px ${SERIF_FONT}`;
    ctx.fillStyle = "#201b17";
    ctx.fillText(title, matLeft, cursorY);
    cursorY += isStory ? 84 : 64;

    ctx.font = `italic 400 ${isStory ? 46 : 36}px ${SERIF_FONT}`;
    ctx.fillStyle = "#62554a";
    ctx.fillText(subtitle, matLeft, cursorY);
  }

  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Failed to encode postcard PNG."));
      }
    }, "image/png");
  });
}
