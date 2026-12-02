import { createBouquetGenerator, createMixedBouquetGenerator } from "./bouquet.ts";
import { TARGET_BOUQUET_RADIUS } from "./bouquetConfig.ts";
import { daisyGenerator } from "./daisy.ts";
import { poppyGenerator } from "./poppy.ts";
import { sunflowerGenerator } from "./sunflower.ts";
import type { FlowerGenerator } from "./types.ts";

const poppyBouquetGenerator = createBouquetGenerator(poppyGenerator);
const mixedBouquetGenerator = createMixedBouquetGenerator(
  [
    { generator: sunflowerGenerator, count: 2, role: "hero" },
    { generator: poppyGenerator, role: "secondary" },
    { generator: poppyGenerator, role: "filler" },
  ],
  { targetRadius: TARGET_BOUQUET_RADIUS },
);

const generators: Record<string, FlowerGenerator> = {
  daisy: daisyGenerator,
  mixed: mixedBouquetGenerator,
  poppy: poppyBouquetGenerator,
  sunflower: sunflowerGenerator,
};

export function getFlowerGenerator(type: string): FlowerGenerator {
  const generator = generators[type];
  if (!generator) {
    throw new Error(`Unknown flower type: ${type}`);
  }
  return generator;
}
