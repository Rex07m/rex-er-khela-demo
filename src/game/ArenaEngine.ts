import * as THREE from "three";
import { ArenaEnvironment } from "./ArenaEnvironment";
import { AudioManager } from "./AudioManager";
import { CombatPool } from "./CombatPool";
import { EnemyManager, type BossHudState } from "./EnemyManager";
import { HeroController } from "./HeroController";
import { InputController } from "./InputController";
import { WEAPON_BY_ID, WEAPONS, type WeaponId, type WeaponSlot } from "./weaponsData";

export type ArenaPhase = "loading" | "playing" | "paused" | "victory" | "gameover";

export interface ArenaHudSnapshot {
  phase: ArenaPhase;
  loadProgress: number;
  loadStatus: string;
  hp: number;
  maxHp: number;
  score: number;
  kills: number;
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
  muted: boolean;
  boss: BossHudState;
  endlessMode: boolean;
}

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
  private readonly input: InputController;

  private readonly onHudChange: (snapshot: ArenaHudSnapshot) => void;
  private readonly isLowQuality: boolean;

  private phase: ArenaPhase = "loading";
  private loadProgress = 0;
  private loadStatus = "Loading REX 3D Character...";

  private hp = 100;
  private readonly maxHp = 100;
  private score = 0;
  private kills = 0;
  private wave = 1;
  private waveBanner = "WAVE 1 · SPEC-OPS AMBUSH";
  private waveDelayTimer = 0;
  private endlessMode = false;

  private primaryWeaponId: WeaponId = "assault_m4";
  private secondaryWeaponId: WeaponId = "pistol";
  private activeSlot: WeaponSlot = "primary";
  private activeWeaponId: WeaponId = "assault_m4";
  private readonly ammoByWeapon = new Map<WeaponId, number>();

  private fireCooldown = 0;
  private reloadTimer = 0;
  private cameraShake = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private rafId = 0;
  private lastTime = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.15);
  private readonly aimPoint = new THREE.Vector3();
  private readonly muzzleTmp = new THREE.Vector3();
  private readonly shotDirTmp = new THREE.Vector3();
  private readonly camTarget = new THREE.Vector3();
  private readonly camDesired = new THREE.Vector3();
  private readonly aimRing: THREE.Mesh;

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

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 110);
    this.camera.position.set(0, 8.8, 16.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isLowQuality,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isLowQuality ? 1.35 : 1.75));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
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

    // Subtle ground aim reticle ring on desktop
    this.aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.42, 24),
      new THREE.MeshBasicMaterial({
        color: 0x2ce6ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      }),
    );
    this.aimRing.rotation.x = -Math.PI / 2;
    this.aimRing.position.set(0, 0.04, 0);
    this.aimRing.visible = !isMobile;
    this.scene.add(this.aimRing);

    for (const wp of WEAPONS) {
      this.ammoByWeapon.set(wp.id, wp.magSize);
    }

    this.arena = new ArenaEnvironment(this.scene, this.isLowQuality);
    this.audio = new AudioManager();
    this.combatPool = new CombatPool(this.scene);
    this.hero = new HeroController(this.scene);
    this.enemies = new EnemyManager(this.scene);
    this.input = new InputController(canvas, {
      onReload: () => this.startReload(),
      onSwapSlot: () => this.swapPrimarySecondary(),
      onSelectWeapon: (id) => void this.selectWeapon(id),
      onTogglePause: () => this.togglePause(),
      onToggleMute: () => this.toggleMute(),
    });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.emitHud();
    void this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    try {
      this.loadStatus = "Loading REX 3D Character (hero.glb)...";
      this.emitHud();
      await this.hero.load((pct) => {
        if (this.disposed) return;
        this.loadProgress = Math.round(pct * 0.55);
        this.emitHud();
      }, this.isLowQuality);

      if (this.disposed) return;
      this.loadProgress = 60;
      this.loadStatus = "Loading Spec-Ops, Frost Warrior, Boss & SFX...";
      this.emitHud();
      await Promise.all([
        this.enemies.loadTemplates(this.isLowQuality),
        this.audio.loadAll(),
      ]);

      if (this.disposed) return;
      this.loadProgress = 100;
      this.loadStatus = "Creator Arena Ready!";
      this.startNewRun();

      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    } catch (err) {
      if (this.disposed) return;
      this.loadStatus = err instanceof Error ? `Load failed: ${err.message}` : "Failed to initialize Creator Arena.";
      this.emitHud();
    }
  }

  startNewRun(): void {
    this.hp = this.maxHp;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.endlessMode = false;
    this.waveDelayTimer = 0;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.cameraShake = 0;

    for (const wp of WEAPONS) {
      this.ammoByWeapon.set(wp.id, wp.magSize);
    }

    this.combatPool.clearAll();
    this.enemies.clearAll();
    this.input.clearAll();
    this.hero.reset(0, 8);
    void this.selectWeapon(this.primaryWeaponId);

    const waveInfo = this.enemies.spawnWave(1, this.hero.pos);
    this.waveBanner = waveInfo.label;
    this.phase = "playing";
    this.emitHud();
  }

  continueEndless(): void {
    this.endlessMode = true;
    this.hp = Math.min(this.maxHp, this.hp + 45);
    this.wave += 1;
    this.hero.reset(this.hero.pos.x, this.hero.pos.z);
    void this.hero.equipWeapon(this.activeWeaponId);
    const waveInfo = this.enemies.spawnWave(this.wave, this.hero.pos);
    this.waveBanner = waveInfo.label;
    this.phase = "playing";
    this.emitHud();
  }

  jumpToBossWave(): void {
    this.hp = this.maxHp;
    this.wave = 3;
    this.endlessMode = false;
    this.waveDelayTimer = 0;
    this.combatPool.clearAll();
    this.enemies.clearAll();
    this.input.clearAll();
    this.hero.reset(0, 10);
    void this.hero.equipWeapon(this.activeWeaponId);
    const waveInfo = this.enemies.spawnWave(3, this.hero.pos);
    this.waveBanner = waveInfo.label;
    this.phase = "playing";
    this.lastTime = performance.now();
    this.emitHud();
  }

  togglePause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.input.clearAll();
      this.emitHud();
    } else if (this.phase === "paused") {
      this.phase = "playing";
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  async selectWeapon(id: WeaponId): Promise<void> {
    const def = WEAPON_BY_ID[id];
    if (!def) return;
    const changed = this.activeWeaponId !== id;
    if (def.slot === "primary") {
      this.primaryWeaponId = id;
      this.activeSlot = "primary";
    } else {
      this.secondaryWeaponId = id;
      this.activeSlot = "secondary";
    }
    this.activeWeaponId = id;
    this.reloadTimer = 0;
    this.fireCooldown = 0.12;
    await this.hero.equipWeapon(id);
    if (changed && this.phase === "playing") {
      this.audio.unlock();
      this.audio.playWeaponEquip(id);
    }
    this.emitHud();
  }

  swapPrimarySecondary(): void {
    const nextId = this.activeSlot === "primary" ? this.secondaryWeaponId : this.primaryWeaponId;
    void this.selectWeapon(nextId);
  }

  startReload(): void {
    if (this.phase !== "playing" || this.reloadTimer > 0) return;
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.magSize <= 0) return;
    const cur = this.ammoByWeapon.get(def.id) ?? def.magSize;
    if (cur >= def.magSize) return;
    this.reloadTimer = def.reloadTime;
    this.hero.triggerReload(def.reloadTime);
    this.audio.unlock();
    this.audio.playReload(def.reloadTime, def.id);
    this.emitHud();
  }

  setJoystick(nx: number, ny: number): void {
    this.input.setJoystick(nx, ny);
  }

  setMobileFiring(firing: boolean): void {
    this.input.setMobileFiring(firing);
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

    const isPlaying = this.phase === "playing";
    const move = isPlaying ? this.input.getMoveVector() : { x: 0, z: 0 };
    const isMoving = Math.abs(move.x) > 0.05 || Math.abs(move.z) > 0.05;

    if (isPlaying) {
      const moveSpeed = 7.4;
      this.hero.pos.x += move.x * moveSpeed * dt;
      this.hero.pos.z += move.z * moveSpeed * dt;
      this.arena.resolveMovement(this.hero.pos, 0.56);

      // Update REX facing yaw
      const touchDelta = this.input.consumeMobileAimDeltaX();
      if (Math.abs(touchDelta) > 0.1) {
        this.hero.yaw -= touchDelta * 0.0075;
      } else if (this.input.hasMouseAim) {
        this.raycaster.setFromCamera(
          new THREE.Vector2(this.input.pointerNdcX, this.input.pointerNdcY),
          this.camera,
        );
        if (this.raycaster.ray.intersectPlane(this.aimPlane, this.aimPoint)) {
          const dx = this.aimPoint.x - this.hero.pos.x;
          const dz = this.aimPoint.z - this.hero.pos.z;
          if (dx * dx + dz * dz > 0.15) {
            this.hero.yaw = Math.atan2(dx, dz);
            this.aimRing.position.set(this.aimPoint.x, 0.05, this.aimPoint.z);
          }
        }
      } else if (this.input.isFiring()) {
        // Mobile soft auto-aim toward closest living enemy when tapping FIRE!
        const nearest = this.enemies.findNearestLiving(this.hero.pos, 22);
        if (nearest) {
          this.hero.yaw = Math.atan2(nearest.pos.x - this.hero.pos.x, nearest.pos.z - this.hero.pos.z);
        }
      } else if (isMoving) {
        // Smoothly face movement direction on mobile when running
        const targetYaw = Math.atan2(move.x, move.z);
        let diff = targetYaw - this.hero.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.hero.yaw += diff * Math.min(1, dt * 10);
      }

      // Reload & Fire logic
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
        this.fireActiveWeapon();
      }
    }

    // Update Hero animations & weapon hand placement
    this.hero.update(dt, isMoving, this.phase === "gameover", this.phase === "victory");

    // Update Enemies (NPC 1, NPC 2, Level 1 Boss!)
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
    }

    // Update Object-Pooled Projectiles & Sparks
    this.combatPool.update(
      dt,
      this.arena,
      this.enemies.enemies,
      this.hero.pos,
      (enemyId, damage, hitPos, splashRadius) => {
        this.audio.playHitConfirm(false);
        this.enemies.applyDamage(enemyId, damage, hitPos, splashRadius, (killed) => {
          this.kills += 1;
          this.score += killed.scoreValue;
          this.combatPool.spawnImpactBurst(
            new THREE.Vector3(killed.pos.x, 1.2, killed.pos.z),
            killed.isBoss ? 0xffc845 : 0x2ce6ff,
            killed.isBoss ? 18 : 10,
          );
          if (killed.isBoss) {
            this.cameraShake = Math.max(this.cameraShake, 0.35);
            this.audio.playHitConfirm(true);
          }
          this.emitHud();
        });
      },
      (dmg) => this.damagePlayer(dmg),
    );

    // Wave progression check
    if (isPlaying && this.enemies.getLivingCount() === 0) {
      if (this.wave === 3 && !this.endlessMode) {
        // Level 1 Boss defeated! Trigger Victory Dance!
        this.phase = "victory";
        this.hero.triggerVictoryDance();
        this.input.clearAll();
        this.emitHud();
      } else {
        this.waveDelayTimer += dt;
        if (this.waveDelayTimer >= 1.4) {
          this.waveDelayTimer = 0;
          this.wave += 1;
          this.hp = Math.min(this.maxHp, this.hp + 20);
          const waveInfo = this.enemies.spawnWave(this.wave, this.hero.pos);
          this.waveBanner = waveInfo.label;
          this.emitHud();
        }
      }
    }

    // Smooth third-person tactical camera follow + recoil/hit screen shake
    if (this.phase === "victory") {
      // Orbit showcase around REX doing Victory Dance!
      const orbitAngle = this.hero.yaw + Math.sin(this.elapsed * 0.9) * 0.65;
      this.camDesired.set(
        this.hero.pos.x + Math.sin(orbitAngle) * 3.8,
        2.15,
        this.hero.pos.z + Math.cos(orbitAngle) * 3.8,
      );
      this.camTarget.set(this.hero.pos.x, 1.15, this.hero.pos.z);
    } else {
      this.camDesired.set(this.hero.pos.x, 9.2, this.hero.pos.z + 10.6);
      this.camTarget.set(this.hero.pos.x, 1.1, this.hero.pos.z - 0.8);
    }

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
      this.camDesired.x += (Math.random() - 0.5) * this.cameraShake;
      this.camDesired.y += (Math.random() - 0.5) * this.cameraShake * 0.7;
    }

    this.camera.position.lerp(this.camDesired, Math.min(1, dt * 6.5));
    this.camera.lookAt(this.camTarget);

    // Periodic lightweight HUD sync (10 Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private fireActiveWeapon(): void {
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.magSize > 0) {
      const cur = this.ammoByWeapon.get(def.id) ?? 0;
      if (cur <= 0) {
        this.startReload();
        return;
      }
      this.ammoByWeapon.set(def.id, cur - 1);
      if (cur - 1 <= 0) {
        // Trigger auto-reload cleanly right after last shot!
        this.reloadTimer = def.reloadTime;
      }
    }

    this.fireCooldown = 1 / def.fireRate;
    this.hero.triggerShoot(def);
    this.audio.unlock();
    this.audio.playWeaponFire(def.id);
    this.cameraShake = Math.max(
      this.cameraShake,
      def.fireStyle === "sniper" || def.fireStyle === "shotgun" ? 0.22 : 0.08,
    );

    const muzzle = this.hero.getMuzzleWorldPos(this.muzzleTmp);
    const baseYaw = this.hero.yaw;

    if (def.fireStyle === "melee") {
      // Sweeping Crimson Claymore cleave hits all enemies in forward cone + sends a short shock arc!
      this.combatPool.spawnSlashWave(this.hero.pos, baseYaw, def.colorHex, 1.35);
      const fwdX = Math.sin(baseYaw);
      const fwdZ = Math.cos(baseYaw);
      for (const e of this.enemies.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - this.hero.pos.x;
        const dz = e.pos.z - this.hero.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= def.range + e.radius) {
          const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
          if (dot > 0.15 || dist < 1.8) {
            this.enemies.applyDamage(e.id, def.damage, e.pos, 0, (killed) => {
              this.kills += 1;
              this.score += killed.scoreValue;
              this.combatPool.spawnImpactBurst(
                new THREE.Vector3(killed.pos.x, 1.2, killed.pos.z),
                def.colorHex,
                12,
              );
            });
            this.combatPool.spawnImpactBurst(new THREE.Vector3(e.pos.x, 1.15, e.pos.z), def.colorHex, 7);
          }
        }
      }
      this.emitHud();
      return;
    }

    this.combatPool.triggerMuzzleFlash(muzzle, def.colorHex);

    for (let i = 0; i < def.pellets; i++) {
      const spread = (Math.random() - 0.5) * def.spreadRad * 2;
      const yaw = baseYaw + spread;
      this.shotDirTmp.set(Math.sin(yaw), 0, Math.cos(yaw));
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
    this.cameraShake = Math.max(this.cameraShake, 0.28);
    this.hero.triggerHit();
    this.audio.playPlayerHurt();
    if (this.hp <= 0) {
      this.phase = "gameover";
      this.hero.triggerDeath();
      this.input.clearAll();
    }
    this.emitHud();
  }

  private emitHud(): void {
    const def = WEAPON_BY_ID[this.activeWeaponId];
    this.onHudChange({
      phase: this.phase,
      loadProgress: this.loadProgress,
      loadStatus: this.loadStatus,
      hp: this.hp,
      maxHp: this.maxHp,
      score: this.score,
      kills: this.kills,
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
      muted: this.audio.isMuted(),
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
    this.combatPool.dispose();
    this.enemies.dispose();
    this.hero.dispose();
    this.arena.dispose();
    this.aimRing.geometry.dispose();
    (this.aimRing.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.container.replaceChildren();
  }
}
