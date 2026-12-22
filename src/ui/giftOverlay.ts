import botanicalStampUrl from "../assets/sprites/botanical-stamp.png";
import envelopeSealedUrl from "../assets/sprites/envelope-sealed.png";
import herbariumBookIconUrl from "../assets/sprites/herbarium-book-icon.png";
import { getSpeciesSprite } from "../flowers/catalog.ts";
import type { FlowerSpeciesId } from "../flowers/core/types.ts";
import type { GiftCardData } from "./giftUrl.ts";
import {
  getLocalizedSpeciesLabel,
  getMessages,
  type Language,
} from "./i18n.ts";

const CLOSE_ICON = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 4L12 12M12 4L4 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;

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

export interface BouquetRecipeItem {
  species: FlowerSpeciesId;
  count: number;
}

export interface GiftOverlayCallbacks {
  onOpen: () => void;
  onSavePostcard: () => void;
  onCreateOwn: () => void;
}

export interface GiftOverlayController {
  envelopeElement: HTMLElement;
  noteElement: HTMLElement;
  sharedBarElement: HTMLElement;
  recipePopoverElement: HTMLElement;
  setLanguage: (language: Language) => void;
  isEnvelopeClosed: () => boolean;
  destroy: () => void;
}

export function createGiftOverlay(
  card: GiftCardData,
  recipe: readonly BouquetRecipeItem[],
  initialLanguage: Language,
  callbacks: GiftOverlayCallbacks,
): GiftOverlayController {
  let language: Language = initialLanguage;
  let envelopeClosed = true;
  let noteMinimized = false;
  let recipeOpen = false;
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

  // === 3. PERSISTENT TOP-LEFT SHARED BAR ("CREA IL TUO" + "FIORI") ===
  const sharedBar = document.createElement("div");
  sharedBar.className = "gift-shared-bar";
  sharedBar.hidden = true;

  for (const eventName of ISOLATED_EVENTS) {
    sharedBar.addEventListener(eventName, stopEvent);
  }

  const createOwnBtn = document.createElement("button");
  createOwnBtn.type = "button";
  createOwnBtn.className = "gift-create-btn";

  const createOwnSprite = document.createElement("img");
  createOwnSprite.className = "gift-create-btn__sprite";
  createOwnSprite.src = herbariumBookIconUrl;
  createOwnSprite.alt = "";
  createOwnSprite.width = 26;
  createOwnSprite.height = 16;
  createOwnSprite.draggable = false;

  const createOwnLabel = document.createElement("span");
  createOwnLabel.className = "gift-create-btn__label";

  createOwnBtn.append(createOwnSprite, createOwnLabel);
  sharedBar.appendChild(createOwnBtn);

  // === 4. READ-ONLY BOTANICAL RECIPE POPOVER ===
  let recipeBtn: HTMLButtonElement | null = null;
  let recipeBtnLabel: HTMLSpanElement | null = null;

  if (recipe.length > 0) {
    recipeBtn = document.createElement("button");
    recipeBtn.type = "button";
    recipeBtn.className = "gift-recipe-btn";
    recipeBtn.setAttribute("aria-expanded", "false");

    const recipeBtnSprite = document.createElement("img");
    recipeBtnSprite.className = "gift-recipe-btn__sprite";
    recipeBtnSprite.src = getSpeciesSprite(recipe[0].species);
    recipeBtnSprite.alt = "";
    recipeBtnSprite.width = 20;
    recipeBtnSprite.height = 20;
    recipeBtnSprite.draggable = false;

    recipeBtnLabel = document.createElement("span");
    recipeBtnLabel.className = "gift-recipe-btn__label";

    recipeBtn.append(recipeBtnSprite, recipeBtnLabel);
    sharedBar.appendChild(recipeBtn);
  }

  const recipePopover = document.createElement("aside");
  recipePopover.className = "gift-recipe-popover";
  recipePopover.hidden = true;
  recipePopover.setAttribute("role", "region");

  for (const eventName of ISOLATED_EVENTS) {
    recipePopover.addEventListener(eventName, stopEvent);
  }

  const recipeHeader = document.createElement("header");
  recipeHeader.className = "gift-recipe-popover__header";

  const recipeTitleWrap = document.createElement("div");
  recipeTitleWrap.className = "gift-recipe-popover__title-wrap";

  const recipeTitleEl = document.createElement("h3");
  recipeTitleEl.className = "gift-recipe-popover__title";

  const recipeCountEl = document.createElement("span");
  recipeCountEl.className = "gift-recipe-popover__count";

  recipeTitleWrap.append(recipeTitleEl, recipeCountEl);

  const recipeCloseBtn = document.createElement("button");
  recipeCloseBtn.type = "button";
  recipeCloseBtn.className = "gift-recipe-popover__close";
  recipeCloseBtn.innerHTML = CLOSE_ICON;

  recipeHeader.append(recipeTitleWrap, recipeCloseBtn);

  const recipeList = document.createElement("ul");
  recipeList.className = "gift-recipe-popover__list";

  const recipeNameSpans: Array<{ species: FlowerSpeciesId; el: HTMLSpanElement }> = [];
  for (const item of recipe) {
    const row = document.createElement("li");
    row.className = "gift-recipe-popover__row";

    const sprite = document.createElement("img");
    sprite.className = "gift-recipe-popover__sprite";
    sprite.src = getSpeciesSprite(item.species);
    sprite.alt = "";
    sprite.width = 28;
    sprite.height = 28;
    sprite.loading = "lazy";
    sprite.decoding = "async";
    sprite.draggable = false;

    const nameEl = document.createElement("span");
    nameEl.className = "gift-recipe-popover__name";

    const qtyEl = document.createElement("span");
    qtyEl.className = "gift-recipe-popover__qty";
    qtyEl.textContent = `×${item.count}`;

    row.append(sprite, nameEl, qtyEl);
    recipeList.appendChild(row);
    recipeNameSpans.push({ species: item.species, el: nameEl });
  }

  recipePopover.append(recipeHeader, recipeList);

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
    createOwnLabel.textContent = msg.noteReplyButton;
    createOwnBtn.setAttribute("aria-label", msg.noteReplyButton);

    if (recipeBtn && recipeBtnLabel) {
      recipeBtnLabel.textContent = msg.recipeButtonLabel;
      recipeBtn.setAttribute("aria-label", msg.recipeTitle);
      recipeBtn.title = msg.recipeTitle;
    }
    recipePopover.setAttribute("aria-label", msg.recipeTitle);
    recipeTitleEl.textContent = msg.recipeTitle;
    recipeCountEl.textContent = msg.formatSpeciesCount(recipe.length);
    recipeCloseBtn.setAttribute("aria-label", msg.giftModalCloseAria);
    for (const entry of recipeNameSpans) {
      const label = getLocalizedSpeciesLabel(entry.species, language);
      entry.el.textContent = label;
      entry.el.title = label;
    }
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
      sharedBar.hidden = false;
      startTypewriter();
    }, 440);
  };

  openBtn.addEventListener("click", handleOpen);
  envelopeSpriteBtn.addEventListener("click", handleOpen);

  const setRecipeOpen = (open: boolean): void => {
    recipeOpen = open;
    recipePopover.hidden = !open;
    if (recipeBtn) {
      recipeBtn.classList.toggle("gift-recipe-btn--active", open);
      recipeBtn.setAttribute("aria-expanded", String(open));
    }
  };

  if (recipeBtn) {
    recipeBtn.addEventListener("click", () => {
      setRecipeOpen(!recipeOpen);
    });
  }

  recipeCloseBtn.addEventListener("click", () => {
    setRecipeOpen(false);
  });

  const handleGlobalKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && recipeOpen) {
      setRecipeOpen(false);
    }
  };

  const handleOutsidePointerDown = (event: PointerEvent): void => {
    if (!recipeOpen) return;
    const target = event.target as Node | null;
    if (
      target &&
      (sharedBar.contains(target) || recipePopover.contains(target))
    ) {
      return;
    }
    setRecipeOpen(false);
  };

  window.addEventListener("keydown", handleGlobalKeydown);
  window.addEventListener("pointerdown", handleOutsidePointerDown);

  const toggleNoteMinimized = (): void => {
    noteMinimized = !noteMinimized;
    noteCard.classList.toggle("gift-note--minimized", noteMinimized);
    syncLanguage();
  };

  noteHeader.addEventListener("click", (event) => {
    if (noteToggleBtn.contains(event.target as Node)) return;
    toggleNoteMinimized();
  });

  noteToggleBtn.addEventListener("click", toggleNoteMinimized);

  savePostcardBtn.addEventListener("click", () => {
    setRecipeOpen(false);
    callbacks.onSavePostcard();
  });

  replyBtn.addEventListener("click", () => {
    setRecipeOpen(false);
    callbacks.onCreateOwn();
  });

  createOwnBtn.addEventListener("click", () => {
    setRecipeOpen(false);
    callbacks.onCreateOwn();
  });

  syncLanguage();

  return {
    envelopeElement: envelopeBackdrop,
    noteElement: noteCard,
    sharedBarElement: sharedBar,
    recipePopoverElement: recipePopover,
    setLanguage: (next: Language) => {
      language = next;
      syncLanguage();
    },
    isEnvelopeClosed: () => envelopeClosed,
    destroy: () => {
      if (typewriterTimer !== null) window.clearTimeout(typewriterTimer);
      if (openTimeout !== null) window.clearTimeout(openTimeout);
      window.removeEventListener("keydown", handleGlobalKeydown);
      window.removeEventListener("pointerdown", handleOutsidePointerDown);
      for (const eventName of ISOLATED_EVENTS) {
        envelopeBackdrop.removeEventListener(eventName, stopEvent);
        noteCard.removeEventListener(eventName, stopEvent);
        sharedBar.removeEventListener(eventName, stopEvent);
        recipePopover.removeEventListener(eventName, stopEvent);
      }
      envelopeBackdrop.remove();
      noteCard.remove();
      sharedBar.remove();
      recipePopover.remove();
    },
  };
}
