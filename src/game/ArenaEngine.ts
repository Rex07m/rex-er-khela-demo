import * as THREE from "three";
import { ArenaEnvironment } from "./ArenaEnvironment";
import { AudioManager, type MovementGait } from "./AudioManager";
import { CombatPool } from "./CombatPool";
import { EnemyManager, type BossHudState } from "./EnemyManager";
import { HeroController } from "./HeroController";
import { InputController } from "./InputController";
import { LootManager, type LootPickupEvent } from "./LootManager";
import {
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
  type GameSettings,
  type LobbyProfile,
} from "./settingsStore";
import { WEAPON_BY_ID, WEAPONS, type WeaponId, type WeaponSlot } from "./weaponsData";

export type ArenaPhase = "loading" | "lobby" | "playing" | "paused" | "victory" | "gameover";

export interface PickupToast {
  id: number;
  kind: LootPickupEvent["kind"];
  label: string;
}

export interface ArenaHudSnapshot {
  phase: ArenaPhase;
  loadProgress: number;
  loadStatus: string;
  hp: number;
  maxHp: number;
  score: number;
  kills: number;
  matchCash: number;
  lobbyProfile: LobbyProfile;
  settings: GameSettings;
  wave: number;
  waveBanner: string;
  enemiesLeft: number;
  activeWeaponId: WeaponId;
  activeSlot: WeaponSlot;
  primaryWeaponId: WeaponId;
  secondaryWeaponId: WeaponId;
  ammo: number;
  magSize: number;
  reloading: boolean;
  stance: "stand" | "sprint" | "crouch" | "jump";
  adsActive: boolean;
  mobileSprintLocked: boolean;
  isFiring: boolean;
  camYawDeg: number;
  camPitchDeg: number;
  cursorLocked: boolean;
  crosshairSpread: number;
  hitmarkerActive: boolean;
  toasts: PickupToast[];
  boss: BossHudState;
  endlessMode: boolean;
}

const JUMP_VELOCITY = 7.6;
const MOON_GRAVITY = 17.5;

export class ArenaEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly resizeObserver: ResizeObserver;

  private readonly arena: ArenaEnvironment;
  private readonly audio: AudioManager;
  private readonly combatPool: CombatPool;
  private readonly hero: HeroController;
  private readonly enemies: EnemyManager;
  private readonly loot: LootManager;
  private readonly input: InputController;

  private readonly onHudChange: (snapshot: ArenaHudSnapshot) => void;
  private readonly isLowQuality: boolean;

  private settings: GameSettings = loadSettings();
  private profile: LobbyProfile = loadProfile();

  private phase: ArenaPhase = "loading";
  private loadProgress = 0;
  private loadStatus = "Loading REX 3D Character...";

  private hp = 100;
  private readonly maxHp = 100;
  private score = 0;
  private kills = 0;
  private matchCash = 0;
  private wave = 1;
  private waveBanner = "MOON CRATER ARENA";
  private waveDelayTimer = 0;
  private awaitingBossChest = false;
  private endlessMode = false;

  // Player carries ONLY the 1 chosen Primary + 1 chosen Secondary during a match!
  private primaryWeaponId: WeaponId = this.profile.selectedPrimary;
  private secondaryWeaponId: WeaponId = this.profile.selectedSecondary;
  private activeSlot: WeaponSlot = "primary";
  private activeWeaponId: WeaponId = this.profile.selectedPrimary;
  private readonly ammoByWeapon = new Map<WeaponId, number>();

  // PUBG Over-the-Shoulder 3rd-Person Camera + Smooth Inertia & Lunar Jump Physics
  private camYaw = 0;
  private camPitch = 0.14;
  private targetCamYaw = 0;
  private targetCamPitch = 0.14;
  private smoothShoulderY = 1.56;
  private smoothCamDist = 3.75;
  private smoothShoulderRight = 0.62;
  private velX = 0;
  private velZ = 0;
  private smoothYawVelocity = 0;
  private isCrouching = false;
  private isGrounded = true;
  private verticalVel = 0;
  private stance: "stand" | "sprint" | "crouch" | "jump" = "stand";
  private cursorLocked = false;

  private fireCooldown = 0;
  private reloadTimer = 0;
  private lavaTickTimer = 0;
  private cameraShake = 0;
  private recoilSpread = 0;
  private hitmarkerTimer = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private rafId = 0;
  private lastTime = 0;

  private nextToastId = 1;
  private readonly toasts: Array<PickupToast & { expiresAt: number }> = [];

  // Pre-allocated scratch vectors (ZERO per-frame garbage collection!)
  private readonly raycaster = new THREE.Raycaster();
  private readonly centerNdc = new THREE.Vector2(0, 0);
  private readonly muzzleTmp = new THREE.Vector3();
  private readonly aimTargetTmp = new THREE.Vector3();
  private readonly aimDirTmp = new THREE.Vector3();
  private readonly shotDirTmp = new THREE.Vector3();
  private readonly camTargetTmp = new THREE.Vector3();
  private readonly camDesiredTmp = new THREE.Vector3();
  private readonly enemyCenterTmp = new THREE.Vector3();
  private readonly toCenterTmp = new THREE.Vector3();
  private readonly fxPosTmp = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    prefersReducedMotion: boolean,
    onHudChange: (snapshot: ArenaHudSnapshot) => void,
  ) {
    this.container = container;
    this.onHudChange = onHudChange;
    const isMobile = window.matchMedia("(max-width: 820px), (pointer: coarse)").matches;
    this.isLowQuality = isMobile || prefersReducedMotion;

    const w = Math.max(container.clientWidth, 300);
    const h = Math.max(container.clientHeight, 300);

    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.12, this.isLowQuality ? 125 : 180);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isLowQuality,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isLowQuality ? 1.05 : 1.75));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    if (!this.isLowQuality) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const canvas = this.renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.style.touchAction = "none";
    container.replaceChildren(canvas);

    for (const wp of WEAPONS) {
      this.ammoByWeapon.set(wp.id, wp.magSize);
    }

    this.arena = new ArenaEnvironment(this.scene, this.isLowQuality);
    this.audio = new AudioManager(this.settings);
    this.combatPool = new CombatPool(this.scene);
    this.hero = new HeroController(this.scene);
    this.enemies = new EnemyManager(this.scene);
    this.loot = new LootManager(this.scene);
    this.input = new InputController(canvas, this.settings, {
      onJump: () => this.triggerJump(),
      onReload: () => this.startReload(),
      onSwapSlot: () => this.swapPrimarySecondary(),
      onSelectSlot: (slot) => this.equipMatchSlot(slot),
      onToggleCrouch: () => this.toggleCrouch(),
      onTogglePause: () => this.togglePause(),
      onCursorLockChange: (locked) => {
        this.cursorLocked = locked;
        this.emitHud();
      },
      isGameplayActive: () => this.phase === "playing",
    });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.emitHud();
    void this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    try {
      this.loadStatus = "Loading REX 3D Character (47 animations)...";
      this.emitHud();
      await this.hero.load((pct) => {
        if (this.disposed) return;
        this.loadProgress = Math.round(pct * 0.35);
        this.emitHud();
      }, this.isLowQuality, this.primaryWeaponId);

      if (this.disposed) return;
      this.loadProgress = 42;
      this.loadStatus = "Loading Moon Crater Field Map...";
      this.emitHud();
      await this.arena.loadMoonMap();

      if (this.disposed) return;
      this.loadProgress = 68;
      this.loadStatus = "Loading NPCs, Boss, Loot & Audio...";
      this.emitHud();
      await Promise.all([
        this.enemies.loadTemplates(this.isLowQuality),
        this.loot.loadTemplates(),
        this.audio.loadAll(),
      ]);

      if (this.disposed) return;
      this.loadProgress = 100;
      this.enterLobby();

      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    } catch (err) {
      if (this.disposed) return;
      this.loadStatus = err instanceof Error ? `Load failed: ${err.message}` : "Failed to load Moon Arena.";
      this.emitHud();
    }
  }

  /** Separate 3D Character Lobby: REX stands tall & weapon-less in `orc_idle` on the illuminated Lunar Pad! */
  enterLobby(): void {
    this.input.exitPointerLock();
    this.input.clearAll();
    this.audio.updateFootsteps("idle");
    this.combatPool.clearAll();
    this.enemies.clearAll();
    this.loot.clearAll();

    this.isCrouching = false;
    this.isGrounded = true;
    this.verticalVel = 0;
    this.velX = 0;
    this.velZ = 0;
    this.smoothYawVelocity = 0;
    this.smoothShoulderY = 1.56;
    this.stance = "stand";
    this.awaitingBossChest = false;
    this.arena.setLobbySpotlightEnabled(true);

    const padY = this.arena.getLobbyPadTopY();
    this.hero.enterLobbyPose(0, padY, 0, 0.22);
    this.activeSlot = "primary";
    this.activeWeaponId = this.primaryWeaponId;

    // Snap camera immediately for crisp Lobby frame on entry
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0.62, padY + 1.32, 3.45);
    this.camera.lookAt(-0.42, padY + 0.96, 0);

    this.phase = "lobby";
    this.emitHud();
  }

  /** Choose Primary or Secondary in the Lobby before starting! (Keeps REX weapon-less in `orc_idle` in Lobby.) */
  async chooseLobbyWeapon(id: WeaponId): Promise<void> {
    const def = WEAPON_BY_ID[id];
    if (!def) return;
    if (def.slot === "primary") {
      this.primaryWeaponId = id;
      this.profile.selectedPrimary = id;
      this.activeSlot = "primary";
    } else {
      this.secondaryWeaponId = id;
      this.profile.selectedSecondary = id;
      this.activeSlot = "secondary";
    }
    this.activeWeaponId = id;
    saveProfile(this.profile);

    this.audio.unlock();
    this.audio.playWeaponEquip(id);
    // Pre-cache chosen GLB while keeping REX weapon-less in `orc_idle` inside the Lobby!
    await this.hero.equipWeapon(id, false);
    this.emitHud();
  }

  /** Deploy to Moon Crater Arena carrying strictly the 2 chosen Lobby weapons! */
  startMatch(): void {
    this.audio.unlock();
    this.arena.setLobbySpotlightEnabled(false);

    this.hp = this.maxHp;
    this.score = 0;
    this.kills = 0;
    this.matchCash = 0;
    this.wave = 1;
    this.endlessMode = false;
    this.awaitingBossChest = false;
    this.waveDelayTimer = 0;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.lavaTickTimer = 0;
    this.cameraShake = 0;
    this.recoilSpread = 0;
    this.isCrouching = false;
    this.isGrounded = true;
    this.verticalVel = 0;
    this.velX = 0;
    this.velZ = 0;
    this.smoothYawVelocity = 0;
    this.smoothShoulderY = 1.56;
    this.stance = "stand";
    this.toasts.length = 0;

    for (const wp of WEAPONS) {
      this.ammoByWeapon.set(wp.id, wp.magSize);
    }

    this.combatPool.clearAll();
    this.enemies.clearAll();
    this.loot.clearAll();
    this.input.clearAll();

    const sy = this.arena.getGroundHeight(0, 12);
    this.camYaw = 0;
    this.camPitch = 0.14;
    this.targetCamYaw = 0;
    this.targetCamPitch = 0.14;
    this.velX = 0;
    this.velZ = 0;
    this.smoothYawVelocity = 0;
    this.smoothShoulderY = 1.56;
    this.smoothCamDist = 3.75;
    this.smoothShoulderRight = 0.62;
    this.activeSlot = "primary";
    this.activeWeaponId = this.primaryWeaponId;
    this.hero.reset(0, sy, 12, Math.PI);
    void this.hero.equipWeapon(this.activeWeaponId, true);

    const waveInfo = this.enemies.spawnWave(1, this.hero.pos, this.arena);
    this.waveBanner = waveInfo.label;
    this.phase = "playing";
    this.lastTime = performance.now();
    this.emitHud();
  }

  jumpToBossWave(): void {
    this.audio.unlock();
    this.arena.setLobbySpotlightEnabled(false);

    this.hp = this.maxHp;
    this.wave = 3;
    this.endlessMode = false;
    this.awaitingBossChest = false;
    this.waveDelayTimer = 0;
    this.isCrouching = false;
    this.isGrounded = true;
    this.verticalVel = 0;
    this.combatPool.clearAll();
    this.enemies.clearAll();
    this.loot.clearAll();
    this.input.clearAll();

    const sy = this.arena.getGroundHeight(0, 12);
    this.camYaw = 0;
    this.camPitch = 0.12;
    this.targetCamYaw = 0;
    this.targetCamPitch = 0.12;
    this.velX = 0;
    this.velZ = 0;
    this.smoothYawVelocity = 0;
    this.smoothShoulderY = 1.56;
    this.hero.reset(0, sy, 12, Math.PI);
    void this.hero.equipWeapon(this.activeWeaponId, true);

    const waveInfo = this.enemies.spawnWave(3, this.hero.pos, this.arena);
    this.waveBanner = waveInfo.label;
    this.phase = "playing";
    this.lastTime = performance.now();
    this.emitHud();
  }

  continueEndless(): void {
    this.endlessMode = true;
    this.awaitingBossChest = false;
    this.hp = Math.min(this.maxHp, this.hp + 50);
    this.wave += 1;
    this.isGrounded = true;
    this.verticalVel = 0;
    this.hero.reset(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, this.hero.yaw);
    void this.hero.equipWeapon(this.activeWeaponId, true);
    const waveInfo = this.enemies.spawnWave(this.wave, this.hero.pos, this.arena);
    this.waveBanner = waveInfo.label;
    this.phase = "playing";
    this.lastTime = performance.now();
    this.emitHud();
  }

  togglePause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.input.exitPointerLock();
      this.input.clearAll();
      this.audio.updateFootsteps("idle");
      this.emitHud();
    } else if (this.phase === "paused") {
      this.phase = "playing";
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  toggleCursorLock(): void {
    this.input.togglePointerLock();
  }

  triggerJump(): void {
    if (this.phase !== "playing" || !this.isGrounded) return;
    if (this.isCrouching) {
      this.isCrouching = false;
    }
    this.isGrounded = false;
    this.verticalVel = JUMP_VELOCITY;
    this.stance = "jump";
    this.audio.unlock();
    this.audio.updateFootsteps("idle");
    this.audio.playJump();
    this.hero.triggerJump();
    this.emitHud();
  }

  equipMatchSlot(slot: WeaponSlot): void {
    const nextId = slot === "primary" ? this.primaryWeaponId : this.secondaryWeaponId;
    if (this.activeWeaponId === nextId) return;
    this.activeSlot = slot;
    this.activeWeaponId = nextId;
    this.reloadTimer = 0;
    this.fireCooldown = 0.14;
    this.audio.unlock();
    this.audio.playWeaponEquip(nextId);
    void this.hero.equipWeapon(nextId, true);
    this.emitHud();
  }

  swapPrimarySecondary(): void {
    this.equipMatchSlot(this.activeSlot === "primary" ? "secondary" : "primary");
  }

  toggleCrouch(): void {
    if (this.phase !== "playing" || !this.isGrounded) return;
    this.isCrouching = !this.isCrouching;
    if (this.isCrouching) {
      // Crouching immediately overrides active mobile Sprint Lock / Auto-Sprint so crouch-walking works while moving!
      this.input.setMobileSprintLock(false);
      this.input.setMobileAutoSprint(false);
    }
    this.emitHud();
  }

  startReload(): void {
    if (this.phase !== "playing" || this.reloadTimer > 0) return;
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.magSize <= 0) return;
    const cur = this.ammoByWeapon.get(def.id) ?? def.magSize;
    if (cur >= def.magSize) return;
    this.input.setMobileAds(false);
    this.reloadTimer = def.reloadTime;
    this.hero.triggerReload(def.reloadTime);
    this.audio.unlock();
    this.audio.playReload(def.reloadTime, def.id);
    this.emitHud();
  }

  updateSettings(next: GameSettings): void {
    this.settings = {
      ...next,
      keybinds: { ...next.keybinds },
    };
    saveSettings(this.settings);
    this.audio.applySettings(this.settings);
    this.input.updateSettings(this.settings);
    this.emitHud();
  }

  setRebindingKey(active: boolean): void {
    this.input.setRebinding(active);
  }

  setJoystick(nx: number, ny: number): void {
    this.input.setJoystick(nx, ny);
  }

  setMobileFire(source: "left" | "right", firing: boolean): void {
    if (firing) this.audio.unlock();
    this.input.setMobileFire(source, firing);
    this.emitHud();
  }

  addTouchLookDelta(dx: number, dy: number): void {
    this.input.addTouchLookDelta(dx, dy);
  }

  toggleMobileSprintLock(): void {
    if (this.phase !== "playing") return;
    const next = !this.input.mobileSprintLock;
    this.input.setMobileSprintLock(next);
    if (next) {
      this.isCrouching = false;
      this.input.setMobileAds(false);
    }
    this.emitHud();
  }

  setMobileAutoSprint(active: boolean): void {
    this.input.setMobileAutoSprint(active);
  }

  toggleMobileAds(): void {
    if (this.phase !== "playing") return;
    const next = !this.input.aimingAds;
    this.input.setMobileAds(next);
    if (next) {
      this.input.setMobileSprintLock(false);
      this.input.setMobileAutoSprint(false);
    }
    this.emitHud();
  }

  private pushToast(kind: LootPickupEvent["kind"], label: string): void {
    this.toasts.push({
      id: this.nextToastId++,
      kind,
      label,
      expiresAt: this.elapsed + 3.0,
    });
    if (this.toasts.length > 4) {
      this.toasts.shift();
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 240);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.phase !== "paused") {
      this.stepSimulation(dt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private stepSimulation(dt: number): void {
    this.elapsed += dt;
    this.arena.update(this.elapsed);

    for (let i = this.toasts.length - 1; i >= 0; i--) {
      if (this.elapsed >= this.toasts[i].expiresAt) {
        this.toasts.splice(i, 1);
      }
    }

    if (this.hitmarkerTimer > 0) this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    if (this.recoilSpread > 0) this.recoilSpread = Math.max(0, this.recoilSpread - dt * 2.4);

    // 1. SEPARATE 3D LOBBY SHOWCASE (Weapon-less `orc_idle` on the Glowing Lunar Landing Pad!)
    if (this.phase === "lobby") {
      const padY = this.arena.getLobbyPadTopY();
      this.hero.pos.set(0, padY, 0);
      this.hero.yaw = 0.22 + Math.sin(this.elapsed * 0.42) * 0.28;
      this.hero.update({
        dt,
        gait: "idle",
        horizontalSpeed: 0,
        localFwd: 0,
        localRight: 0,
        yawVelocity: 0,
        camPitch: 0,
        isCrouching: false,
        isSprinting: false,
        isAds: false,
        isAirborne: false,
        isDead: false,
        isVictory: false,
        isLobby: true,
      });

      const camSwayX = Math.sin(this.elapsed * 0.35) * 0.25;
      this.camDesiredTmp.set(0.62 + camSwayX, padY + 1.32, 3.45);
      this.camTargetTmp.set(-0.42, padY + 0.96, 0.0);
      if (Math.abs(this.camera.fov - 42) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 42, Math.min(1, dt * 6));
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.lerp(this.camDesiredTmp, Math.min(1, dt * 6));
      this.camera.lookAt(this.camTargetTmp);
      return;
    }

    // 2. PLAYING / VICTORY / GAMEOVER SIMULATION
    const isPlaying = this.phase === "playing";
    let gait: MovementGait = "idle";
    let horizontalSpeed = 0;
    let moveLocalFwd = 0;
    let moveLocalRight = 0;
    let wantsSprint = false;
    const isAdsNow = isPlaying && this.input.aimingAds;

    if (isPlaying) {
      const { dx, dy } = this.input.consumeLookDelta();
      this.targetCamYaw -= dx * 0.0028;
      this.targetCamPitch = Math.max(-0.42, Math.min(0.68, this.targetCamPitch + dy * 0.0024));

      // Silky camera look damping (eliminates raw mouse step stutter while staying razor-responsive!)
      const lookSmooth = 1 - Math.exp(-dt * 30);
      const prevCamYaw = this.camYaw;
      this.camYaw += (this.targetCamYaw - this.camYaw) * lookSmooth;
      this.camPitch += (this.targetCamPitch - this.camPitch) * lookSmooth;

      const localMove = this.input.getLocalMove();
      const inputLen = Math.hypot(localMove.forward, localMove.right);
      const hasMoveInput = inputLen > 0.05;
      // Explicit Sprint (Shift or mobile Run Lock) breaks crouch; joystick auto-sprint only sprints when standing!
      const explicitSprint = this.input.isExplicitSprint() && hasMoveInput && !isAdsNow;
      if (explicitSprint && this.isCrouching) {
        this.isCrouching = false;
      }
      wantsSprint = hasMoveInput && !isAdsNow && !this.isCrouching && this.input.isSprinting();

      // Animation-calibrated world speeds matching EXACT Mixamo stride speeds measured in Blender!
      const activeMode = WEAPON_BY_ID[this.activeWeaponId].handMode;
      const isBow = activeMode === "left_bow";
      const isBladeOrStaff = activeMode === "right_melee" || activeMode === "right_staff";
      const movingBack = localMove.forward < -0.3;
      const movingSide = Math.abs(localMove.right) > Math.abs(localMove.forward) * 1.1;

      let targetSpeed = 0;
      if (hasMoveInput) {
        if (this.isCrouching) {
          // Matches `crouch_walk_*` (1.84 m/s) & `bow_crouch_walk_*` (1.36–1.59 m/s) 1:1!
          targetSpeed = (isBow ? 1.52 : 1.78) * (movingBack ? 0.88 : 1.0);
        } else if (isAdsNow) {
          // Matches precision `walk` / `walk_back` (0.89–1.06 m/s) cleanly!
          targetSpeed = 1.28;
        } else if (wantsSprint) {
          if (isBow) {
            // Exact match to new `bow_Sprint_Forward.fbx` (4.59 m/s)!
            targetSpeed = 4.6 * (movingBack ? 0.84 : 1.0);
          } else if (isBladeOrStaff) {
            // Matches `sword_run.fbx` (3.89 m/s) with athletic sprint tempo!
            targetSpeed = 4.55 * (movingBack ? 0.85 : 1.0);
          } else {
            // Exact 1:1 match to new 8-way `Sprint_*.fbx` pack (6.47 m/s measured in Blender)!
            targetSpeed = movingBack ? 5.55 : movingSide ? 5.95 : 6.45;
          }
        } else {
          // Normal standing walk/jog (`run` = 2.82 m/s, `bow_run` = 3.24 m/s, `walk_back` = 1.06 m/s)!
          if (movingBack && !isBow && !isBladeOrStaff && Math.abs(localMove.forward) >= Math.abs(localMove.right)) {
            targetSpeed = 1.65;
          } else {
            targetSpeed = isBow ? 2.85 : 2.82;
          }
        }
      }

      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);

      const desiredVelX = (fwdX * localMove.forward + rightX * localMove.right) * targetSpeed;
      const desiredVelZ = (fwdZ * localMove.forward + rightZ * localMove.right) * targetSpeed;

      // Smooth exponential acceleration & deceleration inertia (ground vs lunar air control!)
      const accelRate = !this.isGrounded ? 4.8 : hasMoveInput ? 13.5 : 12.0;
      const velAlpha = 1 - Math.exp(-dt * accelRate);
      this.velX += (desiredVelX - this.velX) * velAlpha;
      this.velZ += (desiredVelZ - this.velZ) * velAlpha;

      horizontalSpeed = Math.hypot(this.velX, this.velZ);
      if (horizontalSpeed < 0.03 && !hasMoveInput) {
        this.velX = 0;
        this.velZ = 0;
        horizontalSpeed = 0;
      }

      // Project actual smoothed velocity onto REX's camera-forward/right basis for directional animations!
      if (horizontalSpeed > 0.05) {
        moveLocalFwd = (this.velX * fwdX + this.velZ * fwdZ) / horizontalSpeed;
        moveLocalRight = (this.velX * rightX + this.velZ * rightZ) / horizontalSpeed;
      }

      if (horizontalSpeed > 0.2 && this.isGrounded) {
        gait = this.isCrouching ? "crouch" : wantsSprint && horizontalSpeed > 3.35 ? "run" : "walk";
      } else {
        gait = "idle";
      }
      this.stance = !this.isGrounded ? "jump" : this.isCrouching ? "crouch" : gait === "run" ? "sprint" : "stand";

      this.hero.pos.x += this.velX * dt;
      this.hero.pos.z += this.velZ * dt;
      this.arena.resolveHorizontalMovement(this.hero.pos, 0.56);

      // Real Lunar Jump Physics & Smooth Touchdown (`Gun_Jump_Down.fbx`)!
      const groundY = this.arena.getGroundHeight(this.hero.pos.x, this.hero.pos.z);
      if (!this.isGrounded) {
        this.verticalVel -= MOON_GRAVITY * dt;
        this.hero.pos.y += this.verticalVel * dt;
        if (this.hero.pos.y <= groundY) {
          this.hero.pos.y = groundY;
          this.verticalVel = 0;
          this.isGrounded = true;
          this.audio.playLand();
          this.hero.triggerLand(horizontalSpeed);
        }
      } else {
        this.hero.pos.y = groundY;
      }

      // Align REX smoothly with camera forward + measure smooth yaw velocity for in-place turn clips!
      const aimForwardYaw = Math.atan2(fwdX, fwdZ);
      let diff = aimForwardYaw - this.hero.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const yawTurnStep = diff * (1 - Math.exp(-dt * 14));
      this.hero.yaw += yawTurnStep;

      const instYawRate = (this.camYaw - prevCamYaw) / Math.max(dt, 0.001);
      this.smoothYawVelocity = THREE.MathUtils.lerp(
        this.smoothYawVelocity,
        THREE.MathUtils.clamp(instYawRate, -6, 6),
        1 - Math.exp(-dt * 12),
      );

      this.audio.updateFootsteps(this.isGrounded ? gait : "idle");

      // Volcanic Lava Pool & Lava River Hazard: burns if standing inside (jump with Space to vault cleanly!)
      if (this.arena.isInsideLava(this.hero.pos)) {
        this.lavaTickTimer -= dt;
        if (this.lavaTickTimer <= 0) {
          this.lavaTickTimer = 0.72;
          this.damagePlayer(10);
          this.fxPosTmp.set(this.hero.pos.x, this.hero.pos.y + 0.35, this.hero.pos.z);
          this.combatPool.spawnImpactBurst(this.fxPosTmp, 0xff5a1f, 8);
          this.pushToast("chest", "LAVA HAZARD! JUMP OUT (SPACE)");
        }
      } else {
        this.lavaTickTimer = 0.15;
      }
    } else {
      this.velX = 0;
      this.velZ = 0;
      this.smoothYawVelocity = 0;
      this.audio.updateFootsteps("idle");
    }

    // Update PUBG Over-the-Shoulder Camera FIRST (with smooth crouch height & ADS shoulder damping!)
    if (this.phase === "victory") {
      const orbitAngle = this.hero.yaw + Math.sin(this.elapsed * 0.9) * 0.7;
      this.camDesiredTmp.set(
        this.hero.pos.x + Math.sin(orbitAngle) * 3.8,
        this.hero.pos.y + 2.1,
        this.hero.pos.z + Math.cos(orbitAngle) * 3.8,
      );
      this.camTargetTmp.set(this.hero.pos.x, this.hero.pos.y + 1.15, this.hero.pos.z);
      if (Math.abs(this.camera.fov - 48) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 48, Math.min(1, dt * 6));
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.lerp(this.camDesiredTmp, Math.min(1, dt * 6));
      this.camera.lookAt(this.camTargetTmp);
    } else {
      const targetFov = isAdsNow ? 40 : gait === "run" ? 63 : 54;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-dt * 10));
        this.camera.updateProjectionMatrix();
      }

      const camSmooth = 1 - Math.exp(-dt * 10);
      this.smoothShoulderY = THREE.MathUtils.lerp(
        this.smoothShoulderY,
        this.isCrouching ? 1.1 : 1.56,
        camSmooth,
      );
      this.smoothShoulderRight = THREE.MathUtils.lerp(
        this.smoothShoulderRight,
        isAdsNow ? 0.48 : 0.62,
        camSmooth,
      );
      this.smoothCamDist = THREE.MathUtils.lerp(
        this.smoothCamDist,
        isAdsNow ? 2.25 : 3.75,
        camSmooth,
      );

      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      const cosP = Math.cos(this.camPitch);
      const sinP = Math.sin(this.camPitch);

      const rightX = cosY;
      const rightZ = -sinY;

      const pivotX = this.hero.pos.x + rightX * this.smoothShoulderRight;
      const pivotY = this.hero.pos.y + this.smoothShoulderY;
      const pivotZ = this.hero.pos.z + rightZ * this.smoothShoulderRight;

      const desiredX = pivotX + sinY * cosP * this.smoothCamDist;
      const desiredY = pivotY + sinP * this.smoothCamDist + 0.16;
      const desiredZ = pivotZ + cosY * cosP * this.smoothCamDist;

      const minCamY = this.arena.getGroundHeight(desiredX, desiredZ) + 0.55;
      this.camDesiredTmp.set(desiredX, Math.max(minCamY, desiredY), desiredZ);

      if (this.cameraShake > 0) {
        this.cameraShake = Math.max(0, this.cameraShake - dt * 2.2);
        this.camDesiredTmp.x += (Math.random() - 0.5) * this.cameraShake;
        this.camDesiredTmp.y += (Math.random() - 0.5) * this.cameraShake * 0.7;
      }

      this.camera.position.lerp(this.camDesiredTmp, 1 - Math.exp(-dt * 20));
      this.camTargetTmp.set(
        pivotX - sinY * cosP * 28,
        pivotY - sinP * 28,
        pivotZ - cosY * cosP * 28,
      );
      this.camera.lookAt(this.camTargetTmp);
      this.camera.updateMatrixWorld(true);
    }

    const crosshairPoint = this.computeCrosshairTarget(this.aimTargetTmp);
    this.hero.getMuzzleWorldPos(this.muzzleTmp, this.isCrouching);
    this.aimDirTmp.subVectors(crosshairPoint, this.muzzleTmp).normalize();

    if (isPlaying) {
      if (this.reloadTimer > 0) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          const def = WEAPON_BY_ID[this.activeWeaponId];
          this.ammoByWeapon.set(def.id, def.magSize);
          this.emitHud();
        }
      }

      if (this.fireCooldown > 0) {
        this.fireCooldown -= dt;
      }

      if (this.input.isFiring() && this.fireCooldown <= 0 && this.reloadTimer <= 0) {
        this.fireActiveWeapon(crosshairPoint);
      }
    }

    this.hero.update({
      dt,
      gait,
      horizontalSpeed,
      localFwd: moveLocalFwd,
      localRight: moveLocalRight,
      yawVelocity: this.smoothYawVelocity,
      camPitch: this.camPitch,
      isCrouching: this.isCrouching,
      isSprinting: wantsSprint,
      isAds: isAdsNow,
      isAirborne: !this.isGrounded,
      isDead: this.phase === "gameover",
      isVictory: this.phase === "victory",
      isLobby: false,
      aimDirWorld: isPlaying ? this.aimDirTmp : undefined,
    });

    if (isPlaying) {
      this.enemies.update(
        dt,
        this.elapsed,
        this.hero.pos,
        this.camera.position,
        this.arena,
        this.combatPool,
        (dmg, _hitPos, isBoss) => {
          this.audio.playEnemyMelee(isBoss);
          this.damagePlayer(dmg);
        },
        (isBoss) => this.audio.playEnemyShot(isBoss),
      );

      this.loot.update(dt, this.hero.pos, (evt, worldPos) => {
        this.audio.playPickup(evt.kind);
        this.pushToast(evt.kind, evt.label);
        this.fxPosTmp.set(worldPos.x, worldPos.y + 0.6, worldPos.z);
        this.combatPool.spawnImpactBurst(
          this.fxPosTmp,
          evt.kind === "medkit" ? 0x35ff8d : evt.kind === "cash" ? 0x2ce6ff : 0xffd24d,
          evt.kind === "chest" ? 20 : 8,
        );

        if (evt.kind === "medkit") {
          this.hp = Math.min(this.maxHp, this.hp + evt.amount);
        } else {
          this.matchCash += evt.amount;
          this.profile.cash += evt.amount;
          saveProfile(this.profile);
        }

        if (evt.kind === "chest" && this.awaitingBossChest) {
          this.awaitingBossChest = false;
          this.phase = "victory";
          this.input.exitPointerLock();
          this.input.clearAll();
          this.audio.updateFootsteps("idle");
          this.hero.triggerVictoryDance();
        }
        this.emitHud();
      });
    }

    this.combatPool.update(
      dt,
      this.arena,
      this.enemies.enemies,
      this.hero.pos,
      (enemyId, damage, hitPos, splashRadius) => {
        this.hitmarkerTimer = 0.14;
        this.audio.playHitConfirm(false);
        this.enemies.applyDamage(enemyId, damage, hitPos, splashRadius, (killed) => {
          this.handleEnemyKilled(killed);
        });
      },
      (dmg) => this.damagePlayer(dmg),
    );

    if (isPlaying && this.enemies.getLivingCount() === 0 && !this.awaitingBossChest) {
      this.waveDelayTimer += dt;
      if (this.waveDelayTimer >= 1.5) {
        this.waveDelayTimer = 0;
        this.wave += 1;
        if (this.wave > this.profile.bestWave) {
          this.profile.bestWave = this.wave;
          saveProfile(this.profile);
        }
        const waveInfo = this.enemies.spawnWave(this.wave, this.hero.pos, this.arena);
        this.waveBanner = waveInfo.label;
        this.emitHud();
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= (this.isLowQuality ? 0.12 : 0.085)) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private handleEnemyKilled(killed: EnemyManager["enemies"][number]): void {
    this.kills += 1;
    this.score += killed.scoreValue;
    this.profile.totalKills += 1;

    this.fxPosTmp.set(killed.pos.x, killed.pos.y + 1.2, killed.pos.z);
    this.combatPool.spawnImpactBurst(
      this.fxPosTmp,
      killed.isBoss ? 0xffc845 : 0x2ce6ff,
      killed.isBoss ? 22 : 10,
    );

    if (killed.isBoss) {
      this.profile.bossesDefeated += 1;
      this.cameraShake = Math.max(this.cameraShake, 0.38);
      this.audio.playHitConfirm(true);
      this.loot.spawnBossTreasureChest(killed.pos, this.arena);
      if (!this.endlessMode) {
        this.awaitingBossChest = true;
        this.waveBanner = "BOSS DEFEATED! LOOT THE TREASURE CHEST!";
      } else {
        this.pushToast("chest", "BOSS CHEST DROPPED!");
      }
    } else {
      this.loot.spawnNpcDrops(killed.pos, this.arena, this.hp / this.maxHp);
    }

    saveProfile(this.profile);
    this.emitHud();
  }

  /** Zero-GC center-screen crosshair aim raycast */
  private computeCrosshairTarget(out: THREE.Vector3): THREE.Vector3 {
    this.raycaster.setFromCamera(this.centerNdc, this.camera);
    const ray = this.raycaster.ray;
    let bestDist = 65;

    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      this.enemyCenterTmp.set(e.pos.x, e.pos.y + e.height * 0.56, e.pos.z);
      this.toCenterTmp.subVectors(this.enemyCenterTmp, ray.origin);
      const proj = this.toCenterTmp.dot(ray.direction);
      if (proj < 1.5 || proj > bestDist) continue;
      const perpSq = this.toCenterTmp.lengthSq() - proj * proj;
      const hitR = e.radius * 1.15;
      if (perpSq <= hitR * hitR) {
        bestDist = proj;
      }
    }

    const envHits = this.raycaster.intersectObjects(this.arena.raycastMeshes, false);
    if (envHits.length > 0 && envHits[0].distance > 2.2 && envHits[0].distance < bestDist) {
      bestDist = envHits[0].distance;
    }

    return out.copy(ray.origin).addScaledVector(ray.direction, bestDist);
  }

  private fireActiveWeapon(crosshairPoint: THREE.Vector3): void {
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.magSize > 0) {
      const cur = this.ammoByWeapon.get(def.id) ?? 0;
      if (cur <= 0) {
        this.startReload();
        return;
      }
      this.ammoByWeapon.set(def.id, cur - 1);
      if (cur - 1 <= 0) {
        this.reloadTimer = def.reloadTime;
      }
    }

    this.fireCooldown = 1 / def.fireRate;
    this.recoilSpread = Math.min(1, this.recoilSpread + (def.fireStyle === "shotgun" ? 0.55 : 0.22));
    this.hero.triggerShoot(def, this.isCrouching);
    this.audio.unlock();
    this.audio.playWeaponFire(def.id);
    this.cameraShake = Math.max(
      this.cameraShake,
      def.fireStyle === "sniper" || def.fireStyle === "shotgun" ? 0.16 : 0.055,
    );

    const muzzle = this.hero.getMuzzleWorldPos(this.muzzleTmp, this.isCrouching);

    if (def.fireStyle === "melee") {
      this.combatPool.spawnSlashWave(this.hero.pos, this.hero.yaw, def.colorHex, 1.35);
      const fwdX = Math.sin(this.hero.yaw);
      const fwdZ = Math.cos(this.hero.yaw);
      for (const e of this.enemies.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - this.hero.pos.x;
        const dz = e.pos.z - this.hero.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= def.range + e.radius) {
          const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
          if (dot > 0.1 || dist < 2.0) {
            this.hitmarkerTimer = 0.14;
            this.enemies.applyDamage(e.id, def.damage, e.pos, 0, (killed) => this.handleEnemyKilled(killed));
            this.fxPosTmp.set(e.pos.x, e.pos.y + 1.15, e.pos.z);
            this.combatPool.spawnImpactBurst(this.fxPosTmp, def.colorHex, 8);
          }
        }
      }
      this.emitHud();
      return;
    }

    this.combatPool.triggerMuzzleFlash(muzzle, def.colorHex);

    this.aimDirTmp.subVectors(crosshairPoint, muzzle).normalize();
    const stanceSpreadMult = (this.isCrouching ? 0.65 : 1.0) * (this.input.aimingAds ? 0.55 : 1.0);

    for (let i = 0; i < def.pellets; i++) {
      const spread = def.spreadRad * stanceSpreadMult;
      this.shotDirTmp.copy(this.aimDirTmp);
      if (spread > 0) {
        this.shotDirTmp.x += (Math.random() - 0.5) * spread * 2;
        this.shotDirTmp.y += (Math.random() - 0.5) * spread * 1.4;
        this.shotDirTmp.z += (Math.random() - 0.5) * spread * 2;
        this.shotDirTmp.normalize();
      }
      this.combatPool.spawnProjectile({
        fromPlayer: true,
        style: def.fireStyle,
        origin: muzzle,
        direction: this.shotDirTmp,
        speed: def.projectileSpeed,
        damage: def.damage,
        range: def.range,
        splashRadius: def.splashRadius,
        colorHex: def.colorHex,
      });
    }

    if (this.reloadTimer > 0) {
      this.hero.triggerReload(this.reloadTimer);
      this.audio.playReload(this.reloadTimer, def.id);
    }
    this.emitHud();
  }

  private damagePlayer(amount: number): void {
    if (this.phase !== "playing") return;
    this.hp = Math.max(0, this.hp - amount);
    this.cameraShake = Math.max(this.cameraShake, 0.24);
    this.hero.triggerHit();
    this.audio.playPlayerHurt();
    if (this.hp <= 0) {
      this.phase = "gameover";
      this.input.exitPointerLock();
      this.input.clearAll();
      this.audio.updateFootsteps("idle");
      this.hero.triggerDeath();
    }
    this.emitHud();
  }

  private emitHud(): void {
    const def = WEAPON_BY_ID[this.activeWeaponId];
    const baseSpread = !this.isGrounded ? 22 : this.stance === "sprint" ? 18 : this.stance === "crouch" ? 6 : 11;
    const adsReduce = this.input.aimingAds ? 0.5 : 1;
    const crosshairSpread = Math.round((baseSpread + this.recoilSpread * 16) * adsReduce);

    this.onHudChange({
      phase: this.phase,
      loadProgress: this.loadProgress,
      loadStatus: this.loadStatus,
      hp: this.hp,
      maxHp: this.maxHp,
      score: this.score,
      kills: this.kills,
      matchCash: this.matchCash,
      lobbyProfile: { ...this.profile },
      settings: {
        ...this.settings,
        keybinds: { ...this.settings.keybinds },
      },
      wave: this.wave,
      waveBanner: this.waveBanner,
      enemiesLeft: this.enemies.getLivingCount(),
      activeWeaponId: this.activeWeaponId,
      activeSlot: this.activeSlot,
      primaryWeaponId: this.primaryWeaponId,
      secondaryWeaponId: this.secondaryWeaponId,
      ammo: this.ammoByWeapon.get(def.id) ?? def.magSize,
      magSize: def.magSize,
      reloading: this.reloadTimer > 0,
      stance: this.stance,
      adsActive: this.input.aimingAds,
      mobileSprintLocked: this.input.mobileSprintLock,
      isFiring: this.input.isFiring(),
      camYawDeg: Math.round((this.camYaw * 180) / Math.PI),
      camPitchDeg: Math.round((this.camPitch * 180) / Math.PI),
      cursorLocked: this.cursorLocked,
      crosshairSpread,
      hitmarkerActive: this.hitmarkerTimer > 0,
      toasts: this.toasts.map(({ id, kind, label }) => ({ id, kind, label })),
      boss: this.enemies.getBossHudState(),
      endlessMode: this.endlessMode,
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.input.dispose();
    this.audio.dispose();
    this.loot.dispose();
    this.combatPool.dispose();
    this.enemies.dispose();
    this.hero.dispose();
    this.arena.dispose();
    this.renderer.dispose();
    this.container.replaceChildren();
  }
}
