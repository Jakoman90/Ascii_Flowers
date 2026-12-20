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

import cornflowerSprite from "./species/cornflower/cornflower.png";
import craspediaSprite from "./species/craspedia/craspedia.png";
import daisySprite from "./species/daisy/daisy.png";
import eucalyptusSprite from "./species/eucalyptus/eucalyptus.png";
import gypsophilaSprite from "./species/gypsophila/gypsophila.png";
import lavenderSprite from "./species/lavender/lavender.png";
import lilySprite from "./species/lily/lily.png";
import peonySprite from "./species/peony/peony.png";
import poppySprite from "./species/poppy/poppy.png";
import ranunculusSprite from "./species/ranunculus/ranunculus.png";
import roseSprite from "./species/rose/rose.png";
import snapdragonSprite from "./species/snapdragon/snapdragon.png";
import sunflowerSprite from "./species/sunflower/sunflower.png";
import tulipSprite from "./species/tulip/tulip.png";

export const SPECIES_SPRITES: Record<FlowerSpeciesId, string> = {
  cornflower: cornflowerSprite,
  craspedia: craspediaSprite,
  daisy: daisySprite,
  eucalyptus: eucalyptusSprite,
  gypsophila: gypsophilaSprite,
  lavender: lavenderSprite,
  lily: lilySprite,
  peony: peonySprite,
  poppy: poppySprite,
  ranunculus: ranunculusSprite,
  rose: roseSprite,
  snapdragon: snapdragonSprite,
  sunflower: sunflowerSprite,
  tulip: tulipSprite,
};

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

export function getSpeciesSprite(species: FlowerSpeciesId): string {
  return SPECIES_SPRITES[species];
}
