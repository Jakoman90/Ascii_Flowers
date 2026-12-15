import type {
  FlowerModule,
  FlowerSpeciesId,
} from "./core/types.ts";
import { daisyModule } from "./species/daisy/index.ts";
import { lilyModule } from "./species/lily/index.ts";
import { peonyModule } from "./species/peony/index.ts";
import { poppyModule } from "./species/poppy/index.ts";
import { sunflowerModule } from "./species/sunflower/index.ts";
import { tulipModule } from "./species/tulip/index.ts";

export const FLOWER_MODULES: readonly FlowerModule[] = [
  lilyModule,
  peonyModule,
  sunflowerModule,
  poppyModule,
  tulipModule,
  daisyModule,
];

export const FLOWER_CATALOG: Record<FlowerSpeciesId, FlowerModule> = {
  daisy: daisyModule,
  lily: lilyModule,
  peony: peonyModule,
  poppy: poppyModule,
  sunflower: sunflowerModule,
  tulip: tulipModule,
};

export function getFlowerModule(type: string): FlowerModule | undefined {
  return Object.prototype.hasOwnProperty.call(FLOWER_CATALOG, type)
    ? FLOWER_CATALOG[type as FlowerSpeciesId]
    : undefined;
}

export function getSpeciesLabel(species: FlowerSpeciesId): string {
  return FLOWER_CATALOG[species].label;
}
