import type {
  FlowerModule,
  FlowerSpeciesId,
} from "./core/types.ts";
import { cornflowerModule } from "./species/cornflower/index.ts";
import { craspediaModule } from "./species/craspedia/index.ts";
import { daisyModule } from "./species/daisy/index.ts";
import { eucalyptusModule } from "./species/eucalyptus/index.ts";
import { gypsophilaModule } from "./species/gypsophila/index.ts";
import { lavenderModule } from "./species/lavender/index.ts";
import { lilyModule } from "./species/lily/index.ts";
import { peonyModule } from "./species/peony/index.ts";
import { poppyModule } from "./species/poppy/index.ts";
import { ranunculusModule } from "./species/ranunculus/index.ts";
import { roseModule } from "./species/rose/index.ts";
import { snapdragonModule } from "./species/snapdragon/index.ts";
import { sunflowerModule } from "./species/sunflower/index.ts";
import { tulipModule } from "./species/tulip/index.ts";

export const FLOWER_MODULES: readonly FlowerModule[] = [
  lilyModule,
  peonyModule,
  roseModule,
  sunflowerModule,
  poppyModule,
  ranunculusModule,
  snapdragonModule,
  tulipModule,
  daisyModule,
  lavenderModule,
  craspediaModule,
  cornflowerModule,
  eucalyptusModule,
  gypsophilaModule,
];

export const FLOWER_CATALOG: Record<FlowerSpeciesId, FlowerModule> = {
  cornflower: cornflowerModule,
  craspedia: craspediaModule,
  daisy: daisyModule,
  eucalyptus: eucalyptusModule,
  gypsophila: gypsophilaModule,
  lavender: lavenderModule,
  lily: lilyModule,
  peony: peonyModule,
  poppy: poppyModule,
  ranunculus: ranunculusModule,
  rose: roseModule,
  snapdragon: snapdragonModule,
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
