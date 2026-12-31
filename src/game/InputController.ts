import type { GameSettings } from "./settingsStore";
import type { ActiveMatchSlot } from "./weaponsData";

export interface InputCallbacks {
  onJump: () => void;
  onDodge: () => void;
  onReload: () => void;
  onUseMedkit: () => void;
  onSwapSlot: () => void;
  onSelectSlot: (slot: ActiveMatchSlot) => void;
  onWheelSwitch: (dir: 1 | -1) => void;
  onToggleCrouch: () => void;
  onTogglePause: () => void;
  onCursorLockChange: (locked: boolean) => void;
  onScopeChange?: (active: boolean) => void;
  isGameplayActive: () => boolean;
}

export class InputController {
  readonly keys = new Set<string>();
  mouseFiring = false;
  aimingAds = false;
  cursorLocked = false;

  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private lastUnlockedX: number | null = null;
  private lastUnlockedY: number | null = null;

  joyX = 0;
  joyY = 0;
  private mouseAds = false;
  private mobileAds = false;
  private mobileFireLeft = false;
  private mobileFireRight = false;
  mobileSprintLock = false;
  mobileAutoSprint = false;
  private aimTouchId: number | null = null;
  private lastAimTouchX = 0;
  private lastAimTouchY = 0;
  private lastWheelSwitchMs = 0;
  private rotatedLandscape = false;

  private rebinding = false;
  private settings: GameSettings;
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;

  constructor(canvas: HTMLCanvasElement, settings: GameSettings, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.settings = settings;
    this.callbacks = callbacks;

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
  }

  setRotatedLandscape(rotated: boolean): void {
    this.rotatedLandscape = rotated;
  }

  private onWheel = (e: WheelEvent) => {
    if (this.rebinding || !this.callbacks.isGameplayActive()) return;
    if (Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    const now = performance.now();
    if (now - this.lastWheelSwitchMs < 115) return;
    this.lastWheelSwitchMs = now;
    this.callbacks.onWheelSwitch(e.deltaY > 0 ? 1 : -1);
  };

  updateSettings(settings: GameSettings): void {
    this.settings = settings;
  }

  setRebinding(active: boolean): void {
    this.rebinding = active;
    if (active) {
      this.clearAll();
    }
  }

  togglePointerLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    } else if (this.callbacks.isGameplayActive()) {
      try {
        const res = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === "function") {
          res.catch(() => {});
        }
      } catch {
        // Ignore pointer lock restrictions
      }
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  private onPointerLockChange = () => {
    this.cursorLocked = document.pointerLockElement === this.canvas;
    this.lastUnlockedX = null;
    this.lastUnlockedY = null;
    this.callbacks.onCursorLockChange(this.cursorLocked);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.rebinding) return;
    const code = e.code;
    const kb = this.settings.keybinds;

    if (code === kb.pause) {
      e.preventDefault();
      this.callbacks.onTogglePause();
      return;
    }

    if (!this.callbacks.isGameplayActive()) return;

    this.keys.add(code);

    if (code === kb.toggleCursor) {
      e.preventDefault();
      this.togglePointerLock();
    } else if (code === kb.jump && !e.repeat) {
      e.preventDefault();
      this.callbacks.onJump();
    } else if (code === kb.dodge && !e.repeat) {
      e.preventDefault();
      this.callbacks.onDodge();
    } else if (code === kb.crouch && !e.repeat) {
      this.callbacks.onToggleCrouch();
    } else if (code === kb.reload && !e.repeat) {
      this.callbacks.onReload();
    } else if (code === kb.useMedkit && !e.repeat) {
      this.callbacks.onUseMedkit();
    } else if (code === kb.swapWeapon && !e.repeat) {
      this.callbacks.onSwapSlot();
    } else if (code === kb.primarySlot && !e.repeat) {
      this.callbacks.onSelectSlot("primary");
    } else if (code === kb.secondarySlot && !e.repeat) {
      this.callbacks.onSelectSlot("secondary");
    } else if (code === kb.freeHandSlot && !e.repeat) {
      this.callbacks.onSelectSlot("freehand");
    } else if (code === kb.meleeSlot && !e.repeat) {
      this.callbacks.onSelectSlot("melee");
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.callbacks.isGameplayActive()) return;

    if (e.pointerType === "touch") {
      if (this.aimTouchId === e.pointerId) {
        const rawDx = e.clientX - this.lastAimTouchX;
        const rawDy = e.clientY - this.lastAimTouchY;
        this.lastAimTouchX = e.clientX;
        this.lastAimTouchY = e.clientY;
        const dx = this.rotatedLandscape ? rawDy : rawDx;
        const dy = this.rotatedLandscape ? -rawDx : rawDy;
        if (Math.abs(dx) < 180 && Math.abs(dy) < 180) {
          this.lookDeltaX += dx * 1.55;
          this.lookDeltaY += dy * 1.3;
        }
      }
      return;
    }

    if (this.cursorLocked) {
      this.lookDeltaX += e.movementX;
      this.lookDeltaY += e.movementY;
    } else {
      if (this.lastUnlockedX !== null && this.lastUnlockedY !== null) {
        const dx = e.clientX - this.lastUnlockedX;
        const dy = e.clientY - this.lastUnlockedY;
        if (Math.abs(dx) < 160 && Math.abs(dy) < 160) {
          this.lookDeltaX += dx * 0.85;
          this.lookDeltaY += dy * 0.75;
        }
      }
      this.lastUnlockedX = e.clientX;
      this.lastUnlockedY = e.clientY;
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (!this.callbacks.isGameplayActive()) return;

    if (e.pointerType === "touch") {
      if (this.aimTouchId === null) {
        this.aimTouchId = e.pointerId;
        this.lastAimTouchX = e.clientX;
        this.lastAimTouchY = e.clientY;
      }
      return;
    }

    if (e.button === 0) {
      this.mouseFiring = true;
    } else if (e.button === 2) {
      if (this.settings.toggleScope) {
        this.mouseAds = !this.mouseAds;
      } else {
        this.mouseAds = true;
      }
      this.aimingAds = this.mouseAds || this.mobileAds;
      this.callbacks.onScopeChange?.(this.aimingAds);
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
    } else if (e.button === 2 && !this.settings.toggleScope) {
      this.mouseAds = false;
      this.aimingAds = this.mouseAds || this.mobileAds;
      this.callbacks.onScopeChange?.(this.aimingAds);
    }
  };

  getLocalMove(): { forward: number; right: number } {
    const kb = this.settings.keybinds;
    let forward = -this.joyY;
    let right = this.joyX;

    if (this.keys.has(kb.forward) || this.keys.has("ArrowUp")) forward += 1;
    if (this.keys.has(kb.backward) || this.keys.has("ArrowDown")) forward -= 1;
    if (this.keys.has(kb.right) || this.keys.has("ArrowRight")) right += 1;
    if (this.keys.has(kb.left) || this.keys.has("ArrowLeft")) right -= 1;

    const len = Math.hypot(forward, right);
    if (len > 1) {
      forward /= len;
      right /= len;
    }
    return { forward, right };
  }

  isExplicitSprint(): boolean {
    const sKey = this.settings.keybinds.sprint;
    return (
      this.mobileSprintLock ||
      this.keys.has(sKey) ||
      (sKey === "ShiftLeft" && this.keys.has("ShiftRight"))
    );
  }

  isSprinting(): boolean {
    return this.isExplicitSprint() || this.mobileAutoSprint;
  }

  isFiring(): boolean {
    return this.mouseFiring || this.mobileFireLeft || this.mobileFireRight;
  }

  addTouchLookDelta(rawDx: number, rawDy: number): void {
    const dx = this.rotatedLandscape ? rawDy : rawDx;
    const dy = this.rotatedLandscape ? -rawDx : rawDy;
    if (Math.abs(dx) < 180 && Math.abs(dy) < 180) {
      this.lookDeltaX += dx * 1.55;
      this.lookDeltaY += dy * 1.3;
    }
  }

  consumeLookDelta(adsSensMult = 0.62): { dx: number; dy: number } {
    const sens = this.settings.sensitivity * (this.aimingAds ? adsSensMult : 1.0);
    const dx = this.lookDeltaX * sens;
    const dy = this.lookDeltaY * sens;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  exitAds(): void {
    if (!this.mouseAds && !this.mobileAds && !this.aimingAds) return;
    this.mouseAds = false;
    this.mobileAds = false;
    this.aimingAds = false;
    this.callbacks.onScopeChange?.(false);
  }

  setJoystick(nx: number, ny: number): void {
    this.joyX = Math.max(-1, Math.min(1, nx));
    this.joyY = Math.max(-1, Math.min(1, ny));
  }

  setMobileFire(source: "left" | "right", firing: boolean): void {
    if (source === "left") {
      this.mobileFireLeft = firing;
    } else {
      this.mobileFireRight = firing;
    }
  }

  setMobileSprintLock(locked: boolean): void {
    this.mobileSprintLock = locked;
  }

  setMobileAutoSprint(active: boolean): void {
    this.mobileAutoSprint = active;
  }

  setMobileAds(active: boolean): void {
    this.mobileAds = active;
    this.aimingAds = this.mouseAds || this.mobileAds;
  }

  clearAll(): void {
    this.keys.clear();
    this.mouseFiring = false;
    this.mouseAds = false;
    this.mobileAds = false;
    this.aimingAds = false;
    this.mobileFireLeft = false;
    this.mobileFireRight = false;
    this.mobileSprintLock = false;
    this.mobileAutoSprint = false;
    this.joyX = 0;
    this.joyY = 0;
    this.aimTouchId = null;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.lastUnlockedX = null;
    this.lastUnlockedY = null;
  }

  dispose(): void {
    this.exitPointerLock();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
  }
}
