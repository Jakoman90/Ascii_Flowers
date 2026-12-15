import type { FlowerPreset } from "./types.ts";

export function numberPair(
  values: readonly number[],
  field: string,
): [number, number] {
  const [first, second] = values;
  if (values.length !== 2 || first === undefined || second === undefined) {
    throw new Error(`Preset field "${field}" must contain two numbers.`);
  }
  return [first, second];
}

export interface RawFlowerPresetJson {
  type: string;
  description?: string;
  palette: {
    hueRange?: number[][];
    saturation?: number;
    value?: number;
    edgeSaturation?: number;
    variants?: FlowerPreset["palette"]["variants"];
  };
  petalStyle: {
    count: number;
    samples: number;
    edgeNoise: readonly number[];
    curl: readonly number[];
    cup: readonly number[];
  };
  animation: FlowerPreset["animation"];
}

export function normalizeFlowerPreset(
  raw: RawFlowerPresetJson,
  speciesName: string,
): FlowerPreset {
  const { hueRange, ...restPalette } = raw.palette;
  return {
    ...raw,
    palette: {
      ...restPalette,
      ...(hueRange
        ? {
            hueRange: hueRange.map((range, index) =>
              numberPair(range, `${speciesName}.palette.hueRange[${index}]`),
            ),
          }
        : {}),
    },
    petalStyle: {
      ...raw.petalStyle,
      edgeNoise: numberPair(
        raw.petalStyle.edgeNoise,
        `${speciesName}.petalStyle.edgeNoise`,
      ),
      curl: numberPair(raw.petalStyle.curl, `${speciesName}.petalStyle.curl`),
      cup: numberPair(raw.petalStyle.cup, `${speciesName}.petalStyle.cup`),
    },
  };
}
