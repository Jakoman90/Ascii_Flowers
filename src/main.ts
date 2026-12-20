import {
  BOUQUET_SELECTION_QUERY_PARAM,
  DEFAULT_BOUQUET_SELECTION,
  applyBouquetSelectionToRegistry,
  createBouquetGeneratorFromSelection,
  hasSelectedFlowers,
  loadPersistedBouquetSelection,
  type BouquetSelection,
} from "./flowers/bouquet/selection.ts";
import { getFlowerModule } from "./flowers/catalog.ts";
import { SeededRandom } from "./flowers/core/random.ts";
import { ThreeBouquetRenderer } from "./rendering/threeBouquetRenderer.ts";
import { createBouquetPanel } from "./ui/bouquetPanel.ts";
import { createGiftComposer, type GiftComposerController } from "./ui/giftModal.ts";
import { createGiftOverlay, type GiftOverlayController } from "./ui/giftOverlay.ts";
import {
  GIFT_CARD_QUERY_PARAM,
  clearActiveSharedSession,
  decodeSharedBouquetToken,
  loadActiveSharedSession,
  parseSharedStateFromLocation,
  saveActiveSharedSession,
  type GiftCardData,
} from "./ui/giftUrl.ts";
import {
  createLanguageToggle,
  loadPersistedLanguage,
  saveLanguage,
  type Language,
} from "./ui/i18n.ts";
import "./styles/style.css";

const root = document.querySelector<HTMLDivElement>("#app");

if (!root) {
  throw new Error("Application root was not found.");
}
const appRoot = root;

function createRandomSeed(): number {
  return new SeededRandom(
    (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0,
  ).integer(0, 0xffffffff);
}

function cleanAddressBar(): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("seed");
    url.searchParams.delete(BOUQUET_SELECTION_QUERY_PARAM);
    url.searchParams.delete(GIFT_CARD_QUERY_PARAM);
    url.searchParams.delete("to");
    url.searchParams.delete("from");
    url.searchParams.delete("msg");
    url.hash = "";
    const cleanTarget = `${url.pathname}${url.search}`;
    if (
      window.location.pathname + window.location.search + window.location.hash !==
      cleanTarget
    ) {
      window.history.replaceState(null, "", cleanTarget);
    }
  } catch {
    // Ignore history API errors in restricted environments.
  }
}

async function main(): Promise<void> {
  const query = new URLSearchParams(window.location.search);
  const previewFlower = query.get("flower");
  const previewModule = previewFlower ? getFlowerModule(previewFlower) : undefined;
  const isSingleFlowerPreview = Boolean(previewModule);

  let currentSeed: number;
  let currentSelection: BouquetSelection;
  let incomingGiftCard: GiftCardData | null = null;

  if (isSingleFlowerPreview) {
    const requestedSeed = Number.parseInt(query.get("seed") ?? "", 10);
    currentSeed = Number.isFinite(requestedSeed)
      ? requestedSeed
      : createRandomSeed();
    currentSelection = loadPersistedBouquetSelection("");
  } else {
    const urlState = await parseSharedStateFromLocation(window.location);
    if (urlState.fromUrl) {
      currentSeed = urlState.seed ?? createRandomSeed();
      currentSelection =
        urlState.selection ?? loadPersistedBouquetSelection("");
      incomingGiftCard = urlState.card;
      saveActiveSharedSession({
        seed: currentSeed,
        selection: currentSelection,
        card: incomingGiftCard,
      });
      cleanAddressBar();
    } else {
      const sessionShared = loadActiveSharedSession();
      if (sessionShared) {
        currentSeed = sessionShared.seed;
        currentSelection = sessionShared.selection;
        incomingGiftCard = sessionShared.card;
      } else {
        currentSeed = createRandomSeed();
        currentSelection = loadPersistedBouquetSelection("");
      }
    }
  }

  const initialFlower = previewModule
    ? previewModule.generator.createMap(currentSeed)
    : createBouquetGeneratorFromSelection(
      hasSelectedFlowers(currentSelection)
        ? currentSelection
        : DEFAULT_BOUQUET_SELECTION,
    ).createMap(currentSeed);

  const threeRenderer = new ThreeBouquetRenderer(initialFlower, 1024, 768);
  if (previewModule) {
    threeRenderer.cameraDistance = previewModule.previewCamera.distance;
    threeRenderer.cameraElevation = previewModule.previewCamera.elevation;
    threeRenderer.cameraTargetY = previewModule.previewCamera.targetY;
    threeRenderer.updateCamera();
  }

  appRoot.appendChild(threeRenderer.canvas);

  // Enable interactive mouse/touch orbit & zoom controls across the whole window
  threeRenderer.initControls(appRoot);

  let panelElement: HTMLElement | null = null;
  let langToggleElement: HTMLElement | null = null;
  let giftComposer: GiftComposerController | null = null;
  let giftOverlay: GiftOverlayController | null = null;

  let revealProgress = incomingGiftCard ? 0 : 1;
  let revealStartTime: number | null = null;
  const REVEAL_DURATION_MS = 1450;

  if (!isSingleFlowerPreview) {
    let currentLanguage: Language = loadPersistedLanguage();
    document.documentElement.lang = currentLanguage;

    const regenerateBouquet = (
      selection: BouquetSelection,
      seed: number,
    ): void => {
      currentSelection = selection;
      currentSeed = seed;
      clearActiveSharedSession();
      const generator = applyBouquetSelectionToRegistry(selection);
      if (!hasSelectedFlowers(selection)) {
        return;
      }
      const nextMap = generator.createMap(currentSeed);
      threeRenderer.setFlowerMap(nextMap);
    };

    const panel = createBouquetPanel(
      currentSelection,
      currentSeed,
      {
        onGenerate: (selection) => {
          regenerateBouquet(selection, currentSeed);
        },
        onNewSeed: (selection) => {
          const nextSeed = createRandomSeed();
          panel.setSeed(nextSeed);
          regenerateBouquet(selection, nextSeed);
        },
      },
      currentLanguage,
    );
    panelElement = panel.element;
    appRoot.appendChild(panel.element);

    giftComposer = createGiftComposer(
      {
        threeRenderer,
        getSeed: () => currentSeed,
        getSelection: () => currentSelection,
        onQuickShuffle: () => {
          if (!hasSelectedFlowers(currentSelection)) return;
          const nextSeed = createRandomSeed();
          panel.setSeed(nextSeed);
          regenerateBouquet(currentSelection, nextSeed);
        },
        initialCard: incomingGiftCard,
      },
      currentLanguage,
    );
    appRoot.appendChild(giftComposer.barElement);
    appRoot.appendChild(giftComposer.modalElement);

    if (incomingGiftCard) {
      giftComposer.setBarVisible(false);
      giftOverlay = createGiftOverlay(incomingGiftCard, currentLanguage, {
        onOpen: () => {
          const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;
          if (reducedMotion) {
            revealProgress = 1;
            revealStartTime = null;
          } else {
            revealProgress = 0;
            revealStartTime = performance.now();
          }
        },
        onSavePostcard: () => {
          giftComposer?.open(incomingGiftCard, true);
        },
        onDismiss: () => {
          clearActiveSharedSession();
          giftComposer?.setBarVisible(true);
        },
      });
      appRoot.appendChild(giftOverlay.noteElement);
      appRoot.appendChild(giftOverlay.envelopeElement);
    }

    const langToggle = createLanguageToggle(currentLanguage, (nextLang) => {
      currentLanguage = nextLang;
      saveLanguage(nextLang);
      document.documentElement.lang = nextLang;
      panel.setLanguage(nextLang);
      giftComposer?.setLanguage(nextLang);
      giftOverlay?.setLanguage(nextLang);
    });
    langToggleElement = langToggle.element;
    appRoot.appendChild(langToggle.element);

    const creditElement = document.createElement("span");
    creditElement.className = "site-credit";
    creditElement.textContent = "Made by Jakoman90";
    appRoot.appendChild(creditElement);

    // Ensure registry reflects the initial loaded bouquet state without polluting the URL
    applyBouquetSelectionToRegistry(currentSelection);

    // Support pasting another compact #token link into an already-open tab
    window.addEventListener("hashchange", () => {
      const hash = window.location.hash;
      if (hash.length <= 1) return;
      void decodeSharedBouquetToken(hash).then((decoded) => {
        if (decoded) {
          window.location.reload();
        }
      });
    });
  }

  const MOBILE_BREAKPOINT_PX = 768;
  type ViewportMode = "desktop" | "mobile-portrait" | "mobile-landscape";

  const getViewportMode = (): ViewportMode => {
    if (window.innerWidth > MOBILE_BREAKPOINT_PX) {
      return "desktop";
    }
    return window.innerHeight >= window.innerWidth
      ? "mobile-portrait"
      : "mobile-landscape";
  };

  let currentViewportMode: ViewportMode | null = null;
  const applyViewportRenderingProfile = (): void => {
    const nextMode = getViewportMode();
    if (nextMode === currentViewportMode) return;
    currentViewportMode = nextMode;

    if (nextMode === "desktop") {
      // Exact desktop rendering defaults (unchanged)
      threeRenderer.resize(1024, 768);
      threeRenderer.setMobileLighting(false);
      if (!previewModule) {
        threeRenderer.defaultCameraDistance = 17.5;
        threeRenderer.defaultCameraElevation = 0.4;
        threeRenderer.defaultCameraTargetY = 0.7;
        threeRenderer.resetView();
      }
      threeRenderer.reconfigureAscii({
        columns: 260,
        rows: 155,
        brightnessBoost: 1.25,
        saturationBoost: 1.38,
        luminanceGamma: 0.72,
        contrast: 1,
        cellFillAlpha: 0,
      });
    } else if (nextMode === "mobile-portrait") {
      // Portrait 4:5 framing + higher Retina ASCII density + sculptural petal contrast
      threeRenderer.resize(768, 960);
      threeRenderer.setMobileLighting(true);
      if (!previewModule) {
        threeRenderer.defaultCameraDistance = 19.8;
        threeRenderer.defaultCameraElevation = 0.38;
        threeRenderer.defaultCameraTargetY = 0.5;
        threeRenderer.resetView();
      }
      threeRenderer.reconfigureAscii({
        columns: 176,
        rows: 168,
        brightnessBoost: 1.3,
        saturationBoost: 1.4,
        luminanceGamma: 0.72,
        contrast: 1.22,
        cellFillAlpha: 0,
      });
    } else {
      // Mobile landscape: 4:3 framing + higher density + sculptural petal contrast
      threeRenderer.resize(960, 720);
      threeRenderer.setMobileLighting(true);
      if (!previewModule) {
        threeRenderer.defaultCameraDistance = 17.0;
        threeRenderer.defaultCameraElevation = 0.4;
        threeRenderer.defaultCameraTargetY = 0.7;
        threeRenderer.resetView();
      }
      threeRenderer.reconfigureAscii({
        columns: 196,
        rows: 118,
        brightnessBoost: 1.28,
        saturationBoost: 1.38,
        luminanceGamma: 0.72,
        contrast: 1.18,
        cellFillAlpha: 0,
      });
    }
  };

  applyViewportRenderingProfile();

  const layout = (): void => {
    applyViewportRenderingProfile();
    const { width: logicalW, height: logicalH } =
      threeRenderer.getAsciiLogicalSize();
    if (logicalW === 0 || logicalH === 0) return;

    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT_PX;
    const widthMargin = isMobile ? 1.0 : 0.98;
    const heightMargin = isMobile ? 0.94 : 0.96;
    const fitScale = Math.min(
      (window.innerWidth * widthMargin) / logicalW,
      (window.innerHeight * heightMargin) / logicalH,
    );
    threeRenderer.canvas.style.width = `${logicalW * fitScale}px`;
    threeRenderer.canvas.style.height = `${logicalH * fitScale}px`;

    // Keep at least 100% of the full native ASCII logical resolution, scaling up on Retina/HiDPI
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const physicalScale = Math.max(1, Math.min(2, fitScale * dpr));
    threeRenderer.setOutputSize(
      Math.round(logicalW * physicalScale),
      Math.round(logicalH * physicalScale),
    );
  };

  window.addEventListener("resize", layout);
  window.addEventListener("dblclick", (event) => {
    if (
      event.target instanceof Node &&
      ((panelElement && panelElement.contains(event.target)) ||
        (langToggleElement && langToggleElement.contains(event.target)) ||
        (giftComposer &&
          (giftComposer.barElement.contains(event.target) ||
            giftComposer.modalElement.contains(event.target))) ||
        (giftOverlay &&
          (giftOverlay.envelopeElement.contains(event.target) ||
            giftOverlay.noteElement.contains(event.target))))
    ) {
      return;
    }
    threeRenderer.resetView(false);
  });

  let previousTime = performance.now();
  let rafId: number | null = null;

  const animate = (time: number): void => {
    if (document.hidden) {
      rafId = null;
      return;
    }
    const delta = Math.min(0.1, (time - previousTime) / 1000);
    previousTime = time;

    if (revealStartTime !== null) {
      const t = Math.min(1, (time - revealStartTime) / REVEAL_DURATION_MS);
      revealProgress = 1 - (1 - t) ** 3;
      if (t >= 1) {
        revealProgress = 1;
        revealStartTime = null;
      }
    }

    const occludedByEnvelope = Boolean(
      giftOverlay && giftOverlay.isEnvelopeClosed(),
    );
    if (!occludedByEnvelope) {
      threeRenderer.renderLiveAscii(delta, revealProgress, 0.24);
    }

    rafId = requestAnimationFrame(animate);
  };

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && rafId === null) {
      previousTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }
  });

  layout();
  rafId = requestAnimationFrame(animate);
}

void main();
