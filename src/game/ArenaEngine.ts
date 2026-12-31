import * as THREE from "three";
import { ArenaEnvironment } from "./ArenaEnvironment";
import { AudioManager, type MovementGait } from "./AudioManager";
import { CombatPool } from "./CombatPool";
import { EnemyManager, type BossHudState } from "./EnemyManager";
import { HeroController, type HeroAnimState } from "./HeroController";
import { InputController } from "./InputController";
import { LootManager, type LootPickupEvent } from "./LootManager";
import {
  STARTING_AMMO_POOL,
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
  type GameSettings,
  type LobbyProfile,
} from "./settingsStore";
import {
  SHOP_SUPPLIES,
  WEAPON_BY_ID,
  WEAPONS,
  type ActiveMatchSlot,
  type ScopeType,
  type WeaponId,
} from "./weaponsData";

export type ArenaPhase = "loading" | "lobby" | "prep" | "playing" | "paused" | "victory" | "gameover";

export interface PickupToast {
  id: number;
  kind: LootPickupEvent["kind"];
  label: string;
}

export interface ArenaHudSnapshot {
  phase: ArenaPhase;
  prepTimer: number;
  prepShopOpen: boolean;
  isInvincible: boolean;
  loadProgress: number;
  loadStatus: string;
  hp: number;
  maxHp: number;
  score: number;
  kills: number;
  matchCoins: number;
  comboCount: number;
  comboTimer: number;
  lobbyProfile: LobbyProfile;
  settings: GameSettings;
  wave: number;
  totalWaves: number;
  waveBanner: string;
  enemiesLeft: number;
  waveRespawnsLeft: number;
  respawningTimer: number;
  hasCaptainTarget: boolean;
  activeWeaponId: WeaponId;
  activeSlot: ActiveMatchSlot;
  primaryWeaponId: WeaponId;
  secondaryWeaponId: WeaponId;
  meleeWeaponId: WeaponId;
  isFreeHand: boolean;
  heroAnimState: HeroAnimState;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  medkitsLeft: number;
  reloading: boolean;
  dodgeCooldown: number;
  isDodging: boolean;
  stance: "stand" | "sprint" | "crouch" | "jump" | "dodge";
  adsActive: boolean;
  activeScopeType: ScopeType;
  scopeOpticalActive: boolean;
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

const JUMP_VELOCITY = 7.9;
const GRAVITY = 18.2;
const DODGE_DURATION = 0.54;
const DODGE_IFRAMES = 0.48;
const DODGE_COOLDOWN = 1.15;
const DODGE_SPEED = 9.4;
const COMBO_WINDOW = 5.2;
const CAMPAIGN_WAVES = 5; // 4 tactical waves + Final Wave 5 Boss!
const PREP_COUNTDOWN_SEC = 30.0; // 30s Battle Royale invincible warmup + Buy Shop!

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
  private phaseBeforePause: "prep" | "playing" = "playing";
  private prepTimer = 0;
  private prepShopOpen = false;
  private loadProgress = 0;
  private loadStatus = "Loading REX 3D Character...";

  private hp = 100;
  private readonly maxHp = 100;
  private score = 0;
  private kills = 0;
  private matchCoins = 0;
  private comboCount = 0;
  private comboTimer = 0;

  private wave = 1;
  private waveBanner = "WAVE 1 / 5 · DUST2 RECON SQUAD";
  private waveDelayTimer = 0;
  private waveTotalEnemies = 4;
  private waveKills = 0;
  private waveHasCaptain = true;
  private waveRespawnsLeft = 1;
  private respawningTimer = 0;
  private spawnShieldTimer = 0;
  private awaitingBossChest = false;
  private endlessMode = false;

  // 4-Slot Loadout: Slot 1 Primary | Slot 2 Sidearm | Slot 3 Free Hand Fast Run | Slot 4 Melee
  private primaryWeaponId: WeaponId = this.profile.selectedPrimary;
  private secondaryWeaponId: WeaponId = this.profile.selectedSecondary;
  private meleeWeaponId: WeaponId = this.profile.selectedMelee;
  private activeSlot: ActiveMatchSlot = "primary";
  private lastCombatSlot: "primary" | "secondary" | "melee" = "primary";
  private activeWeaponId: WeaponId = this.profile.selectedPrimary;
  private readonly ammoByWeapon = new Map<WeaponId, number>();
  private reserveAmmo = STARTING_AMMO_POOL;
  private medkitsLeft = 1;

  // Slightly bigger Hero (~2.05m) over-the-shoulder camera, inertia, stairs slope & Dodge Roll state
  private camYaw = 0;
  private camPitch = 0.14;
  private targetCamYaw = 0;
  private targetCamPitch = 0.14;
  private smoothShoulderY = 1.78;
  private smoothCamDist = 3.95;
  private smoothShoulderRight = 0.66;
  private velX = 0;
  private velZ = 0;
  private smoothYawVelocity = 0;
  private prevGroundY = 0;
  private smoothSlopeRate = 0;
  private isCrouching = false;
  private isGrounded = true;
  private verticalVel = 0;
  private airTime = 0;
  private idleTime = 0;
  private dodgeTimer = 0;
  private dodgeIFrameTimer = 0;
  private dodgeCooldown = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = -1;
  private stance: "stand" | "sprint" | "crouch" | "jump" | "dodge" = "stand";
  private cursorLocked = false;

  private fireCooldown = 0;
  private reloadTimer = 0;
  private dryClickCooldown = 0;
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

  // Pre-allocated scratch vectors (ZERO per-frame GC!)
  private readonly raycaster = new THREE.Raycaster();
  private readonly centerNdc = new THREE.Vector2(0, 0);
  private readonly muzzleTmp = new THREE.Vector3();
  private readonly aimTargetTmp = new THREE.Vector3();
  private readonly aimDirTmp = new THREE.Vector3();
  private readonly shotDirTmp = new THREE.Vector3();
  private readonly camTargetTmp = new THREE.Vector3();
  private readonly camDesiredTmp = new THREE.Vector3();
  private readonly camPivotTmp = new THREE.Vector3();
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

    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.12, this.isLowQuality ? 140 : 210);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isLowQuality,
      powerPreference: "high-performance",
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isLowQuality ? 1.0 : 1.5));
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
    this.combatPool = new CombatPool(this.scene, this.isLowQuality);
    this.hero = new HeroController(this.scene);
    this.enemies = new EnemyManager(this.scene);
    this.loot = new LootManager(this.scene);
    this.input = new InputController(canvas, this.settings, {
      onJump: () => this.triggerJump(),
      onDodge: () => this.triggerDodge(),
      onReload: () => this.startReload(),
      onUseMedkit: () => this.useCarryMedkit(),
      onSwapSlot: () => this.swapPrimarySecondary(),
      onSelectSlot: (slot) => this.equipMatchSlot(slot),
      onWheelSwitch: (dir) => this.cycleWeaponSlot(dir),
      onToggleCrouch: () => this.toggleCrouch(),
      onTogglePause: () => this.togglePause(),
      onCursorLockChange: (locked) => {
        this.cursorLocked = locked;
        this.emitHud();
      },
      onScopeChange: (active) => {
        const def = WEAPON_BY_ID[this.activeWeaponId];
        if (active && (this.activeSlot === "freehand" || def.fireStyle === "melee")) {
          this.input.exitAds();
          return;
        }
        this.idleTime = 0;
        this.audio.unlock();
        this.audio.playScopeToggle(active);
        if (active) {
          this.input.setMobileSprintLock(false);
          this.input.setMobileAutoSprint(false);
        }
        this.emitHud();
      },
      isGameplayActive: () =>
        (this.phase === "playing" || (this.phase === "prep" && !this.prepShopOpen)) &&
        this.respawningTimer <= 0,
    });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.emitHud();
    void this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    try {
      this.loadStatus = "Loading REX 3D Character (Stairs & Dodge Rig)...";
      this.emitHud();
      await this.hero.load((pct) => {
        if (this.disposed) return;
        this.loadProgress = Math.round(pct * 0.34);
        this.emitHud();
      }, this.isLowQuality, this.primaryWeaponId);

      if (this.disposed) return;
      this.loadProgress = 42;
      this.loadStatus = "Loading CS de_dust2 Tactical Map...";
      this.emitHud();
      await this.arena.loadMoonMap();

      if (this.disposed) return;
      this.loadProgress = 66;
      this.loadStatus = "Loading 3D Calibers, Armed Squad & VORGULTH Boss...";
      this.emitHud();
      await Promise.all([
        this.enemies.loadTemplates(this.isLowQuality),
        this.loot.loadTemplates(),
        this.combatPool.loadBulletModels(),
        this.audio.loadAll(),
      ]);

      if (this.disposed) return;
      this.loadProgress = 100;
      this.enterLobby();

      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    } catch (err) {
      if (this.disposed) return;
      this.loadStatus = err instanceof Error ? `Load failed: ${err.message}` : "Failed to load Arena.";
      this.emitHud();
    }
  }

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
    this.airTime = 0;
    this.idleTime = 0;
    this.dodgeTimer = 0;
    this.dodgeIFrameTimer = 0;
    this.dodgeCooldown = 0;
    this.prepTimer = 0;
    this.prepShopOpen = false;
    this.respawningTimer = 0;
    this.spawnShieldTimer = 0;
    this.velX = 0;
    this.velZ = 0;
    this.smoothYawVelocity = 0;
    this.smoothShoulderY = 1.78;
    this.stance = "stand";
    this.awaitingBossChest = false;
    this.arena.setLobbySpotlightEnabled(true);
    this.hero.setFirstPersonScopeHide(false);
    this.hero.setInvincibleAura(false);

    const lobbySpot = this.arena.getLobbySpot();
    this.hero.enterLobbyPose(lobbySpot.x, lobbySpot.y, lobbySpot.z, 0.08);
    this.activeSlot = "primary";
    this.activeWeaponId = this.primaryWeaponId;

    // Clean BGMI / Free Fire Centered Full-Body Character Showcase Camera
    this.camera.fov = 40;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(lobbySpot.x + 0.08, lobbySpot.y + 1.48, lobbySpot.z + 3.95);
    this.camera.lookAt(lobbySpot.x, lobbySpot.y + 1.06, lobbySpot.z);

    this.phase = "lobby";
    this.audio.setLobbyMusicActive(true);
    this.emitHud();
  }

  // ==================== IN-MATCH 30s PREP SHOP ACTIONS ====================

  setPrepShopOpen(open: boolean): void {
    if (this.phase !== "prep") return;
    this.prepShopOpen = open;
    if (open) {
      this.input.exitPointerLock();
      this.input.clearAll();
      this.audio.updateFootsteps("idle");
      this.hero.setFirstPersonScopeHide(false);
    }
    this.emitHud();
  }

  togglePrepShop(): void {
    if (this.phase !== "prep") return;
    this.setPrepShopOpen(!this.prepShopOpen);
  }

  skipPrepCountdown(): void {
    if (this.phase !== "prep") return;
    this.finishPrepAndBeginWave();
  }

  private finishPrepAndBeginWave(): void {
    this.prepTimer = 0;
    this.prepShopOpen = false;
    this.spawnShieldTimer = 1.2;
    this.hero.setInvincibleAura(false);
    this.input.exitAds();
    this.hero.setFirstPersonScopeHide(false);
    this.phase = "playing";
    this.spawnCurrentWave();
    this.audio.playPickup("chest");
    this.pushToast("chest", "COUNTDOWN ENDED · WAVE 1 / 5 LIVE!");
    this.lastTime = performance.now();
    this.emitHud();
  }

  async buyOrEquipWeapon(id: WeaponId): Promise<boolean> {
    const def = WEAPON_BY_ID[id];
    if (!def) return false;
    const owned = this.profile.ownedWeapons.includes(id);

    if (!owned) {
      if (this.profile.cash < def.price) {
        this.audio.playDryClick();
        return false;
      }
      this.profile.cash -= def.price;
      this.profile.ownedWeapons = [...this.profile.ownedWeapons, id];
      this.audio.unlock();
      this.audio.playPickup("cash");
    }

    if (def.slot === "primary") {
      this.primaryWeaponId = id;
      this.profile.selectedPrimary = id;
      this.activeSlot = "primary";
      this.lastCombatSlot = "primary";
    } else if (def.slot === "melee") {
      this.meleeWeaponId = id;
      this.profile.selectedMelee = id;
      this.activeSlot = "melee";
      this.lastCombatSlot = "melee";
    } else {
      this.secondaryWeaponId = id;
      this.profile.selectedSecondary = id;
      this.activeSlot = "secondary";
      this.lastCombatSlot = "secondary";
    }
    this.activeWeaponId = id;
    this.idleTime = 0;
    saveProfile(this.profile);

    // During 30s Prep phase, sync magazine cleanly from the match ammo pool & equip directly into REX's hands!
    const inPrep = this.phase === "prep";
    if (inPrep && def.magSize > 0) {
      const curLoaded = this.ammoByWeapon.get(def.id) ?? 0;
      if (curLoaded < def.magSize && this.reserveAmmo > 0) {
        const pull = Math.min(def.magSize - curLoaded, this.reserveAmmo);
        this.ammoByWeapon.set(def.id, curLoaded + pull);
        this.reserveAmmo -= pull;
      }
    }

    this.audio.unlock();
    this.audio.playWeaponEquip(id);
    this.hero.setFreeHandMode(false);
    await this.hero.equipWeapon(id, inPrep);
    this.emitHud();
    return true;
  }

  buyShopAmmoCrate(): boolean {
    const item = SHOP_SUPPLIES.ammoCrate;
    if (this.phase === "prep") {
      if (this.profile.cash < item.price || this.reserveAmmo >= STARTING_AMMO_POOL + item.maxBonus) {
        this.audio.playDryClick();
        return false;
      }
      this.profile.cash -= item.price;
      this.reserveAmmo += item.amount;
      saveProfile(this.profile);
      this.audio.unlock();
      this.audio.playPickup("ammo");
      this.pushToast("ammo", `+${item.amount} RESERVE AMMO PURCHASED!`);
      this.emitHud();
      return true;
    }
    if (this.profile.cash < item.price || this.profile.bonusAmmo >= item.maxBonus) {
      this.audio.playDryClick();
      return false;
    }
    this.profile.cash -= item.price;
    this.profile.bonusAmmo = Math.min(item.maxBonus, this.profile.bonusAmmo + item.amount);
    saveProfile(this.profile);
    this.audio.unlock();
    this.audio.playPickup("ammo");
    this.emitHud();
    return true;
  }

  buyShopMedkit(): boolean {
    const item = SHOP_SUPPLIES.medkit;
    if (this.phase === "prep") {
      if (this.profile.cash < item.price || this.medkitsLeft >= item.maxCarry) {
        this.audio.playDryClick();
        return false;
      }
      this.profile.cash -= item.price;
      this.medkitsLeft = Math.min(item.maxCarry, this.medkitsLeft + 1);
      this.profile.medkitsOwned = this.medkitsLeft;
      saveProfile(this.profile);
      this.audio.unlock();
      this.audio.playPickup("medkit");
      this.pushToast("medkit", "+1 FIELD MEDIKIT PURCHASED!");
      this.emitHud();
      return true;
    }
    if (this.profile.cash < item.price || this.profile.medkitsOwned >= item.maxCarry) {
      this.audio.playDryClick();
      return false;
    }
    this.profile.cash -= item.price;
    this.profile.medkitsOwned = Math.min(item.maxCarry, this.profile.medkitsOwned + 1);
    saveProfile(this.profile);
    this.audio.unlock();
    this.audio.playPickup("medkit");
    this.emitHud();
    return true;
  }

  // ==================== MATCH LIFECYCLE ====================

  startMatch(startWave = 1): void {
    this.audio.unlock();
    this.audio.setLobbyMusicActive(false);
    this.arena.setLobbySpotlightEnabled(false);

    this.hp = this.maxHp;
    this.score = 0;
    this.kills = 0;
    this.matchCoins = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.wave = startWave;
    this.endlessMode = false;
    this.awaitingBossChest = false;
    this.waveDelayTimer = 0;
    this.waveRespawnsLeft = 1;
    this.respawningTimer = 0;
    this.spawnShieldTimer = 1.6;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.dryClickCooldown = 0;
    this.cameraShake = 0;
    this.recoilSpread = 0;
    this.isCrouching = false;
    this.isGrounded = true;
    this.verticalVel = 0;
    this.airTime = 0;
    this.idleTime = 0;
    this.dodgeTimer = 0;
    this.dodgeIFrameTimer = 0;
    this.dodgeCooldown = 0;
    this.velX = 0;
    this.velZ = 0;
    this.smoothYawVelocity = 0;
    this.smoothSlopeRate = 0;
    this.smoothShoulderY = 1.78;
    this.smoothCamDist = 3.95;
    this.smoothShoulderRight = 0.66;
    this.stance = "stand";
    this.toasts.length = 0;

    // Limited Starting Ammo = 150 total (+ any shop bonus ammo!)
    const totalStartAmmo = STARTING_AMMO_POOL + this.profile.bonusAmmo;
    this.profile.bonusAmmo = 0;
    this.medkitsLeft = this.profile.medkitsOwned;
    saveProfile(this.profile);

    const primaryDef = WEAPON_BY_ID[this.primaryWeaponId];
    const secondaryDef = WEAPON_BY_ID[this.secondaryWeaponId];
    const primaryLoad = Math.min(primaryDef.magSize, totalStartAmmo);
    let remainingPool = Math.max(0, totalStartAmmo - primaryLoad);
    const secondaryLoad = secondaryDef.magSize > 0 ? Math.min(secondaryDef.magSize, remainingPool) : 0;
    remainingPool = Math.max(0, remainingPool - secondaryLoad);

    for (const wp of WEAPONS) {
      this.ammoByWeapon.set(wp.id, wp.magSize);
    }
    this.ammoByWeapon.set(primaryDef.id, primaryLoad);
    if (secondaryDef.magSize > 0) {
      this.ammoByWeapon.set(secondaryDef.id, secondaryLoad);
    }
    this.reserveAmmo = remainingPool;

    this.combatPool.clearAll();
    this.enemies.clearAll();
    this.loot.clearAll();
    this.input.clearAll();
    this.hero.setFirstPersonScopeHide(false);

    const sp = this.arena.getPlayerSpawn();
    this.camYaw = 0;
    this.camPitch = 0.08;
    this.targetCamYaw = 0;
    this.targetCamPitch = 0.08;
    this.prevGroundY = sp.y;
    this.activeSlot = "primary";
    this.lastCombatSlot = "primary";
    this.activeWeaponId = this.primaryWeaponId;
    this.hero.setFreeHandMode(false);
    this.hero.reset(sp.x, sp.y, sp.z, Math.PI);
    void this.hero.equipWeapon(this.activeWeaponId, true);

    if (startWave === 1) {
      // Battle Royale 30-Second Invincible Prep & Buy Shop Phase (BGMI / Free Fire style)!
      this.phase = "prep";
      this.prepTimer = PREP_COUNTDOWN_SEC;
      this.prepShopOpen = true;
      this.waveBanner = "30s WARMUP · INVINCIBLE · BUY LOADOUT";
      this.hero.setInvincibleAura(true);
      this.pushToast("cash", "30s INVINCIBLE WARMUP! BUY GUNS, AMMO & MEDIKITS!");
    } else {
      this.prepTimer = 0;
      this.prepShopOpen = false;
      this.hero.setInvincibleAura(false);
      this.spawnCurrentWave();
      this.phase = "playing";
    }
    this.lastTime = performance.now();
    this.emitHud();
  }

  jumpToBossWave(): void {
    this.startMatch(CAMPAIGN_WAVES);
  }

  continueEndless(): void {
    this.endlessMode = true;
    this.awaitingBossChest = false;
    this.hp = Math.min(this.maxHp, this.hp + 60);
    this.reserveAmmo += 90;
    this.wave += 1;
    this.waveRespawnsLeft = 1;
    this.isGrounded = true;
    this.verticalVel = 0;
    this.airTime = 0;
    this.idleTime = 0;
    this.hero.setFreeHandMode(this.activeSlot === "freehand");
    this.hero.reset(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, this.hero.yaw);
    if (this.activeSlot !== "freehand") {
      void this.hero.equipWeapon(this.activeWeaponId, true);
    }
    this.spawnCurrentWave();
    this.phase = "playing";
    this.lastTime = performance.now();
    this.emitHud();
  }

  private spawnCurrentWave(): void {
    this.waveKills = 0;
    this.waveRespawnsLeft = 1; // Fresh Respawn granted at the start of EVERY wave!
    const info = this.enemies.spawnWave(this.wave, this.hero.pos, this.arena);
    this.waveBanner = info.label;
    this.waveTotalEnemies = info.totalEnemies;
    this.waveHasCaptain = info.hasCaptain;
    if (info.hasCaptain) {
      this.pushToast("cash", "ELIMINATE GOLD CAPTAIN EARLY = BONUS COINS!");
    } else if (info.isBossWave) {
      this.pushToast("chest", "FINAL BOSS: VORGULTH! PRESS F TO DODGE SMASHES!");
    }
  }

  togglePause(): void {
    if (this.phase === "playing" || this.phase === "prep") {
      this.phaseBeforePause = this.phase;
      this.phase = "paused";
      this.input.exitPointerLock();
      this.input.clearAll();
      this.audio.updateFootsteps("idle");
      this.emitHud();
    } else if (this.phase === "paused") {
      this.phase = this.phaseBeforePause;
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  toggleCursorLock(): void {
    this.input.togglePointerLock();
  }

  triggerJump(): void {
    const canAct = this.phase === "playing" || (this.phase === "prep" && !this.prepShopOpen);
    if (!canAct || !this.isGrounded || this.dodgeTimer > 0 || this.respawningTimer > 0) return;
    if (this.isCrouching) this.isCrouching = false;
    this.isGrounded = false;
    this.verticalVel = JUMP_VELOCITY;
    this.airTime = 0.01;
    this.idleTime = 0;
    this.stance = "jump";
    this.audio.unlock();
    this.audio.updateFootsteps("idle");
    this.audio.playJump();
    this.hero.triggerJump();
    this.emitHud();
  }

  /** Tactical Dodge Roll ("F" key or Mobile DODGE button!) with directional burst + invulnerability frames! */
  triggerDodge(): void {
    const canAct = this.phase === "playing" || (this.phase === "prep" && !this.prepShopOpen);
    if (
      !canAct ||
      this.dodgeTimer > 0 ||
      this.dodgeCooldown > 0 ||
      this.respawningTimer > 0
    ) {
      return;
    }

    this.input.exitAds();
    this.hero.setFirstPersonScopeHide(false);
    this.isCrouching = false;
    this.reloadTimer = 0;

    // Dodge toward current movement input (or forward if standing still)
    const localMove = this.input.getLocalMove();
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    let dx = fwdX * localMove.forward + rightX * localMove.right;
    let dz = fwdZ * localMove.forward + rightZ * localMove.right;
    const len = Math.hypot(dx, dz);
    if (len > 0.1) {
      dx /= len;
      dz /= len;
    } else {
      dx = fwdX;
      dz = fwdZ;
    }

    this.dodgeDirX = dx;
    this.dodgeDirZ = dz;
    this.dodgeTimer = DODGE_DURATION;
    this.dodgeIFrameTimer = DODGE_IFRAMES;
    this.dodgeCooldown = DODGE_COOLDOWN;
    this.idleTime = 0;
    this.stance = "dodge";
    this.hero.yaw = Math.atan2(dx, dz);

    this.audio.unlock();
    this.audio.playDodge();
    this.hero.triggerDodge(DODGE_DURATION);
    this.fxPosTmp.set(this.hero.pos.x, this.hero.pos.y + 0.5, this.hero.pos.z);
    this.combatPool.spawnImpactBurst(this.fxPosTmp, 0x2ce6ff, 6);
    this.emitHud();
  }

  useCarryMedkit(): void {
    if (this.phase !== "playing" || this.respawningTimer > 0) return;
    if (this.medkitsLeft <= 0 || this.hp >= this.maxHp) {
      this.audio.playDryClick();
      return;
    }
    this.medkitsLeft -= 1;
    this.profile.medkitsOwned = Math.max(0, this.profile.medkitsOwned - 1);
    saveProfile(this.profile);
    this.hp = Math.min(this.maxHp, this.hp + SHOP_SUPPLIES.medkit.healAmount);
    this.audio.unlock();
    this.audio.playPickup("medkit");
    this.fxPosTmp.set(this.hero.pos.x, this.hero.pos.y + 1.1, this.hero.pos.z);
    this.combatPool.spawnImpactBurst(this.fxPosTmp, 0x35ff8d, 12);
    this.pushToast("medkit", `USED MEDIKIT (+${SHOP_SUPPLIES.medkit.healAmount} HP)`);
    this.emitHud();
  }

  equipMatchSlot(slot: ActiveMatchSlot): void {
    if (this.activeSlot === slot) return;
    this.input.exitAds();
    this.hero.setFirstPersonScopeHide(false);
    this.activeSlot = slot;
    this.reloadTimer = 0;
    this.fireCooldown = 0.14;
    this.idleTime = 0;
    this.audio.unlock();

    if (slot === "freehand") {
      this.hero.setFreeHandMode(true);
      this.audio.playWeaponEquip("combat_knife");
      this.emitHud();
      return;
    }

    this.lastCombatSlot = slot;
    const nextId =
      slot === "primary"
        ? this.primaryWeaponId
        : slot === "melee"
          ? this.meleeWeaponId
          : this.secondaryWeaponId;
    this.activeWeaponId = nextId;
    this.hero.setFreeHandMode(false);
    this.audio.playWeaponEquip(nextId);
    void this.hero.equipWeapon(nextId, true);
    this.emitHud();
  }

  cycleWeaponSlot(dir: 1 | -1): void {
    const order: ActiveMatchSlot[] = ["primary", "secondary", "freehand", "melee"];
    const curIdx = order.indexOf(this.activeSlot);
    const nextIdx = (curIdx + dir + order.length) % order.length;
    this.equipMatchSlot(order[nextIdx]);
  }

  swapPrimarySecondary(): void {
    if (this.activeSlot === "freehand") {
      this.equipMatchSlot(this.lastCombatSlot);
      return;
    }
    this.equipMatchSlot(this.activeSlot === "primary" ? "secondary" : "primary");
  }

  setRotatedLandscape(rotated: boolean): void {
    this.input.setRotatedLandscape(rotated);
    window.setTimeout(() => this.handleResize(), 40);
  }

  toggleCrouch(): void {
    const canAct = this.phase === "playing" || (this.phase === "prep" && !this.prepShopOpen);
    if (!canAct || !this.isGrounded || this.dodgeTimer > 0) return;
    this.isCrouching = !this.isCrouching;
    if (this.isCrouching) {
      this.input.setMobileSprintLock(false);
      this.input.setMobileAutoSprint(false);
    }
    this.emitHud();
  }

  startReload(): void {
    const canAct = this.phase === "playing" || (this.phase === "prep" && !this.prepShopOpen);
    if (!canAct || this.activeSlot === "freehand" || this.reloadTimer > 0 || this.dodgeTimer > 0) return;
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.magSize <= 0) return;
    const cur = this.ammoByWeapon.get(def.id) ?? 0;
    if (cur >= def.magSize) return;
    if (this.reserveAmmo <= 0) {
      if (this.dryClickCooldown <= 0) {
        this.dryClickCooldown = 0.9;
        this.audio.playDryClick();
        this.pushToast("ammo", "OUT OF RESERVE AMMO! GRAB AMMO CRATES OR MELEE!");
        this.emitHud();
      }
      return;
    }
    this.input.exitAds();
    this.hero.setFirstPersonScopeHide(false);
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
      mobileHud: {
        ...next.mobileHud,
        buttons: { ...next.mobileHud.buttons },
      },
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
    if (this.phase !== "playing" && !(this.phase === "prep" && !this.prepShopOpen)) return;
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
    const canAct = this.phase === "playing" || (this.phase === "prep" && !this.prepShopOpen);
    if (!canAct || this.activeSlot === "freehand" || this.dodgeTimer > 0) return;
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.fireStyle === "melee") return;
    const next = !this.input.aimingAds;
    this.input.setMobileAds(next);
    this.audio.unlock();
    this.audio.playScopeToggle(next);
    if (next) {
      this.input.setMobileSprintLock(false);
      this.input.setMobileAutoSprint(false);
    } else {
      this.hero.setFirstPersonScopeHide(false);
    }
    this.emitHud();
  }

  private pushToast(kind: LootPickupEvent["kind"], label: string): void {
    this.toasts.push({
      id: this.nextToastId++,
      kind,
      label,
      expiresAt: this.elapsed + 3.2,
    });
    if (this.toasts.length > 4) {
      this.toasts.shift();
    }
  }

  private awardCoins(amount: number): void {
    if (amount <= 0) return;
    this.matchCoins += amount;
    this.profile.cash += amount;
    saveProfile(this.profile);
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
    if (this.dryClickCooldown > 0) this.dryClickCooldown = Math.max(0, this.dryClickCooldown - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.dodgeIFrameTimer > 0) this.dodgeIFrameTimer = Math.max(0, this.dodgeIFrameTimer - dt);
    if (this.spawnShieldTimer > 0) this.spawnShieldTimer = Math.max(0, this.spawnShieldTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.comboCount = 0;
    }

    // 1. SEPARATE CLEAN BATTLE ROYALE STARTING LOBBY (REX + START + SETTINGS + CASH + LOOPING SONG)
    if (this.phase === "lobby") {
      const lobbySpot = this.arena.getLobbySpot();
      this.hero.pos.set(lobbySpot.x, lobbySpot.y, lobbySpot.z);
      this.hero.yaw = 0.08 + Math.sin(this.elapsed * 0.42) * 0.24;
      this.hero.update({
        dt,
        gait: "idle",
        horizontalSpeed: 0,
        slopeRate: 0,
        localFwd: 0,
        localRight: 0,
        yawVelocity: 0,
        camPitch: 0,
        isCrouching: false,
        isSprinting: false,
        isDodging: false,
        isAds: false,
        isAirborne: false,
        airTime: 0,
        verticalVel: 0,
        idleTime: 0,
        isFreeHand: false,
        isDead: false,
        isVictory: false,
        isLobby: true,
      });

      const camSwayX = Math.sin(this.elapsed * 0.35) * 0.22;
      this.camDesiredTmp.set(lobbySpot.x + 0.08 + camSwayX, lobbySpot.y + 1.48, lobbySpot.z + 3.95);
      this.camTargetTmp.set(lobbySpot.x, lobbySpot.y + 1.06, lobbySpot.z);
      if (Math.abs(this.camera.fov - 40) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 40, Math.min(1, dt * 6));
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.lerp(this.camDesiredTmp, Math.min(1, dt * 6));
      this.camera.lookAt(this.camTargetTmp);
      return;
    }

    // 1b. BATTLE ROYALE 30-SECOND INVINCIBLE PREP / BUY PHASE COUNTDOWN!
    if (this.phase === "prep") {
      this.prepTimer = Math.max(0, this.prepTimer - dt);
      if (this.prepTimer <= 0) {
        this.finishPrepAndBeginWave();
        return;
      }
    }

    // Handle active Wave Respawn countdown!
    if (this.phase === "playing" && this.respawningTimer > 0) {
      this.respawningTimer -= dt;
      this.audio.updateFootsteps("idle");
      this.hero.update({
        dt,
        gait: "idle",
        horizontalSpeed: 0,
        slopeRate: 0,
        localFwd: 0,
        localRight: 0,
        yawVelocity: 0,
        camPitch: 0,
        isCrouching: false,
        isSprinting: false,
        isDodging: false,
        isAds: false,
        isAirborne: false,
        airTime: 0,
        verticalVel: 0,
        idleTime: 0,
        isFreeHand: false,
        isDead: true,
        isVictory: false,
        isLobby: false,
      });
      if (this.respawningTimer <= 0) {
        this.finishWaveRespawn();
      }
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.1) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    // 2. PREP / PLAYING / VICTORY / GAMEOVER SIMULATION
    const isPlaying = this.phase === "playing";
    const isPrep = this.phase === "prep";
    const canControlHero = isPlaying || (isPrep && !this.prepShopOpen);
    const isFreeHandNow = this.activeSlot === "freehand";
    const activeDef = WEAPON_BY_ID[this.activeWeaponId];
    let gait: MovementGait = "idle";
    let horizontalSpeed = 0;
    let moveLocalFwd = 0;
    let moveLocalRight = 0;
    let wantsSprint = false;
    const isDodgingNow = canControlHero && this.dodgeTimer > 0;
    const isAdsNow =
      canControlHero && !isFreeHandNow && !isDodgingNow && this.input.aimingAds && activeDef.fireStyle !== "melee";
    const isOpticalScope = isAdsNow && (activeDef.scopeType === "4x" || activeDef.scopeType === "8x");

    if (canControlHero) {
      const { dx, dy } = this.input.consumeLookDelta(activeDef.adsSensMult);
      this.targetCamYaw -= dx * 0.0028;
      this.targetCamPitch = Math.max(-0.52, Math.min(0.68, this.targetCamPitch + dy * 0.0024));

      const lookSmooth = 1 - Math.exp(-dt * 30);
      const prevCamYaw = this.camYaw;
      this.camYaw += (this.targetCamYaw - this.camYaw) * lookSmooth;
      this.camPitch += (this.targetCamPitch - this.camPitch) * lookSmooth;

      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);

      if (this.dodgeTimer > 0) {
        this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
        const burstFactor = 0.45 + 0.55 * (this.dodgeTimer / DODGE_DURATION);
        this.velX = this.dodgeDirX * DODGE_SPEED * burstFactor;
        this.velZ = this.dodgeDirZ * DODGE_SPEED * burstFactor;
        horizontalSpeed = Math.hypot(this.velX, this.velZ);
        this.stance = "dodge";
        gait = "idle";
      } else {
        const localMove = this.input.getLocalMove();
        const inputLen = Math.hypot(localMove.forward, localMove.right);
        const hasMoveInput = inputLen > 0.05;
        const explicitSprint = this.input.isExplicitSprint() && hasMoveInput && !isAdsNow;
        if (explicitSprint && this.isCrouching) this.isCrouching = false;
        wantsSprint = hasMoveInput && !isAdsNow && !this.isCrouching && this.input.isSprinting();

        const isMelee = activeDef.handMode === "right_melee";
        const movingBack = localMove.forward < -0.3;
        const movingSide = Math.abs(localMove.right) > Math.abs(localMove.forward) * 1.1;

        // Weighted, grounded movement speeds (Slot 3 Free Hand unlocks +18% BGMI/PUBG fast unarmed sprint!)
        let targetSpeed = 0;
        if (hasMoveInput) {
          if (this.isCrouching) {
            targetSpeed = (isFreeHandNow ? 1.92 : 1.72) * (movingBack ? 0.88 : 1.0);
          } else if (isAdsNow) {
            targetSpeed = 1.35;
          } else if (wantsSprint) {
            if (isFreeHandNow) {
              targetSpeed = movingBack ? 5.35 : movingSide ? 5.85 : 6.45;
            } else if (isMelee) {
              targetSpeed = 5.35 * (movingBack ? 0.86 : 1.0);
            } else {
              targetSpeed = movingBack ? 4.65 : movingSide ? 5.05 : 5.55;
            }
          } else {
            if (movingBack && !isMelee && Math.abs(localMove.forward) >= Math.abs(localMove.right)) {
              targetSpeed = isFreeHandNow ? 2.1 : 1.85;
            } else {
              targetSpeed = isFreeHandNow ? 3.05 : 2.65;
            }
          }
        }

        const desiredVelX = (fwdX * localMove.forward + rightX * localMove.right) * targetSpeed;
        const desiredVelZ = (fwdZ * localMove.forward + rightZ * localMove.right) * targetSpeed;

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

        if (horizontalSpeed > 0.05) {
          moveLocalFwd = (this.velX * fwdX + this.velZ * fwdZ) / horizontalSpeed;
          moveLocalRight = (this.velX * rightX + this.velZ * rightZ) / horizontalSpeed;
        }

        if (horizontalSpeed > 0.2 && this.isGrounded) {
          gait = this.isCrouching ? "crouch" : wantsSprint && horizontalSpeed > 3.5 ? "run" : "walk";
        } else {
          gait = "idle";
        }
        this.stance = !this.isGrounded ? "jump" : this.isCrouching ? "crouch" : gait === "run" ? "sprint" : "stand";
      }

      this.hero.pos.x += this.velX * dt;
      this.hero.pos.z += this.velZ * dt;
      this.arena.resolveHorizontalMovement(this.hero.pos, 0.62);

      // Multi-level Dust2 Elevation + Stairs Slope Rate + Airborne Jump Loop Timer!
      const groundY = this.arena.getGroundHeight(this.hero.pos.x, this.hero.pos.z, this.hero.pos.y);
      if (!this.isGrounded) {
        this.airTime += dt;
        this.verticalVel -= GRAVITY * dt;
        this.hero.pos.y += this.verticalVel * dt;
        this.smoothSlopeRate = 0;
        if (this.hero.pos.y <= groundY) {
          this.hero.pos.y = groundY;
          this.verticalVel = 0;
          this.airTime = 0;
          this.isGrounded = true;
          this.prevGroundY = groundY;
          this.audio.playLand();
          this.hero.triggerLand(horizontalSpeed);
        }
      } else {
        this.airTime = 0;
        if (this.hero.pos.y - groundY > 0.55) {
          this.isGrounded = false;
          this.verticalVel = 0;
          this.airTime = 0.01;
          this.smoothSlopeRate = 0;
        } else {
          const instSlope = horizontalSpeed > 0.35 ? (groundY - this.prevGroundY) / Math.max(dt, 0.008) : 0;
          this.smoothSlopeRate = THREE.MathUtils.lerp(
            this.smoothSlopeRate,
            THREE.MathUtils.clamp(instSlope, -4.5, 4.5),
            Math.min(1, dt * 10),
          );
          this.hero.pos.y = THREE.MathUtils.lerp(this.hero.pos.y, groundY, Math.min(1, dt * 22));
          this.prevGroundY = groundY;
        }
      }

      if (!isDodgingNow) {
        const aimForwardYaw = Math.atan2(fwdX, fwdZ);
        let diff = aimForwardYaw - this.hero.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.hero.yaw += diff * (1 - Math.exp(-dt * 14));
      }

      const instYawRate = (this.camYaw - prevCamYaw) / Math.max(dt, 0.001);
      this.smoothYawVelocity = THREE.MathUtils.lerp(
        this.smoothYawVelocity,
        THREE.MathUtils.clamp(instYawRate, -6, 6),
        1 - Math.exp(-dt * 12),
      );

      if (
        horizontalSpeed < 0.14 &&
        this.isGrounded &&
        !this.isCrouching &&
        !isAdsNow &&
        !isDodgingNow &&
        this.reloadTimer <= 0 &&
        !this.input.isFiring() &&
        Math.abs(this.smoothYawVelocity) < 0.25
      ) {
        this.idleTime += dt;
      } else {
        this.idleTime = 0;
      }

      this.audio.updateFootsteps(this.isGrounded && !isDodgingNow ? gait : "idle");
    } else {
      this.velX = 0;
      this.velZ = 0;
      this.smoothSlopeRate = 0;
      this.idleTime = 0;
      this.audio.updateFootsteps("idle");
    }

    // Update Camera (3rd-Person Over-the-Shoulder OR 4x/8x Optical Scope Perspective!)
    this.hero.setFirstPersonScopeHide(isOpticalScope);

    if (this.phase === "victory") {
      const orbitAngle = this.hero.yaw + Math.sin(this.elapsed * 0.9) * 0.7;
      this.camDesiredTmp.set(
        this.hero.pos.x + Math.sin(orbitAngle) * 4.2,
        this.hero.pos.y + 2.35,
        this.hero.pos.z + Math.cos(orbitAngle) * 4.2,
      );
      this.camTargetTmp.set(this.hero.pos.x, this.hero.pos.y + 1.35, this.hero.pos.z);
      if (Math.abs(this.camera.fov - 48) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 48, Math.min(1, dt * 6));
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.lerp(this.camDesiredTmp, Math.min(1, dt * 6));
      this.camera.lookAt(this.camTargetTmp);
    } else if (isOpticalScope) {
      const targetFov = activeDef.zoomFov;
      if (Math.abs(this.camera.fov - targetFov) > 0.04) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-dt * 16));
        this.camera.updateProjectionMatrix();
      }
      const eyeY = this.hero.pos.y + (this.isCrouching ? 1.2 : 1.78);
      const swayAmt = activeDef.scopeType === "8x" ? 0.0022 : 0.001;
      const yawEff = this.camYaw + Math.sin(this.elapsed * 1.4) * swayAmt;
      const pitchEff = this.camPitch + Math.cos(this.elapsed * 1.9) * swayAmt * 0.75;
      const sinY = Math.sin(yawEff);
      const cosY = Math.cos(yawEff);
      const cosP = Math.cos(pitchEff);
      const sinP = Math.sin(pitchEff);

      this.camDesiredTmp.set(this.hero.pos.x - sinY * 0.18, eyeY, this.hero.pos.z - cosY * 0.18);
      if (this.cameraShake > 0) {
        this.cameraShake = Math.max(0, this.cameraShake - dt * 2.6);
        this.camDesiredTmp.y += (Math.random() - 0.5) * this.cameraShake * 0.25;
      }
      this.camera.position.copy(this.camDesiredTmp);
      this.camTargetTmp.set(
        this.camDesiredTmp.x - sinY * cosP * 40,
        this.camDesiredTmp.y - sinP * 40,
        this.camDesiredTmp.z - cosY * cosP * 40,
      );
      this.camera.lookAt(this.camTargetTmp);
      this.camera.updateMatrixWorld(true);
    } else {
      const targetFov = isAdsNow ? activeDef.zoomFov : isDodgingNow ? 64 : gait === "run" ? 62 : 54;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-dt * 12));
        this.camera.updateProjectionMatrix();
      }

      const camSmooth = 1 - Math.exp(-dt * 11);
      this.smoothShoulderY = THREE.MathUtils.lerp(
        this.smoothShoulderY,
        this.isCrouching || isDodgingNow ? 1.24 : 1.78,
        camSmooth,
      );
      this.smoothShoulderRight = THREE.MathUtils.lerp(
        this.smoothShoulderRight,
        isAdsNow ? 0.45 : 0.66,
        camSmooth,
      );
      this.smoothCamDist = THREE.MathUtils.lerp(
        this.smoothCamDist,
        isAdsNow ? 2.15 : isDodgingNow ? 4.35 : 3.95,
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

      const minCamY = this.arena.getGroundHeight(desiredX, desiredZ, pivotY) + 0.45;
      this.camDesiredTmp.set(desiredX, Math.max(minCamY, desiredY), desiredZ);

      this.camPivotTmp.set(this.hero.pos.x, pivotY, this.hero.pos.z);
      this.arena.clampCameraToWalls(this.camPivotTmp, this.camDesiredTmp);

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

    if (canControlHero) {
      if (this.reloadTimer > 0) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          const def = WEAPON_BY_ID[this.activeWeaponId];
          const curMag = this.ammoByWeapon.get(def.id) ?? 0;
          const needed = Math.max(0, def.magSize - curMag);
          const taken = Math.min(needed, this.reserveAmmo);
          this.ammoByWeapon.set(def.id, curMag + taken);
          this.reserveAmmo -= taken;
          this.emitHud();
        }
      }

      if (this.fireCooldown > 0) this.fireCooldown -= dt;

      if (
        this.input.isFiring() &&
        !isFreeHandNow &&
        this.fireCooldown <= 0 &&
        this.reloadTimer <= 0 &&
        !isDodgingNow
      ) {
        this.idleTime = 0;
        this.fireActiveWeapon(crosshairPoint);
      }
    }

    this.hero.update({
      dt,
      gait,
      horizontalSpeed,
      slopeRate: this.smoothSlopeRate,
      localFwd: moveLocalFwd,
      localRight: moveLocalRight,
      yawVelocity: this.smoothYawVelocity,
      camPitch: this.camPitch,
      isCrouching: this.isCrouching,
      isSprinting: wantsSprint,
      isDodging: isDodgingNow,
      isAds: isAdsNow,
      isAirborne: !this.isGrounded,
      airTime: this.airTime,
      verticalVel: this.verticalVel,
      idleTime: this.idleTime,
      isFreeHand: isFreeHandNow,
      isDead: this.phase === "gameover",
      isVictory: this.phase === "victory",
      isLobby: false,
      aimDirWorld: canControlHero ? this.aimDirTmp : undefined,
    });

    if (isPlaying) {
      this.enemies.update(
        dt,
        this.elapsed,
        this.hero.pos,
        this.velX,
        this.velZ,
        this.camera.position,
        this.arena,
        this.combatPool,
        (dmg, _hitPos, isBoss) => {
          this.audio.playEnemyMelee(isBoss);
          this.damagePlayer(dmg);
        },
        (isBoss) => this.audio.playEnemyShot(isBoss),
        (origin, radius, damage) => {
          this.cameraShake = Math.max(this.cameraShake, 0.4);
          this.audio.playEnemyMelee(true);
          const d = Math.hypot(this.hero.pos.x - origin.x, this.hero.pos.z - origin.z);
          const jumpHeightAboveGround =
            this.hero.pos.y - this.arena.getGroundHeight(this.hero.pos.x, this.hero.pos.z, this.hero.pos.y);
          if (d <= radius && jumpHeightAboveGround < 0.78) {
            this.damagePlayer(damage);
          } else if (d <= radius) {
            this.pushToast("cash", "SHOCKWAVE DODGED!");
          }
        },
        () => {
          this.cameraShake = Math.max(this.cameraShake, 0.45);
          this.audio.playEnemyMelee(true);
          this.pushToast("chest", "☠ VORGULTH PHASE II · PLAGUE RAGE + REINFORCEMENTS!");
          this.emitHud();
        },
      );

      this.loot.update(dt, this.hero.pos, (evt, worldPos) => {
        this.audio.playPickup(evt.kind);
        this.pushToast(evt.kind, evt.label);
        this.fxPosTmp.set(worldPos.x, worldPos.y + 0.65, worldPos.z);
        this.combatPool.spawnImpactBurst(
          this.fxPosTmp,
          evt.kind === "ammo"
            ? 0xffae2b
            : evt.kind === "medkit"
              ? 0x35ff8d
              : evt.kind === "cash"
                ? 0x2ce6ff
                : 0xffd24d,
          evt.kind === "chest" ? 22 : 9,
        );

        if (evt.kind === "ammo") {
          this.reserveAmmo += evt.amount;
        } else if (evt.kind === "medkit") {
          if (this.hp < this.maxHp) {
            this.hp = Math.min(this.maxHp, this.hp + evt.amount);
          } else if (this.medkitsLeft < SHOP_SUPPLIES.medkit.maxCarry) {
            this.medkitsLeft += 1;
            this.profile.medkitsOwned = Math.min(SHOP_SUPPLIES.medkit.maxCarry, this.profile.medkitsOwned + 1);
            saveProfile(this.profile);
          }
        } else {
          this.awardCoins(evt.amount);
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
        this.enemies.applyDamage(
          enemyId,
          damage,
          hitPos,
          splashRadius,
          (killed) => this.handleEnemyKilled(killed),
          () => {
            this.fxPosTmp.copy(hitPos);
            this.combatPool.spawnImpactBurst(this.fxPosTmp, 0x2ce6ff, 5);
          },
        );
      },
      (dmg) => this.damagePlayer(dmg),
    );

    // Wave Clear check (Waves 1..4 -> advance to Wave 5 Boss; Wave 5 cleared after chest pickup!)
    if (isPlaying && this.enemies.getLivingCount() === 0 && !this.awaitingBossChest) {
      if (this.waveDelayTimer === 0) {
        // Award Wave Clear Coins! ("Wave beat with less kill = More coins")
        const spared = Math.max(0, this.waveTotalEnemies - this.waveKills);
        const precisionBonus = spared * 250;
        const baseWaveCoins = 200;
        const totalWaveReward = baseWaveCoins + precisionBonus;
        this.awardCoins(totalWaveReward);
        this.pushToast(
          "chest",
          spared > 0
            ? `WAVE ${this.wave} CLEAR (${this.waveKills} KILLS) · PRECISION +${totalWaveReward} COINS!`
            : `WAVE ${this.wave} CLEARED! +${baseWaveCoins} COINS`,
        );
        this.emitHud();
      }
      this.waveDelayTimer += dt;
      if (this.waveDelayTimer >= 2.1) {
        this.waveDelayTimer = 0;
        this.wave += 1;
        if (this.wave > this.profile.bestWave) {
          this.profile.bestWave = this.wave;
          saveProfile(this.profile);
        }
        this.spawnCurrentWave();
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
    this.waveKills += 1;
    this.score += killed.scoreValue;
    this.profile.totalKills += 1;

    // 1) +100 Coins per Kill!
    this.awardCoins(100);

    // 2) +300 Coins per Combo! (Kills within 5.2s combo window!)
    this.comboCount = this.comboTimer > 0 ? this.comboCount + 1 : 1;
    this.comboTimer = COMBO_WINDOW;
    if (this.comboCount >= 2) {
      this.awardCoins(300);
      this.pushToast("cash", `${this.comboCount}x COMBO! +300 COINS (+100 KILL)`);
    } else {
      this.pushToast("cash", `+100 COINS (${killed.isCaptain ? "CAPTAIN ELIMINATED!" : "KILL"})`);
    }

    this.fxPosTmp.set(killed.pos.x, killed.pos.y + 1.35, killed.pos.z);
    this.combatPool.spawnImpactBurst(
      this.fxPosTmp,
      killed.isBoss ? 0x7aff3b : killed.isCaptain ? 0xffd24d : 0x2ce6ff,
      killed.isBoss ? 26 : 10,
    );

    if (killed.isBoss) {
      this.profile.bossesDefeated += 1;
      this.cameraShake = Math.max(this.cameraShake, 0.42);
      this.audio.playHitConfirm(true);
      this.loot.spawnBossTreasureChest(killed.pos, this.arena);
      if (!this.endlessMode) {
        this.awaitingBossChest = true;
        this.waveBanner = "VORGULTH DEFEATED! LOOT THE TREASURE CHEST!";
      } else {
        this.pushToast("chest", "VORGULTH CHEST DROPPED!");
      }
    } else {
      this.loot.spawnNpcDrops(killed.pos, this.arena, this.hp / this.maxHp, this.reserveAmmo);
      // Eliminating the Gold Squad Captain immediately breaks the squad -> fewer kills = huge Precision Coin Bonus!
      if (killed.isCaptain && this.waveHasCaptain) {
        const spared = this.enemies.retreatRemainingSquad();
        if (spared > 0) {
          this.pushToast("chest", `CAPTAIN DOWN! ${spared} FOES RETREATED -> LESS-KILL BONUS!`);
        }
      }
    }

    saveProfile(this.profile);
    this.emitHud();
  }

  private finishWaveRespawn(): void {
    this.respawningTimer = 0;
    this.hp = this.maxHp;
    this.spawnShieldTimer = 2.6;
    this.isCrouching = false;
    this.isGrounded = true;
    this.verticalVel = 0;
    this.airTime = 0;
    this.idleTime = 0;
    this.dodgeTimer = 0;
    this.reloadTimer = 0;
    this.input.clearAll();
    this.hero.setFirstPersonScopeHide(false);
    this.hero.setFreeHandMode(this.activeSlot === "freehand");

    // Respawn on a safe Dust2 spot away from immediate danger + top up a small emergency clip if totally empty
    const safeSp = this.arena.getPlayerSpawn();
    this.hero.reset(safeSp.x, safeSp.y, safeSp.z, Math.PI);
    this.hero.triggerShieldGlow(2.6);
    if (this.activeSlot !== "freehand") {
      void this.hero.equipWeapon(this.activeWeaponId, true);
    }
    if (this.reserveAmmo < 30) {
      this.reserveAmmo += 45;
    }
    this.audio.playPickup("medkit");
    this.pushToast("medkit", "RESPAWNED! 2.5s SHIELD ACTIVE (0 RESPAWNS LEFT THIS WAVE)");
    this.emitHud();
  }

  private computeCrosshairTarget(out: THREE.Vector3): THREE.Vector3 {
    this.raycaster.setFromCamera(this.centerNdc, this.camera);
    const ray = this.raycaster.ray;
    let bestDist = 72;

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
    // During 30s Battle Royale Prep Warmup, allow test-firing real 3D bullets freely without wasting match ammo!
    if (def.magSize > 0 && this.phase === "playing") {
      const cur = this.ammoByWeapon.get(def.id) ?? 0;
      if (cur <= 0) {
        if (this.reserveAmmo > 0) {
          this.startReload();
        } else if (this.dryClickCooldown <= 0) {
          this.dryClickCooldown = 0.7;
          this.audio.playDryClick();
          this.pushToast("ammo", "OUT OF AMMO! LOOT AMMO CRATES OR SWAP TO MELEE!");
          this.emitHud();
        }
        return;
      }
      this.ammoByWeapon.set(def.id, cur - 1);
      if (cur - 1 <= 0 && this.reserveAmmo > 0) {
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
      this.combatPool.spawnSlashWave(this.hero.pos, this.hero.yaw, def.colorHex, 1.45);
      const fwdX = Math.sin(this.hero.yaw);
      const fwdZ = Math.cos(this.hero.yaw);
      for (const e of this.enemies.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - this.hero.pos.x;
        const dz = e.pos.z - this.hero.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= def.range + e.radius) {
          const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
          if (dot > 0.08 || dist < 2.3) {
            this.hitmarkerTimer = 0.14;
            this.enemies.applyDamage(e.id, def.damage, e.pos, 0, (killed) => this.handleEnemyKilled(killed));
            this.fxPosTmp.set(e.pos.x, e.pos.y + 1.25, e.pos.z);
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
        caliber: def.caliber,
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
    if (this.phase !== "playing" || this.respawningTimer > 0) return;
    // Dodge Roll i-frames & Respawn Shield protect REX cleanly!
    if (this.dodgeIFrameTimer > 0 || this.spawnShieldTimer > 0) {
      return;
    }

    this.hp = Math.max(0, this.hp - amount);
    this.cameraShake = Math.max(this.cameraShake, 0.24);
    this.hero.triggerHit();
    this.audio.playPlayerHurt();

    if (this.hp <= 0) {
      this.input.exitAds();
      this.hero.setFirstPersonScopeHide(false);
      if (this.waveRespawnsLeft > 0) {
        // Respawn per Wave!
        this.waveRespawnsLeft -= 1;
        this.respawningTimer = 1.65;
        this.input.clearAll();
        this.audio.updateFootsteps("idle");
        this.hero.triggerDeath();
        this.pushToast("medkit", "DOWNED! WAVE RESPAWN TRIGGERED...");
      } else {
        this.phase = "gameover";
        this.input.exitPointerLock();
        this.input.clearAll();
        this.audio.updateFootsteps("idle");
        this.hero.triggerDeath();
      }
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
      prepTimer: this.prepTimer,
      prepShopOpen: this.prepShopOpen,
      isInvincible: this.phase === "prep" || this.spawnShieldTimer > 0 || this.dodgeIFrameTimer > 0,
      loadProgress: this.loadProgress,
      loadStatus: this.loadStatus,
      hp: this.hp,
      maxHp: this.maxHp,
      score: this.score,
      kills: this.kills,
      matchCoins: this.matchCoins,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      lobbyProfile: { ...this.profile, ownedWeapons: [...this.profile.ownedWeapons] },
      settings: {
        ...this.settings,
        keybinds: { ...this.settings.keybinds },
        mobileHud: {
          ...this.settings.mobileHud,
          buttons: { ...this.settings.mobileHud.buttons },
        },
      },
      wave: this.wave,
      totalWaves: CAMPAIGN_WAVES,
      waveBanner: this.waveBanner,
      enemiesLeft: this.enemies.getLivingCount(),
      waveRespawnsLeft: this.waveRespawnsLeft,
      respawningTimer: this.respawningTimer,
      hasCaptainTarget: this.waveHasCaptain && this.enemies.enemies.some((e) => e.alive && e.isCaptain),
      activeWeaponId: this.activeWeaponId,
      activeSlot: this.activeSlot,
      primaryWeaponId: this.primaryWeaponId,
      secondaryWeaponId: this.secondaryWeaponId,
      meleeWeaponId: this.meleeWeaponId,
      isFreeHand: this.activeSlot === "freehand",
      heroAnimState: this.hero.getCurrentAnimState(),
      ammo: this.ammoByWeapon.get(def.id) ?? 0,
      magSize: def.magSize,
      reserveAmmo: this.reserveAmmo,
      medkitsLeft: this.medkitsLeft,
      reloading: this.reloadTimer > 0,
      dodgeCooldown: this.dodgeCooldown,
      isDodging: this.dodgeTimer > 0,
      stance: this.stance,
      adsActive: this.activeSlot !== "freehand" && this.input.aimingAds && def.fireStyle !== "melee",
      activeScopeType: this.activeSlot === "freehand" ? "none" : def.scopeType,
      scopeOpticalActive:
        this.activeSlot !== "freehand" && this.input.aimingAds && (def.scopeType === "4x" || def.scopeType === "8x"),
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
