import {
  BOUQUET_SELECTION_QUERY_PARAM,
  encodeBouquetSelection,
  type BouquetSelection,
} from "../flowers/bouquet/selection.ts";

export const GIFT_CARD_QUERY_PARAM = "card";
export const MAX_RECIPIENT_LENGTH = 40;
export const MAX_SENDER_LENGTH = 40;
export const MAX_MESSAGE_LENGTH = 200;

export interface GiftCardData {
  to: string;
  from: string;
  msg: string;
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

export function hasGiftCardContent(card: GiftCardData | null | undefined): boolean {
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
      to: typeof parsed.t === "string" ? parsed.t : typeof parsed.to === "string" ? parsed.to : "",
      from: typeof parsed.f === "string" ? parsed.f : typeof parsed.from === "string" ? parsed.from : "",
      msg: typeof parsed.m === "string" ? parsed.m : typeof parsed.msg === "string" ? parsed.msg : "",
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

export function buildShareableGiftUrl(
  baseHref: string,
  seed: number,
  selection: BouquetSelection,
  card?: GiftCardData | null,
): string {
  const url = new URL(baseHref);
  url.searchParams.delete("flower");
  url.searchParams.delete("to");
  url.searchParams.delete("from");
  url.searchParams.delete("msg");
  url.searchParams.set("seed", String(seed));
  url.searchParams.set(
    BOUQUET_SELECTION_QUERY_PARAM,
    encodeBouquetSelection(selection),
  );

  const encodedCard = card ? encodeGiftCard(card) : "";
  if (encodedCard) {
    url.searchParams.set(GIFT_CARD_QUERY_PARAM, encodedCard);
  } else {
    url.searchParams.delete(GIFT_CARD_QUERY_PARAM);
  }
  return url.toString();
}
