import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { FlowerMap } from "../flowers/types.ts";
import { buildBouquetScene } from "./threeBouquetScene.ts";

export {
  buildBouquetScene,
  computePetalVertices,
  computePetalVerticesForProfile,
  createFlower,
} from "./threeBouquetScene.ts";
export type {
  BouquetScene,
  FlowerSceneRecord,
  PetalGeometryProfile,
} from "./threeBouquetScene.ts";

export class ThreeBouquetRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly camera: PerspectiveCamera;
  private readonly renderer: WebGLRenderer;
  private readonly captureCanvas = document.createElement("canvas");
  private readonly captureContext: CanvasRenderingContext2D;
  private readonly scene = new Scene();
  private readonly bouquet = new Group();

  cameraDistance = 17.5;
  cameraElevation = 0.40;
  cameraTargetY = 0.7;
  bouquetRotation = 0;

  constructor(map: FlowerMap, width = 1024, height = 768) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.captureCanvas.width = width;
    this.captureCanvas.height = height;
    const captureContext = this.captureCanvas.getContext("2d", {
      willReadFrequently: true,
    });
    if (!captureContext) {
      throw new Error("Unable to create the Three.js capture canvas.");
    }
    this.captureContext = captureContext;
    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);

    this.scene.background = new Color("#000000");
    this.scene.add(new HemisphereLight(0xfff5ea, 0x2a1828, 0.9));
    this.scene.add(new AmbientLight(0xffffff, 0.45));
    const keyLight = new DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(-4, 12, 14);
    this.scene.add(keyLight);
    const fillLight = new DirectionalLight(0xffeedd, 1.0);
    fillLight.position.set(8, 8, -10);
    this.scene.add(fillLight);
    const lowerFill = new DirectionalLight(0xffe8d6, 0.45);
    lowerFill.position.set(2, -6, 10);
    this.scene.add(lowerFill);
    this.camera = new PerspectiveCamera(38, width / height, 0.1, 100);
    this.updateCamera();

    const sceneBuild = buildBouquetScene(map);
    this.bouquet.add(sceneBuild.group);
    this.scene.add(this.bouquet);
  }

  updateCamera(): void {
    const y = this.cameraDistance * Math.sin(this.cameraElevation);
    const z = this.cameraDistance * Math.cos(this.cameraElevation);
    this.camera.position.set(0, y, z);
    this.camera.lookAt(0, this.cameraTargetY, 0);
  }

  resetView(): void {
    this.cameraDistance = 17.5;
    this.cameraElevation = 0.40;
    this.cameraTargetY = 0.7;
    this.updateCamera();
  }

  initControls(domElement: HTMLElement): void {
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;

    domElement.addEventListener("pointerdown", (event) => {
      isDragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      try {
        domElement.setPointerCapture(event.pointerId);
      } catch {}
    });

    domElement.addEventListener("pointermove", (event) => {
      if (!isDragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;

      this.bouquetRotation += dx * 0.008;
      this.cameraElevation = Math.max(
        0.12,
        Math.min(1.15, this.cameraElevation + dy * 0.005),
      );
      this.updateCamera();
    });

    const stopDrag = (event: PointerEvent) => {
      if (isDragging) {
        isDragging = false;
        try {
          domElement.releasePointerCapture(event.pointerId);
        } catch {}
      }
    };

    domElement.addEventListener("pointerup", stopDrag);
    domElement.addEventListener("pointercancel", stopDrag);

    domElement.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        this.cameraDistance = Math.max(
          10,
          Math.min(36, this.cameraDistance * (event.deltaY > 0 ? 1.06 : 0.94)),
        );
        this.updateCamera();
      },
      { passive: false },
    );
  }

  render(spinDelta = 0.005): ImageData {
    this.bouquetRotation += spinDelta;
    this.bouquet.rotation.y = this.bouquetRotation;
    this.renderer.render(this.scene, this.camera);
    this.captureContext.drawImage(this.canvas, 0, 0);
    return this.captureContext.getImageData(
      0,
      0,
      this.canvas.width,
      this.canvas.height,
    );
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
