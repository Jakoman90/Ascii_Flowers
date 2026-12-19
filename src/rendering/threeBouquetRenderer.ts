import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Object3D,
  PerspectiveCamera,
  Scene,
  Texture,
  WebGLRenderer,
} from "three";
import type { FlowerMap } from "../flowers/core/types.ts";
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
  private readonly ambientLight: AmbientLight;
  private readonly keyLight: DirectionalLight;
  private currentBouquetGroup: Group | null = null;

  cameraDistance = 17.5;
  cameraElevation = 0.40;
  cameraTargetY = 0.7;
  defaultCameraDistance = 17.5;
  defaultCameraElevation = 0.40;
  defaultCameraTargetY = 0.7;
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
    this.ambientLight = new AmbientLight(0xffffff, 0.45);
    this.scene.add(this.ambientLight);
    this.keyLight = new DirectionalLight(0xffffff, 2.4);
    this.keyLight.position.set(-4, 12, 14);
    this.scene.add(this.keyLight);
    const fillLight = new DirectionalLight(0xffeedd, 1.0);
    fillLight.position.set(8, 8, -10);
    this.scene.add(fillLight);
    const lowerFill = new DirectionalLight(0xffe8d6, 0.45);
    lowerFill.position.set(2, -6, 10);
    this.scene.add(lowerFill);
    this.camera = new PerspectiveCamera(38, width / height, 0.1, 100);
    this.updateCamera();

    this.scene.add(this.bouquet);
    this.setFlowerMap(map);
  }

  setFlowerMap(map: FlowerMap): void {
    if (this.currentBouquetGroup) {
      this.bouquet.remove(this.currentBouquetGroup);
      this.disposeObject3D(this.currentBouquetGroup);
      this.currentBouquetGroup = null;
    }

    const sceneBuild = buildBouquetScene(map);
    this.currentBouquetGroup = sceneBuild.group;
    this.bouquet.add(sceneBuild.group);
  }

  private disposeMaterial(material: Material): void {
    const record = material as unknown as Record<string, unknown>;
    for (const value of Object.values(record)) {
      if (value instanceof Texture) {
        value.dispose();
      }
    }
    material.dispose();
  }

  private disposeObject3D(root: Object3D): void {
    root.traverse((object) => {
      const disposable = object as Object3D & {
        geometry?: { dispose: () => void };
        material?: Material | Material[];
      };
      if (disposable.geometry) {
        disposable.geometry.dispose();
      }
      if (Array.isArray(disposable.material)) {
        for (const material of disposable.material) {
          this.disposeMaterial(material);
        }
      } else if (disposable.material) {
        this.disposeMaterial(disposable.material);
      }
    });
  }

  setMobileLighting(isMobile: boolean): void {
    // Deeper directional contrast on mobile keeps white petal creases distinct
    this.ambientLight.intensity = isMobile ? 0.28 : 0.45;
    this.keyLight.intensity = isMobile ? 2.75 : 2.4;
  }

  resize(width: number, height: number): void {
    if (this.canvas.width === width && this.canvas.height === height) {
      return;
    }
    this.canvas.width = width;
    this.canvas.height = height;
    this.captureCanvas.width = width;
    this.captureCanvas.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  updateCamera(): void {
    const y = this.cameraDistance * Math.sin(this.cameraElevation);
    const z = this.cameraDistance * Math.cos(this.cameraElevation);
    this.camera.position.set(0, y, z);
    this.camera.lookAt(0, this.cameraTargetY, 0);
  }

  resetView(): void {
    this.cameraDistance = this.defaultCameraDistance;
    this.cameraElevation = this.defaultCameraElevation;
    this.cameraTargetY = this.defaultCameraTargetY;
    this.updateCamera();
  }

  initControls(domElement: HTMLElement): void {
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDistance: number | null = null;

    const getPinchDistance = (): number | null => {
      if (activePointers.size < 2) return null;
      const [first, second] = Array.from(activePointers.values());
      return Math.hypot(second.x - first.x, second.y - first.y);
    };

    domElement.addEventListener("pointerdown", (event) => {
      activePointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
      if (activePointers.size >= 2) {
        lastPinchDistance = getPinchDistance();
      } else {
        lastPinchDistance = null;
      }
      try {
        domElement.setPointerCapture(event.pointerId);
      } catch {}
    });

    domElement.addEventListener("pointermove", (event) => {
      const prev = activePointers.get(event.pointerId);
      if (!prev) return;

      const dx = event.clientX - prev.x;
      const dy = event.clientY - prev.y;
      prev.x = event.clientX;
      prev.y = event.clientY;

      if (activePointers.size >= 2) {
        const currentPinch = getPinchDistance();
        if (
          currentPinch !== null &&
          lastPinchDistance !== null &&
          currentPinch > 4
        ) {
          const ratio = lastPinchDistance / currentPinch;
          this.cameraDistance = Math.max(
            10,
            Math.min(36, this.cameraDistance * ratio),
          );
          this.updateCamera();
        }
        lastPinchDistance = currentPinch;
        return;
      }

      this.bouquetRotation += dx * 0.008;
      this.cameraElevation = Math.max(
        0.12,
        Math.min(1.15, this.cameraElevation + dy * 0.005),
      );
      this.updateCamera();
    });

    const stopPointer = (event: PointerEvent) => {
      activePointers.delete(event.pointerId);
      if (activePointers.size < 2) {
        lastPinchDistance = null;
      }
      try {
        domElement.releasePointerCapture(event.pointerId);
      } catch {}
    };

    domElement.addEventListener("pointerup", stopPointer);
    domElement.addEventListener("pointercancel", stopPointer);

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

  /**
   * Captures a high-resolution snapshot at the requested dimensions without
   * advancing rotation or leaving the live renderer resized.
   */
  captureSnapshot(
    width: number,
    height: number,
    rotationOverride?: number,
    distanceOverride?: number,
  ): ImageData {
    const prevWidth = this.canvas.width;
    const prevHeight = this.canvas.height;
    const prevDistance = this.cameraDistance;
    const needsResize = prevWidth !== width || prevHeight !== height;
    const needsDistance =
      distanceOverride !== undefined && distanceOverride !== prevDistance;

    if (needsResize) {
      this.resize(width, height);
    }
    if (needsDistance && distanceOverride !== undefined) {
      this.cameraDistance = distanceOverride;
      this.updateCamera();
    }

    const targetRotation = rotationOverride ?? this.bouquetRotation;
    this.bouquet.rotation.y = targetRotation;
    this.renderer.render(this.scene, this.camera);
    this.captureContext.drawImage(this.canvas, 0, 0);
    const snapshot = this.captureContext.getImageData(0, 0, width, height);

    this.bouquet.rotation.y = this.bouquetRotation;
    if (needsDistance) {
      this.cameraDistance = prevDistance;
      this.updateCamera();
    }
    if (needsResize) {
      this.resize(prevWidth, prevHeight);
    }
    return snapshot;
  }

  dispose(): void {
    if (this.currentBouquetGroup) {
      this.bouquet.remove(this.currentBouquetGroup);
      this.disposeObject3D(this.currentBouquetGroup);
      this.currentBouquetGroup = null;
    }
    this.renderer.dispose();
  }
}
