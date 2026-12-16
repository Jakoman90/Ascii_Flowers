import type { Group, Mesh } from "three";

export type FlowerSpeciesId =
  | "cornflower"
  | "craspedia"
  | "daisy"
  | "eucalyptus"
  | "gypsophila"
  | "lavender"
  | "lily"
  | "peony"
  | "poppy"
  | "ranunculus"
  | "rose"
  | "snapdragon"
  | "sunflower"
  | "tulip";

export type PetalGeometryProfile = "current" | "site";

export interface TepalLocalPoint {
  radial: number;
  height: number;
  lateral: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface PetalParameters {
  center: Point;
  angle: number;
  length: number;
  width: number;
  visible?: boolean;
  tuckBend?: number;
  corollaClosure?: number;
  coneRiseFactor?: number;
  whorl?: number;
  noiseOffset: number;
  depth: number;
  cup: number;
  curl: number;
  samples: number;
  edgeNoise: [number, number];
}

export interface StemParameters {
  start: Point;
  control1: Point;
  control2: Point;
  end: Point;
  width: number;
  color: string;
}

export interface FlowerCenterProfile {
  radius: number;
  positionYFactor: number;
  scale: [number, number, number];
  color: string;
  emissive: string;
  emissiveIntensity: number;
  stamenColors: readonly string[];
  stamenCount?: number;
}

export interface FlowerColorVariant {
  name: string;
  weight: number;
  petalBase: string;
  petalMain: string;
  petalTip: string;
  centerCore?: string;
  centerStamen?: string;
  throatColor?: string;
  spotColor?: string;
  stigmaColor?: string;
  emissiveIntensity?: number;
}

export interface FlowerMap {
  type: string;
  seed: number;
  center: Point;
  boundingRadius: number;
  hue: number;
  saturation: number;
  depth: number;
  petals: PetalParameters[];
  stem: StemParameters;
  petalBaseColor?: string;
  petalColor?: string;
  petalTipColor?: string;
  innerPetalColor?: string;
  petalThroatColor?: string;
  petalSpotColor?: string;
  stigmaColor?: string;
  petalEmissiveIntensity?: number;
  petalLightness?: number;
  centerProfile?: FlowerCenterProfile;
  animation: FlowerPreset["animation"];
  bouquet?: FlowerMap[];
  sceneOffset?: {
    x: number;
    y: number;
    z: number;
    stemBaseX?: number;
    stemBaseZ?: number;
    rollAngle?: number;
    repulsionX?: number;
    repulsionZ?: number;
    tiltScale?: number;
    radialShell?: 0 | 1 | 2;
    bouquetRadius?: number;
  };
}

export type BouquetFlowerRole = "hero" | "secondary" | "filler";

export interface BouquetSpeciesProfile {
  scale: number;
  role: BouquetFlowerRole;
  visualWeight: number;
  spacingMultiplier: number;
  heightOffset: number;
}

export interface BouquetEntry {
  generator: FlowerGenerator;
  count?: number;
  maxCount?: number;
  role?: BouquetFlowerRole;
}

export interface MixedBouquetOptions {
  targetRadius?: number;
}

export interface FlowerGenerator {
  type: string;
  createMap(seed: number): FlowerMap;
  render(map: FlowerMap, size?: number): ImageData;
  bouquetProfile?: BouquetSpeciesProfile;
  bouquetCenterScale?: number;
  calculateCrownRadius?: (
    petals: readonly PetalParameters[],
    closure?: number,
  ) => number;
  renderLayer?: (
    map: FlowerMap,
    layer: FlowerRenderLayer,
    size?: number,
  ) => ImageData;
}

export type FlowerRenderLayer = "stem" | "petals" | "center" | "all";

export interface FlowerPreset {
  type: string;
  description?: string;
  palette: {
    hueRange?: [number, number][];
    saturation?: number;
    value?: number;
    edgeSaturation?: number;
    variants?: readonly FlowerColorVariant[];
  };
  petalStyle: {
    count: number;
    samples: number;
    edgeNoise: [number, number];
    curl: [number, number];
    cup: [number, number];
  };
  animation: {
    rotationSpeed: number;
    swayAmplitude: number;
    swaySpeed: number;
  };
}

export interface FlowerPreviewCamera {
  distance: number;
  elevation: number;
  targetY: number;
}

export interface Flower3DBuilder {
  readonly referencePetalLength: number;
  readonly overrideSingleStemStartY: boolean;
  getNeckOffset(scale: number): number;
  createLeaves?: (
    group: Group,
    map: FlowerMap,
    scale: number,
    isBouquet: boolean,
  ) => void;
  createPetals: (
    head: Group,
    map: FlowerMap,
    geometryProfile: PetalGeometryProfile,
  ) => Mesh[];
  createCenter: (head: Group, map: FlowerMap, scale: number) => Mesh;
}

export interface FlowerModule {
  readonly type: FlowerSpeciesId;
  readonly label: string;
  readonly allowedRoles: readonly BouquetFlowerRole[];
  readonly generator: FlowerGenerator;
  readonly scene3d: Flower3DBuilder;
  readonly previewCamera: FlowerPreviewCamera;
}
