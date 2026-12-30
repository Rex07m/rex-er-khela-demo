import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { ArenaEnvironment } from "./ArenaEnvironment";
import { BULLET_MODEL_URLS, type BulletCaliber, type WeaponFireStyle } from "./weaponsData";

type LoadedCaliber = Exclude<BulletCaliber, "none">;

export interface ActiveProjectile {
  active: boolean;
  fromPlayer: boolean;
  style: WeaponFireStyle | "enemy_bolt" | "boss_orb";
  caliber: BulletCaliber;
  colorHex: number;
  damage: number;
  splashRadius: number;
  life: number;
  maxLife: number;
  spinAngle: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  root: THREE.Group;
  tracerMesh: THREE.Mesh;
  fallbackMesh: THREE.Mesh;
  bulletVisual: THREE.Object3D | null;
}

interface ActiveSpark {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Mesh;
}

interface ActiveSlash {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

export interface ProjectileHitTarget {
  id: number;
  pos: THREE.Vector3;
  radius: number;
  height: number;
  alive: boolean;
}

const MAX_PROJECTILES_DESKTOP = 72;
const MAX_PROJECTILES_MOBILE = 48;
const MAX_SPARKS_DESKTOP = 72;
const MAX_SPARKS_MOBILE = 40;
const MAX_SLASHES = 10;

const BULLET_VISUAL_SCALES: Record<LoadedCaliber, number> = {
  "9mm": 1.35,
  "556": 1.32,
  "762": 1.34,
  sniper: 1.42,
  "12g": 1.28,
};

export class CombatPool {
  readonly group = new THREE.Group();
  readonly projectiles: ActiveProjectile[] = [];
  private readonly sparks: ActiveSpark[] = [];
  private readonly slashes: ActiveSlash[] = [];

  private readonly bulletFallbackGeo = new THREE.CapsuleGeometry(0.045, 0.36, 4, 6);
  private readonly tracerGeo = new THREE.CylinderGeometry(0.015, 0.004, 0.92, 5, 1, true);
  private readonly orbGeo = new THREE.SphereGeometry(0.24, 10, 10);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.08, 0);
  private readonly slashGeo = new THREE.RingGeometry(1.1, 2.35, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);

  // Zero-GC pre-pooled 3D bullet instances per caliber (sharing GPU geometry & textures!)
  private readonly caliberTemplates = new Map<LoadedCaliber, THREE.Object3D>();
  private readonly caliberFreePool = new Map<LoadedCaliber, THREE.Object3D[]>();
  private readonly loader = new GLTFLoader();

  private readonly muzzleFlash: THREE.Mesh;
  private muzzleTimer = 0;

  private readonly tmpDir = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly isLowQuality: boolean;

  constructor(scene: THREE.Scene, isLowQuality = false) {
    this.isLowQuality = isLowQuality;
    this.group.name = "CombatPool";

    const maxProj = isLowQuality ? MAX_PROJECTILES_MOBILE : MAX_PROJECTILES_DESKTOP;
    const maxSparks = isLowQuality ? MAX_SPARKS_MOBILE : MAX_SPARKS_DESKTOP;

    // Pre-allocate projectiles (ZERO runtime GC!)
    for (let i = 0; i < maxProj; i++) {
      const root = new THREE.Group();
      root.visible = false;

      const tracerMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const tracerMesh = new THREE.Mesh(this.tracerGeo, tracerMat);
      tracerMesh.position.y = -0.56;
      tracerMesh.frustumCulled = false;
      root.add(tracerMesh);

      const fallbackMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
      const fallbackMesh = new THREE.Mesh(this.bulletFallbackGeo, fallbackMat);
      fallbackMesh.visible = false;
      root.add(fallbackMesh);

      this.group.add(root);
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        style: "bullet",
        caliber: "none",
        colorHex: 0xffd166,
        damage: 20,
        splashRadius: 0,
        life: 0,
        maxLife: 1,
        spinAngle: 0,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        root,
        tracerMesh,
        fallbackMesh,
        bulletVisual: null,
      });
    }

    // Pre-allocate hit sparks
    for (let i = 0; i < maxSparks; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x2ce6ff });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.sparks.push({
        active: false,
        life: 0,
        maxLife: 0.35,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        mesh,
      });
    }

    // Pre-allocate melee / boss shockwave arcs
    for (let i = 0; i < MAX_SLASHES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff2a42,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(this.slashGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.slashes.push({
        active: false,
        life: 0,
        maxLife: 0.24,
        mesh,
      });
    }

    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfff0aa,
      transparent: true,
      opacity: 0.92,
    });
    this.muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), flashMat);
    this.muzzleFlash.visible = false;
    this.group.add(this.muzzleFlash);

    scene.add(this.group);
  }

  /** Preload & pre-pool all 5 real 3D caliber bullets (9mm, 5.56, 7.62, Sniper, 12-Gauge)! */
  async loadBulletModels(): Promise<void> {
    const entries = Object.entries(BULLET_MODEL_URLS) as Array<[LoadedCaliber, string]>;
    const perCaliberPoolSize = this.isLowQuality ? 10 : 16;

    await Promise.all(
      entries.map(async ([caliber, url]) => {
        try {
          const gltf = await this.loader.loadAsync(url);
          const tpl = gltf.scene;
          const s = BULLET_VISUAL_SCALES[caliber];
          tpl.scale.setScalar(s);
          tpl.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.frustumCulled = false;
              child.castShadow = false;
              child.receiveShadow = false;
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  // Crisp warm metallic sheen so every 3D bullet pops cleanly mid-flight!
                  m.roughness = Math.min(m.roughness, 0.36);
                  m.metalness = Math.max(m.metalness, 0.42);
                  m.emissive.setHex(caliber === "12g" ? 0x451212 : 0x3b2a12);
                  m.emissiveIntensity = 0.52;
                }
              }
            }
          });
          this.caliberTemplates.set(caliber, tpl);

          // Pre-clone lightweight instances sharing the exact same GPU geometries & materials!
          const bucket: THREE.Object3D[] = [];
          for (let i = 0; i < perCaliberPoolSize; i++) {
            const inst = tpl.clone(true);
            inst.visible = false;
            bucket.push(inst);
          }
          this.caliberFreePool.set(caliber, bucket);
        } catch {
          // Graceful fallback to capsule tracer if a model fails to fetch
        }
      }),
    );
  }

  private acquireBulletVisual(caliber: BulletCaliber): THREE.Object3D | null {
    if (caliber === "none") return null;
    const bucket = this.caliberFreePool.get(caliber);
    if (bucket && bucket.length > 0) {
      return bucket.pop() ?? null;
    }
    const tpl = this.caliberTemplates.get(caliber);
    return tpl ? tpl.clone(true) : null;
  }

  private releaseProjectile(p: ActiveProjectile): void {
    p.active = false;
    p.root.visible = false;
    if (p.bulletVisual) {
      p.root.remove(p.bulletVisual);
      p.bulletVisual.visible = false;
      if (p.caliber !== "none") {
        const bucket = this.caliberFreePool.get(p.caliber);
        if (bucket && bucket.length < 24) {
          bucket.push(p.bulletVisual);
        }
      }
      p.bulletVisual = null;
    }
  }

  triggerMuzzleFlash(worldPos: THREE.Vector3, colorHex: number): void {
    this.muzzleFlash.position.copy(worldPos);
    (this.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    this.muzzleFlash.scale.setScalar(1.15);
    this.muzzleFlash.visible = true;
    this.muzzleTimer = 0.055;
  }

  spawnSlashWave(origin: THREE.Vector3, yaw: number, colorHex: number, radiusScale = 1): void {
    const slot = this.slashes.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.24;
    slot.mesh.position.set(origin.x, origin.y + 1.05, origin.z);
    slot.mesh.rotation.set(-Math.PI / 2, 0, yaw - Math.PI / 2);
    slot.mesh.scale.setScalar(radiusScale);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = 0.9;
    slot.mesh.visible = true;
  }

  spawnProjectile(opts: {
    fromPlayer: boolean;
    style: ActiveProjectile["style"];
    caliber?: BulletCaliber;
    origin: THREE.Vector3;
    direction: THREE.Vector3;
    speed: number;
    damage: number;
    range: number;
    splashRadius: number;
    colorHex: number;
  }): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;

    const caliber = opts.caliber ?? "none";
    slot.active = true;
    slot.fromPlayer = opts.fromPlayer;
    slot.style = opts.style;
    slot.caliber = caliber;
    slot.colorHex = opts.colorHex;
    slot.damage = opts.damage;
    slot.splashRadius = opts.splashRadius;
    slot.life = 0;
    slot.maxLife = Math.max(0.22, opts.range / Math.max(opts.speed, 1));
    slot.spinAngle = Math.random() * Math.PI * 2;
    slot.pos.copy(opts.origin);
    slot.vel.copy(opts.direction).normalize().multiplyScalar(opts.speed);

    const isOrb = opts.style === "boss_orb";
    const visual = !isOrb ? this.acquireBulletVisual(caliber) : null;

    if (visual) {
      visual.visible = true;
      visual.position.set(0, 0, 0);
      visual.rotation.set(0, slot.spinAngle, 0);
      slot.root.add(visual);
      slot.bulletVisual = visual;
      slot.fallbackMesh.visible = false;

      // Glowing ballistic tracer behind the real 3D bullet!
      const tMat = slot.tracerMesh.material as THREE.MeshBasicMaterial;
      tMat.color.setHex(opts.colorHex);
      tMat.opacity = opts.style === "sniper" ? 0.88 : opts.style === "shotgun" ? 0.56 : 0.68;
      if (opts.style === "sniper") {
        slot.tracerMesh.scale.set(1.2, 2.2, 1.2);
        slot.tracerMesh.position.y = -1.12;
      } else if (opts.style === "shotgun") {
        slot.tracerMesh.scale.set(0.95, 0.72, 0.95);
        slot.tracerMesh.position.y = -0.42;
      } else {
        slot.tracerMesh.scale.set(1.0, 1.0, 1.0);
        slot.tracerMesh.position.y = -0.56;
      }
      slot.tracerMesh.visible = true;
    } else {
      slot.bulletVisual = null;
      slot.tracerMesh.visible = false;
      slot.fallbackMesh.geometry = isOrb ? this.orbGeo : this.bulletFallbackGeo;
      (slot.fallbackMesh.material as THREE.MeshBasicMaterial).color.setHex(opts.colorHex);
      if (isOrb) {
        slot.fallbackMesh.scale.setScalar(1.55);
      } else if (opts.style === "sniper") {
        slot.fallbackMesh.scale.set(0.95, 3.0, 0.95);
      } else {
        slot.fallbackMesh.scale.set(1, 1.15, 1);
      }
      slot.fallbackMesh.visible = true;
    }

    slot.root.position.copy(slot.pos);
    if (!isOrb) {
      this.tmpDir.copy(opts.direction).normalize();
      slot.root.quaternion.setFromUnitVectors(this.upVec, this.tmpDir);
    } else {
      slot.root.quaternion.identity();
    }
    slot.root.visible = true;
  }

  spawnImpactBurst(pos: THREE.Vector3, colorHex: number, count = 6): void {
    const capped = this.isLowQuality ? Math.max(3, Math.round(count * 0.6)) : count;
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.active) continue;
      s.active = true;
      s.life = 0;
      s.maxLife = 0.22 + Math.random() * 0.2;
      s.pos.copy(pos);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.5;
      s.vel.set(Math.cos(ang) * spd, 2.0 + Math.random() * 4.5, Math.sin(ang) * spd);
      (s.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      s.mesh.position.copy(pos);
      s.mesh.scale.setScalar(0.8 + Math.random() * 0.7);
      s.mesh.visible = true;
      spawned += 1;
      if (spawned >= capped) break;
    }
  }

  update(
    dt: number,
    arena: ArenaEnvironment,
    enemies: readonly ProjectileHitTarget[],
    playerPos: THREE.Vector3,
    onEnemyHit: (enemyId: number, damage: number, hitPos: THREE.Vector3, splashRadius: number, colorHex: number) => void,
    onPlayerHit: (damage: number, hitPos: THREE.Vector3) => void,
  ): void {
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleFlash.visible = false;
      } else {
        this.muzzleFlash.scale.multiplyScalar(0.88);
      }
    }

    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.releaseProjectile(p);
        continue;
      }

      p.pos.addScaledVector(p.vel, dt);
      p.root.position.copy(p.pos);
      if (p.bulletVisual) {
        p.spinAngle += dt * 26;
        p.bulletVisual.rotation.y = p.spinAngle;
      }

      // Arena wall / cover hit
      if (arena.hitsObstacle(p.pos.x, p.pos.y, p.pos.z)) {
        this.spawnImpactBurst(p.pos, p.colorHex, 5);
        if (p.fromPlayer && p.splashRadius > 0) {
          onEnemyHit(-1, p.damage, p.pos, p.splashRadius, p.colorHex);
        }
        this.releaseProjectile(p);
        continue;
      }

      if (p.fromPlayer) {
        let hitTarget = false;
        for (const e of enemies) {
          if (!e.alive) continue;
          const dx = p.pos.x - e.pos.x;
          const dz = p.pos.z - e.pos.z;
          const hitR = e.radius + 0.28;
          if (
            dx * dx + dz * dz <= hitR * hitR &&
            p.pos.y >= e.pos.y - 0.15 &&
            p.pos.y <= e.pos.y + e.height + 0.35
          ) {
            onEnemyHit(e.id, p.damage, p.pos, p.splashRadius, p.colorHex);
            this.spawnImpactBurst(p.pos, p.colorHex, p.style === "sniper" ? 10 : 6);
            if (p.style !== "sniper") {
              hitTarget = true;
              break;
            }
          }
        }
        if (hitTarget) {
          this.releaseProjectile(p);
        }
      } else {
        const dx = p.pos.x - playerPos.x;
        const dz = p.pos.z - playerPos.z;
        const hitR = p.style === "boss_orb" ? 0.85 : 0.65;
        if (dx * dx + dz * dz <= hitR * hitR && Math.abs(p.pos.y - (playerPos.y + 1.1)) <= 1.25) {
          onPlayerHit(p.damage, p.pos);
          this.spawnImpactBurst(p.pos, 0xff2a42, 7);
          this.releaseProjectile(p);
        }
      }
    }

    for (const s of this.sparks) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.vel.y -= 13 * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.pos.y < 0.05) {
        s.pos.y = 0.05;
        s.vel.y *= -0.35;
      }
      s.mesh.position.copy(s.pos);
      const frac = 1 - s.life / s.maxLife;
      s.mesh.scale.setScalar(Math.max(0.05, frac));
    }

    for (const sl of this.slashes) {
      if (!sl.active) continue;
      sl.life += dt;
      if (sl.life >= sl.maxLife) {
        sl.active = false;
        sl.mesh.visible = false;
        continue;
      }
      const frac = 1 - sl.life / sl.maxLife;
      (sl.mesh.material as THREE.MeshBasicMaterial).opacity = frac * 0.9;
      sl.mesh.scale.multiplyScalar(1 + dt * 3.8);
    }
  }

  clearAll(): void {
    for (const p of this.projectiles) {
      if (p.active) this.releaseProjectile(p);
    }
    for (const s of this.sparks) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const sl of this.slashes) {
      sl.active = false;
      sl.mesh.visible = false;
    }
    this.muzzleFlash.visible = false;
  }

  dispose(): void {
    this.clearAll();
    this.bulletFallbackGeo.dispose();
    this.tracerGeo.dispose();
    this.orbGeo.dispose();
    this.sparkGeo.dispose();
    this.slashGeo.dispose();
    this.muzzleFlash.geometry.dispose();
    (this.muzzleFlash.material as THREE.Material).dispose();
    for (const p of this.projectiles) {
      (p.tracerMesh.material as THREE.Material).dispose();
      (p.fallbackMesh.material as THREE.Material).dispose();
    }
    for (const s of this.sparks) (s.mesh.material as THREE.Material).dispose();
    for (const sl of this.slashes) (sl.mesh.material as THREE.Material).dispose();
    for (const tpl of this.caliberTemplates.values()) {
      tpl.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            for (const val of Object.values(mat)) {
              if (val instanceof THREE.Texture) val.dispose();
            }
            mat.dispose();
          }
        }
      });
    }
    this.caliberTemplates.clear();
    this.caliberFreePool.clear();
    this.group.removeFromParent();
  }
}
