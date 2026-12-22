import botanicalStampUrl from "../assets/sprites/botanical-stamp.png";
import diceIconUrl from "../assets/sprites/dice-icon.png";
import letterIconUrl from "../assets/sprites/letter-icon.png";
import type { BouquetSelection } from "../flowers/bouquet/selection.ts";
import {
  canvasToPngBlob,
  capturePostcardAsciiBouquet,
  renderPostcardBaseCanvas,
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

export interface GiftModalOpenOptions {
  prefillCard?: GiftCardData | null;
  startOnPreview?: boolean;
  readOnly?: boolean;
}

export interface GiftComposerController {
  barElement: HTMLElement;
  modalElement: HTMLElement;
  open: (options?: GiftModalOpenOptions) => void;
  close: () => void;
  isOpen: () => boolean;
  resetCard: () => void;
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
    textarea.style.top = "0";
    textarea.style.left = "0";
    textarea.style.opacity = "0";
    textarea.style.fontSize = "16px";
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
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
  const PREVIEW_SCALE = 0.5;
  let language: Language = initialLanguage;
  let format: PostcardFormat = "story";
  let activeTab: MobileTab = "write";
  let isOpen = false;
  let isReadOnly = false;
  let isCopying = false;
  let copyFeedbackActive = false;
  let copyLabelResetTimer: number | null = null;
  let previewDebounceTimer: number | null = null;
  let sharePrepareDebounceTimer: number | null = null;
  let openPreviewRafId: number | null = null;
  let statusClearTimer: number | null = null;
  let renderSeq = 0;
  let prepareSeq = 0;
  let preparedShareKey = "";
  let preparedShareUrl: string | null = null;
  let cachedPreviewBaseByKey: Partial<Record<string, HTMLCanvasElement>> = {};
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

  const modeHint = document.createElement("p");
  modeHint.className = "gift-modal__hint";

  footer.append(statusLine, actionRow, modeHint);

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

  const setStatus = (text: string, isError = false): void => {
    statusLine.textContent = text;
    statusLine.classList.toggle("gift-modal__status--error", isError);
    if (statusClearTimer !== null) {
      window.clearTimeout(statusClearTimer);
    }
    if (text) {
      statusClearTimer = window.setTimeout(() => {
        statusLine.textContent = "";
        statusLine.classList.remove("gift-modal__status--error");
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

  const isPreviewVisible = (): boolean => {
    if (!isOpen) return false;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 768px)").matches
    ) {
      return isReadOnly || activeTab === "preview";
    }
    return true;
  };

  const renderPreview = async (): Promise<void> => {
    if (!isPreviewVisible()) return;
    const seq = ++renderSeq;
    const seed = context.getSeed();
    const baseKey = `${format}:${seed}:${language}`;
    let baseCanvas = cachedPreviewBaseByKey[baseKey];
    if (!baseCanvas) {
      const frozenAsciiBouquet = getFrozenAsciiBouquet(format);
      baseCanvas = await renderPostcardBaseCanvas({
        threeRenderer: context.threeRenderer,
        seed,
        format,
        language,
        frozenAsciiBouquet,
        exportScale: PREVIEW_SCALE,
      });
      if (seq !== renderSeq) return;
      cachedPreviewBaseByKey[baseKey] = baseCanvas;
    }

    await renderPostcardCanvas({
      threeRenderer: context.threeRenderer,
      seed,
      card: getCurrentCard(),
      format,
      language,
      exportScale: PREVIEW_SCALE,
      baseCanvas,
      targetCanvas: previewCanvas,
    });
  };

  const renderExportCanvas = async (): Promise<HTMLCanvasElement> => {
    const frozenAsciiBouquet = getFrozenAsciiBouquet(format);
    return renderPostcardCanvas({
      threeRenderer: context.threeRenderer,
      seed: context.getSeed(),
      card: getCurrentCard(),
      format,
      language,
      frozenAsciiBouquet,
      exportScale: 1.5,
    });
  };

  const schedulePreviewRender = (delayMs = 140): void => {
    if (!isPreviewVisible()) return;
    if (previewDebounceTimer !== null) {
      window.clearTimeout(previewDebounceTimer);
    }
    previewDebounceTimer = window.setTimeout(() => {
      previewDebounceTimer = null;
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

  const getBaseShareHref = (): string =>
    `${window.location.origin}${window.location.pathname}`;

  const getShareCacheKey = (): string => {
    const card = getCurrentCard();
    return `${context.getSeed()}::${JSON.stringify(context.getSelection())}::${JSON.stringify(card)}`;
  };

  const buildCurrentShareUrl = (): Promise<string> =>
    buildShareableGiftUrl(
      getBaseShareHref(),
      context.getSeed(),
      context.getSelection(),
      getCurrentCard(),
    );

  const refreshPreparedShareUrl = async (): Promise<void> => {
    if (isReadOnly) return;
    const seq = ++prepareSeq;
    const key = getShareCacheKey();
    const url = await buildCurrentShareUrl();
    if (seq !== prepareSeq) return;
    preparedShareKey = key;
    preparedShareUrl = url;
  };

  const schedulePreparedShareUrl = (delayMs = 280): void => {
    if (isReadOnly) return;
    if (sharePrepareDebounceTimer !== null) {
      window.clearTimeout(sharePrepareDebounceTimer);
    }
    sharePrepareDebounceTimer = window.setTimeout(() => {
      sharePrepareDebounceTimer = null;
      void refreshPreparedShareUrl();
    }, delayMs);
  };

  const syncModeAndButtons = (): void => {
    const msg = getMessages(language);
    const canNativeShare =
      typeof navigator !== "undefined" && typeof navigator.share === "function";

    sheet.classList.toggle("gift-modal__sheet--readonly", isReadOnly);
    toInput.readOnly = isReadOnly;
    msgTextarea.readOnly = isReadOnly;
    fromInput.readOnly = isReadOnly;
    formPane.hidden = isReadOnly;
    mobileTabs.hidden = isReadOnly;

    titleEl.textContent = isReadOnly
      ? msg.giftModalPostcardOnlyTitle
      : msg.giftModalTitle;

    shareBtn.hidden = isReadOnly;
    copyLinkBtn.hidden = isReadOnly || !canNativeShare;
    downloadBtn.classList.toggle("gift-modal__btn--primary", isReadOnly);

    const copyBtnLabel = copyFeedbackActive
      ? msg.giftCopiedButtonLabel
      : msg.giftCopyLinkButton;
    shareBtn.textContent = canNativeShare ? msg.giftShareButton : copyBtnLabel;
    shareBtn.title = canNativeShare
      ? msg.giftShareButton
      : msg.giftCopyLinkTitle;
    downloadBtn.textContent = msg.giftDownloadButton;
    downloadBtn.title = msg.giftDownloadTitle;
    copyLinkBtn.textContent = copyBtnLabel;
    copyLinkBtn.title = msg.giftCopyLinkTitle;
    modeHint.textContent = msg.giftModalModeHint;
    modeHint.hidden = isReadOnly;
  };

  const syncLanguage = (): void => {
    const msg = getMessages(language);
    openGiftLabel.textContent = msg.giftBarButton;
    openGiftBtn.setAttribute("aria-label", msg.giftBarAria);
    openGiftBtn.title = msg.giftBarAria;
    quickShuffleBtn.setAttribute("aria-label", msg.quickShuffleAria);
    quickShuffleBtn.title = msg.quickShuffleAria;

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

    syncModeAndButtons();
  };

  const clearCopyFeedback = (): void => {
    if (copyLabelResetTimer !== null) {
      window.clearTimeout(copyLabelResetTimer);
      copyLabelResetTimer = null;
    }
    copyFeedbackActive = false;
  };

  const openModal = (options: GiftModalOpenOptions = {}): void => {
    isReadOnly = Boolean(options.readOnly);
    if (options.prefillCard !== undefined) {
      toInput.value = options.prefillCard?.to ?? "";
      msgTextarea.value = options.prefillCard?.msg ?? "";
      fromInput.value = options.prefillCard?.from ?? "";
    }
    activeTab = isReadOnly || options.startOnPreview ? "preview" : "write";
    clearCopyFeedback();
    cachedPreviewBaseByKey = {};
    if (openPreviewRafId !== null) {
      window.cancelAnimationFrame(openPreviewRafId);
      openPreviewRafId = null;
    }
    captureFrozenPose();
    updateCounter();
    statusLine.textContent = "";
    statusLine.classList.remove("gift-modal__status--error");
    isOpen = true;
    backdrop.hidden = false;
    syncLanguage();
    syncTabs();
    syncFormatUi();
    if (isPreviewVisible()) {
      openPreviewRafId = window.requestAnimationFrame(() => {
        openPreviewRafId = null;
        void renderPreview();
      });
    }
    if (!isReadOnly) {
      schedulePreparedShareUrl(150);
    }
  };

  const closeModal = (): void => {
    isOpen = false;
    backdrop.hidden = true;
    if (openPreviewRafId !== null) {
      window.cancelAnimationFrame(openPreviewRafId);
      openPreviewRafId = null;
    }
    if (previewDebounceTimer !== null) {
      window.clearTimeout(previewDebounceTimer);
      previewDebounceTimer = null;
    }
    if (sharePrepareDebounceTimer !== null) {
      window.clearTimeout(sharePrepareDebounceTimer);
      sharePrepareDebounceTimer = null;
    }
    clearCopyFeedback();
    cachedPreviewBaseByKey = {};
    frozenRotation = null;
    frozenAsciiByFormat = {};
  };

  const resetCard = (): void => {
    toInput.value = "";
    msgTextarea.value = "";
    fromInput.value = "";
    preparedShareKey = "";
    preparedShareUrl = null;
    prepareSeq += 1;
    updateCounter();
  };

  // === EVENTS ===
  openGiftBtn.addEventListener("click", () => openModal({ readOnly: false }));
  quickShuffleBtn.addEventListener("click", () => {
    context.onQuickShuffle();
    if (isOpen) {
      cachedPreviewBaseByKey = {};
      captureFrozenPose();
      if (isPreviewVisible()) {
        void renderPreview();
      }
      if (!isReadOnly) {
        schedulePreparedShareUrl(150);
      }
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

  toInput.addEventListener("input", () => {
    schedulePreviewRender(140);
    if (!isReadOnly) {
      schedulePreparedShareUrl(280);
    }
  });
  fromInput.addEventListener("input", () => {
    schedulePreviewRender(140);
    if (!isReadOnly) {
      schedulePreparedShareUrl(280);
    }
  });
  msgTextarea.addEventListener("input", () => {
    updateCounter();
    schedulePreviewRender(140);
    if (!isReadOnly) {
      schedulePreparedShareUrl(280);
    }
  });

  const handleCopyLink = async (): Promise<void> => {
    if (isReadOnly || isCopying) return;
    isCopying = true;
    const msg = getMessages(language);
    try {
      let copied = false;
      const cacheKey = getShareCacheKey();
      if (preparedShareUrl && preparedShareKey === cacheKey) {
        copied = await copyTextToClipboard(preparedShareUrl);
      } else if (
        typeof ClipboardItem !== "undefined" &&
        typeof navigator !== "undefined" &&
        typeof navigator.clipboard?.write === "function"
      ) {
        try {
          const item = new ClipboardItem({
            "text/plain": buildCurrentShareUrl().then((url) => {
              preparedShareKey = cacheKey;
              preparedShareUrl = url;
              return new Blob([url], { type: "text/plain" });
            }),
          });
          await navigator.clipboard.write([item]);
          copied = true;
        } catch {
          const url = await buildCurrentShareUrl();
          preparedShareKey = cacheKey;
          preparedShareUrl = url;
          copied = await copyTextToClipboard(url);
        }
      } else {
        const url = await buildCurrentShareUrl();
        preparedShareKey = cacheKey;
        preparedShareUrl = url;
        copied = await copyTextToClipboard(url);
      }

      if (copied) {
        setStatus(msg.giftCopiedFeedback, false);
        clearCopyFeedback();
        copyFeedbackActive = true;
        syncModeAndButtons();
        copyLabelResetTimer = window.setTimeout(() => {
          copyFeedbackActive = false;
          copyLabelResetTimer = null;
          syncModeAndButtons();
        }, 1800);
      } else {
        setStatus(msg.giftCopyFailedFeedback, true);
      }
    } finally {
      isCopying = false;
    }
  };

  const handleDownload = async (): Promise<void> => {
    downloadBtn.disabled = true;
    try {
      const canvas = await renderExportCanvas();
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
    if (isReadOnly) return;
    const msg = getMessages(language);
    const card = getCurrentCard();
    const url = await buildCurrentShareUrl();

    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      await handleCopyLink();
      return;
    }

    shareBtn.disabled = true;
    try {
      const canvas = await renderExportCanvas();
      const blob = await canvasToPngBlob(canvas);
      const suffix = format === "story" ? "9x16" : "4x5";
      const file = new File([blob], `ascii-bouquet-${suffix}.png`, {
        type: "image/png",
      });

      const shareText = msg.formatShareText(card.to, card.from);
      const shareWithFile: ShareData = {
        title: msg.giftShareTitle,
        text: `${shareText}\n${url}`,
        files: [file],
      };

      if (
        typeof navigator.canShare === "function" &&
        navigator.canShare(shareWithFile)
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
    isOpen: () => isOpen,
    resetCard,
    setLanguage: (next: Language) => {
      language = next;
      cachedPreviewBaseByKey = {};
      syncLanguage();
      if (isOpen && isPreviewVisible()) {
        void renderPreview();
      }
    },
    setBarVisible: (visible: boolean) => {
      bar.hidden = !visible;
    },
    destroy: () => {
      if (openPreviewRafId !== null) window.cancelAnimationFrame(openPreviewRafId);
      if (previewDebounceTimer !== null) window.clearTimeout(previewDebounceTimer);
      if (sharePrepareDebounceTimer !== null) {
        window.clearTimeout(sharePrepareDebounceTimer);
      }
      if (statusClearTimer !== null) window.clearTimeout(statusClearTimer);
      cachedPreviewBaseByKey = {};
      clearCopyFeedback();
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
