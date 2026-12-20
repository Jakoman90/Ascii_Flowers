import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  NearestFilter,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { FlowerMap } from "../flowers/core/types.ts";
import type { AsciiRenderOptions } from "./asciiRenderer.ts";
import { batchStaticBouquetGroup } from "./bouquetBatcher.ts";
import { GpuAsciiPass } from "./gpuAsciiPass.ts";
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

const SNAPSHOT_BLIT_VERTEX = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Flips Y during GPU blit so readRenderTargetPixels returns top-down ImageData directly
const SNAPSHOT_BLIT_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uSize;

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = clamp(c, 0.0, 1.0);
  vec3 lo = clamped * 12.92;
  vec3 hi = pow(clamped, vec3(1.0 / 2.4)) * 1.055 - vec3(0.055);
  return mix(hi, lo, vec3(lessThanEqual(clamped, vec3(0.0031308))));
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x / uSize.x, 1.0 - gl_FragCoord.y / uSize.y);
  vec4 texel = texture2D(uTex, uv);
  gl_FragColor = vec4(linearToSrgb(texel.rgb), texel.a);
}
`;

const DRAG_HOLD_STOP_MS = 65;
const MAX_INERTIA_RAD_PER_SEC = 12;

export class ThreeBouquetRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly camera: PerspectiveCamera;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly bouquet = new Group();
  private readonly ambientLight: AmbientLight;
  private readonly keyLight: DirectionalLight;
  private readonly gpuAsciiPass: GpuAsciiPass;
  private sceneTarget: WebGLRenderTarget;
  private sceneWidth: number;
  private sceneHeight: number;
  private currentBouquetGroup: Group | null = null;

  // Lazy resources for one-shot postcard snapshots
  private blitScene: Scene | null = null;
  private blitCamera: OrthographicCamera | null = null;
  private blitGeometry: BufferGeometry | null = null;
  private blitMaterial: ShaderMaterial | null = null;

  cameraDistance = 17.5;
  cameraElevation = 0.4;
  cameraTargetY = 0.7;
  defaultCameraDistance = 17.5;
  defaultCameraElevation = 0.4;
  defaultCameraTargetY = 0.7;
  bouquetRotation = 0;

  // Smoothed camera & rotational momentum state
  private targetDistance = 17.5;
  private targetElevation = 0.4;
  private targetTargetY = 0.7;
  private pendingRotationDelta = 0;
  private inertiaVelocity = 0;
  private activePointerCount = 0;

  constructor(map: FlowerMap, width = 1024, height = 768) {
    this.sceneWidth = width;
    this.sceneHeight = height;
    this.canvas = document.createElement("canvas");

    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(1);

    this.sceneTarget = this.createSceneRenderTarget(width, height);
    this.gpuAsciiPass = new GpuAsciiPass();
    this.setOutputSize(
      this.gpuAsciiPass.logicalWidth,
      this.gpuAsciiPass.logicalHeight,
    );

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

  private getMsaaSamples(): number {
    if (!this.renderer.capabilities.isWebGL2) return 0;
    return Math.min(4, this.renderer.capabilities.maxSamples || 0);
  }

  private createSceneRenderTarget(
    width: number,
    height: number,
  ): WebGLRenderTarget {
    const target = new WebGLRenderTarget(width, height, {
      samples: this.getMsaaSamples(),
      depthBuffer: true,
      stencilBuffer: false,
    });
    target.texture.colorSpace = SRGBColorSpace;
    target.texture.minFilter = NearestFilter;
    target.texture.magFilter = NearestFilter;
    target.texture.generateMipmaps = false;
    return target;
  }

  setFlowerMap(map: FlowerMap): void {
    if (this.currentBouquetGroup) {
      this.bouquet.remove(this.currentBouquetGroup);
      this.disposeObject3D(this.currentBouquetGroup);
      this.currentBouquetGroup = null;
    }

    const sceneBuild = buildBouquetScene(map);
    const batchedGroup = batchStaticBouquetGroup(
      sceneBuild.group,
      this.renderer.capabilities.maxTextureSize || 4096,
    );
    this.currentBouquetGroup = batchedGroup;
    this.bouquet.add(batchedGroup);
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

  /** Resizes the offscreen 3D bouquet render target (e.g. 1024x768 desktop, 768x960 mobile). */
  resize(width: number, height: number): void {
    if (this.sceneWidth === width && this.sceneHeight === height) {
      return;
    }
    this.sceneWidth = width;
    this.sceneHeight = height;
    this.sceneTarget.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Resizes the physical WebGL output canvas drawing buffer for the GPU ASCII shader pass. */
  setOutputSize(physicalWidth: number, physicalHeight: number): void {
    const w = Math.max(1, Math.round(physicalWidth));
    const h = Math.max(1, Math.round(physicalHeight));
    if (this.canvas.width === w && this.canvas.height === h) {
      return;
    }
    this.renderer.setSize(w, h, false);
  }

  reconfigureAscii(options: AsciiRenderOptions): void {
    this.gpuAsciiPass.reconfigure(options);
  }

  getAsciiLogicalSize(): { width: number; height: number } {
    return {
      width: this.gpuAsciiPass.logicalWidth,
      height: this.gpuAsciiPass.logicalHeight,
    };
  }

  private applyCameraTransform(): void {
    const y = this.cameraDistance * Math.sin(this.cameraElevation);
    const z = this.cameraDistance * Math.cos(this.cameraElevation);
    this.camera.position.set(0, y, z);
    this.camera.lookAt(0, this.cameraTargetY, 0);
  }

  updateCamera(): void {
    this.targetDistance = this.cameraDistance;
    this.targetElevation = this.cameraElevation;
    this.targetTargetY = this.cameraTargetY;
    this.applyCameraTransform();
  }

  resetView(immediate = true): void {
    this.targetDistance = this.defaultCameraDistance;
    this.targetElevation = this.defaultCameraElevation;
    this.targetTargetY = this.defaultCameraTargetY;
    this.pendingRotationDelta = 0;
    this.inertiaVelocity = 0;
    if (immediate) {
      this.cameraDistance = this.defaultCameraDistance;
      this.cameraElevation = this.defaultCameraElevation;
      this.cameraTargetY = this.defaultCameraTargetY;
      this.applyCameraTransform();
    }
  }

  initControls(domElement: HTMLElement): void {
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDistance: number | null = null;
    let lastDragTimestamp = 0;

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
      this.activePointerCount = activePointers.size;
      this.inertiaVelocity = 0;
      lastDragTimestamp = performance.now();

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

      const now = performance.now();
      const dt = Math.max(0.004, Math.min(0.1, (now - lastDragTimestamp) / 1000));
      lastDragTimestamp = now;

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
          this.targetDistance = Math.max(
            10,
            Math.min(36, this.targetDistance * ratio),
          );
        }
        lastPinchDistance = currentPinch;
        this.inertiaVelocity = 0;
        return;
      }

      const rotDelta = dx * 0.008;
      this.pendingRotationDelta += rotDelta;
      this.targetElevation = Math.max(
        0.12,
        Math.min(1.15, this.targetElevation + dy * 0.005),
      );

      const instVelocity = Math.max(
        -MAX_INERTIA_RAD_PER_SEC,
        Math.min(MAX_INERTIA_RAD_PER_SEC, rotDelta / dt),
      );
      this.inertiaVelocity = this.inertiaVelocity * 0.4 + instVelocity * 0.6;
    });

    const stopPointer = (event: PointerEvent) => {
      activePointers.delete(event.pointerId);
      this.activePointerCount = activePointers.size;
      if (activePointers.size < 2) {
        lastPinchDistance = null;
      }
      if (
        activePointers.size === 0 &&
        performance.now() - lastDragTimestamp > DRAG_HOLD_STOP_MS
      ) {
        this.inertiaVelocity = 0;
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
        const zoomStep = Math.exp(
          Math.max(-0.22, Math.min(0.22, event.deltaY * 0.0009)),
        );
        this.targetDistance = Math.max(
          10,
          Math.min(36, this.targetDistance * zoomStep),
        );
      },
      { passive: false },
    );
  }

  private stepMotion(deltaSeconds: number, idleSpinSpeed: number): void {
    const smoothAlpha = 1 - Math.exp(-22 * deltaSeconds);

    if (Math.abs(this.pendingRotationDelta) > 1e-6) {
      const applied = this.pendingRotationDelta * smoothAlpha;
      this.bouquetRotation += applied;
      this.pendingRotationDelta -= applied;
    } else {
      this.pendingRotationDelta = 0;
    }

    if (this.activePointerCount === 0) {
      this.bouquetRotation += (idleSpinSpeed + this.inertiaVelocity) * deltaSeconds;
      if (Math.abs(this.inertiaVelocity) > 0.001) {
        this.inertiaVelocity *= Math.exp(-4.5 * deltaSeconds);
      } else {
        this.inertiaVelocity = 0;
      }
    }

    let cameraChanged = false;
    if (Math.abs(this.targetDistance - this.cameraDistance) > 1e-4) {
      this.cameraDistance +=
        (this.targetDistance - this.cameraDistance) * smoothAlpha;
      cameraChanged = true;
    } else if (this.cameraDistance !== this.targetDistance) {
      this.cameraDistance = this.targetDistance;
      cameraChanged = true;
    }

    if (Math.abs(this.targetElevation - this.cameraElevation) > 1e-4) {
      this.cameraElevation +=
        (this.targetElevation - this.cameraElevation) * smoothAlpha;
      cameraChanged = true;
    } else if (this.cameraElevation !== this.targetElevation) {
      this.cameraElevation = this.targetElevation;
      cameraChanged = true;
    }

    if (Math.abs(this.targetTargetY - this.cameraTargetY) > 1e-4) {
      this.cameraTargetY +=
        (this.targetTargetY - this.cameraTargetY) * smoothAlpha;
      cameraChanged = true;
    } else if (this.cameraTargetY !== this.targetTargetY) {
      this.cameraTargetY = this.targetTargetY;
      cameraChanged = true;
    }

    if (cameraChanged) {
      this.applyCameraTransform();
    }
  }

  /**
   * Zero-readback GPU live frame: renders the batched 3D bouquet into the MSAA
   * render target and converts it directly to colored ASCII glyphs on screen via GLSL.
   */
  renderLiveAscii(
    deltaSeconds: number,
    revealProgress = 1,
    idleSpinSpeed = 0.24,
  ): void {
    this.stepMotion(deltaSeconds, idleSpinSpeed);
    this.bouquet.rotation.y = this.bouquetRotation;

    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.render(this.scene, this.camera);

    this.gpuAsciiPass.render(
      this.renderer,
      this.sceneTarget.texture,
      this.canvas.width,
      this.canvas.height,
      revealProgress,
    );
  }

  private ensureSnapshotBlitResources(): void {
    if (this.blitScene) return;
    this.blitScene = new Scene();
    this.blitCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.blitMaterial = new ShaderMaterial({
      vertexShader: SNAPSHOT_BLIT_VERTEX,
      fragmentShader: SNAPSHOT_BLIT_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTex: { value: null },
        uSize: { value: new Vector2(1, 1) },
      },
    });
    this.blitGeometry = new BufferGeometry();
    this.blitGeometry.setAttribute(
      "position",
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    const mesh = new Mesh(this.blitGeometry, this.blitMaterial);
    mesh.frustumCulled = false;
    this.blitScene.add(mesh);
  }

  /**
   * Captures a high-resolution MSAA snapshot entirely offscreen without resizing
   * or flickering the live ASCII display canvas.
   */
  captureSnapshot(
    width: number,
    height: number,
    rotationOverride?: number,
    distanceOverride?: number,
  ): ImageData {
    this.ensureSnapshotBlitResources();

    const prevAspect = this.camera.aspect;
    const prevDistance = this.cameraDistance;
    const targetAspect = width / height;
    const needsAspect = Math.abs(prevAspect - targetAspect) > 1e-6;
    const needsDistance =
      distanceOverride !== undefined && distanceOverride !== prevDistance;

    if (needsAspect) {
      this.camera.aspect = targetAspect;
      this.camera.updateProjectionMatrix();
    }
    if (needsDistance && distanceOverride !== undefined) {
      this.cameraDistance = distanceOverride;
      this.applyCameraTransform();
    }

    const msaaTarget = this.createSceneRenderTarget(width, height);
    const readTarget = new WebGLRenderTarget(width, height, {
      samples: 0,
      depthBuffer: false,
      stencilBuffer: false,
    });

    try {
      const targetRotation = rotationOverride ?? this.bouquetRotation;
      this.bouquet.rotation.y = targetRotation;

      this.renderer.setRenderTarget(msaaTarget);
      this.renderer.render(this.scene, this.camera);

      this.blitMaterial!.uniforms.uTex.value = msaaTarget.texture;
      (this.blitMaterial!.uniforms.uSize.value as Vector2).set(width, height);
      this.renderer.setRenderTarget(readTarget);
      this.renderer.render(this.blitScene!, this.blitCamera!);

      const rawPixels = new Uint8Array(width * height * 4);
      this.renderer.readRenderTargetPixels(
        readTarget,
        0,
        0,
        width,
        height,
        rawPixels,
      );

      return new ImageData(
        new Uint8ClampedArray(rawPixels.buffer),
        width,
        height,
      );
    } finally {
      this.renderer.setRenderTarget(null);
      msaaTarget.dispose();
      readTarget.dispose();

      this.bouquet.rotation.y = this.bouquetRotation;
      if (needsDistance) {
        this.cameraDistance = prevDistance;
        this.applyCameraTransform();
      }
      if (needsAspect) {
        this.camera.aspect = prevAspect;
        this.camera.updateProjectionMatrix();
      }
    }
  }

  dispose(): void {
    if (this.currentBouquetGroup) {
      this.bouquet.remove(this.currentBouquetGroup);
      this.disposeObject3D(this.currentBouquetGroup);
      this.currentBouquetGroup = null;
    }
    this.sceneTarget.dispose();
    this.gpuAsciiPass.dispose();
    this.blitGeometry?.dispose();
    this.blitMaterial?.dispose();
    this.renderer.dispose();
  }
}
