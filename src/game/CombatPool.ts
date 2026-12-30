import * as THREE from "three";
import type { ArenaEnvironment } from "./ArenaEnvironment";
import type { WeaponFireStyle } from "./weaponsData";

export interface ActiveProjectile {
  active: boolean;
  fromPlayer: boolean;
  style: WeaponFireStyle | "enemy_bolt" | "boss_orb";
  damage: number;
  splashRadius: number;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Mesh;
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

const MAX_PROJECTILES = 96;
const MAX_SPARKS = 80;
const MAX_SLASHES = 10;

export class CombatPool {
  readonly group = new THREE.Group();
  readonly projectiles: ActiveProjectile[] = [];
  private readonly sparks: ActiveSpark[] = [];
  private readonly slashes: ActiveSlash[] = [];

  private readonly bulletGeo = new THREE.CapsuleGeometry(0.05, 0.42, 4, 6);
  private readonly orbGeo = new THREE.SphereGeometry(0.24, 10, 10);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.08, 0);
  private readonly slashGeo = new THREE.RingGeometry(1.1, 2.35, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);

  private readonly muzzleFlash: THREE.Mesh;
  private muzzleTimer = 0;

  private readonly tmpDir = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.group.name = "CombatPool";

    // Pre-allocate projectiles (ZERO runtime GC!)
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
      const mesh = new THREE.Mesh(this.bulletGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        style: "bullet",
        damage: 20,
        splashRadius: 0,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        mesh,
      });
    }

    // Pre-allocate hit sparks
    for (let i = 0; i < MAX_SPARKS; i++) {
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

    // Pre-allocate Claymore / AoE shockwave arcs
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

    // Reusable muzzle flash orb
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfff0aa,
      transparent: true,
      opacity: 0.9,
    });
    this.muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), flashMat);
    this.muzzleFlash.visible = false;
    this.group.add(this.muzzleFlash);

    scene.add(this.group);
  }

  triggerMuzzleFlash(worldPos: THREE.Vector3, colorHex: number): void {
    this.muzzleFlash.position.copy(worldPos);
    (this.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    this.muzzleFlash.scale.setScalar(1.1);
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

    slot.active = true;
    slot.fromPlayer = opts.fromPlayer;
    slot.style = opts.style;
    slot.damage = opts.damage;
    slot.splashRadius = opts.splashRadius;
    slot.life = 0;
    slot.maxLife = Math.max(0.2, opts.range / Math.max(opts.speed, 1));
    slot.pos.copy(opts.origin);
    slot.vel.copy(opts.direction).normalize().multiplyScalar(opts.speed);

    const isOrb = opts.style === "staff_orb" || opts.style === "boss_orb";
    slot.mesh.geometry = isOrb ? this.orbGeo : this.bulletGeo;
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(opts.colorHex);

    if (opts.style === "sniper") {
      slot.mesh.scale.set(0.95, 3.2, 0.95);
    } else if (opts.style === "arrow") {
      slot.mesh.scale.set(0.7, 2.2, 0.7);
    } else if (opts.style === "staff_orb") {
      slot.mesh.scale.setScalar(1.25);
    } else if (opts.style === "boss_orb") {
      slot.mesh.scale.setScalar(1.55);
    } else if (opts.style === "enemy_bolt") {
      slot.mesh.scale.set(1.3, 1.3, 1.3);
    } else {
      slot.mesh.scale.set(1, 1.15, 1);
    }

    slot.mesh.position.copy(slot.pos);
    if (!isOrb) {
      this.tmpDir.copy(opts.direction).normalize();
      slot.mesh.quaternion.setFromUnitVectors(this.upVec, this.tmpDir);
    }
    slot.mesh.visible = true;
  }

  spawnImpactBurst(pos: THREE.Vector3, colorHex: number, count = 6): void {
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
      if (spawned >= count) break;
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
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      const colorHex = (p.mesh.material as THREE.MeshBasicMaterial).color.getHex();

      // Arena wall / cover pillar hit
      if (arena.hitsObstacle(p.pos.x, p.pos.y, p.pos.z)) {
        this.spawnImpactBurst(p.pos, colorHex, 5);
        if (p.fromPlayer && p.splashRadius > 0) {
          onEnemyHit(-1, p.damage, p.pos, p.splashRadius, colorHex);
        }
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      if (p.fromPlayer) {
        let hitTarget = false;
        for (const e of enemies) {
          if (!e.alive) continue;
          const dx = p.pos.x - e.pos.x;
          const dz = p.pos.z - e.pos.z;
          const hitR = e.radius + (p.style === "staff_orb" ? 0.48 : 0.28);
          if (
            dx * dx + dz * dz <= hitR * hitR &&
            p.pos.y >= e.pos.y - 0.15 &&
            p.pos.y <= e.pos.y + e.height + 0.35
          ) {
            onEnemyHit(e.id, p.damage, p.pos, p.splashRadius, colorHex);
            this.spawnImpactBurst(p.pos, colorHex, p.style === "sniper" || p.style === "staff_orb" ? 10 : 6);
            // Sniper rails pierce cleanly through soft targets!
            if (p.style !== "sniper") {
              hitTarget = true;
              break;
            }
          }
        }
        if (hitTarget) {
          p.active = false;
          p.mesh.visible = false;
        }
      } else {
        // Enemy bolt / boss orb vs REX (respecting Moon crater terrain elevation)
        const dx = p.pos.x - playerPos.x;
        const dz = p.pos.z - playerPos.z;
        const hitR = p.style === "boss_orb" ? 0.85 : 0.65;
        if (dx * dx + dz * dz <= hitR * hitR && Math.abs(p.pos.y - (playerPos.y + 1.1)) <= 1.25) {
          onPlayerHit(p.damage, p.pos);
          this.spawnImpactBurst(p.pos, 0xff2a42, 7);
          p.active = false;
          p.mesh.visible = false;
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
      p.active = false;
      p.mesh.visible = false;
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
    this.bulletGeo.dispose();
    this.orbGeo.dispose();
    this.sparkGeo.dispose();
    this.slashGeo.dispose();
    this.muzzleFlash.geometry.dispose();
    (this.muzzleFlash.material as THREE.Material).dispose();
    for (const p of this.projectiles) (p.mesh.material as THREE.Material).dispose();
    for (const s of this.sparks) (s.mesh.material as THREE.Material).dispose();
    for (const sl of this.slashes) (sl.mesh.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
