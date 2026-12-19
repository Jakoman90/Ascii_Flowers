import botanicalStampUrl from "../assets/sprites/botanical-stamp.png";
import envelopeSealedUrl from "../assets/sprites/envelope-sealed.png";
import type { GiftCardData } from "./giftUrl.ts";
import { getMessages, type Language } from "./i18n.ts";

const ISOLATED_EVENTS = [
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointercancel",
  "wheel",
  "dblclick",
  "touchstart",
  "touchmove",
] as const;

export interface GiftOverlayCallbacks {
  onOpen: () => void;
  onSavePostcard: () => void;
  onDismiss: () => void;
}

export interface GiftOverlayController {
  envelopeElement: HTMLElement;
  noteElement: HTMLElement;
  setLanguage: (language: Language) => void;
  isEnvelopeClosed: () => boolean;
  destroy: () => void;
}

export function createGiftOverlay(
  card: GiftCardData,
  initialLanguage: Language,
  callbacks: GiftOverlayCallbacks,
): GiftOverlayController {
  let language: Language = initialLanguage;
  let envelopeClosed = true;
  let noteMinimized = false;
  let typewriterTimer: number | null = null;
  let openTimeout: number | null = null;
  let typingFinished = false;

  const stopEvent = (event: Event): void => {
    event.stopPropagation();
  };

  // === 1. FULL-SCREEN PIXEL-ART SEALED ENVELOPE ===
  const envelopeBackdrop = document.createElement("div");
  envelopeBackdrop.className = "gift-envelope";
  envelopeBackdrop.setAttribute("role", "dialog");
  envelopeBackdrop.setAttribute("aria-modal", "true");

  for (const eventName of ISOLATED_EVENTS) {
    envelopeBackdrop.addEventListener(eventName, stopEvent);
  }

  const envelopeStage = document.createElement("div");
  envelopeStage.className = "gift-envelope__stage";

  const envelopeSpriteBtn = document.createElement("button");
  envelopeSpriteBtn.type = "button";
  envelopeSpriteBtn.className = "gift-envelope__sprite-btn";

  const envelopeImg = document.createElement("img");
  envelopeImg.className = "gift-envelope__sprite";
  envelopeImg.src = envelopeSealedUrl;
  envelopeImg.alt = "";
  envelopeImg.width = 320;
  envelopeImg.height = 210;
  envelopeImg.draggable = false;
  envelopeSpriteBtn.appendChild(envelopeImg);

  const envelopeAddress = document.createElement("div");
  envelopeAddress.className = "gift-envelope__address";

  const envelopeTo = document.createElement("h2");
  envelopeTo.className = "gift-envelope__to";

  const envelopeFrom = document.createElement("p");
  envelopeFrom.className = "gift-envelope__from";

  envelopeAddress.append(envelopeTo, envelopeFrom);

  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "gift-envelope__btn";

  envelopeStage.append(envelopeSpriteBtn, envelopeAddress, openBtn);
  envelopeBackdrop.appendChild(envelopeStage);

  // === 2. TACTILE CREAM FLORIST ENCLOSURE CARD ===
  const noteCard = document.createElement("section");
  noteCard.className = "gift-note gift-note--hidden";
  noteCard.setAttribute("aria-live", "polite");

  for (const eventName of ISOLATED_EVENTS) {
    noteCard.addEventListener(eventName, stopEvent);
  }

  const noteInner = document.createElement("div");
  noteInner.className = "gift-note__inner";

  const noteHeader = document.createElement("div");
  noteHeader.className = "gift-note__header";

  const noteTitleWrap = document.createElement("div");
  noteTitleWrap.className = "gift-note__title-wrap";

  const noteStamp = document.createElement("img");
  noteStamp.className = "gift-note__stamp";
  noteStamp.src = botanicalStampUrl;
  noteStamp.alt = "";
  noteStamp.width = 28;
  noteStamp.height = 32;
  noteStamp.draggable = false;

  const noteTo = document.createElement("span");
  noteTo.className = "gift-note__to";

  noteTitleWrap.append(noteStamp, noteTo);

  const noteToggleBtn = document.createElement("button");
  noteToggleBtn.type = "button";
  noteToggleBtn.className = "gift-note__toggle";

  noteHeader.append(noteTitleWrap, noteToggleBtn);

  const noteBody = document.createElement("div");
  noteBody.className = "gift-note__body";

  const noteMessage = document.createElement("p");
  noteMessage.className = "gift-note__message";

  const noteMessageText = document.createElement("span");
  noteMessageText.className = "gift-note__text";

  const cursorSpan = document.createElement("span");
  cursorSpan.className = "gift-note__cursor";
  cursorSpan.setAttribute("aria-hidden", "true");
  cursorSpan.textContent = "|";

  noteMessage.append(noteMessageText, cursorSpan);

  const noteFrom = document.createElement("p");
  noteFrom.className = "gift-note__from";

  const noteActions = document.createElement("div");
  noteActions.className = "gift-note__actions";

  const savePostcardBtn = document.createElement("button");
  savePostcardBtn.type = "button";
  savePostcardBtn.className = "gift-note__action gift-note__action--primary";

  const replyBtn = document.createElement("button");
  replyBtn.type = "button";
  replyBtn.className = "gift-note__action";

  noteActions.append(savePostcardBtn, replyBtn);
  noteBody.append(noteMessage, noteFrom, noteActions);
  noteInner.append(noteHeader, noteBody);
  noteCard.appendChild(noteInner);

  const syncLanguage = (): void => {
    const msg = getMessages(language);
    const headerText = card.to
      ? msg.formatEnvelopeTo(card.to)
      : msg.envelopeDefaultHeader;

    envelopeTo.textContent = headerText;
    if (card.from) {
      envelopeFrom.textContent = msg.formatEnvelopeFrom(card.from);
      envelopeFrom.hidden = false;
    } else {
      envelopeFrom.hidden = true;
    }
    openBtn.textContent = msg.envelopeOpenButton;
    envelopeSpriteBtn.setAttribute("aria-label", msg.envelopeOpenButton);

    noteTo.textContent = headerText;
    noteToggleBtn.textContent = noteMinimized ? "+" : "−";
    noteToggleBtn.setAttribute(
      "aria-label",
      noteMinimized ? msg.noteExpandAria : msg.noteCollapseAria,
    );
    noteToggleBtn.setAttribute("aria-expanded", String(!noteMinimized));

    if (card.from) {
      noteFrom.textContent = `— ${card.from}`;
      noteFrom.hidden = !typingFinished;
    } else {
      noteFrom.hidden = true;
    }

    savePostcardBtn.textContent = msg.noteSavePostcardButton;
    replyBtn.textContent = msg.noteReplyButton;
  };

  const startTypewriter = (): void => {
    const fullText = card.msg;
    if (!fullText) {
      noteMessage.hidden = true;
      typingFinished = true;
      cursorSpan.hidden = true;
      syncLanguage();
      return;
    }

    noteMessage.hidden = false;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      noteMessageText.textContent = fullText;
      typingFinished = true;
      cursorSpan.hidden = true;
      syncLanguage();
      return;
    }

    const chars = Array.from(fullText);
    let index = 0;
    noteMessageText.textContent = "";
    cursorSpan.hidden = false;

    const step = (): void => {
      index += 1;
      noteMessageText.textContent = chars.slice(0, index).join("");
      if (index < chars.length) {
        const ch = chars[index - 1];
        const delay = ch === "." || ch === "!" || ch === "?" || ch === "\n" ? 95 : 24;
        typewriterTimer = window.setTimeout(step, delay);
      } else {
        typingFinished = true;
        cursorSpan.classList.add("gift-note__cursor--done");
        syncLanguage();
      }
    };

    typewriterTimer = window.setTimeout(step, 200);
  };

  const handleOpen = (): void => {
    if (!envelopeClosed) return;
    envelopeClosed = false;

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(18);
      } catch {
        // Ignore vibration permission errors.
      }
    }

    envelopeBackdrop.classList.add("gift-envelope--opening");
    callbacks.onOpen();

    openTimeout = window.setTimeout(() => {
      envelopeBackdrop.hidden = true;
      noteCard.classList.remove("gift-note--hidden");
      startTypewriter();
    }, 440);
  };

  openBtn.addEventListener("click", handleOpen);
  envelopeSpriteBtn.addEventListener("click", handleOpen);

  noteToggleBtn.addEventListener("click", () => {
    noteMinimized = !noteMinimized;
    noteCard.classList.toggle("gift-note--minimized", noteMinimized);
    syncLanguage();
  });

  savePostcardBtn.addEventListener("click", () => {
    callbacks.onSavePostcard();
  });

  replyBtn.addEventListener("click", () => {
    noteCard.classList.add("gift-note--hidden");
    callbacks.onDismiss();
  });

  syncLanguage();

  return {
    envelopeElement: envelopeBackdrop,
    noteElement: noteCard,
    setLanguage: (next: Language) => {
      language = next;
      syncLanguage();
    },
    isEnvelopeClosed: () => envelopeClosed,
    destroy: () => {
      if (typewriterTimer !== null) window.clearTimeout(typewriterTimer);
      if (openTimeout !== null) window.clearTimeout(openTimeout);
      for (const eventName of ISOLATED_EVENTS) {
        envelopeBackdrop.removeEventListener(eventName, stopEvent);
        noteCard.removeEventListener(eventName, stopEvent);
      }
      envelopeBackdrop.remove();
      noteCard.remove();
    },
  };
}
