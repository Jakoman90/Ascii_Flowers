/** Bouquet geometry constants. Distances are layout pixels unless noted. */
export const FLOWER_COUNT = 17;
export const PETAL_SCALE = 0.64;
export const COROLLA_CLOSURE = 0.45;
export const SHELL_STEP = 120;
export const TUCK_MARGIN = 0.032;
/** Minimum gap (layout px) between crown edges after adaptive placement. */
export const CROWN_GAP = 0;
/**
 * Packing tightness factor (0–1) applied to (crownRadius_i + crownRadius_j).
 * ~0.72 keeps center disks & inner petals clear (0 receptacle intrusions) while
 * letting outer petal rims shingle over staggered heights without gaps/holes.
 */
export const PACKING_TIGHTNESS = 0.72;
export const MAX_REACH_RATIO = 0.55;
export const DIRECTIONAL_CUPPING_STRENGTH = 0.38;
export const MAX_TUCK_BEND = 0.34;
export const RELAX_PASSES = 30;
export const MAX_OUTWARD_TILT = 0.45;
export const REPULSION_TILT = 0.3;
export const TILT_SCALE = 1;

export const ENABLE_SHELL_TUCKING = true;
export const ENABLE_DIRECTIONAL_CUPPING = true;
export const ENABLE_REPULSION_TILT = true;
export const ENABLE_GEAR_MESHING = true;

export type BouquetPresetName = "default" | "conservative" | "intermediate" | "closed";

export interface BouquetPreset {
  closure: number;
  closureVariation: number;
  tiltScale: number;
  distanceMultiplier: number;
  gearMeshing: boolean;
}

export const BOUQUET_PRESETS: Record<BouquetPresetName, BouquetPreset> = {
  default: {
    closure: COROLLA_CLOSURE,
    closureVariation: 0.15,
    tiltScale: 1,
    distanceMultiplier: 1,
    gearMeshing: ENABLE_GEAR_MESHING,
  },
  conservative: {
    closure: 0.6,
    closureVariation: 0,
    tiltScale: 0,
    distanceMultiplier: 1,
    gearMeshing: false,
  },
  intermediate: {
    closure: 0.9,
    closureVariation: 0,
    tiltScale: 1,
    distanceMultiplier: 1,
    gearMeshing: false,
  },
  closed: {
    closure: 1.2,
    closureVariation: 0,
    tiltScale: 1,
    distanceMultiplier: 1,
    gearMeshing: false,
  },
};

export const SELECTED_BOUQUET_PRESET: BouquetPresetName = "conservative";
