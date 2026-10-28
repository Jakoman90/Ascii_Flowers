import { createBouquetGenerator } from "./bouquet.ts";
import { daisyGenerator } from "./daisy.ts";
import { poppyGenerator } from "./poppy.ts";
import type { FlowerGenerator } from "./types.ts";

const generators: Record<string, FlowerGenerator> = {
  daisy: daisyGenerator,
  poppy: createBouquetGenerator(poppyGenerator),
};

export function getFlowerGenerator(type: string): FlowerGenerator {
  const generator = generators[type];
  if (!generator) {
    throw new Error(`Unknown flower type: ${type}`);
  }
  return generator;
}
