import {
  BOUQUET_SELECTION_QUERY_PARAM,
  DEFAULT_BOUQUET_SELECTION,
  applyBouquetSelectionToRegistry,
  createBouquetGeneratorFromSelection,
  encodeBouquetSelection,
  hasSelectedFlowers,
  loadPersistedBouquetSelection,
  type BouquetSelection,
} from "./flowers/bouquet/selection.ts";
import { getFlowerModule } from "./flowers/catalog.ts";
import { SeededRandom } from "./flowers/core/random.ts";
import { AsciiRenderer } from "./rendering/asciiRenderer.ts";
import { ThreeBouquetRenderer } from "./rendering/threeBouquetRenderer.ts";
import { createBouquetPanel } from "./ui/bouquetPanel.ts";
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

function syncUrlQuery(seed: number, selection: BouquetSelection): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("seed", String(seed));
    url.searchParams.set(
      BOUQUET_SELECTION_QUERY_PARAM,
      encodeBouquetSelection(selection),
    );
    window.history.replaceState(null, "", url);
  } catch {
    // Ignore history API errors in restricted environments.
  }
}

function main(): void {
  const query = new URLSearchParams(window.location.search);
  const requestedSeed = Number.parseInt(query.get("seed") ?? "", 10);
  let currentSeed = Number.isFinite(requestedSeed)
    ? requestedSeed
    : createRandomSeed();

  const previewFlower = query.get("flower");
  const previewModule = previewFlower ? getFlowerModule(previewFlower) : undefined;
  const isSingleFlowerPreview = Boolean(previewModule);

  let currentSelection = loadPersistedBouquetSelection(window.location.search);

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

  const displayCanvas = document.createElement("canvas");
  const displayContext = displayCanvas.getContext("2d");
  if (!displayContext) {
    throw new Error("Unable to create the ASCII display canvas.");
  }
  const asciiRenderer = new AsciiRenderer();
  appRoot.appendChild(displayCanvas);

  // Enable interactive mouse/touch orbit & pan controls across the whole window
  threeRenderer.initControls(appRoot);

  let panelElement: HTMLElement | null = null;
  let langToggleElement: HTMLElement | null = null;
  if (!isSingleFlowerPreview) {
    let currentLanguage: Language = loadPersistedLanguage();
    document.documentElement.lang = currentLanguage;

    const regenerateBouquet = (
      selection: BouquetSelection,
      seed: number,
    ): void => {
      currentSelection = selection;
      currentSeed = seed;
      const generator = applyBouquetSelectionToRegistry(selection);
      syncUrlQuery(currentSeed, currentSelection);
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

    const langToggle = createLanguageToggle(currentLanguage, (nextLang) => {
      currentLanguage = nextLang;
      saveLanguage(nextLang);
      document.documentElement.lang = nextLang;
      panel.setLanguage(nextLang);
    });
    langToggleElement = langToggle.element;
    appRoot.appendChild(langToggle.element);

    // Ensure registry and URL reflect the initial loaded bouquet state
    applyBouquetSelectionToRegistry(currentSelection);
    if (query.has(BOUQUET_SELECTION_QUERY_PARAM) || query.has("seed")) {
      syncUrlQuery(currentSeed, currentSelection);
    }
  }

  const layout = (): void => {
    const fitScale = Math.min(
      (window.innerWidth * 0.98) / displayCanvas.width,
      (window.innerHeight * 0.96) / displayCanvas.height,
    );
    displayCanvas.style.width = `${displayCanvas.width * fitScale}px`;
    displayCanvas.style.height = `${displayCanvas.height * fitScale}px`;
  };

  window.addEventListener("resize", layout);
  window.addEventListener("dblclick", (event) => {
    if (
      event.target instanceof Node &&
      ((panelElement && panelElement.contains(event.target)) ||
        (langToggleElement && langToggleElement.contains(event.target)))
    ) {
      return;
    }
    threeRenderer.resetView();
  });

  let previousTime = performance.now();
  const animate = (time: number): void => {
    const delta = Math.min(0.1, (time - previousTime) / 1000);
    previousTime = time;
    const renderBuffer = threeRenderer.render(delta * 0.24);
    const asciiCanvas = asciiRenderer.render(renderBuffer);
    if (
      displayCanvas.width !== asciiCanvas.width ||
      displayCanvas.height !== asciiCanvas.height
    ) {
      displayCanvas.width = asciiCanvas.width;
      displayCanvas.height = asciiCanvas.height;
      layout();
    }
    displayContext.clearRect(0, 0, displayCanvas.width, displayCanvas.height);
    displayContext.drawImage(asciiCanvas, 0, 0);
    requestAnimationFrame(animate);
  };
  layout();
  requestAnimationFrame(animate);
}

main();
