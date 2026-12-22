import {
  DEFAULT_BOUQUET_SELECTION,
  applyBouquetSelectionToRegistry,
  cloneBouquetSelection,
  createBouquetGeneratorFromSelection,
  hasSelectedFlowers,
  loadPersistedBouquetSelection,
  type BouquetSelection,
} from "./flowers/bouquet/selection.ts";
import { getFlowerModule } from "./flowers/catalog.ts";
import { SeededRandom } from "./flowers/core/random.ts";
import type { FlowerMap, FlowerSpeciesId } from "./flowers/core/types.ts";
import { ThreeBouquetRenderer } from "./rendering/threeBouquetRenderer.ts";
import { createBouquetPanel } from "./ui/bouquetPanel.ts";
import { createGiftComposer, type GiftComposerController } from "./ui/giftModal.ts";
import {
  createGiftOverlay,
  type BouquetRecipeItem,
  type GiftOverlayController,
} from "./ui/giftOverlay.ts";
import {
  clearActiveSharedSession,
  decodeSharedBouquetToken,
  loadActiveSharedSession,
  parseSharedStateFromLocation,
  saveActiveSharedSession,
  type GiftCardData,
} from "./ui/giftUrl.ts";
import {
  createLanguageToggle,
  getMessages,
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

const RECIPE_SPECIES_ORDER: readonly FlowerSpeciesId[] = [
  "lily",
  "peony",
  "rose",
  "sunflower",
  "poppy",
  "ranunculus",
  "snapdragon",
  "tulip",
  "cornflower",
  "craspedia",
  "daisy",
  "lavender",
  "eucalyptus",
  "gypsophila",
];

function extractBouquetRecipe(flowerMap: FlowerMap): BouquetRecipeItem[] {
  const counts = new Map<FlowerSpeciesId, number>();
  const items = flowerMap.bouquet ?? [flowerMap];
  for (const item of items) {
    const mod = getFlowerModule(item.type);
    if (!mod) continue;
    counts.set(mod.type, (counts.get(mod.type) ?? 0) + 1);
  }
  const result: BouquetRecipeItem[] = [];
  for (const species of RECIPE_SPECIES_ORDER) {
    const count = counts.get(species) ?? 0;
    if (count > 0) {
      result.push({ species, count });
    }
  }
  return result;
}

function createRandomSeed(): number {
  return new SeededRandom(
    (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0,
  ).integer(0, 0xffffffff);
}

function cleanAddressBar(): void {
  try {
    const url = new URL(window.location.href);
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
  let isSharedView = false;

  if (isSingleFlowerPreview) {
    const requestedSeed = Number.parseInt(query.get("seed") ?? "", 10);
    currentSeed = Number.isFinite(requestedSeed)
      ? requestedSeed
      : createRandomSeed();
    currentSelection = loadPersistedBouquetSelection();
  } else {
    const urlState = await parseSharedStateFromLocation(window.location);
    if (urlState) {
      isSharedView = true;
      currentSeed = urlState.seed;
      currentSelection = urlState.selection;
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
        isSharedView = true;
        currentSeed = sessionShared.seed;
        currentSelection = sessionShared.selection;
        incomingGiftCard = sessionShared.card;
      } else {
        currentSeed = createRandomSeed();
        currentSelection = loadPersistedBouquetSelection();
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
  let rotateHintElement: HTMLSpanElement | null = null;
  let rotateHintDismissed = false;
  let rotateHintShowTimer: number | null = null;
  let rotateHintHideTimer: number | null = null;

  const dismissRotateHint = (): void => {
    if (rotateHintShowTimer !== null) {
      window.clearTimeout(rotateHintShowTimer);
      rotateHintShowTimer = null;
    }
    if (rotateHintHideTimer !== null) {
      window.clearTimeout(rotateHintHideTimer);
      rotateHintHideTimer = null;
    }
    rotateHintDismissed = true;
    rotateHintElement?.classList.remove("rotate-hint--visible");
  };

  const scheduleRotateHint = (delayMs: number): void => {
    if (rotateHintDismissed || !rotateHintElement) return;
    if (rotateHintShowTimer !== null) {
      window.clearTimeout(rotateHintShowTimer);
    }
    rotateHintShowTimer = window.setTimeout(() => {
      rotateHintShowTimer = null;
      if (rotateHintDismissed || !rotateHintElement) return;
      rotateHintElement.classList.add("rotate-hint--visible");
      rotateHintHideTimer = window.setTimeout(() => {
        rotateHintHideTimer = null;
        dismissRotateHint();
      }, 4200);
    }, delayMs);
  };

  let revealProgress = isSharedView ? 0 : 1;
  let revealStartTime: number | null = null;
  const REVEAL_DURATION_MS = 1450;

  if (!isSingleFlowerPreview) {
    let currentLanguage: Language = loadPersistedLanguage();
    document.documentElement.lang = currentLanguage;

    const regenerateBouquet = (
      selection: BouquetSelection,
      seed: number,
    ): void => {
      if (isSharedView) return;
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
          if (isSharedView) return;
          if (!hasSelectedFlowers(currentSelection)) return;
          const nextSeed = createRandomSeed();
          panel.setSeed(nextSeed);
          regenerateBouquet(currentSelection, nextSeed);
        },
        initialCard: null,
      },
      currentLanguage,
    );
    appRoot.appendChild(giftComposer.barElement);
    appRoot.appendChild(giftComposer.modalElement);

    const enterDefaultCreatorMode = (): void => {
      isSharedView = false;
      incomingGiftCard = null;
      clearActiveSharedSession();
      cleanAddressBar();
      if (giftOverlay) {
        giftOverlay.destroy();
        giftOverlay = null;
      }
      revealProgress = 1;
      revealStartTime = null;
      currentSelection = cloneBouquetSelection(DEFAULT_BOUQUET_SELECTION);
      currentSeed = createRandomSeed();
      const generator = applyBouquetSelectionToRegistry(currentSelection);
      threeRenderer.setFlowerMap(generator.createMap(currentSeed));
      threeRenderer.resetView(false);
      panel.setSelection(currentSelection);
      panel.setSeed(currentSeed);
      panel.setVisible(true);
      giftComposer?.close();
      giftComposer?.resetCard();
      giftComposer?.setBarVisible(true);
    };

    if (isSharedView) {
      panel.setVisible(false);
      giftComposer.setBarVisible(false);
      const activeSharedCard: GiftCardData = incomingGiftCard ?? {
        to: "",
        from: "",
        msg: "",
      };
      const recipe = extractBouquetRecipe(initialFlower);
      giftOverlay = createGiftOverlay(activeSharedCard, recipe, currentLanguage, {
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
          scheduleRotateHint(750);
        },
        onSavePostcard: () => {
          giftComposer?.open({
            prefillCard: activeSharedCard,
            startOnPreview: true,
            readOnly: true,
          });
        },
        onCreateOwn: enterDefaultCreatorMode,
      });
      appRoot.appendChild(giftOverlay.sharedBarElement);
      appRoot.appendChild(giftOverlay.recipePopoverElement);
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
      if (rotateHintElement) {
        rotateHintElement.textContent = getMessages(nextLang).rotateHint;
      }
    });
    langToggleElement = langToggle.element;
    appRoot.appendChild(langToggle.element);

    rotateHintElement = document.createElement("span");
    rotateHintElement.className = "rotate-hint";
    rotateHintElement.setAttribute("aria-hidden", "true");
    rotateHintElement.textContent = getMessages(currentLanguage).rotateHint;
    appRoot.appendChild(rotateHintElement);

    appRoot.addEventListener("pointerdown", (event) => {
      if (rotateHintDismissed) return;
      if (
        event.target instanceof Node &&
        ((panelElement && panelElement.contains(event.target)) ||
          (langToggleElement && langToggleElement.contains(event.target)) ||
          (giftComposer &&
            (giftComposer.barElement.contains(event.target) ||
              giftComposer.modalElement.contains(event.target))) ||
          (giftOverlay &&
            (giftOverlay.envelopeElement.contains(event.target) ||
              giftOverlay.noteElement.contains(event.target) ||
              giftOverlay.sharedBarElement.contains(event.target) ||
              giftOverlay.recipePopoverElement.contains(event.target))))
      ) {
        return;
      }
      dismissRotateHint();
    });

    if (!isSharedView) {
      scheduleRotateHint(500);
    }

    const creditElement = document.createElement("span");
    creditElement.className = "site-credit";
    creditElement.textContent = "Made by Jakoman90";
    appRoot.appendChild(creditElement);

    // Ensure registry reflects the initial loaded bouquet state without overwriting recipient preferences
    if (!isSharedView) {
      applyBouquetSelectionToRegistry(currentSelection);
    }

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
            giftOverlay.noteElement.contains(event.target) ||
            giftOverlay.sharedBarElement.contains(event.target) ||
            giftOverlay.recipePopoverElement.contains(event.target))))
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
    const pausedByGiftModal = Boolean(giftComposer && giftComposer.isOpen());
    if (!occludedByEnvelope && !pausedByGiftModal) {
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
