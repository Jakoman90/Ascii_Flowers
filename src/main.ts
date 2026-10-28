import { renderAscii } from "./asciiRenderer.ts";
import { getFlowerGenerator } from "./flowers/registry.ts";
import { ThreeBouquetRenderer } from "./threeBouquetRenderer.ts";
import "./style.css";

const root = document.querySelector<HTMLDivElement>("#app");

if (!root) {
  throw new Error("Application root was not found.");
}
const appRoot = root;

async function main(): Promise<void> {
  const requestedType =
    new URLSearchParams(window.location.search).get("flower") ?? "poppy";
  const requestedSeed = Number.parseInt(
    new URLSearchParams(window.location.search).get("seed") ?? "",
    10,
  );
  const seed = Number.isFinite(requestedSeed)
    ? requestedSeed
    : Math.floor(Math.random() * 0xffffffff);
  const generator = getFlowerGenerator(requestedType);
  const flower = generator.createMap(seed);
  const threeRenderer = new ThreeBouquetRenderer(flower);
  const displayCanvas = document.createElement("canvas");
  const displayContext = displayCanvas.getContext("2d");
  if (!displayContext) {
    throw new Error("Unable to create the ASCII display canvas.");
  }
  appRoot.appendChild(displayCanvas);

  let zoom = 1;
  const layout = (): void => {
    const fitScale = Math.min(
      (window.innerWidth * 0.92) / displayCanvas.width,
      (window.innerHeight * 0.92) / displayCanvas.height,
    );
    const scale = Math.min(2, fitScale * zoom);
    displayCanvas.style.width = `${displayCanvas.width * scale}px`;
    displayCanvas.style.height = `${displayCanvas.height * scale}px`;
  };

  window.addEventListener("resize", layout);
  displayCanvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      zoom = Math.max(0.4, Math.min(2, zoom * (event.deltaY < 0 ? 1.1 : 0.9)));
      layout();
    },
    { passive: false },
  );
  displayCanvas.addEventListener("dblclick", () => {
    zoom = 1;
    layout();
  });

  let elapsed = 0;
  let previousTime = performance.now();
  const animate = (time: number): void => {
    elapsed += (time - previousTime) / 1000;
    previousTime = time;
    const renderBuffer = threeRenderer.render(elapsed * 0.18);
    const asciiCanvas = renderAscii(renderBuffer);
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

void main();
