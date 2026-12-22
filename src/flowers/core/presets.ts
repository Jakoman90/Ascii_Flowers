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
    variants?: FlowerPreset["palette"]["variants"];
  };
  petalStyle: {
    count: number;
    edgeNoise: readonly number[];
    curl: readonly number[];
    cup: readonly number[];
  };
}

export function normalizeFlowerPreset(
  raw: RawFlowerPresetJson,
  speciesName: string,
): FlowerPreset {
  return {
    ...raw,
    palette: {
      ...raw.palette,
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
