import {
  BOUQUET_SELECTION_QUERY_PARAM,
  DEFAULT_BOUQUET_SELECTION,
  applyBouquetSelectionToRegistry,
  createBouquetGeneratorFromSelection,
  encodeBouquetSelection,
  hasSelectedFlowers,
  loadPersistedBouquetSelection,
  type BouquetSelection,
} from "./flowers/registry.ts";
import { daisyGenerator } from "./flowers/daisy.ts";
import { lilyGenerator } from "./flowers/lily.ts";
import { poppyGenerator } from "./flowers/poppy.ts";
import { SeededRandom } from "./flowers/random.ts";
import { sunflowerGenerator } from "./flowers/sunflower.ts";
import { tulipGenerator } from "./flowers/tulip.ts";
import { AsciiRenderer } from "./rendering/asciiRenderer.ts";
import { ThreeBouquetRenderer } from "./rendering/threeBouquetRenderer.ts";
import { createBouquetPanel } from "./ui/bouquetPanel.ts";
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
  const isTulipPreview = previewFlower === "tulip";
  const isLilyPreview = previewFlower === "lily";
  const isPoppyPreview = previewFlower === "poppy";
  const isSunflowerPreview = previewFlower === "sunflower";
  const isDaisyPreview = previewFlower === "daisy";
  const isSingleFlowerPreview =
    isLilyPreview ||
    isTulipPreview ||
    isPoppyPreview ||
    isSunflowerPreview ||
    isDaisyPreview;

  let currentSelection = loadPersistedBouquetSelection(window.location.search);

  const initialFlower = isLilyPreview
    ? lilyGenerator.createMap(currentSeed)
    : isTulipPreview
      ? tulipGenerator.createMap(currentSeed)
      : isPoppyPreview
        ? poppyGenerator.createMap(currentSeed)
        : isSunflowerPreview
          ? sunflowerGenerator.createMap(currentSeed)
          : isDaisyPreview
            ? daisyGenerator.createMap(currentSeed)
            : createBouquetGeneratorFromSelection(
                hasSelectedFlowers(currentSelection)
                  ? currentSelection
                  : DEFAULT_BOUQUET_SELECTION,
              ).createMap(currentSeed);

  const threeRenderer = new ThreeBouquetRenderer(initialFlower, 1024, 768);
  if (isTulipPreview) {
    threeRenderer.cameraDistance = 8.4;
    threeRenderer.cameraElevation = 0.52;
    threeRenderer.cameraTargetY = 0.05;
    threeRenderer.updateCamera();
  } else if (
    isLilyPreview ||
    isPoppyPreview ||
    isSunflowerPreview ||
    isDaisyPreview
  ) {
    threeRenderer.cameraDistance = 8.4;
    threeRenderer.cameraElevation = 0.68;
    threeRenderer.cameraTargetY = 0.05;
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
  if (!isSingleFlowerPreview) {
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

    const panel = createBouquetPanel(currentSelection, currentSeed, {
      onChange: (selection) => {
        regenerateBouquet(selection, currentSeed);
      },
      onGenerate: (selection) => {
        regenerateBouquet(selection, currentSeed);
      },
      onNewSeed: (selection) => {
        const nextSeed = createRandomSeed();
        panel.setSeed(nextSeed);
        regenerateBouquet(selection, nextSeed);
      },
    });
    panelElement = panel.element;
    appRoot.appendChild(panel.element);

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
    if (panelElement && event.target instanceof Node && panelElement.contains(event.target)) {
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
