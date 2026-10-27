import { Application, Container, Graphics, Sprite, Texture } from "pixi.js";
import { renderAscii } from "./asciiRenderer.ts";
import { getFlowerGenerator } from "./flowers/registry.ts";
import "./style.css";

const app = new Application();
const root = document.querySelector<HTMLDivElement>("#app");

if (!root) {
  throw new Error("Application root was not found.");
}
const appRoot = root;

async function main(): Promise<void> {
  await app.init({
    background: "#050505",
    resizeTo: window,
    antialias: false,
  });
  appRoot.appendChild(app.canvas);

  const requestedType = new URLSearchParams(window.location.search).get("flower") ?? "poppy";
  const generator = getFlowerGenerator(requestedType);
  const flower = generator.createMap(48291);
  const asciiCanvas = renderAscii(generator.render(flower));
  const texture = Texture.from(asciiCanvas);
  texture.source.scaleMode = "nearest";
  const flowerContainer = new Container();
  const revealMask = new Graphics();
  const sprite = new Sprite(texture);
  sprite.anchor.set(0.5);
  sprite.mask = revealMask;
  flowerContainer.addChild(sprite);
  flowerContainer.addChild(revealMask);
  app.stage.addChild(flowerContainer);
  let zoom = 1;
  let elapsed = 0;
  const layout = (): void => {
    const fitScale = Math.min(
      (window.innerWidth * 0.92) / asciiCanvas.width,
      (window.innerHeight * 0.92) / asciiCanvas.height,
    );
    const scale = Math.min(2, fitScale * zoom);
    flowerContainer.scale.set(scale);
    flowerContainer.position.set(window.innerWidth / 2, window.innerHeight / 2);
  };

  window.addEventListener("resize", layout);
  app.canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      zoom = Math.max(0.4, Math.min(2, zoom * (event.deltaY < 0 ? 1.1 : 0.9)));
      layout();
    },
    { passive: false },
  );
  app.canvas.addEventListener("dblclick", () => {
    zoom = 1;
    layout();
  });
  layout();
  app.ticker.add((ticker) => {
    elapsed += ticker.deltaMS / 1000;
    const progress = Math.max(0, Math.min(1, elapsed / 2.7));
    const eased = 1 - (1 - progress) ** 3;
    const bottom = asciiCanvas.height / 2;
    const top = bottom - asciiCanvas.height * eased;
    revealMask.clear();
    revealMask
      .rect(
        -asciiCanvas.width / 2,
        top,
        asciiCanvas.width,
        bottom - top,
      )
      .fill(0xffffff);
  });
}

void main();
