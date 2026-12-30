import type RAPIER_NS from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { ShapeSpec } from "./GlossyShapes";

type RapierModule = typeof RAPIER_NS;

interface BodyLink {
  spec: ShapeSpec;
  body: RAPIER_NS.RigidBody;
}

export class RapierPlayground {
  private rapier: RapierModule | null = null;
  private world: RAPIER_NS.World | null = null;
  private links: BodyLink[] = [];
  private raycaster = new THREE.Raycaster();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.6);
  private dragTarget = new THREE.Vector3();
  private prevDragPos = new THREE.Vector3();
  private throwVelocity = new THREE.Vector3();
  private draggedLink: BodyLink | null = null;
  private activePointerId: number | null = null;
  private tiltForce = new THREE.Vector2(0, 0);
  private disposed = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly shapes: ShapeSpec[];
  private readonly onGrabStateChange?: (grabbing: boolean) => void;

  constructor(
    canvas: HTMLCanvasElement,
    camera: THREE.PerspectiveCamera,
    shapes: ShapeSpec[],
    onGrabStateChange?: (grabbing: boolean) => void,
  ) {
    this.canvas = canvas;
    this.camera = camera;
    this.shapes = shapes;
    this.onGrabStateChange = onGrabStateChange;
  }

  async init(): Promise<void> {
    const mod = await import("@dimforge/rapier3d-compat");
    const RAPIER = mod.default ?? mod;
    await RAPIER.init();
    if (this.disposed) return;

    this.rapier = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.createBoundingWalls();

    for (const spec of this.shapes) {
      const desc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spec.home.x, spec.home.y, spec.home.z)
        .setLinearDamping(1.15)
        .setAngularDamping(0.95);
      const body = this.world.createRigidBody(desc);
      const collider = RAPIER.ColliderDesc.ball(spec.radius * 0.92)
        .setRestitution(0.86)
        .setFriction(0.18)
        .setDensity(1.0);
      this.world.createCollider(collider, body);
      this.links.push({ spec, body });
    }

    window.addEventListener("pointerdown", this.handlePointerDown, { passive: true });
    window.addEventListener("pointerup", this.handlePointerUp, { passive: true });
    window.addEventListener("pointercancel", this.handlePointerUp, { passive: true });
  }

  private createBoundingWalls(): void {
    const RAPIER = this.rapier;
    if (!this.world || !RAPIER) return;
    const walls: Array<{ pos: [number, number, number]; half: [number, number, number] }> = [
      { pos: [0, 4.1, -0.8], half: [8.5, 0.2, 4.5] },
      { pos: [0, -4.1, -0.8], half: [8.5, 0.2, 4.5] },
      { pos: [-6.4, 0, -0.8], half: [0.2, 5.0, 4.5] },
      { pos: [6.4, 0, -0.8], half: [0.2, 5.0, 4.5] },
      { pos: [0, 0, 1.35], half: [8.5, 5.0, 0.2] },
      { pos: [0, 0, -3.4], half: [8.5, 5.0, 0.2] },
    ];
    for (const w of walls) {
      const rb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(...w.pos),
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(...w.half).setRestitution(0.82),
        rb,
      );
    }
  }

  setTiltForce(gx: number, gy: number): void {
    this.tiltForce.set(
      THREE.MathUtils.clamp(gx, -1, 1),
      THREE.MathUtils.clamp(gy, -1, 1),
    );
  }

  nudgeAll(): void {
    for (const link of this.links) {
      link.body.applyImpulse(
        {
          x: (Math.random() - 0.5) * 4.5,
          y: (Math.random() - 0.3) * 4.5,
          z: (Math.random() - 0.5) * 2.2,
        },
        true,
      );
    }
  }

  private getNdc(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private handlePointerDown = (event: PointerEvent): void => {
    // On touch devices, never hijack background pointer drags so scrolling stays 100% fluid!
    if (event.pointerType === "touch") return;
    if (!this.world || this.draggedLink) return;
    // Never hijack clicks/touches on UI panels, navbar, forms, buttons, links, or dialogs
    const target = event.target as HTMLElement | null;
    if (
      target &&
      target.closest(
        "button, a, input, select, textarea, label, form, dialog, .glass-panel, .navbar, .mobile-nav-panel, .play-banner",
      )
    ) {
      return;
    }

    const ndc = this.getNdc(event.clientX, event.clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.links.map((l) => l.spec.mesh),
      false,
    );

    if (hits.length === 0) {
      // Touching empty canvas space NEVER blocks mobile scrolling!
      return;
    }

    const hitMesh = hits[0].object;
    const found = this.links.find((l) => l.spec.mesh === hitMesh);
    if (!found) return;

    this.draggedLink = found;
    this.activePointerId = event.pointerId;
    window.addEventListener("pointermove", this.handlePointerMove, { passive: false });
    document.body.style.touchAction = "none";
    document.body.style.cursor = "grabbing";
    this.onGrabStateChange?.(true);

    const pos = found.body.translation();
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    this.dragPlane.setFromNormalAndCoplanarPoint(
      camDir.negate(),
      new THREE.Vector3(pos.x, pos.y, pos.z),
    );
    this.dragTarget.set(pos.x, pos.y, pos.z);
    this.prevDragPos.copy(this.dragTarget);
    this.throwVelocity.set(0, 0, 0);
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (!this.draggedLink || event.pointerId !== this.activePointerId) return;
    event.preventDefault();
    const ndc = this.getNdc(event.clientX, event.clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const nextPoint = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.dragPlane, nextPoint)) {
      nextPoint.x = THREE.MathUtils.clamp(nextPoint.x, -5.6, 5.6);
      nextPoint.y = THREE.MathUtils.clamp(nextPoint.y, -3.5, 3.5);
      nextPoint.z = THREE.MathUtils.clamp(nextPoint.z, -2.6, 0.9);
      this.throwVelocity.subVectors(nextPoint, this.prevDragPos).multiplyScalar(28);
      this.throwVelocity.clampLength(0, 22);
      this.prevDragPos.copy(nextPoint);
      this.dragTarget.copy(nextPoint);
    }
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (!this.draggedLink || event.pointerId !== this.activePointerId) return;
    const body = this.draggedLink.body;
    body.setLinvel(
      {
        x: this.throwVelocity.x,
        y: this.throwVelocity.y,
        z: this.throwVelocity.z * 0.4,
      },
      true,
    );
    body.setAngvel(
      {
        x: -this.throwVelocity.y * 0.35,
        y: this.throwVelocity.x * 0.35,
        z: (Math.random() - 0.5) * 3.0,
      },
      true,
    );

    this.draggedLink = null;
    this.activePointerId = null;
    window.removeEventListener("pointermove", this.handlePointerMove);
    document.body.style.touchAction = "";
    document.body.style.cursor = "";
    this.onGrabStateChange?.(false);
  };

  step(elapsedSec: number): void {
    if (!this.world) return;

    for (let i = 0; i < this.links.length; i++) {
      const link = this.links[i];
      const t = link.body.translation();

      if (link === this.draggedLink) {
        // Elastic cursor tether while grabbing
        const vx = (this.dragTarget.x - t.x) * 18;
        const vy = (this.dragTarget.y - t.y) * 18;
        const vz = (this.dragTarget.z - t.z) * 18;
        link.body.setLinvel({ x: vx, y: vy, z: vz }, true);
      } else {
        // Gentle zero-G harmonic float tether back toward home + optional phone tilt drift
        const bobY = Math.sin(elapsedSec * 0.9 + i * 1.3) * 0.28;
        const bobX = Math.cos(elapsedSec * 0.65 + i * 0.9) * 0.18;
        const homeX = link.spec.home.x + bobX + this.tiltForce.x * 2.1;
        const homeY = link.spec.home.y + bobY + this.tiltForce.y * 1.5;
        const homeZ = link.spec.home.z;

        const fx = (homeX - t.x) * 0.95;
        const fy = (homeY - t.y) * 0.95;
        const fz = (homeZ - t.z) * 1.15;
        link.body.applyImpulse({ x: fx * 0.016, y: fy * 0.016, z: fz * 0.016 }, true);

        const av = link.body.angvel();
        if (Math.abs(av.x) + Math.abs(av.y) + Math.abs(av.z) < 0.35) {
          link.body.applyTorqueImpulse(
            {
              x: link.spec.spinSpeed.x * 0.004,
              y: link.spec.spinSpeed.y * 0.004,
              z: link.spec.spinSpeed.z * 0.004,
            },
            true,
          );
        }
      }
    }

    this.world.step();

    for (const link of this.links) {
      const p = link.body.translation();
      const q = link.body.rotation();
      link.spec.mesh.position.set(p.x, p.y, p.z);
      link.spec.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener("pointerdown", this.handlePointerDown);
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    window.removeEventListener("pointercancel", this.handlePointerUp);
    document.body.style.touchAction = "";
    document.body.style.cursor = "";
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.links = [];
  }
}
