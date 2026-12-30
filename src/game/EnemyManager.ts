import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assetUrl } from "../lib/assetUrl";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { ArenaEnvironment } from "./ArenaEnvironment";
import type { CombatPool, ProjectileHitTarget } from "./CombatPool";

export type EnemyArchetype = "npc_1" | "npc_2" | "boss_level_1";

interface EnemyTemplate {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
}

export interface EnemyEntity extends ProjectileHitTarget {
  type: EnemyArchetype;
  displayName: string;
  isBoss: boolean;
  hp: number;
  maxHp: number;
  speed: number;
  scoreValue: number;
  attackCooldown: number;
  attackTimer: number;
  strafeDir: number;
  hitFlashTimer: number;
  deathTimer: number;
  yaw: number;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  animState: "idle" | "run" | "attack" | "death";
  materials: THREE.MeshStandardMaterial[];
  hpBarFill: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  auraRing?: THREE.Mesh;
}

export interface BossHudState {
  active: boolean;
  name: string;
  hp: number;
  maxHp: number;
}

const ARCHETYPE_CONFIG: Record<
  EnemyArchetype,
  {
    url: string;
    name: string;
    maxHp: number;
    speed: number;
    radius: number;
    height: number;
    score: number;
    isBoss: boolean;
  }
> = {
  npc_1: {
    url: assetUrl("/models/enemies/npc_1.glb"),
    name: "Spec-Ops Trooper",
    maxHp: 90,
    speed: 4.1,
    radius: 0.62,
    height: 1.78,
    score: 120,
    isBoss: false,
  },
  npc_2: {
    url: assetUrl("/models/enemies/npc_2.glb"),
    name: "Frost Warrior",
    maxHp: 145,
    speed: 5.0,
    radius: 0.72,
    height: 1.96,
    score: 200,
    isBoss: false,
  },
  boss_level_1: {
    url: assetUrl("/models/enemies/boss_level_1.glb"),
    name: "SHADOW CORE OVERLORD",
    maxHp: 680,
    speed: 3.7,
    radius: 1.08,
    height: 2.65,
    score: 1000,
    isBoss: true,
  },
};

export class EnemyManager {
  readonly group = new THREE.Group();
  readonly enemies: EnemyEntity[] = [];

  private readonly templates = new Map<EnemyArchetype, EnemyTemplate>();
  private readonly loader = new GLTFLoader();
  private nextId = 1;
  private readonly hpBarBgGeo = new THREE.PlaneGeometry(1.1, 0.12);
  private readonly hpBarFillGeo = new THREE.PlaneGeometry(1.06, 0.08);
  private readonly bossAuraGeo = new THREE.RingGeometry(1.15, 1.48, 32);
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpAimVec = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.group.name = "ArenaEnemies";
    scene.add(this.group);
  }

  async loadTemplates(isLowQuality = false): Promise<void> {
    const types: EnemyArchetype[] = ["npc_1", "npc_2", "boss_level_1"];
    await Promise.all(
      types.map(async (type) => {
        const cfg = ARCHETYPE_CONFIG[type];
        const gltf = await this.loader.loadAsync(cfg.url);
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = false;
            obj.castShadow = !isLowQuality;
            obj.receiveShadow = !isLowQuality;
          }
        });
        this.templates.set(type, {
          scene: gltf.scene,
          clips: gltf.animations,
        });
      }),
    );
  }

  spawnWave(waveNumber: number, playerPos: THREE.Vector3, arena: ArenaEnvironment): { label: string; isBossWave: boolean } {
    const spawnList: EnemyArchetype[] = [];
    let label = `WAVE ${waveNumber}`;
    let isBossWave = false;

    if (waveNumber === 1) {
      label = "WAVE 1 · LUNAR TROOPERS & FROST SCOUT";
      spawnList.push("npc_1", "npc_1", "npc_2");
    } else if (waveNumber === 2) {
      label = "WAVE 2 · FROST VANGUARD";
      spawnList.push("npc_1", "npc_1", "npc_2", "npc_2");
    } else if (waveNumber % 3 === 0) {
      label = `WAVE ${waveNumber} · BOSS: SHADOW CORE OVERLORD`;
      isBossWave = true;
      spawnList.push("boss_level_1", "npc_1", "npc_2");
    } else {
      label = `WAVE ${waveNumber} · LUNAR ASSAULT`;
      const count = Math.min(7, 3 + Math.floor(waveNumber * 0.7));
      for (let i = 0; i < count; i++) {
        spawnList.push(i % 2 === 0 ? "npc_1" : "npc_2");
      }
    }

    const hpScale = 1 + Math.max(0, waveNumber - 1) * 0.12;
    const total = spawnList.length;

    spawnList.forEach((type, idx) => {
      const angle = (idx / Math.max(total, 1)) * Math.PI * 2 + Math.random() * 0.35;
      const dist = type === "boss_level_1" ? 19.0 : 16.0 + (idx % 2) * 4.5;
      let sx = Math.cos(angle) * dist;
      let sz = Math.sin(angle) * dist;
      if (Math.hypot(sx - playerPos.x, sz - playerPos.z) < 11.5) {
        sx = -playerPos.x * 0.85;
        sz = -playerPos.z * 0.85;
      }
      sx = Math.max(-23.5, Math.min(23.5, sx));
      sz = Math.max(-23.5, Math.min(23.5, sz));
      const sy = arena.getGroundHeight(sx, sz);
      this.spawnOne(type, sx, sy, sz, hpScale);
    });

    return { label, isBossWave };
  }

  private spawnOne(type: EnemyArchetype, x: number, y: number, z: number, hpScale: number): void {
    const tpl = this.templates.get(type);
    if (!tpl) return;
    const cfg = ARCHETYPE_CONFIG[type];

    const root = new THREE.Group();
    root.position.set(x, y, z);

    const clonedModel = SkeletonUtils.clone(tpl.scene);
    const materials: THREE.MeshStandardMaterial[] = [];
    clonedModel.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        // Clone materials per enemy so individual hit flashes never tint other enemies!
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => m.clone());
          for (const m of obj.material) {
            if (m instanceof THREE.MeshStandardMaterial) materials.push(m);
          }
        } else if (obj.material) {
          obj.material = obj.material.clone();
          if (obj.material instanceof THREE.MeshStandardMaterial) {
            materials.push(obj.material);
          }
        }
      }
    });
    root.add(clonedModel);

    // Floating world health bar above head
    const hpBarBg = new THREE.Mesh(
      this.hpBarBgGeo,
      new THREE.MeshBasicMaterial({ color: 0x0a0912, transparent: true, opacity: 0.78 }),
    );
    hpBarBg.position.set(0, cfg.height + 0.32, 0);
    root.add(hpBarBg);

    const hpBarFill = new THREE.Mesh(
      this.hpBarFillGeo,
      new THREE.MeshBasicMaterial({ color: cfg.isBoss ? 0xff2a42 : type === "npc_2" ? 0x2ce6ff : 0xff9f43 }),
    );
    hpBarFill.position.set(0, cfg.height + 0.32, 0.01);
    root.add(hpBarFill);

    let auraRing: THREE.Mesh | undefined;
    if (cfg.isBoss) {
      auraRing = new THREE.Mesh(
        this.bossAuraGeo,
        new THREE.MeshBasicMaterial({
          color: 0xff2a42,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        }),
      );
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.04;
      root.add(auraRing);
    }

    const mixer = new THREE.AnimationMixer(clonedModel);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of tpl.clips) {
      actions.set(clip.name.toLowerCase(), mixer.clipAction(clip));
    }

    const maxHp = Math.round(cfg.maxHp * hpScale);
    const entity: EnemyEntity = {
      id: this.nextId++,
      type,
      displayName: cfg.name,
      isBoss: cfg.isBoss,
      pos: new THREE.Vector3(x, y, z),
      radius: cfg.radius,
      height: cfg.height,
      alive: true,
      hp: maxHp,
      maxHp,
      speed: cfg.speed,
      scoreValue: cfg.score,
      attackCooldown: cfg.isBoss ? 1.85 : type === "npc_1" ? 1.55 : 1.05,
      attackTimer: 0.6 + Math.random() * 0.7,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      hitFlashTimer: 0,
      deathTimer: 0,
      yaw: 0,
      root,
      mixer,
      actions,
      animState: "idle",
      materials,
      hpBarFill,
      hpBarBg,
      auraRing,
    };

    this.playEnemyAnim(entity, "run", true);
    this.group.add(root);
    this.enemies.push(entity);
  }

  private playEnemyAnim(e: EnemyEntity, state: EnemyEntity["animState"], force = false): void {
    if (!force && e.animState === state) return;
    const next = e.actions.get(state) ?? e.actions.get("idle");
    const prev = e.actions.get(e.animState);
    if (!next) return;

    next.enabled = true;
    next.reset();
    if (state === "death") {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else if (state === "attack") {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = false;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = false;
    }

    if (prev && prev !== next) {
      next.crossFadeFrom(prev, 0.14, false);
    }
    next.play();
    e.animState = state;
  }

  applyDamage(
    targetId: number,
    damage: number,
    hitPos: THREE.Vector3,
    splashRadius: number,
    onKill: (enemy: EnemyEntity) => void,
  ): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      let hit = e.id === targetId;
      let dmg = damage;
      if (!hit && splashRadius > 0) {
        const dist = Math.hypot(e.pos.x - hitPos.x, e.pos.z - hitPos.z);
        if (dist <= splashRadius + e.radius) {
          hit = true;
          dmg = Math.round(damage * Math.max(0.45, 1 - dist / (splashRadius + e.radius + 0.5)));
        }
      }
      if (!hit) continue;

      e.hp = Math.max(0, e.hp - dmg);
      e.hitFlashTimer = 0.13;
      const frac = Math.max(0.001, e.hp / e.maxHp);
      e.hpBarFill.scale.x = frac;
      e.hpBarFill.position.x = -(1 - frac) * 0.53;

      if (e.hp <= 0) {
        e.alive = false;
        e.deathTimer = 1.65;
        e.hpBarBg.visible = false;
        e.hpBarFill.visible = false;
        if (e.auraRing) e.auraRing.visible = false;
        this.playEnemyAnim(e, "death", true);
        onKill(e);
      }
    }
  }

  getLivingCount(): number {
    let n = 0;
    for (const e of this.enemies) {
      if (e.alive) n += 1;
    }
    return n;
  }

  getBossHudState(): BossHudState {
    const boss = this.enemies.find((e) => e.isBoss && e.alive);
    if (!boss) {
      return { active: false, name: "", hp: 0, maxHp: 1 };
    }
    return {
      active: true,
      name: boss.displayName,
      hp: boss.hp,
      maxHp: boss.maxHp,
    };
  }

  findNearestLiving(origin: THREE.Vector3, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDistSq = maxRange * maxRange;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - origin.x;
      const dz = e.pos.z - origin.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    arena: ArenaEnvironment,
    combatPool: CombatPool,
    onPlayerMeleeHit: (damage: number, hitPos: THREE.Vector3, isBoss: boolean) => void,
    onEnemyShoot?: (isBoss: boolean) => void,
  ): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.mixer.update(dt);

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        for (const m of e.materials) {
          m.emissive.setHex(e.hitFlashTimer > 0 ? 0xff4255 : 0x000000);
          m.emissiveIntensity = e.hitFlashTimer > 0 ? 0.72 : 0;
        }
      }

      if (!e.alive) {
        e.deathTimer -= dt;
        if (e.deathTimer < 0.45) {
          e.root.position.y -= dt * 1.4;
        }
        if (e.deathTimer <= 0) {
          this.removeEnemyAt(i);
        }
        continue;
      }

      // Billboard floating HP bar toward camera
      e.hpBarBg.lookAt(cameraPos);
      e.hpBarFill.lookAt(cameraPos);

      if (e.auraRing) {
        e.auraRing.rotation.z = elapsed * 1.8;
        const pulse = 1 + Math.sin(elapsed * 4.5) * 0.1;
        e.auraRing.scale.setScalar(pulse);
      }

      const toPlayerX = playerPos.x - e.pos.x;
      const toPlayerZ = playerPos.z - e.pos.z;
      const dist = Math.hypot(toPlayerX, toPlayerZ);
      const nx = dist > 1e-4 ? toPlayerX / dist : 0;
      const nz = dist > 1e-4 ? toPlayerZ / dist : 1;

      e.yaw = Math.atan2(nx, nz);
      e.root.rotation.y = e.yaw;

      e.attackTimer -= dt;

      if (e.type === "npc_1") {
        // Spec-Ops Trooper: keeps mid-range 8..13m, strafes & shoots crimson energy bursts
        let moveX = 0;
        let moveZ = 0;
        if (dist > 11.5) {
          moveX = nx;
          moveZ = nz;
        } else if (dist < 6.0) {
          moveX = -nx * 0.7 + -nz * e.strafeDir * 0.6;
          moveZ = -nz * 0.7 + nx * e.strafeDir * 0.6;
        } else {
          moveX = -nz * e.strafeDir * 0.65;
          moveZ = nx * e.strafeDir * 0.65;
        }
        e.pos.x += moveX * e.speed * dt;
        e.pos.z += moveZ * e.speed * dt;

        if (e.attackTimer <= 0 && dist < 24) {
          e.attackTimer = e.attackCooldown + Math.random() * 0.35;
          this.playEnemyAnim(e, "attack", true);
          onEnemyShoot?.(false);
          this.tmpVec.set(e.pos.x + nx * 0.7, e.pos.y + 1.32, e.pos.z + nz * 0.7);
          this.tmpAimVec
            .set(playerPos.x - this.tmpVec.x, playerPos.y + 1.12 - this.tmpVec.y, playerPos.z - this.tmpVec.z)
            .normalize();
          combatPool.spawnProjectile({
            fromPlayer: false,
            style: "enemy_bolt",
            origin: this.tmpVec,
            direction: this.tmpAimVec,
            speed: 17.5,
            damage: 9,
            range: 28,
            splashRadius: 0,
            colorHex: 0xff3b5c,
          });
        } else if (e.attackTimer < e.attackCooldown - 0.55) {
          this.playEnemyAnim(e, "run");
        }
      } else if (e.type === "npc_2") {
        // Frost Warrior: charges straight at REX for heavy melee sword cleave!
        if (dist > 2.25) {
          e.pos.x += nx * e.speed * dt;
          e.pos.z += nz * e.speed * dt;
          if (e.attackTimer < e.attackCooldown - 0.55) {
            this.playEnemyAnim(e, "run");
          }
        } else if (e.attackTimer <= 0) {
          e.attackTimer = e.attackCooldown;
          this.playEnemyAnim(e, "attack", true);
          combatPool.spawnSlashWave(e.pos, e.yaw, 0x2ce6ff, 0.9);
          onPlayerMeleeHit(14, playerPos, false);
        }
      } else {
        // SHADOW CORE OVERLORD (Level 1 Boss!): advances steadily + fires 5-orb radial plasma salvos + close shockwave!
        if (dist > 7.5) {
          e.pos.x += nx * e.speed * dt;
          e.pos.z += nz * e.speed * dt;
          if (e.attackTimer < e.attackCooldown - 0.65) {
            this.playEnemyAnim(e, "run");
          }
        } else {
          // Orbit menace near mid-close range
          e.pos.x += (-nz * e.strafeDir * 0.55 + nx * 0.25) * e.speed * dt;
          e.pos.z += (nx * e.strafeDir * 0.55 + nz * 0.25) * e.speed * dt;
        }

        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackCooldown;
          this.playEnemyAnim(e, "attack", true);
          if (dist < 3.4) {
            combatPool.spawnSlashWave(e.pos, e.yaw, 0xff2a42, 1.55);
            onPlayerMeleeHit(20, playerPos, true);
          } else {
            onEnemyShoot?.(true);
            // 5-orb fan spread from Shadow Boss chest reactor!
            const baseYaw = Math.atan2(nx, nz);
            const spreadAngles = [-0.36, -0.18, 0, 0.18, 0.36];
            const dyAim = (playerPos.y + 1.15 - (e.pos.y + 1.75)) / Math.max(dist, 3);
            for (const offset of spreadAngles) {
              const a = baseYaw + offset;
              this.tmpVec.set(e.pos.x + Math.sin(a) * 1.1, e.pos.y + 1.75, e.pos.z + Math.cos(a) * 1.1);
              this.tmpAimVec.set(Math.sin(a), dyAim, Math.cos(a)).normalize();
              combatPool.spawnProjectile({
                fromPlayer: false,
                style: "boss_orb",
                origin: this.tmpVec,
                direction: this.tmpAimVec,
                speed: 15,
                damage: 12,
                range: 34,
                splashRadius: 0,
                colorHex: 0xb85cff,
              });
            }
          }
        }
      }

      // Soft separation between enemies so they never stack inside one point
      for (const other of this.enemies) {
        if (other === e || !other.alive) continue;
        const sx = e.pos.x - other.pos.x;
        const sz = e.pos.z - other.pos.z;
        const minSep = e.radius + other.radius + 0.25;
        const dSq = sx * sx + sz * sz;
        if (dSq > 1e-5 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 0.5;
          e.pos.x += (sx / d) * push;
          e.pos.z += (sz / d) * push;
        }
      }

      arena.resolveMovement(e.pos, e.radius);
      e.root.position.set(e.pos.x, e.pos.y, e.pos.z);
    }
  }

  private removeEnemyAt(index: number): void {
    const [e] = this.enemies.splice(index, 1);
    if (!e) return;
    e.mixer.stopAllAction();
    e.mixer.uncacheRoot(e.root);
    for (const m of e.materials) m.dispose();
    (e.hpBarBg.material as THREE.Material).dispose();
    (e.hpBarFill.material as THREE.Material).dispose();
    if (e.auraRing) (e.auraRing.material as THREE.Material).dispose();
    e.root.removeFromParent();
  }

  clearAll(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      this.removeEnemyAt(i);
    }
  }

  dispose(): void {
    this.clearAll();
    this.hpBarBgGeo.dispose();
    this.hpBarFillGeo.dispose();
    this.bossAuraGeo.dispose();

    for (const tpl of this.templates.values()) {
      tpl.scene.traverse((obj) => {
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
    this.templates.clear();
    this.group.removeFromParent();
  }
}
