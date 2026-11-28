import { getFlowerGenerator } from "./flowers/registry.ts";
import { SeededRandom } from "./flowers/random.ts";
import { AsciiRenderer } from "./rendering/asciiRenderer.ts";
import { ThreeBouquetRenderer } from "./rendering/threeBouquetRenderer.ts";
import "./styles/style.css";

const root = document.querySelector<HTMLDivElement>("#app");

if (!root) {
  throw new Error("Application root was not found.");
}
const appRoot = root;

function main(): void {
  const requestedType =
    new URLSearchParams(window.location.search).get("flower") ?? "poppy";
  const requestedSeed = Number.parseInt(
    new URLSearchParams(window.location.search).get("seed") ?? "",
    10,
  );
  const seed = Number.isFinite(requestedSeed)
    ? requestedSeed
    : new SeededRandom(Date.now()).integer(0, 0xffffffff);
  const generator = getFlowerGenerator(requestedType);
  const flower = generator.createMap(seed);
  const threeRenderer = new ThreeBouquetRenderer(flower, 1024, 768);
  const displayCanvas = document.createElement("canvas");
  const displayContext = displayCanvas.getContext("2d");
  if (!displayContext) {
    throw new Error("Unable to create the ASCII display canvas.");
  }
  const asciiRenderer = new AsciiRenderer();
  appRoot.appendChild(displayCanvas);

  // Enable interactive mouse/touch orbit & pan controls across the whole window
  threeRenderer.initControls(appRoot);

  const layout = (): void => {
    const fitScale = Math.min(
      (window.innerWidth * 0.98) / displayCanvas.width,
      (window.innerHeight * 0.96) / displayCanvas.height,
    );
    displayCanvas.style.width = `${displayCanvas.width * fitScale}px`;
    displayCanvas.style.height = `${displayCanvas.height * fitScale}px`;
  };

  window.addEventListener("resize", layout);
  window.addEventListener("dblclick", () => {
    threeRenderer.resetView();
  });

  let previousTime = performance.now();
  const animate = (time: number): void => {
    const delta = Math.min(0.1, (time - previousTime) / 1000);
    previousTime = time;
    const renderBuffer = threeRenderer.render(delta * 0.24);
    const asciiCanvas = asciiRenderer.render(renderBuffer);
    if (displayCanvas.width !== asciiCanvas.width || displayCanvas.height !== asciiCanvas.height) {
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
