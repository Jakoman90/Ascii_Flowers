import {
  ADAPTIVE_MAX_FIXED_COUNT,
  ADAPTIVE_MIN_FIXED_COUNT,
  BOUQUET_SELECTION_QUERY_PARAM,
  DEFAULT_BOUQUET_SELECTION,
  HERO_MAX_COUNT,
  HERO_MIN_COUNT,
  cloneBouquetSelection,
  createEmptyBouquetSelection,
  decodeBouquetSelection,
  sanitizeBouquetSelection,
  type BouquetSelection,
  type BouquetSpeciesSelection,
  type FillerSpecies,
  type HeroSpecies,
  type SecondarySpecies,
} from "../flowers/bouquet/selection.ts";

export const GIFT_CARD_QUERY_PARAM = "card";
export const MAX_RECIPIENT_LENGTH = 40;
export const MAX_SENDER_LENGTH = 40;
export const MAX_MESSAGE_LENGTH = 200;

const ACTIVE_SHARED_SESSION_KEY = "ascii-flowers.active-shared-gift.v1";

const TOKEN_VERSION = 1;
const FLAG_HAS_CARD = 0x01;
const FLAG_CARD_COMPRESSED = 0x02;
const FLAG_DEFAULT_SELECTION = 0x04;
const RESERVED_FLAGS_MASK = 0x08;
const HEADER_AND_SEED_BYTES = 5;
const SELECTION_BYTES = 8;
const SEED_OBFUSCATION_MASK = 0x9e3779b9;
const MAX_TOKEN_LENGTH = 2048;
const MAX_DECOMPRESSED_CARD_BYTES = 4096;

// Pinned V1 species ordering so compact tokens stay valid even if UI order changes.
const V1_HERO_SPECIES: readonly HeroSpecies[] = [
  "lily",
  "peony",
  "rose",
  "sunflower",
];
const V1_SECONDARY_SPECIES: readonly SecondarySpecies[] = [
  "poppy",
  "ranunculus",
  "snapdragon",
  "tulip",
  "cornflower",
];
const V1_FILLER_SPECIES: readonly FillerSpecies[] = [
  "craspedia",
  "daisy",
  "lavender",
  "cornflower",
  "eucalyptus",
  "gypsophila",
  "poppy",
  "tulip",
];

export interface GiftCardData {
  to: string;
  from: string;
  msg: string;
}

export interface SharedBouquetPayload {
  seed: number;
  selection: BouquetSelection;
  card: GiftCardData | null;
}

export interface ParsedLocationState {
  seed: number | null;
  selection: BouquetSelection | null;
  card: GiftCardData | null;
  fromUrl: boolean;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeLine(value: string, maxLength: number): string {
  return value.replace(/\r?\n/g, " ").trim().slice(0, maxLength);
}

function sanitizeMessage(value: string, maxLength: number): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

export function normalizeGiftCard(input: Partial<GiftCardData>): GiftCardData {
  return {
    to: sanitizeLine(input.to ?? "", MAX_RECIPIENT_LENGTH),
    from: sanitizeLine(input.from ?? "", MAX_SENDER_LENGTH),
    msg: sanitizeMessage(input.msg ?? "", MAX_MESSAGE_LENGTH),
  };
}

export function hasGiftCardContent(
  card: GiftCardData | null | undefined,
): boolean {
  if (!card) return false;
  return Boolean(card.to || card.from || card.msg);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlToBytes(encoded: string): Uint8Array | null {
  if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

// === BINARY BIT-PACKING FOR BOUQUET SELECTION (8 BYTES) ===

function encodeHeroValue(item: BouquetSpeciesSelection | undefined): number {
  if (!item?.enabled) return 0;
  const count = clampInt(item.count ?? 1, HERO_MIN_COUNT, HERO_MAX_COUNT);
  return count < 1 ? 0 : count;
}

function encodeAdaptiveValue(item: BouquetSpeciesSelection | undefined): number {
  if (!item?.enabled) return 0;
  if (item.count === undefined || !Number.isFinite(item.count)) {
    return 1; // auto
  }
  return clampInt(item.count, ADAPTIVE_MIN_FIXED_COUNT, ADAPTIVE_MAX_FIXED_COUNT) + 1;
}

function packSelectionV1(selection: BouquetSelection): Uint8Array {
  const h = V1_HERO_SPECIES.map((sp) => encodeHeroValue(selection.hero[sp]));
  const s = V1_SECONDARY_SPECIES.map((sp) =>
    encodeAdaptiveValue(selection.secondary[sp]),
  );
  const f = V1_FILLER_SPECIES.map((sp) =>
    encodeAdaptiveValue(selection.filler[sp]),
  );

  const out = new Uint8Array(SELECTION_BYTES);
  const word0 =
    (h[0] & 0x7) |
    ((h[1] & 0x7) << 3) |
    ((h[2] & 0x7) << 6) |
    ((h[3] & 0x7) << 9) |
    ((s[0] & 0xf) << 12);

  out[0] = (word0 >>> 8) & 0xff;
  out[1] = word0 & 0xff;
  out[2] = ((s[1] & 0xf) << 4) | (s[2] & 0xf);
  out[3] = ((s[3] & 0xf) << 4) | (s[4] & 0xf);
  out[4] = ((f[0] & 0xf) << 4) | (f[1] & 0xf);
  out[5] = ((f[2] & 0xf) << 4) | (f[3] & 0xf);
  out[6] = ((f[4] & 0xf) << 4) | (f[5] & 0xf);
  out[7] = ((f[6] & 0xf) << 4) | (f[7] & 0xf);
  return out;
}

function decodeAdaptiveValue(value: number): BouquetSpeciesSelection | null {
  if (value === 0) return { enabled: false };
  if (value === 1) return { enabled: true };
  if (value >= 2 && value <= ADAPTIVE_MAX_FIXED_COUNT + 1) {
    return { enabled: true, count: value - 1 };
  }
  return null;
}

function unpackSelectionV1(
  bytes: Uint8Array,
  offset: number,
): BouquetSelection | null {
  if (offset + SELECTION_BYTES > bytes.length) return null;

  const word0 = (bytes[offset] << 8) | bytes[offset + 1];
  const hValues = [
    word0 & 0x7,
    (word0 >>> 3) & 0x7,
    (word0 >>> 6) & 0x7,
    (word0 >>> 9) & 0x7,
  ];
  const sValues = [
    (word0 >>> 12) & 0xf,
    (bytes[offset + 2] >>> 4) & 0xf,
    bytes[offset + 2] & 0xf,
    (bytes[offset + 3] >>> 4) & 0xf,
    bytes[offset + 3] & 0xf,
  ];
  const fValues = [
    (bytes[offset + 4] >>> 4) & 0xf,
    bytes[offset + 4] & 0xf,
    (bytes[offset + 5] >>> 4) & 0xf,
    bytes[offset + 5] & 0xf,
    (bytes[offset + 6] >>> 4) & 0xf,
    bytes[offset + 6] & 0xf,
    (bytes[offset + 7] >>> 4) & 0xf,
    bytes[offset + 7] & 0xf,
  ];

  const result = createEmptyBouquetSelection();

  for (let i = 0; i < V1_HERO_SPECIES.length; i += 1) {
    const val = hValues[i];
    if (val > HERO_MAX_COUNT) return null;
    result.hero[V1_HERO_SPECIES[i]] =
      val === 0 ? { enabled: false, count: 0 } : { enabled: true, count: val };
  }

  for (let i = 0; i < V1_SECONDARY_SPECIES.length; i += 1) {
    const decoded = decodeAdaptiveValue(sValues[i]);
    if (!decoded) return null;
    result.secondary[V1_SECONDARY_SPECIES[i]] = decoded;
  }

  for (let i = 0; i < V1_FILLER_SPECIES.length; i += 1) {
    const decoded = decodeAdaptiveValue(fValues[i]);
    if (!decoded) return null;
    result.filler[V1_FILLER_SPECIES[i]] = decoded;
  }

  return result;
}

const DEFAULT_SELECTION_PACKED = packSelectionV1(DEFAULT_BOUQUET_SELECTION);

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

// === BINARY CARD ENCODING + NATIVE DEFLATE-RAW COMPRESSION ===

function encodeCardBinary(card: GiftCardData): Uint8Array {
  const clean = normalizeGiftCard(card);
  const encoder = new TextEncoder();
  const toBytes = encoder.encode(clean.to);
  const fromBytes = encoder.encode(clean.from);
  const msgBytes = encoder.encode(clean.msg);

  const toLen = Math.min(255, toBytes.length);
  const fromLen = Math.min(255, fromBytes.length);

  const out = new Uint8Array(2 + toLen + fromLen + msgBytes.length);
  out[0] = toLen;
  out.set(toBytes.subarray(0, toLen), 1);
  out[1 + toLen] = fromLen;
  out.set(fromBytes.subarray(0, fromLen), 2 + toLen);
  out.set(msgBytes, 2 + toLen + fromLen);
  return out;
}

function decodeCardBinary(bytes: Uint8Array): GiftCardData | null {
  if (bytes.length < 2) return null;
  const toLen = bytes[0];
  const fromLenOffset = 1 + toLen;
  if (fromLenOffset >= bytes.length) return null;
  const fromLen = bytes[fromLenOffset];
  const msgOffset = fromLenOffset + 1 + fromLen;
  if (msgOffset > bytes.length) return null;

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const to = decoder.decode(bytes.subarray(1, 1 + toLen));
    const from = decoder.decode(
      bytes.subarray(fromLenOffset + 1, fromLenOffset + 1 + fromLen),
    );
    const msg = decoder.decode(bytes.subarray(msgOffset));
    const card = normalizeGiftCard({ to, from, msg });
    return hasGiftCardContent(card) ? card : null;
  } catch {
    return null;
  }
}

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }

  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function compressDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new CompressionStream("deflate-raw");
    const writer = stream.writable.getWriter();
    const readPromise = readStreamWithLimit(
      stream.readable,
      MAX_DECOMPRESSED_CARD_BYTES,
    );
    const writePromise = writer
      .write(data as Uint8Array<ArrayBuffer>)
      .then(() => writer.close())
      .catch(() => undefined);
    const [output] = await Promise.all([readPromise, writePromise]);
    return output;
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(
  data: Uint8Array,
): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === "undefined") return null;
  try {
    const stream = new DecompressionStream("deflate-raw");
    const writer = stream.writable.getWriter();
    const readPromise = readStreamWithLimit(
      stream.readable,
      MAX_DECOMPRESSED_CARD_BYTES,
    );
    const writePromise = writer
      .write(data as Uint8Array<ArrayBuffer>)
      .then(() => writer.close())
      .catch(() => undefined);
    const [output] = await Promise.all([readPromise, writePromise]);
    return output;
  } catch {
    return null;
  }
}

// Symmetric deterministic XOR mask so tokens are visually opaque even when uncompressed.
function applySeedMask(
  bytes: Uint8Array,
  startOffset: number,
  seed: number,
): void {
  let state = ((seed ^ 0x85ebca6b) >>> 0) || 0x27d4eb2d;
  for (let i = startOffset; i < bytes.length; i += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state = state >>> 0;
    bytes[i] ^= state & 0xff;
  }
}

// === COMPACT OPAQUE TOKEN ENCODE / DECODE ===

export async function encodeSharedBouquetToken(
  seed: number,
  selection: BouquetSelection,
  card?: GiftCardData | null,
): Promise<string> {
  const normalizedSeed = seed >>> 0;
  const packedSelection = packSelectionV1(selection);
  const isDefault = bytesEqual(packedSelection, DEFAULT_SELECTION_PACKED);

  const cleanCard = card ? normalizeGiftCard(card) : null;
  const includeCard = hasGiftCardContent(cleanCard);

  let cardPayload: Uint8Array = new Uint8Array(0);
  let cardCompressed = false;

  if (includeCard && cleanCard) {
    const rawCard = encodeCardBinary(cleanCard);
    const compressed = await compressDeflateRaw(rawCard);
    if (compressed && compressed.length < rawCard.length) {
      cardPayload = compressed;
      cardCompressed = true;
    } else {
      cardPayload = rawCard;
    }
  }

  const header =
    (TOKEN_VERSION << 4) |
    (includeCard ? FLAG_HAS_CARD : 0) |
    (cardCompressed ? FLAG_CARD_COMPRESSED : 0) |
    (isDefault ? FLAG_DEFAULT_SELECTION : 0);

  const selectionSize = isDefault ? 0 : SELECTION_BYTES;
  const totalSize = HEADER_AND_SEED_BYTES + selectionSize + cardPayload.length;
  const bytes = new Uint8Array(totalSize);

  const maskedSeed = (normalizedSeed ^ SEED_OBFUSCATION_MASK) >>> 0;
  bytes[0] = header ^ (normalizedSeed & 0xff);
  bytes[1] = (maskedSeed >>> 24) & 0xff;
  bytes[2] = (maskedSeed >>> 16) & 0xff;
  bytes[3] = (maskedSeed >>> 8) & 0xff;
  bytes[4] = maskedSeed & 0xff;

  let offset = HEADER_AND_SEED_BYTES;
  if (!isDefault) {
    bytes.set(packedSelection, offset);
    offset += SELECTION_BYTES;
  }
  if (includeCard) {
    bytes.set(cardPayload, offset);
  }

  applySeedMask(bytes, HEADER_AND_SEED_BYTES, normalizedSeed);
  return bytesToBase64Url(bytes);
}

export async function decodeSharedBouquetToken(
  rawToken: string,
): Promise<SharedBouquetPayload | null> {
  const token = rawToken.trim().replace(/^#/, "");
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;

  const bytes = base64UrlToBytes(token);
  if (!bytes || bytes.length < HEADER_AND_SEED_BYTES) return null;

  const maskedSeed =
    ((bytes[1] << 24) | (bytes[2] << 16) | (bytes[3] << 8) | bytes[4]) >>> 0;
  const seed = (maskedSeed ^ SEED_OBFUSCATION_MASK) >>> 0;
  const header = bytes[0] ^ (seed & 0xff);

  const version = (header >>> 4) & 0x0f;
  if (version !== TOKEN_VERSION || (header & RESERVED_FLAGS_MASK) !== 0) {
    return null;
  }

  const hasCard = (header & FLAG_HAS_CARD) !== 0;
  const isCompressed = (header & FLAG_CARD_COMPRESSED) !== 0;
  const isDefault = (header & FLAG_DEFAULT_SELECTION) !== 0;

  if (!hasCard && isCompressed) return null;

  const expectedBodyOffset =
    HEADER_AND_SEED_BYTES + (isDefault ? 0 : SELECTION_BYTES);
  if (bytes.length < expectedBodyOffset) return null;
  if (!hasCard && bytes.length !== expectedBodyOffset) return null;
  if (hasCard && bytes.length <= expectedBodyOffset) return null;

  const unmasked = new Uint8Array(bytes);
  applySeedMask(unmasked, HEADER_AND_SEED_BYTES, seed);

  const selection = isDefault
    ? cloneBouquetSelection(DEFAULT_BOUQUET_SELECTION)
    : unpackSelectionV1(unmasked, HEADER_AND_SEED_BYTES);
  if (!selection) return null;

  let card: GiftCardData | null = null;
  if (hasCard) {
    const rawOrCompressed = unmasked.subarray(expectedBodyOffset);
    const cardBytes = isCompressed
      ? await decompressDeflateRaw(rawOrCompressed)
      : rawOrCompressed;
    if (!cardBytes) return null;
    card = decodeCardBinary(cardBytes);
    if (!card) return null;
  }

  return { seed, selection, card };
}

// === LEGACY QUERY PARAM CODECS (BACKWARD COMPATIBILITY) ===

export function encodeGiftCard(card: GiftCardData): string {
  const clean = normalizeGiftCard(card);
  if (!hasGiftCardContent(clean)) return "";
  const compact: Record<string, string> = {};
  if (clean.to) compact.t = clean.to;
  if (clean.from) compact.f = clean.from;
  if (clean.msg) compact.m = clean.msg;
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeGiftCard(encoded: string): GiftCardData | null {
  if (!encoded) return null;
  const bytes = base64UrlToBytes(encoded);
  if (!bytes) return null;
  try {
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    const card = normalizeGiftCard({
      to:
        typeof parsed.t === "string"
          ? parsed.t
          : typeof parsed.to === "string"
            ? parsed.to
            : "",
      from:
        typeof parsed.f === "string"
          ? parsed.f
          : typeof parsed.from === "string"
            ? parsed.from
            : "",
      msg:
        typeof parsed.m === "string"
          ? parsed.m
          : typeof parsed.msg === "string"
            ? parsed.msg
            : "",
    });
    return hasGiftCardContent(card) ? card : null;
  } catch {
    return null;
  }
}

export function parseGiftCardFromSearch(search: string): GiftCardData | null {
  const params = new URLSearchParams(search);
  const encoded = params.get(GIFT_CARD_QUERY_PARAM);
  if (encoded) {
    const decoded = decodeGiftCard(encoded);
    if (decoded) return decoded;
  }

  // Fallback for manually constructed plain query parameters (?to=...&from=...&msg=...)
  const plain = normalizeGiftCard({
    to: params.get("to") ?? "",
    from: params.get("from") ?? "",
    msg: params.get("msg") ?? "",
  });
  return hasGiftCardContent(plain) ? plain : null;
}

// === SHAREABLE URL BUILDER & UNIFIED LOCATION PARSER ===

export async function buildShareableGiftUrl(
  baseHref: string,
  seed: number,
  selection: BouquetSelection,
  card?: GiftCardData | null,
): Promise<string> {
  const url = new URL(baseHref);
  url.search = "";
  url.hash = await encodeSharedBouquetToken(seed, selection, card);
  return url.toString();
}

export async function parseSharedStateFromLocation(location: {
  hash: string;
  search: string;
}): Promise<ParsedLocationState> {
  if (location.hash && location.hash.length > 1) {
    const decoded = await decodeSharedBouquetToken(location.hash);
    if (decoded) {
      return {
        seed: decoded.seed,
        selection: decoded.selection,
        card: decoded.card,
        fromUrl: true,
      };
    }
  }

  const params = new URLSearchParams(location.search);
  const rawSeed = params.get("seed");
  const parsedSeed = rawSeed !== null ? Number.parseInt(rawSeed, 10) : Number.NaN;
  const seed = Number.isFinite(parsedSeed) ? parsedSeed >>> 0 : null;

  const rawMix = params.get(BOUQUET_SELECTION_QUERY_PARAM);
  const selection = rawMix !== null ? decodeBouquetSelection(rawMix) : null;

  const card = parseGiftCardFromSearch(location.search);

  if (seed !== null || selection !== null || card !== null) {
    return {
      seed,
      selection,
      card,
      fromUrl: true,
    };
  }

  return {
    seed: null,
    selection: null,
    card: null,
    fromUrl: false,
  };
}

// === SESSION PERSISTENCE (SURVIVES REFRESH AFTER CLEANING ADDRESS BAR) ===

export function saveActiveSharedSession(payload: SharedBouquetPayload): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      ACTIVE_SHARED_SESSION_KEY,
      JSON.stringify({
        seed: payload.seed >>> 0,
        selection: payload.selection,
        card: hasGiftCardContent(payload.card) ? payload.card : null,
      }),
    );
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function loadActiveSharedSession(): SharedBouquetPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_SHARED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.seed !== "number" || !Number.isFinite(parsed.seed)) {
      return null;
    }
    const selection = sanitizeBouquetSelection(parsed.selection);
    const rawCard =
      parsed.card && typeof parsed.card === "object"
        ? normalizeGiftCard(parsed.card as Partial<GiftCardData>)
        : null;
    return {
      seed: parsed.seed >>> 0,
      selection,
      card: hasGiftCardContent(rawCard) ? rawCard : null,
    };
  } catch {
    return null;
  }
}

export function clearActiveSharedSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(ACTIVE_SHARED_SESSION_KEY);
  } catch {
    // Ignore storage errors.
  }
}
