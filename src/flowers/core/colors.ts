import type { SeededRandom } from "./random.ts";
import type { FlowerColorVariant, FlowerPreset } from "./types.ts";

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  if (!/^#[\da-f]{6}$/i.test(hex)) {
    throw new Error(`Invalid flower color: ${hex}`);
  }
  const value = Number.parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 0xff) / 255,
    ((value >> 8) & 0xff) / 255,
    (value & 0xff) / 255,
  ];
}

export function rgbToHsl(
  [red, green, blue]: Rgb,
): [number, number, number] {
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;
  const lightness = (maximum + minimum) / 2;
  let hue = 0;
  let saturation = 0;

  if (delta > 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (maximum === red) {
      hue = ((green - blue) / delta) % 6;
    } else if (maximum === green) {
      hue = (blue - red) / delta + 2;
    } else {
      hue = (red - green) / delta + 4;
    }
    hue /= 6;
    if (hue < 0) {
      hue += 1;
    }
  }
  return [hue, saturation, lightness];
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const sector = hue * 6;
  const secondary = chroma * (1 - Math.abs((sector % 2) - 1));
  let red = 0;
  let green = 0;
  let blue = 0;

  if (sector < 1) {
    red = chroma;
    green = secondary;
  } else if (sector < 2) {
    red = secondary;
    green = chroma;
  } else if (sector < 3) {
    green = chroma;
    blue = secondary;
  } else if (sector < 4) {
    green = secondary;
    blue = chroma;
  } else if (sector < 5) {
    red = secondary;
    blue = chroma;
  } else {
    red = chroma;
    blue = secondary;
  }

  const offset = lightness - chroma / 2;
  const channels = [red, green, blue].map((channel) =>
    Math.round((channel + offset) * 255).toString(16).padStart(2, "0")
  );
  return `#${channels.join("")}`;
}

export function adjustHexBrightness(hex: string, factor: number): string {
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new Error("Brightness factor must be a positive finite number.");
  }
  const [hue, saturation, lightness] = rgbToHsl(hexToRgb(hex));
  return hslToHex(hue, saturation, Math.min(1, lightness * factor));
}

export interface ResolvedBotanicalPalette {
  variant: FlowerColorVariant;
  petalBaseColor: string;
  petalColor: string;
  petalTipColor: string;
  petalThroatColor: string;
  petalSpotColor: string;
  centerCore: string;
  centerStamen: string;
  stigmaColor: string;
}

export function resolveBotanicalPalette(
  random: SeededRandom,
  preset: FlowerPreset,
  speciesLabel: string,
): ResolvedBotanicalPalette {
  const variants = preset.palette.variants;
  if (!variants?.length) {
    throw new Error(
      `${speciesLabel} preset must define at least one weighted color variant.`,
    );
  }
  const variant = random.weightedChoice(variants);
  if (
    !variant.throatColor ||
    !variant.spotColor ||
    !variant.centerCore ||
    !variant.centerStamen ||
    !variant.stigmaColor
  ) {
    throw new Error(
      `${speciesLabel} color variant "${variant.name}" must define throat, spot, center, stamen, and stigma colors.`,
    );
  }

  const brightnessFactor = random.range(0.95, 1.04);
  const petalBaseColor = adjustHexBrightness(variant.petalBase, brightnessFactor);
  const petalColor = adjustHexBrightness(variant.petalMain, brightnessFactor);
  const petalTipColor = adjustHexBrightness(variant.petalTip, brightnessFactor);
  const petalThroatColor = adjustHexBrightness(
    variant.throatColor,
    brightnessFactor,
  );
  const petalSpotColor = adjustHexBrightness(variant.spotColor, brightnessFactor);
  const centerCore = adjustHexBrightness(variant.centerCore, brightnessFactor);
  const centerStamen = adjustHexBrightness(
    variant.centerStamen,
    brightnessFactor,
  );
  const stigmaColor = adjustHexBrightness(variant.stigmaColor, brightnessFactor);

  for (const color of [
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    centerCore,
    centerStamen,
    stigmaColor,
  ]) {
    hexToRgb(color);
  }

  return {
    variant,
    petalBaseColor,
    petalColor,
    petalTipColor,
    petalThroatColor,
    petalSpotColor,
    centerCore,
    centerStamen,
    stigmaColor,
  };
}
