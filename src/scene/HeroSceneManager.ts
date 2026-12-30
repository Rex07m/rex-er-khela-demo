import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { DeviceCapabilities } from "../lib/deviceCaps";
import { createGlossyShapes, disposeGlossyShapes, type ShapeSpec } from "./GlossyShapes";
import { RapierPlayground } from "./RapierPlayground";
import { applyCameraRig, attachScrollCamera, type CameraRigState } from "./ScrollCamera";

export class HeroSceneManager {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envTex: THREE.RenderTarget;
  private shapes: ShapeSpec[];
  private playground: RapierPlayground;
  private stopScrollCamera: () => void;

  private pointerOffset = new THREE.Vector2(0, 0);
  private cameraRig: CameraRigState = { x: 0.25, y: 0.15, z: 7.9, lookX: 0, lookY: 0 };
  private rafId = 0;
  private paused = false;
  private disposed = false;
  private startTime = performance.now();
  private lastRenderTime = 0;
  private tiltListening = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly caps: DeviceCapabilities,
    onGrabChange?: (grabbing: boolean) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !caps.isCoarsePointer,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(caps.maxPixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();

    // Fast procedural studio reflections so glossy shapes gleam without heavy external HDR files
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTex.texture;

    this.camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.1,
      40,
    );
    this.camera.position.set(this.cameraRig.x, this.cameraRig.y, this.cameraRig.z);

    // Neon crimson & cyan accent lights
    const keyLight = new THREE.DirectionalLight(0xff3856, 2.6);
    keyLight.position.set(4.5, 5.5, 5.0);
    const rimLight = new THREE.DirectionalLight(0x2ce6ff, 2.1);
    rimLight.position.set(-5.0, 2.0, 3.0);
    const warmBounce = new THREE.PointLight(0xfaf2e1, 1.4, 18);
    warmBounce.position.set(0.5, -3.5, 3.5);
    this.scene.add(keyLight, rimLight, warmBounce);

    this.shapes = createGlossyShapes(this.scene, caps.isCoarsePointer);
    this.playground = new RapierPlayground(canvas, this.camera, this.shapes, onGrabChange);
    this.stopScrollCamera = attachScrollCamera(this.cameraRig, caps.prefersReducedMotion);

    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pointermove", this.handlePointerParallax, { passive: true });
    document.addEventListener("visibilitychange", this.handleVisibility);

    this.paused = caps.prefersReducedMotion;
    void this.playground.init().then(() => {
      if (!this.disposed) {
        this.renderOnce();
        if (!this.paused) {
          this.loop();
        }
      }
    });
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    } else if (!this.disposed && !this.rafId) {
      this.loop();
    }
  }

  bounceShapes(): void {
    this.playground.nudgeAll();
    if (this.paused) {
      this.playground.step((performance.now() - this.startTime) / 1000);
      this.renderOnce();
    }
  }

  async enablePhoneTilt(): Promise<"granted" | "denied" | "unsupported"> {
    if (!this.caps.supportsDeviceOrientation) return "unsupported";
    const devEvent = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };
    if (typeof devEvent?.requestPermission === "function") {
      try {
        const res = await devEvent.requestPermission();
        if (res !== "granted") return "denied";
      } catch {
        return "denied";
      }
    }
    if (!this.tiltListening) {
      window.addEventListener("deviceorientation", this.handleOrientation, { passive: true });
      this.tiltListening = true;
    }
    return "granted";
  }

  private handleOrientation = (e: DeviceOrientationEvent): void => {
    const gamma = (e.gamma ?? 0) / 35;
    const beta = ((e.beta ?? 45) - 45) / 35;
    this.playground.setTiltForce(gamma, -beta);
  };

  private handlePointerParallax = (e: PointerEvent): void => {
    if (this.caps.prefersReducedMotion) return;
    const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    this.pointerOffset.set(nx, ny);
  };

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderOnce();
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    } else if (!this.paused && !this.disposed && !this.rafId) {
      this.loop();
    }
  };

  private renderOnce(): void {
    applyCameraRig(this.camera, this.cameraRig, this.pointerOffset);
    this.renderer.render(this.scene, this.camera);
  }

  private loop = (): void => {
    if (this.disposed || this.paused) return;
    this.rafId = requestAnimationFrame(this.loop);
    const now = performance.now();
    // Cap ambient background 3D backdrop to 30fps on mobile phones to keep scrolling silky smooth!
    if (this.caps.isCoarsePointer && now - this.lastRenderTime < 32) return;
    this.lastRenderTime = now;
    const elapsed = (now - this.startTime) / 1000;
    this.playground.step(elapsed);
    this.renderOnce();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pointermove", this.handlePointerParallax);
    document.removeEventListener("visibilitychange", this.handleVisibility);
    if (this.tiltListening) {
      window.removeEventListener("deviceorientation", this.handleOrientation);
    }
    this.stopScrollCamera();
    this.playground.dispose();
    disposeGlossyShapes(this.shapes);
    this.envTex.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
