import botanicalStampUrl from "../assets/sprites/botanical-stamp.png";
import diceIconUrl from "../assets/sprites/dice-icon.png";
import letterIconUrl from "../assets/sprites/letter-icon.png";
import type { BouquetSelection } from "../flowers/bouquet/selection.ts";
import {
  canvasToPngBlob,
  capturePostcardAsciiBouquet,
  renderPostcardCanvas,
  type PostcardFormat,
} from "../rendering/postcardRenderer.ts";
import type { ThreeBouquetRenderer } from "../rendering/threeBouquetRenderer.ts";
import {
  MAX_MESSAGE_LENGTH,
  MAX_RECIPIENT_LENGTH,
  MAX_SENDER_LENGTH,
  buildShareableGiftUrl,
  normalizeGiftCard,
  type GiftCardData,
} from "./giftUrl.ts";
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

const CLOSE_ICON = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 4L12 12M12 4L4 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;

type MobileTab = "write" | "preview";

export interface GiftComposerContext {
  threeRenderer: ThreeBouquetRenderer;
  getSeed: () => number;
  getSelection: () => BouquetSelection;
  onQuickShuffle: () => void;
  initialCard?: GiftCardData | null;
}

export interface GiftComposerController {
  barElement: HTMLElement;
  modalElement: HTMLElement;
  open: (prefillCard?: GiftCardData | null, startOnPreview?: boolean) => void;
  close: () => void;
  setLanguage: (language: Language) => void;
  setBarVisible: (visible: boolean) => void;
  destroy: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy.
    }
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function createGiftComposer(
  context: GiftComposerContext,
  initialLanguage: Language,
): GiftComposerController {
  let language: Language = initialLanguage;
  let format: PostcardFormat = "story";
  let activeTab: MobileTab = "write";
  let isOpen = false;
  let previewDebounceTimer: number | null = null;
  let statusClearTimer: number | null = null;
  let renderSeq = 0;
  let latestCanvas: HTMLCanvasElement | null = null;
  let frozenRotation: number | null = null;
  let frozenAsciiByFormat: Partial<Record<PostcardFormat, HTMLCanvasElement>> =
    {};

  const stopEvent = (event: Event): void => {
    event.stopPropagation();
  };

  // === FLOATING ACTION BAR ===
  const bar = document.createElement("div");
  bar.className = "gift-bar";
  for (const eventName of ISOLATED_EVENTS) {
    bar.addEventListener(eventName, stopEvent);
  }

  const openGiftBtn = document.createElement("button");
  openGiftBtn.type = "button";
  openGiftBtn.className = "gift-bar__btn gift-bar__btn--primary";

  const openGiftSprite = document.createElement("img");
  openGiftSprite.className = "gift-bar__sprite";
  openGiftSprite.src = letterIconUrl;
  openGiftSprite.alt = "";
  openGiftSprite.width = 24;
  openGiftSprite.height = 17;
  openGiftSprite.draggable = false;

  const openGiftLabel = document.createElement("span");
  openGiftLabel.className = "gift-bar__label";

  openGiftBtn.append(openGiftSprite, openGiftLabel);

  const quickShuffleBtn = document.createElement("button");
  quickShuffleBtn.type = "button";
  quickShuffleBtn.className = "gift-bar__btn gift-bar__btn--icon";

  const quickDiceSprite = document.createElement("img");
  quickDiceSprite.className = "gift-bar__dice";
  quickDiceSprite.src = diceIconUrl;
  quickDiceSprite.alt = "";
  quickDiceSprite.width = 20;
  quickDiceSprite.height = 22;
  quickDiceSprite.draggable = false;
  quickShuffleBtn.appendChild(quickDiceSprite);

  bar.append(openGiftBtn, quickShuffleBtn);

  // === MODAL / BOTTOM SHEET ===
  const backdrop = document.createElement("div");
  backdrop.className = "gift-modal";
  backdrop.hidden = true;
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  for (const eventName of ISOLATED_EVENTS) {
    backdrop.addEventListener(eventName, stopEvent);
  }

  const sheet = document.createElement("div");
  sheet.className = "gift-modal__sheet";

  const header = document.createElement("header");
  header.className = "gift-modal__header";

  const titleWrap = document.createElement("div");
  titleWrap.className = "gift-modal__title-wrap";

  const headerSprite = document.createElement("img");
  headerSprite.className = "gift-modal__header-sprite";
  headerSprite.src = letterIconUrl;
  headerSprite.alt = "";
  headerSprite.width = 24;
  headerSprite.height = 17;
  headerSprite.draggable = false;

  const titleEl = document.createElement("h2");
  titleEl.className = "gift-modal__title";

  titleWrap.append(headerSprite, titleEl);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "gift-modal__close";
  closeBtn.innerHTML = CLOSE_ICON;

  header.append(titleWrap, closeBtn);

  // Mobile-only tab bar (Card / Postcard)
  const mobileTabs = document.createElement("div");
  mobileTabs.className = "gift-modal__tabs";
  mobileTabs.setAttribute("role", "tablist");

  const writeTabBtn = document.createElement("button");
  writeTabBtn.type = "button";
  writeTabBtn.className = "gift-modal__tab gift-modal__tab--active";
  writeTabBtn.setAttribute("role", "tab");

  const previewTabBtn = document.createElement("button");
  previewTabBtn.type = "button";
  previewTabBtn.className = "gift-modal__tab";
  previewTabBtn.setAttribute("role", "tab");

  mobileTabs.append(writeTabBtn, previewTabBtn);

  const content = document.createElement("div");
  content.className = "gift-modal__content";

  // === PREVIEW PANE ===
  const previewPane = document.createElement("div");
  previewPane.className = "gift-modal__preview-pane";

  const formatSwitch = document.createElement("div");
  formatSwitch.className = "gift-modal__format-switch";
  formatSwitch.setAttribute("role", "group");

  const storyBtn = document.createElement("button");
  storyBtn.type = "button";
  storyBtn.className = "gift-modal__format-btn gift-modal__format-btn--active";

  const postBtn = document.createElement("button");
  postBtn.type = "button";
  postBtn.className = "gift-modal__format-btn";

  formatSwitch.append(storyBtn, postBtn);

  const previewFrame = document.createElement("div");
  previewFrame.className =
    "gift-modal__preview-frame gift-modal__preview-frame--story";

  const previewCanvas = document.createElement("canvas");
  previewCanvas.className = "gift-modal__preview-canvas";
  previewFrame.appendChild(previewCanvas);

  previewPane.append(formatSwitch, previewFrame);

  // === STATIONERY FORM PANE ===
  const formPane = document.createElement("div");
  formPane.className = "gift-modal__form-pane";

  const stationeryCard = document.createElement("div");
  stationeryCard.className = "gift-modal__stationery";

  const stationeryHeader = document.createElement("div");
  stationeryHeader.className = "gift-modal__stationery-top";

  const toField = document.createElement("label");
  toField.className = "gift-modal__field gift-modal__field--inline";
  const toLabel = document.createElement("span");
  toLabel.className = "gift-modal__label";
  const toInput = document.createElement("input");
  toInput.type = "text";
  toInput.className = "gift-modal__input gift-modal__input--recipient";
  toInput.maxLength = MAX_RECIPIENT_LENGTH;
  toInput.autocomplete = "off";
  toField.append(toLabel, toInput);

  const stampCorner = document.createElement("img");
  stampCorner.className = "gift-modal__stamp";
  stampCorner.src = botanicalStampUrl;
  stampCorner.alt = "";
  stampCorner.width = 44;
  stampCorner.height = 51;
  stampCorner.draggable = false;

  stationeryHeader.append(toField, stampCorner);

  const msgField = document.createElement("label");
  msgField.className = "gift-modal__field gift-modal__field--message";
  const msgLabelRow = document.createElement("span");
  msgLabelRow.className = "gift-modal__label-row";
  const msgLabel = document.createElement("span");
  msgLabel.className = "gift-modal__label";
  const msgCounter = document.createElement("span");
  msgCounter.className = "gift-modal__counter";
  msgCounter.textContent = `0/${MAX_MESSAGE_LENGTH}`;
  msgLabelRow.append(msgLabel, msgCounter);

  const msgTextarea = document.createElement("textarea");
  msgTextarea.className = "gift-modal__textarea";
  msgTextarea.maxLength = MAX_MESSAGE_LENGTH;
  msgTextarea.rows = 4;
  msgField.append(msgLabelRow, msgTextarea);

  const fromField = document.createElement("label");
  fromField.className = "gift-modal__field gift-modal__field--inline";
  const fromLabel = document.createElement("span");
  fromLabel.className = "gift-modal__label";
  const fromInput = document.createElement("input");
  fromInput.type = "text";
  fromInput.className = "gift-modal__input gift-modal__input--sender";
  fromInput.maxLength = MAX_SENDER_LENGTH;
  fromInput.autocomplete = "off";
  fromField.append(fromLabel, fromInput);

  stationeryCard.append(stationeryHeader, msgField, fromField);
  formPane.appendChild(stationeryCard);

  content.append(previewPane, formPane);

  // === PINNED FOOTER ACTIONS ===
  const footer = document.createElement("footer");
  footer.className = "gift-modal__footer";

  const statusLine = document.createElement("p");
  statusLine.className = "gift-modal__status";
  statusLine.setAttribute("role", "status");
  statusLine.setAttribute("aria-live", "polite");

  const actionRow = document.createElement("div");
  actionRow.className = "gift-modal__actions";

  const shareBtn = document.createElement("button");
  shareBtn.type = "button";
  shareBtn.className = "gift-modal__btn gift-modal__btn--primary";

  const downloadBtn = document.createElement("button");
  downloadBtn.type = "button";
  downloadBtn.className = "gift-modal__btn";

  const copyLinkBtn = document.createElement("button");
  copyLinkBtn.type = "button";
  copyLinkBtn.className = "gift-modal__btn";

  actionRow.append(shareBtn, downloadBtn, copyLinkBtn);
  footer.append(statusLine, actionRow);

  sheet.append(header, mobileTabs, content, footer);
  backdrop.appendChild(sheet);

  if (context.initialCard) {
    toInput.value = context.initialCard.to;
    msgTextarea.value = context.initialCard.msg;
    fromInput.value = context.initialCard.from;
  }

  const getCurrentCard = (): GiftCardData =>
    normalizeGiftCard({
      to: toInput.value,
      from: fromInput.value,
      msg: msgTextarea.value,
    });

  const setStatus = (text: string): void => {
    statusLine.textContent = text;
    if (statusClearTimer !== null) {
      window.clearTimeout(statusClearTimer);
    }
    if (text) {
      statusClearTimer = window.setTimeout(() => {
        statusLine.textContent = "";
      }, 2800);
    }
  };

  const updateCounter = (): void => {
    msgCounter.textContent = `${msgTextarea.value.length}/${MAX_MESSAGE_LENGTH}`;
  };

  const captureFrozenPose = (): void => {
    frozenRotation = context.threeRenderer.bouquetRotation;
    frozenAsciiByFormat = {};
  };

  const getFrozenAsciiBouquet = (
    targetFormat: PostcardFormat,
  ): HTMLCanvasElement => {
    const existing = frozenAsciiByFormat[targetFormat];
    if (existing) return existing;
    const captured = capturePostcardAsciiBouquet(
      context.threeRenderer,
      targetFormat,
      frozenRotation ?? undefined,
    );
    frozenAsciiByFormat[targetFormat] = captured;
    return captured;
  };

  const renderPreview = async (): Promise<HTMLCanvasElement> => {
    const seq = ++renderSeq;
    const frozenAsciiBouquet = getFrozenAsciiBouquet(format);
    const canvas = await renderPostcardCanvas({
      threeRenderer: context.threeRenderer,
      seed: context.getSeed(),
      card: getCurrentCard(),
      format,
      language,
      frozenAsciiBouquet,
    });
    if (seq !== renderSeq) {
      return latestCanvas ?? canvas;
    }
    latestCanvas = canvas;
    previewCanvas.width = canvas.width;
    previewCanvas.height = canvas.height;
    const ctx = previewCanvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(canvas, 0, 0);
    }
    return canvas;
  };

  const schedulePreviewRender = (delayMs = 200): void => {
    if (!isOpen) return;
    if (previewDebounceTimer !== null) {
      window.clearTimeout(previewDebounceTimer);
    }
    previewDebounceTimer = window.setTimeout(() => {
      void renderPreview();
    }, delayMs);
  };

  const syncTabs = (): void => {
    writeTabBtn.classList.toggle("gift-modal__tab--active", activeTab === "write");
    previewTabBtn.classList.toggle("gift-modal__tab--active", activeTab === "preview");
    writeTabBtn.setAttribute("aria-selected", String(activeTab === "write"));
    previewTabBtn.setAttribute("aria-selected", String(activeTab === "preview"));
    sheet.dataset.mobileTab = activeTab;
  };

  const syncFormatUi = (): void => {
    storyBtn.classList.toggle("gift-modal__format-btn--active", format === "story");
    postBtn.classList.toggle("gift-modal__format-btn--active", format === "post");
    storyBtn.setAttribute("aria-pressed", String(format === "story"));
    postBtn.setAttribute("aria-pressed", String(format === "post"));
    previewFrame.classList.toggle(
      "gift-modal__preview-frame--story",
      format === "story",
    );
    previewFrame.classList.toggle(
      "gift-modal__preview-frame--post",
      format === "post",
    );
  };

  const syncLanguage = (): void => {
    const msg = getMessages(language);
    openGiftLabel.textContent = msg.giftBarButton;
    openGiftBtn.setAttribute("aria-label", msg.giftBarAria);
    openGiftBtn.title = msg.giftBarAria;
    quickShuffleBtn.setAttribute("aria-label", msg.quickShuffleAria);
    quickShuffleBtn.title = msg.quickShuffleAria;

    titleEl.textContent = msg.giftModalTitle;
    closeBtn.setAttribute("aria-label", msg.giftModalCloseAria);
    writeTabBtn.textContent = msg.giftTabWrite;
    previewTabBtn.textContent = msg.giftTabPreview;

    toLabel.textContent = msg.giftToLabel;
    toInput.placeholder = msg.giftToPlaceholder;
    msgLabel.textContent = msg.giftMessageLabel;
    msgTextarea.placeholder = msg.giftMessagePlaceholder;
    fromLabel.textContent = msg.giftFromLabel;
    fromInput.placeholder = msg.giftFromPlaceholder;
    formatSwitch.setAttribute("aria-label", msg.giftFormatLabel);
    storyBtn.textContent = msg.giftFormatStory;
    postBtn.textContent = msg.giftFormatPost;

    const canNativeShare =
      typeof navigator !== "undefined" && typeof navigator.share === "function";
    shareBtn.textContent = canNativeShare
      ? msg.giftShareButton
      : msg.giftCopyLinkButton;
    downloadBtn.textContent = msg.giftDownloadButton;
    copyLinkBtn.textContent = msg.giftCopyLinkButton;
    copyLinkBtn.hidden = !canNativeShare;
  };

  const openModal = (
    prefillCard?: GiftCardData | null,
    startOnPreview = false,
  ): void => {
    if (prefillCard) {
      toInput.value = prefillCard.to;
      msgTextarea.value = prefillCard.msg;
      fromInput.value = prefillCard.from;
    }
    activeTab = startOnPreview ? "preview" : "write";
    captureFrozenPose();
    updateCounter();
    statusLine.textContent = "";
    isOpen = true;
    backdrop.hidden = false;
    syncTabs();
    syncFormatUi();
    void renderPreview();
  };

  const closeModal = (): void => {
    isOpen = false;
    backdrop.hidden = true;
    frozenRotation = null;
    frozenAsciiByFormat = {};
  };

  // === EVENTS ===
  openGiftBtn.addEventListener("click", () => openModal());
  quickShuffleBtn.addEventListener("click", () => {
    context.onQuickShuffle();
    if (isOpen) {
      captureFrozenPose();
      void renderPreview();
    }
  });
  closeBtn.addEventListener("click", closeModal);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      closeModal();
    }
  });

  writeTabBtn.addEventListener("click", () => {
    if (activeTab === "write") return;
    activeTab = "write";
    syncTabs();
  });

  previewTabBtn.addEventListener("click", () => {
    if (activeTab === "preview") return;
    activeTab = "preview";
    syncTabs();
    void renderPreview();
  });

  const handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && isOpen) {
      closeModal();
    }
  };
  window.addEventListener("keydown", handleKeydown);

  storyBtn.addEventListener("click", () => {
    if (format === "story") return;
    format = "story";
    syncFormatUi();
    void renderPreview();
  });

  postBtn.addEventListener("click", () => {
    if (format === "post") return;
    format = "post";
    syncFormatUi();
    void renderPreview();
  });

  toInput.addEventListener("input", () => schedulePreviewRender(180));
  fromInput.addEventListener("input", () => schedulePreviewRender(180));
  msgTextarea.addEventListener("input", () => {
    updateCounter();
    schedulePreviewRender(200);
  });

  const buildCurrentShareUrl = (): Promise<string> =>
    buildShareableGiftUrl(
      window.location.href,
      context.getSeed(),
      context.getSelection(),
      getCurrentCard(),
    );

  const handleCopyLink = async (): Promise<void> => {
    const url = await buildCurrentShareUrl();
    const copied = await copyTextToClipboard(url);
    if (copied) {
      setStatus(getMessages(language).giftCopiedFeedback);
    }
  };

  const handleDownload = async (): Promise<void> => {
    downloadBtn.disabled = true;
    try {
      const canvas = await renderPreview();
      const blob = await canvasToPngBlob(canvas);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      const suffix = format === "story" ? "9x16" : "4x5";
      link.download = `ascii-bouquet-${context.getSeed()}-${suffix}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      setStatus(getMessages(language).giftDownloadedFeedback);
    } finally {
      downloadBtn.disabled = false;
    }
  };

  const handleShare = async (): Promise<void> => {
    const msg = getMessages(language);
    const card = getCurrentCard();
    const url = await buildCurrentShareUrl();

    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      await handleCopyLink();
      return;
    }

    shareBtn.disabled = true;
    try {
      const canvas = await renderPreview();
      const blob = await canvasToPngBlob(canvas);
      const suffix = format === "story" ? "9x16" : "4x5";
      const file = new File([blob], `ascii-bouquet-${suffix}.png`, {
        type: "image/png",
      });

      const shareText = msg.formatShareText(card.to, card.from);
      const shareWithFile: ShareData = {
        title: msg.giftShareTitle,
        text: `${shareText}\n${url}`,
        url,
        files: [file],
      };

      if (
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share(shareWithFile);
      } else {
        await navigator.share({
          title: msg.giftShareTitle,
          text: shareText,
          url,
        });
      }
      setStatus(msg.giftSharedFeedback);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      await handleCopyLink();
    } finally {
      shareBtn.disabled = false;
    }
  };

  shareBtn.addEventListener("click", () => {
    void handleShare();
  });
  downloadBtn.addEventListener("click", () => {
    void handleDownload();
  });
  copyLinkBtn.addEventListener("click", () => {
    void handleCopyLink();
  });

  updateCounter();
  syncTabs();
  syncFormatUi();
  syncLanguage();

  return {
    barElement: bar,
    modalElement: backdrop,
    open: openModal,
    close: closeModal,
    setLanguage: (next: Language) => {
      language = next;
      syncLanguage();
      if (isOpen) {
        void renderPreview();
      }
    },
    setBarVisible: (visible: boolean) => {
      bar.hidden = !visible;
    },
    destroy: () => {
      if (previewDebounceTimer !== null) window.clearTimeout(previewDebounceTimer);
      if (statusClearTimer !== null) window.clearTimeout(statusClearTimer);
      window.removeEventListener("keydown", handleKeydown);
      for (const eventName of ISOLATED_EVENTS) {
        bar.removeEventListener(eventName, stopEvent);
        backdrop.removeEventListener(eventName, stopEvent);
      }
      bar.remove();
      backdrop.remove();
    },
  };
}
