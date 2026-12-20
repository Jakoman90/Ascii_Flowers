import { FLOWER_CATALOG } from "../catalog.ts";
import type { BouquetEntry, FlowerGenerator } from "../core/types.ts";
import { TARGET_BOUQUET_RADIUS } from "./config.ts";
import { createMixedBouquetGenerator } from "./layout.ts";

export type HeroSpecies = "lily" | "peony" | "rose" | "sunflower";
export type SecondarySpecies = "cornflower" | "poppy" | "ranunculus" | "snapdragon" | "tulip";
export type FillerSpecies =
  | "cornflower"
  | "craspedia"
  | "daisy"
  | "eucalyptus"
  | "gypsophila"
  | "lavender"
  | "poppy"
  | "tulip";

export interface BouquetSpeciesSelection {
  enabled: boolean;
  count?: number;
}

export interface BouquetSelection {
  hero: Record<HeroSpecies, BouquetSpeciesSelection>;
  secondary: Record<SecondarySpecies, BouquetSpeciesSelection>;
  filler: Record<FillerSpecies, BouquetSpeciesSelection>;
}

export const HERO_SPECIES: readonly HeroSpecies[] = ["lily", "peony", "rose", "sunflower"];
export const SECONDARY_SPECIES: readonly SecondarySpecies[] = [
  "poppy",
  "ranunculus",
  "snapdragon",
  "tulip",
  "cornflower",
];
export const FILLER_SPECIES: readonly FillerSpecies[] = [
  "craspedia",
  "daisy",
  "lavender",
  "cornflower",
  "eucalyptus",
  "gypsophila",
  "poppy",
  "tulip",
];

export const HERO_MIN_COUNT = 0;
export const HERO_MAX_COUNT = 4;
export const ADAPTIVE_MIN_FIXED_COUNT = 1;
export const ADAPTIVE_MAX_FIXED_COUNT = 12;

export const BOUQUET_SELECTION_STORAGE_KEY = "ascii-flowers.bouquet-selection.v1";
export const BOUQUET_SELECTION_QUERY_PARAM = "mix";

const HERO_GENERATORS: Record<HeroSpecies, FlowerGenerator> = {
  lily: FLOWER_CATALOG.lily.generator,
  peony: FLOWER_CATALOG.peony.generator,
  rose: FLOWER_CATALOG.rose.generator,
  sunflower: FLOWER_CATALOG.sunflower.generator,
};

const SECONDARY_GENERATORS: Record<SecondarySpecies, FlowerGenerator> = {
  cornflower: FLOWER_CATALOG.cornflower.generator,
  poppy: FLOWER_CATALOG.poppy.generator,
  ranunculus: FLOWER_CATALOG.ranunculus.generator,
  snapdragon: FLOWER_CATALOG.snapdragon.generator,
  tulip: FLOWER_CATALOG.tulip.generator,
};

const FILLER_GENERATORS: Record<FillerSpecies, FlowerGenerator> = {
  cornflower: FLOWER_CATALOG.cornflower.generator,
  craspedia: FLOWER_CATALOG.craspedia.generator,
  daisy: FLOWER_CATALOG.daisy.generator,
  eucalyptus: FLOWER_CATALOG.eucalyptus.generator,
  gypsophila: FLOWER_CATALOG.gypsophila.generator,
  lavender: FLOWER_CATALOG.lavender.generator,
  poppy: FLOWER_CATALOG.poppy.generator,
  tulip: FLOWER_CATALOG.tulip.generator,
};

export const DEFAULT_BOUQUET_SELECTION: BouquetSelection = {
  hero: {
    lily: { enabled: true, count: 1 },
    peony: { enabled: true, count: 1 },
    rose: { enabled: true, count: 1 },
    sunflower: { enabled: true, count: 1 },
  },
  secondary: {
    cornflower: { enabled: false },
    poppy: { enabled: true },
    ranunculus: { enabled: true },
    snapdragon: { enabled: true },
    tulip: { enabled: true },
  },
  filler: {
    cornflower: { enabled: true },
    craspedia: { enabled: true },
    daisy: { enabled: true },
    eucalyptus: { enabled: true },
    gypsophila: { enabled: true },
    lavender: { enabled: true },
    poppy: { enabled: true },
    tulip: { enabled: false },
  },
};

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeHeroItem(
  raw: unknown,
  fallback: BouquetSpeciesSelection,
): BouquetSpeciesSelection {
  if (!raw || typeof raw !== "object") {
    return { ...fallback };
  }
  const record = raw as Record<string, unknown>;
  const enabled = typeof record.enabled === "boolean" ? record.enabled : fallback.enabled;
  const rawCount =
    typeof record.count === "number" && Number.isFinite(record.count)
      ? clampInt(record.count, HERO_MIN_COUNT, HERO_MAX_COUNT)
      : fallback.count ?? 1;
  if (!enabled || rawCount === 0) {
    return { enabled: false, count: rawCount };
  }
  return { enabled: true, count: rawCount };
}

function sanitizeAdaptiveItem(
  raw: unknown,
  fallback: BouquetSpeciesSelection,
): BouquetSpeciesSelection {
  if (!raw || typeof raw !== "object") {
    return { ...fallback };
  }
  const record = raw as Record<string, unknown>;
  const enabled = typeof record.enabled === "boolean" ? record.enabled : fallback.enabled;
  if (typeof record.count === "number" && Number.isFinite(record.count)) {
    return {
      enabled,
      count: clampInt(record.count, ADAPTIVE_MIN_FIXED_COUNT, ADAPTIVE_MAX_FIXED_COUNT),
    };
  }
  return { enabled };
}

export function cloneBouquetSelection(selection: BouquetSelection): BouquetSelection {
  return {
    hero: {
      lily: { ...selection.hero.lily },
      peony: { ...selection.hero.peony },
      rose: { ...selection.hero.rose },
      sunflower: { ...selection.hero.sunflower },
    },
    secondary: {
      cornflower: { ...selection.secondary.cornflower },
      poppy: { ...selection.secondary.poppy },
      ranunculus: { ...selection.secondary.ranunculus },
      snapdragon: { ...selection.secondary.snapdragon },
      tulip: { ...selection.secondary.tulip },
    },
    filler: {
      cornflower: { ...selection.filler.cornflower },
      craspedia: { ...selection.filler.craspedia },
      daisy: { ...selection.filler.daisy },
      eucalyptus: { ...selection.filler.eucalyptus },
      gypsophila: { ...selection.filler.gypsophila },
      lavender: { ...selection.filler.lavender },
      poppy: { ...selection.filler.poppy },
      tulip: { ...selection.filler.tulip },
    },
  };
}

export function createEmptyBouquetSelection(): BouquetSelection {
  return {
    hero: {
      lily: { enabled: false, count: 0 },
      peony: { enabled: false, count: 0 },
      rose: { enabled: false, count: 0 },
      sunflower: { enabled: false, count: 0 },
    },
    secondary: {
      cornflower: { enabled: false },
      poppy: { enabled: false },
      ranunculus: { enabled: false },
      snapdragon: { enabled: false },
      tulip: { enabled: false },
    },
    filler: {
      cornflower: { enabled: false },
      craspedia: { enabled: false },
      daisy: { enabled: false },
      eucalyptus: { enabled: false },
      gypsophila: { enabled: false },
      lavender: { enabled: false },
      poppy: { enabled: false },
      tulip: { enabled: false },
    },
  };
}

export function sanitizeBouquetSelection(raw: unknown): BouquetSelection {
  if (!raw || typeof raw !== "object") {
    return cloneBouquetSelection(DEFAULT_BOUQUET_SELECTION);
  }
  const record = raw as Record<string, unknown>;
  const heroRaw = (record.hero && typeof record.hero === "object"
    ? record.hero
    : {}) as Record<string, unknown>;
  const secondaryRaw = (record.secondary && typeof record.secondary === "object"
    ? record.secondary
    : {}) as Record<string, unknown>;
  const fillerRaw = (record.filler && typeof record.filler === "object"
    ? record.filler
    : {}) as Record<string, unknown>;

  return {
    hero: {
      lily: sanitizeHeroItem(heroRaw.lily, DEFAULT_BOUQUET_SELECTION.hero.lily),
      peony: sanitizeHeroItem(
        heroRaw.peony,
        DEFAULT_BOUQUET_SELECTION.hero.peony,
      ),
      rose: sanitizeHeroItem(
        heroRaw.rose,
        DEFAULT_BOUQUET_SELECTION.hero.rose,
      ),
      sunflower: sanitizeHeroItem(
        heroRaw.sunflower,
        DEFAULT_BOUQUET_SELECTION.hero.sunflower,
      ),
    },
    secondary: {
      cornflower: sanitizeAdaptiveItem(
        secondaryRaw.cornflower,
        DEFAULT_BOUQUET_SELECTION.secondary.cornflower,
      ),
      poppy: sanitizeAdaptiveItem(
        secondaryRaw.poppy,
        DEFAULT_BOUQUET_SELECTION.secondary.poppy,
      ),
      ranunculus: sanitizeAdaptiveItem(
        secondaryRaw.ranunculus,
        DEFAULT_BOUQUET_SELECTION.secondary.ranunculus,
      ),
      snapdragon: sanitizeAdaptiveItem(
        secondaryRaw.snapdragon,
        DEFAULT_BOUQUET_SELECTION.secondary.snapdragon,
      ),
      tulip: sanitizeAdaptiveItem(
        secondaryRaw.tulip,
        DEFAULT_BOUQUET_SELECTION.secondary.tulip,
      ),
    },
    filler: {
      cornflower: sanitizeAdaptiveItem(
        fillerRaw.cornflower,
        DEFAULT_BOUQUET_SELECTION.filler.cornflower,
      ),
      craspedia: sanitizeAdaptiveItem(
        fillerRaw.craspedia,
        DEFAULT_BOUQUET_SELECTION.filler.craspedia,
      ),
      daisy: sanitizeAdaptiveItem(
        fillerRaw.daisy,
        DEFAULT_BOUQUET_SELECTION.filler.daisy,
      ),
      eucalyptus: sanitizeAdaptiveItem(
        fillerRaw.eucalyptus,
        DEFAULT_BOUQUET_SELECTION.filler.eucalyptus,
      ),
      gypsophila: sanitizeAdaptiveItem(
        fillerRaw.gypsophila,
        DEFAULT_BOUQUET_SELECTION.filler.gypsophila,
      ),
      lavender: sanitizeAdaptiveItem(
        fillerRaw.lavender,
        DEFAULT_BOUQUET_SELECTION.filler.lavender,
      ),
      poppy: sanitizeAdaptiveItem(
        fillerRaw.poppy,
        DEFAULT_BOUQUET_SELECTION.filler.poppy,
      ),
      tulip: sanitizeAdaptiveItem(
        fillerRaw.tulip,
        DEFAULT_BOUQUET_SELECTION.filler.tulip,
      ),
    },
  };
}

export function selectionToEntries(selection: BouquetSelection): BouquetEntry[] {
  const entries: BouquetEntry[] = [];

  for (const species of HERO_SPECIES) {
    const item = selection.hero[species];
    if (!item?.enabled) continue;
    const count = clampInt(item.count ?? 1, HERO_MIN_COUNT, HERO_MAX_COUNT);
    if (count < 1) continue;
    entries.push({
      generator: HERO_GENERATORS[species],
      count,
      role: "hero",
    });
  }

  for (const species of SECONDARY_SPECIES) {
    const item = selection.secondary[species];
    if (!item?.enabled) continue;
    const count =
      typeof item.count === "number" && Number.isFinite(item.count)
        ? clampInt(item.count, ADAPTIVE_MIN_FIXED_COUNT, ADAPTIVE_MAX_FIXED_COUNT)
        : undefined;
    entries.push({
      generator: SECONDARY_GENERATORS[species],
      ...(count !== undefined ? { count } : {}),
      role: "secondary",
    });
  }

  for (const species of FILLER_SPECIES) {
    const item = selection.filler[species];
    if (!item?.enabled) continue;
    const count =
      typeof item.count === "number" && Number.isFinite(item.count)
        ? clampInt(item.count, ADAPTIVE_MIN_FIXED_COUNT, ADAPTIVE_MAX_FIXED_COUNT)
        : undefined;
    entries.push({
      generator: FILLER_GENERATORS[species],
      ...(count !== undefined ? { count } : {}),
      role: "filler",
    });
  }

  return entries;
}

export function hasSelectedFlowers(selection: BouquetSelection): boolean {
  return selectionToEntries(selection).length > 0;
}

export function createBouquetGeneratorFromSelection(
  selection: BouquetSelection,
): FlowerGenerator {
  const entries = selectionToEntries(selection);
  if (entries.length === 0) {
    throw new Error("Il bouquet richiede almeno un fiore selezionato.");
  }
  return createMixedBouquetGenerator(entries, {
    targetRadius: TARGET_BOUQUET_RADIUS,
  });
}

export function encodeBouquetSelection(selection: BouquetSelection): string {
  const heroParts: string[] = [];
  for (const species of HERO_SPECIES) {
    const item = selection.hero[species];
    if (item.enabled && (item.count ?? 1) >= 1) {
      heroParts.push(
        `${species}=${clampInt(item.count ?? 1, 1, HERO_MAX_COUNT)}`,
      );
    }
  }

  const secondaryParts: string[] = [];
  for (const species of SECONDARY_SPECIES) {
    const item = selection.secondary[species];
    if (item.enabled) {
      const value =
        item.count === undefined
          ? "auto"
          : String(
              clampInt(item.count, ADAPTIVE_MIN_FIXED_COUNT, ADAPTIVE_MAX_FIXED_COUNT),
            );
      secondaryParts.push(`${species}=${value}`);
    }
  }

  const fillerParts: string[] = [];
  for (const species of FILLER_SPECIES) {
    const item = selection.filler[species];
    if (item.enabled) {
      const value =
        item.count === undefined
          ? "auto"
          : String(
              clampInt(item.count, ADAPTIVE_MIN_FIXED_COUNT, ADAPTIVE_MAX_FIXED_COUNT),
            );
      fillerParts.push(`${species}=${value}`);
    }
  }

  const segments: string[] = [];
  if (heroParts.length > 0) segments.push(`h:${heroParts.join(",")}`);
  if (secondaryParts.length > 0) segments.push(`s:${secondaryParts.join(",")}`);
  if (fillerParts.length > 0) segments.push(`f:${fillerParts.join(",")}`);

  return segments.length > 0 ? segments.join(";") : "empty";
}

export function decodeBouquetSelection(encoded: string): BouquetSelection | null {
  const trimmed = encoded.trim();
  if (!trimmed) return null;
  if (trimmed === "empty") {
    return createEmptyBouquetSelection();
  }

  const result = createEmptyBouquetSelection();
  const segments = trimmed.split(";").filter(Boolean);
  let recognizedAnySegment = false;

  for (const segment of segments) {
    const colonIndex = segment.indexOf(":");
    if (colonIndex <= 0) continue;
    const roleKey = segment.slice(0, colonIndex).trim();
    const body = segment.slice(colonIndex + 1).trim();
    if (roleKey !== "h" && roleKey !== "s" && roleKey !== "f") continue;
    recognizedAnySegment = true;
    if (!body) continue;

    for (const token of body.split(",")) {
      const [rawSpecies, rawValue] = token.split("=");
      const species = rawSpecies?.trim();
      const value = rawValue?.trim();
      if (!species) continue;

      if (
        roleKey === "h" &&
        (species === "lily" ||
          species === "peony" ||
          species === "rose" ||
          species === "sunflower")
      ) {
        const parsed = Number.parseInt(value ?? "1", 10);
        const count = Number.isFinite(parsed)
          ? clampInt(parsed, HERO_MIN_COUNT, HERO_MAX_COUNT)
          : 1;
        result.hero[species] = {
          enabled: count >= 1,
          count,
        };
      } else if (
        roleKey === "s" &&
        (species === "cornflower" ||
          species === "poppy" ||
          species === "ranunculus" ||
          species === "snapdragon" ||
          species === "tulip")
      ) {
        if (!value || value === "auto") {
          result.secondary[species] = { enabled: true };
        } else {
          const parsed = Number.parseInt(value, 10);
          result.secondary[species] = Number.isFinite(parsed)
            ? {
                enabled: true,
                count: clampInt(
                  parsed,
                  ADAPTIVE_MIN_FIXED_COUNT,
                  ADAPTIVE_MAX_FIXED_COUNT,
                ),
              }
            : { enabled: true };
        }
      } else if (
        roleKey === "f" &&
        (species === "cornflower" ||
          species === "craspedia" ||
          species === "daisy" ||
          species === "eucalyptus" ||
          species === "gypsophila" ||
          species === "lavender" ||
          species === "poppy" ||
          species === "tulip")
      ) {
        if (!value || value === "auto") {
          result.filler[species] = { enabled: true };
        } else {
          const parsed = Number.parseInt(value, 10);
          result.filler[species] = Number.isFinite(parsed)
            ? {
                enabled: true,
                count: clampInt(
                  parsed,
                  ADAPTIVE_MIN_FIXED_COUNT,
                  ADAPTIVE_MAX_FIXED_COUNT,
                ),
              }
            : { enabled: true };
        }
      }
    }
  }

  return recognizedAnySegment ? result : null;
}

export function loadPersistedBouquetSelection(search?: string): BouquetSelection {
  const queryString =
    search ?? (typeof window !== "undefined" ? window.location.search : "");

  if (queryString) {
    const params = new URLSearchParams(queryString);
    const mixParam = params.get(BOUQUET_SELECTION_QUERY_PARAM);
    if (mixParam !== null) {
      const decoded = decodeBouquetSelection(mixParam);
      if (decoded) {
        return decoded;
      }
    }
  }

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(BOUQUET_SELECTION_STORAGE_KEY);
      if (raw) {
        return sanitizeBouquetSelection(JSON.parse(raw));
      }
    } catch {
      // Ignore storage access or malformed JSON errors.
    }
  }

  return cloneBouquetSelection(DEFAULT_BOUQUET_SELECTION);
}

export function saveBouquetSelection(selection: BouquetSelection): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      BOUQUET_SELECTION_STORAGE_KEY,
      JSON.stringify(selection),
    );
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

let activeSelection = loadPersistedBouquetSelection();

export let bouquetGenerator: FlowerGenerator = createBouquetGeneratorFromSelection(
  hasSelectedFlowers(activeSelection) ? activeSelection : DEFAULT_BOUQUET_SELECTION,
);

export function getActiveBouquetSelection(): BouquetSelection {
  return cloneBouquetSelection(activeSelection);
}

export function applyBouquetSelectionToRegistry(
  selection: BouquetSelection,
): FlowerGenerator {
  const sanitized = sanitizeBouquetSelection(selection);
  activeSelection = sanitized;
  saveBouquetSelection(sanitized);
  if (hasSelectedFlowers(sanitized)) {
    bouquetGenerator = createBouquetGeneratorFromSelection(sanitized);
  }
  return bouquetGenerator;
}
