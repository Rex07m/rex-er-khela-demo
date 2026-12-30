import type { WeaponId } from "./weaponsData";
import { WEAPONS } from "./weaponsData";

export interface InputCallbacks {
  onReload: () => void;
  onSwapSlot: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

export class InputController {
  readonly keys = new Set<string>();
  pointerNdcX = 0;
  pointerNdcY = 0;
  hasMouseAim = false;
  mouseFiring = false;

  // Mobile dual-stick state
  joyX = 0;
  joyY = 0;
  mobileFiring = false;
  mobileAimDeltaX = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;
  private aimTouchId: number | null = null;
  private lastAimTouchX = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);

    if (code === "KeyR") {
      this.callbacks.onReload();
    } else if (code === "KeyQ") {
      this.callbacks.onSwapSlot();
    } else if (code === "KeyP") {
      this.callbacks.onTogglePause();
    } else if (code === "KeyM") {
      this.callbacks.onToggleMute();
    } else if (code.startsWith("Digit")) {
      const idx = Number(code.slice(5)) - 1;
      const weapon = WEAPONS[idx];
      if (weapon) {
        this.callbacks.onSelectWeapon(weapon.id);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      if (this.aimTouchId === e.pointerId) {
        const dx = e.clientX - this.lastAimTouchX;
        this.lastAimTouchX = e.clientX;
        this.mobileAimDeltaX += dx;
      }
      return;
    }

    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    this.hasMouseAim = true;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      if (this.aimTouchId === null) {
        this.aimTouchId = e.pointerId;
        this.lastAimTouchX = e.clientX;
      }
      return;
    }
    if (e.button === 0) {
      this.onPointerMove(e);
      this.mouseFiring = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      if (this.aimTouchId === e.pointerId) {
        this.aimTouchId = null;
      }
      return;
    }
    if (e.button === 0) {
      this.mouseFiring = false;
    }
  };

  getMoveVector(): { x: number; z: number } {
    let x = this.joyX;
    let z = this.joyY;

    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) z -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) z += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;

    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  isFiring(): boolean {
    return this.mouseFiring || this.mobileFiring || this.keys.has("Space");
  }

  consumeMobileAimDeltaX(): number {
    const d = this.mobileAimDeltaX;
    this.mobileAimDeltaX = 0;
    return d;
  }

  setJoystick(nx: number, ny: number): void {
    this.joyX = Math.max(-1, Math.min(1, nx));
    this.joyY = Math.max(-1, Math.min(1, ny));
  }

  setMobileFiring(firing: boolean): void {
    this.mobileFiring = firing;
  }

  clearAll(): void {
    this.keys.clear();
    this.mouseFiring = false;
    this.mobileFiring = false;
    this.joyX = 0;
    this.joyY = 0;
    this.aimTouchId = null;
    this.mobileAimDeltaX = 0;
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
  }
}
