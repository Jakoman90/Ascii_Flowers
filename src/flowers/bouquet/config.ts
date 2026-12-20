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
 * A slightly lower factor brings the measured crowns closer and encourages
 * light petal shingling across the 3D dome.
 */
export const PACKING_TIGHTNESS = 0.65;
/**
 * Target outer packing boundary (centerDistance + packingRadius, layout px) when
 * adaptively filling a mixed bouquet so all outer flowers sit flush on one circle.
 */
export const TARGET_BOUQUET_RADIUS = 455;
/** Safety cap for dynamically generated flowers per adaptive entry. */
export const MAX_ADAPTIVE_FLOWERS_PER_ENTRY = 24;
/** Scale multiplier applied when a non-filler species is assigned the "filler" role. */
export const FILLER_SCALE_MULTIPLIER = 0.84;
/** Scale multiplier applied when a native filler species is promoted to the "secondary" role. */
export const SECONDARY_PROMOTION_SCALE_MULTIPLIER = 1.18;
/** Multi-pass filler scale tiers (role-override fillers, e.g. a poppy used as filler). */
export const FILLER_SCALE_TIERS: readonly number[] = [0.72, 0.56];
/** Multi-pass scale tiers for native fillers (e.g. daisy): full size first, then smaller to plug tight pockets. */
export const NATIVE_FILLER_SCALE_TIERS: readonly number[] = [1, 0.8, 0.64];
/** Adaptive secondaries stop this far (layout px) inside the target radius, leaving the rim for fillers. */
export const SECONDARY_RADIUS_INSET = 15;
/** Adaptive fillers may extend this far (layout px) beyond the target radius to close perimeter gaps. */
export const FILLER_RADIUS_OUTSET = 20;
/** Placement bonus (layout px) per tangent contact, so candidates nested in pockets win over open-rim spots. */
export const POCKET_CONTACT_BONUS = 18;
/** Vertical offset applied to filler flowers so they nestle slightly below focal/secondary rims. */
export const FILLER_HEIGHT_OFFSET = -0.05;
/** Vertical height rise of the dome from perimeter skirt to center (world units). */
export const DOME_RISE = 1.35;
/** Base height at the outer edge of the bouquet dome (world units). */
export const DOME_BASE_HEIGHT = 0.45;
/** Power exponent controlling the dome curvature from center (0) to edge (1). */
export const DOME_EXPONENT = 1.45;
/** Maximum radius (layout px) of the gathered stem bundle at the bouquet base. */
export const STEM_BUNDLE_BASE_RADIUS = 18;
/** Pinch ratio (<1) at the stem hand-grip waist relative to the base radius. */
export const STEM_WAIST_RATIO = 0.5;
export const MAX_REACH_RATIO = 0.55;
export const DIRECTIONAL_CUPPING_STRENGTH = 0.38;
export const MAX_TUCK_BEND = 0.34;
export const MAX_OUTWARD_TILT = 0.72;
export const REPULSION_TILT = 0.3;
export const TILT_SCALE = 1;

export const ENABLE_SHELL_TUCKING = false;
export const ENABLE_DIRECTIONAL_CUPPING = true;
export const ENABLE_REPULSION_TILT = false;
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
    closure: 0.62,
    closureVariation: 0,
    tiltScale: 1,
    distanceMultiplier: 1,
    gearMeshing: true,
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
