import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { assetUrl } from "../lib/assetUrl";
import type { ArenaEnvironment } from "./ArenaEnvironment";
import type { CombatPool, ProjectileHitTarget } from "./CombatPool";
import { SCOPE_URLS, WEAPON_BY_ID, type WeaponId } from "./weaponsData";

export type EnemyArchetype = "npc_1" | "boss_level_1";

export type NpcTacticalRole = "rifleman" | "rusher" | "breacher" | "marksman" | "captain";

type NpcAiState = "engage" | "flank" | "take_cover" | "peek";

type BossAiState = "pursue" | "block" | "melee_combo" | "smash" | "leap_attack" | "jump";

interface EnemyTemplate {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
}

export interface EnemyEntity extends ProjectileHitTarget {
  type: EnemyArchetype;
  role: NpcTacticalRole;
  weaponId: WeaponId;
  displayName: string;
  isBoss: boolean;
  isCaptain: boolean; // High-Value Target: eliminating Captain early triggers Less-Kills Precision Wave Clear!
  hp: number;
  maxHp: number;
  speed: number;
  scoreValue: number;
  attackCooldown: number;
  attackTimer: number;
  strafeDir: number;
  flankAngle: number;
  aiState: NpcAiState;
  aiTimer: number;
  losTimer: number;
  hasLos: boolean;
  burstLeft: number;
  coverDirX: number;
  coverDirZ: number;
  // Boss state machine fields
  bossState: BossAiState;
  bossStateTimer: number;
  bossBlocking: boolean;
  bossActionHitApplied: boolean;
  bossJumpVelY: number;
  bossLeapDirX: number;
  bossLeapDirZ: number;
  hitFlashTimer: number;
  deathTimer: number;
  yaw: number;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  animState: string;
  materials: THREE.MeshStandardMaterial[];
  hpBarFill: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  auraRing?: THREE.Mesh;
  gunMuzzle?: THREE.Object3D;
}

export interface BossHudState {
  active: boolean;
  name: string;
  hp: number;
  maxHp: number;
  blocking: boolean;
  actionLabel: string;
}

export interface WaveSpawnInfo {
  label: string;
  isBossWave: boolean;
  totalEnemies: number;
  hasCaptain: boolean;
}

/** Slightly larger NPC scale (~2.12m) & HUGE Dust2-proportioned Boss VORGULTH (~4.45m)! */
const NPC_VISUAL_SCALE = 1.16;
const BOSS_VISUAL_SCALE = 2.35;

const NPC_WEAPON_LOADOUTS: Record<
  NpcTacticalRole,
  {
    name: string;
    weapons: WeaponId[];
    hp: number;
    speed: number;
    preferredMin: number;
    preferredMax: number;
    cooldown: number;
    burstSize: number;
    damage: number;
    projSpeed: number;
    spread: number;
    pellets: number;
    colorHex: number;
  }
> = {
  rifleman: {
    name: "Dust2 Rifleman",
    weapons: ["assault_ak", "assault_m4", "scar_l"],
    hp: 105,
    speed: 4.5,
    preferredMin: 9.5,
    preferredMax: 18.5,
    cooldown: 1.35,
    burstSize: 3,
    damage: 8,
    projSpeed: 24,
    spread: 0.055,
    pellets: 1,
    colorHex: 0xff6b35,
  },
  rusher: {
    name: "SMG Flanker",
    weapons: ["smg"],
    hp: 95,
    speed: 5.45,
    preferredMin: 5.0,
    preferredMax: 11.5,
    cooldown: 0.95,
    burstSize: 4,
    damage: 6,
    projSpeed: 25,
    spread: 0.075,
    pellets: 1,
    colorHex: 0x2ce6ff,
  },
  breacher: {
    name: "Shotgun Breacher",
    weapons: ["shotgun"],
    hp: 130,
    speed: 5.15,
    preferredMin: 3.8,
    preferredMax: 8.5,
    cooldown: 1.65,
    burstSize: 1,
    damage: 6,
    projSpeed: 24,
    spread: 0.14,
    pellets: 4,
    colorHex: 0xff3b5c,
  },
  marksman: {
    name: "AWM Marksman",
    weapons: ["sniper"],
    hp: 92,
    speed: 3.9,
    preferredMin: 18.0,
    preferredMax: 34.0,
    cooldown: 2.35,
    burstSize: 1,
    damage: 19,
    projSpeed: 42,
    spread: 0.018,
    pellets: 1,
    colorHex: 0x5ef2ff,
  },
  captain: {
    name: "SQUAD CAPTAIN (HVT)",
    weapons: ["scar_l", "assault_ak"],
    hp: 155,
    speed: 4.85,
    preferredMin: 10.5,
    preferredMax: 19.0,
    cooldown: 1.25,
    burstSize: 3,
    damage: 10,
    projSpeed: 26,
    spread: 0.04,
    pellets: 1,
    colorHex: 0xffd24d,
  },
};

const NPC_GUN_IDS: readonly WeaponId[] = ["assault_ak", "assault_m4", "scar_l", "smg", "shotgun", "sniper"];

export class EnemyManager {
  readonly group = new THREE.Group();
  readonly enemies: EnemyEntity[] = [];

  private readonly templates = new Map<EnemyArchetype, EnemyTemplate>();
  private readonly npcGunTemplates = new Map<WeaponId, THREE.Object3D>();
  private readonly loader = new GLTFLoader();
  private nextId = 1;

  private readonly hpBarBgGeo = new THREE.PlaneGeometry(1.18, 0.13);
  private readonly hpBarFillGeo = new THREE.PlaneGeometry(1.14, 0.09);
  private readonly hpBarBgMat = new THREE.MeshBasicMaterial({ color: 0x0a0912, transparent: true, opacity: 0.8 });
  private readonly captainRingGeo = new THREE.RingGeometry(0.75, 0.98, 24);
  private readonly bossAuraGeo = new THREE.RingGeometry(1.75, 2.28, 32);

  // Pre-allocated scratch vectors (ZERO GC allocations inside AI loop!)
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpAimVec = new THREE.Vector3();
  private readonly tmpEyeA = new THREE.Vector3();
  private readonly tmpEyeB = new THREE.Vector3();
  private readonly tmpProbe = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.group.name = "ArenaEnemies";
    scene.add(this.group);
  }

  async loadTemplates(isLowQuality = false): Promise<void> {
    const scopeCache = new Map<string, THREE.Object3D>();

    await Promise.all([
      // 1) Load NPC 1 & New Animated Boss VORGULTH (NPC 2 removed!)
      ...(["npc_1", "boss_level_1"] as EnemyArchetype[]).map(async (type) => {
        const url =
          type === "npc_1" ? assetUrl("/models/enemies/npc_1.glb") : assetUrl("/models/enemies/boss_level_1.glb");
        const gltf = await this.loader.loadAsync(url);
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = false;
            obj.castShadow = !isLowQuality;
            obj.receiveShadow = !isLowQuality;
          }
        });
        this.templates.set(type, { scene: gltf.scene, clips: gltf.animations });
      }),
      // 2) Preload scopes for NPC variety weapons
      ...(Object.entries(SCOPE_URLS) as Array<[string, string]>).map(async ([k, u]) => {
        try {
          const g = await this.loader.loadAsync(u);
          g.scene.traverse((c) => {
            if (c instanceof THREE.Mesh) {
              c.frustumCulled = true;
              c.castShadow = false;
            }
          });
          scopeCache.set(k, g.scene);
        } catch {
          // non-fatal
        }
      }),
    ]);

    // 3) Preload all 6 variety guns for NPC 1 with their real 3D scopes mounted!
    await Promise.all(
      NPC_GUN_IDS.map(async (wId) => {
        try {
          const def = WEAPON_BY_ID[wId];
          const gltf = await this.loader.loadAsync(def.modelUrl);
          const gun = gltf.scene;
          gun.traverse((c) => {
            if (c instanceof THREE.Mesh) {
              c.frustumCulled = true;
              c.castShadow = false;
            }
          });
          if (def.scopeType !== "none") {
            const sc = scopeCache.get(def.scopeType);
            if (sc) {
              const sInst = sc.clone(true);
              sInst.position.set(def.scopeOffset[0], def.scopeOffset[1], def.scopeOffset[2]);
              sInst.scale.setScalar(def.scopeScale * 0.92);
              gun.add(sInst);
            }
          }
          this.npcGunTemplates.set(wId, gun);
        } catch {
          // non-fatal
        }
      }),
    );
  }

  /**
   * 5-Wave Campaign Structure:
   * - Waves 1..4: High-IQ Tactical NPC 1 Squads (variety guns + 1 Gold Squad Captain HVT for Less-Kills Coin Bonus!)
   * - Wave 5 (FINAL WAVE): HUGE Animated VORGULTH Boss + 2 Elite Escorts!
   * - Wave 6+ (Endless): Escalating elite squads & boss rematches!
   */
  spawnWave(waveNumber: number, playerPos: THREE.Vector3, arena: ArenaEnvironment): WaveSpawnInfo {
    let label = `WAVE ${waveNumber} / 5`;
    let isBossWave = false;
    let hasCaptain = false;

    const specs: Array<{ type: EnemyArchetype; role: NpcTacticalRole }> = [];

    if (waveNumber === 1) {
      label = "WAVE 1 / 5 · DUST2 RECON SQUAD";
      hasCaptain = true;
      specs.push(
        { type: "npc_1", role: "captain" },
        { type: "npc_1", role: "rifleman" },
        { type: "npc_1", role: "rusher" },
        { type: "npc_1", role: "rifleman" },
      );
    } else if (waveNumber === 2) {
      label = "WAVE 2 / 5 · DUST2 BREACH TEAM";
      hasCaptain = true;
      specs.push(
        { type: "npc_1", role: "captain" },
        { type: "npc_1", role: "breacher" },
        { type: "npc_1", role: "rusher" },
        { type: "npc_1", role: "rifleman" },
        { type: "npc_1", role: "marksman" },
      );
    } else if (waveNumber === 3) {
      label = "WAVE 3 / 5 · MARKSMEN & ASSAULT";
      hasCaptain = true;
      specs.push(
        { type: "npc_1", role: "captain" },
        { type: "npc_1", role: "marksman" },
        { type: "npc_1", role: "marksman" },
        { type: "npc_1", role: "breacher" },
        { type: "npc_1", role: "rifleman" },
        { type: "npc_1", role: "rusher" },
      );
    } else if (waveNumber === 4) {
      label = "WAVE 4 / 5 · ELITE DUST2 VANGUARD";
      hasCaptain = true;
      specs.push(
        { type: "npc_1", role: "captain" },
        { type: "npc_1", role: "breacher" },
        { type: "npc_1", role: "breacher" },
        { type: "npc_1", role: "marksman" },
        { type: "npc_1", role: "rifleman" },
        { type: "npc_1", role: "rifleman" },
        { type: "npc_1", role: "rusher" },
      );
    } else if (waveNumber === 5 || waveNumber % 5 === 0) {
      label =
        waveNumber === 5
          ? "FINAL WAVE 5 / 5 · VORGULTH THE PLAGUEBELLY"
          : `WAVE ${waveNumber} · VORGULTH REMATCH`;
      isBossWave = true;
      specs.push(
        { type: "boss_level_1", role: "captain" },
        { type: "npc_1", role: "rifleman" },
        { type: "npc_1", role: "marksman" },
      );
    } else {
      label = `ENDLESS WAVE ${waveNumber} · DUST2 ELITES`;
      hasCaptain = true;
      specs.push({ type: "npc_1", role: "captain" });
      const roles: NpcTacticalRole[] = ["rifleman", "breacher", "rusher", "marksman"];
      const extra = Math.min(7, 4 + Math.floor((waveNumber - 5) * 0.6));
      for (let i = 0; i < extra; i++) {
        specs.push({ type: "npc_1", role: roles[i % roles.length] });
      }
    }

    const hpScale = 1 + Math.max(0, waveNumber - 1) * 0.1;

    specs.forEach((spec, idx) => {
      const sp = arena.getRandomSpawnPoint(
        playerPos,
        spec.type === "boss_level_1" ? 18 : 13,
        42,
        idx * 4 + waveNumber * 2,
      );
      this.spawnOne(spec.type, spec.role, sp.x, sp.y, sp.z, hpScale, idx, specs.length);
    });

    return {
      label,
      isBossWave,
      totalEnemies: specs.length,
      hasCaptain,
    };
  }

  private spawnOne(
    type: EnemyArchetype,
    role: NpcTacticalRole,
    x: number,
    y: number,
    z: number,
    hpScale: number,
    squadIndex: number,
    squadCount: number,
  ): void {
    const tpl = this.templates.get(type);
    if (!tpl) return;

    const isBoss = type === "boss_level_1";
    const roleCfg = NPC_WEAPON_LOADOUTS[role];
    const weaponId = roleCfg.weapons[squadIndex % roleCfg.weapons.length];

    const root = new THREE.Group();
    root.position.set(x, y, z);

    const clonedModel = SkeletonUtils.clone(tpl.scene);
    clonedModel.scale.setScalar(isBoss ? BOSS_VISUAL_SCALE : NPC_VISUAL_SCALE);

    const materials: THREE.MeshStandardMaterial[] = [];
    clonedModel.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => m.clone());
          for (const m of obj.material) {
            if (m instanceof THREE.MeshStandardMaterial) {
              if (isBoss) {
                m.roughness = Math.min(m.roughness, 0.72);
                m.metalness = Math.min(m.metalness, 0.28);
                m.emissive.setHex(0x281814);
                m.emissiveIntensity = 0.32;
              }
              materials.push(m);
            }
          }
        } else if (obj.material) {
          obj.material = obj.material.clone();
          if (obj.material instanceof THREE.MeshStandardMaterial) {
            if (isBoss) {
              obj.material.roughness = Math.min(obj.material.roughness, 0.72);
              obj.material.metalness = Math.min(obj.material.metalness, 0.28);
              obj.material.emissive.setHex(0x281814);
              obj.material.emissiveIntensity = 0.32;
            }
            materials.push(obj.material);
          }
        }
      }
    });
    root.add(clonedModel);

    // Mount variety weapon directly onto NPC 1's ForeArm.R bone!
    let gunMuzzle: THREE.Object3D | undefined;
    if (!isBoss) {
      const gunTpl = this.npcGunTemplates.get(weaponId) ?? this.npcGunTemplates.get("assault_ak");
      if (gunTpl) {
        let forearmR: THREE.Object3D | null = null;
        clonedModel.traverse((obj) => {
          if (obj.name === "ForeArm.R" || obj.name === "ForeArm_R") {
            forearmR = obj;
          }
        });
        const gunInst = gunTpl.clone(true);
        gunInst.scale.setScalar(0.95);
        const wDef = WEAPON_BY_ID[weaponId];
        gunMuzzle = new THREE.Object3D();
        gunMuzzle.position.set(wDef.muzzleOffset[0], wDef.muzzleOffset[1], wDef.muzzleOffset[2]);
        gunInst.add(gunMuzzle);
        if (forearmR) {
          gunInst.position.set(0, 0.292, 0);
          gunInst.rotation.set(-Math.PI / 2, 0, 0);
          (forearmR as THREE.Object3D).add(gunInst);
        } else {
          gunInst.position.set(-0.26, 1.44, 0.42);
          root.add(gunInst);
        }
      }
    }

    const height = isBoss ? 4.46 : 2.12;
    const radius = isBoss ? 1.65 : 0.7;

    const hpBarBg = new THREE.Mesh(this.hpBarBgGeo, this.hpBarBgMat);
    hpBarBg.position.set(0, height + (isBoss ? 0.52 : 0.34), 0);
    if (isBoss) hpBarBg.scale.set(2.1, 1.45, 1);
    root.add(hpBarBg);

    const barColor = isBoss ? 0xff2a42 : role === "captain" ? 0xffd24d : roleCfg.colorHex;
    const hpBarFill = new THREE.Mesh(this.hpBarFillGeo, new THREE.MeshBasicMaterial({ color: barColor }));
    hpBarFill.position.set(0, height + (isBoss ? 0.52 : 0.34), 0.015);
    if (isBoss) hpBarFill.scale.set(2.1, 1.45, 1);
    root.add(hpBarFill);

    let auraRing: THREE.Mesh | undefined;
    if (isBoss) {
      auraRing = new THREE.Mesh(
        this.bossAuraGeo,
        new THREE.MeshBasicMaterial({
          color: 0x7aff3b, // Plaguebelly toxic green-crimson aura!
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.76,
        }),
      );
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.06;
      root.add(auraRing);
    } else if (role === "captain") {
      // Gold HVT ground beacon so players can spot & assassinate the Captain for the Less-Kills Coin Bonus!
      auraRing = new THREE.Mesh(
        this.captainRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffd24d,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.82,
        }),
      );
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.05;
      root.add(auraRing);
    }

    const mixer = new THREE.AnimationMixer(clonedModel);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of tpl.clips) {
      actions.set(clip.name.toLowerCase(), mixer.clipAction(clip));
    }

    const maxHp = isBoss ? Math.round(1450 * (hpScale * 0.85)) : Math.round(roleCfg.hp * hpScale);
    const flankSpan = Math.PI * 0.85;
    const flankAngle =
      squadCount > 1 ? -flankSpan * 0.5 + (flankSpan * squadIndex) / (squadCount - 1) : 0;

    const entity: EnemyEntity = {
      id: this.nextId++,
      type,
      role,
      weaponId,
      displayName: isBoss ? "VORGULTH · PLAGUEBELLY DEVOURER" : `${roleCfg.name} (${WEAPON_BY_ID[weaponId].shortName})`,
      isBoss,
      isCaptain: !isBoss && role === "captain",
      pos: new THREE.Vector3(x, y, z),
      radius,
      height,
      alive: true,
      hp: maxHp,
      maxHp,
      speed: isBoss ? 4.4 : roleCfg.speed,
      scoreValue: isBoss ? 2000 : role === "captain" ? 300 : 140,
      attackCooldown: isBoss ? 2.1 : roleCfg.cooldown,
      attackTimer: 0.7 + Math.random() * 0.65,
      strafeDir: squadIndex % 2 === 0 ? 1 : -1,
      flankAngle,
      aiState: "engage",
      aiTimer: 1.8 + Math.random() * 1.4,
      losTimer: (squadIndex * 0.04) % 0.18, // staggered 6Hz LOS checks!
      hasLos: false,
      burstLeft: roleCfg.burstSize,
      coverDirX: 0,
      coverDirZ: 0,
      bossState: "pursue",
      bossStateTimer: 2.2,
      bossBlocking: false,
      bossActionHitApplied: false,
      bossJumpVelY: 0,
      bossLeapDirX: 0,
      bossLeapDirZ: 0,
      hitFlashTimer: 0,
      deathTimer: 0,
      yaw: 0,
      root,
      mixer,
      actions,
      animState: "",
      materials,
      hpBarFill,
      hpBarBg,
      auraRing,
      gunMuzzle,
    };

    this.playEnemyAnim(entity, isBoss ? "boss_run" : "run", true);
    this.group.add(root);
    this.enemies.push(entity);
  }

  private playEnemyAnim(e: EnemyEntity, state: string, force = false, timeScale = 1.0): void {
    if (!force && e.animState === state) return;
    const next =
      e.actions.get(state) ??
      e.actions.get(e.isBoss ? "boss_block_idle" : "idle") ??
      e.actions.values().next().value;
    const prev = e.actions.get(e.animState);
    if (!next) return;

    next.enabled = true;
    next.setEffectiveTimeScale(timeScale);
    next.reset();

    const isDeath = state === "death" || state === "boss_death";
    const isOneShot =
      isDeath ||
      state === "attack" ||
      state === "boss_smashed" ||
      state === "boss_jump" ||
      state === "boss_melee_combo" ||
      state === "boss_run_jump_attack";

    if (isDeath) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else if (isOneShot) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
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

  /** Retreat remaining grunts immediately when player assassinates the Squad Captain (Less-Kills Coin Bonus)! */
  retreatRemainingSquad(): number {
    let spared = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.isBoss) continue;
      e.alive = false;
      e.deathTimer = 0.55;
      e.hpBarBg.visible = false;
      e.hpBarFill.visible = false;
      if (e.auraRing) e.auraRing.visible = false;
      this.playEnemyAnim(e, "run", true, 1.4);
      spared += 1;
    }
    return spared;
  }

  applyDamage(
    targetId: number,
    damage: number,
    hitPos: THREE.Vector3,
    splashRadius: number,
    onKill: (enemy: EnemyEntity) => void,
    onBossBlocked?: () => void,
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

      // VORGULTH Iron Block stance reduces frontal damage by 45%!
      if (e.isBoss && e.bossBlocking) {
        dmg = Math.max(4, Math.round(dmg * 0.55));
        onBossBlocked?.();
      }

      e.hp = Math.max(0, e.hp - dmg);
      e.hitFlashTimer = 0.13;

      // High-IQ NPC reaction: immediately juke strafe direction & duck for cover if hurt heavily!
      if (!e.isBoss && e.hp > 0) {
        e.strafeDir = -e.strafeDir;
        if (e.hp < e.maxHp * 0.55 && e.aiState !== "take_cover" && Math.random() < 0.55) {
          e.aiState = "take_cover";
          e.aiTimer = 1.25;
        }
      }

      const frac = Math.max(0.001, e.hp / e.maxHp);
      const baseScaleX = e.isBoss ? 2.1 : 1.0;
      e.hpBarFill.scale.x = frac * baseScaleX;
      e.hpBarFill.position.x = -(1 - frac) * 0.57 * baseScaleX;

      if (e.hp <= 0) {
        e.alive = false;
        e.bossBlocking = false;
        e.deathTimer = e.isBoss ? 2.6 : 1.5;
        e.hpBarBg.visible = false;
        e.hpBarFill.visible = false;
        if (e.auraRing) e.auraRing.visible = false;
        this.playEnemyAnim(e, e.isBoss ? "boss_death" : "death", true, e.isBoss ? 1.15 : 1.0);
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
      return { active: false, name: "", hp: 0, maxHp: 1, blocking: false, actionLabel: "" };
    }
    const labelMap: Record<BossAiState, string> = {
      pursue: "CHARGING",
      block: "IRON GUARD (ARMORED)",
      melee_combo: "CLEAVER COMBO!",
      smash: "GROUND SMASH! (JUMP / DODGE)",
      leap_attack: "LEAP SLAM!",
      jump: "AIRBORNE LEAP",
    };
    return {
      active: true,
      name: boss.displayName,
      hp: boss.hp,
      maxHp: boss.maxHp,
      blocking: boss.bossBlocking,
      actionLabel: labelMap[boss.bossState],
    };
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
    onBossShockwave?: (origin: THREE.Vector3, radius: number, damage: number) => void,
  ): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.mixer.update(dt);

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        const flashColor = e.isBoss && e.bossBlocking ? 0x2ce6ff : 0xff4255;
        for (const m of e.materials) {
          if (e.hitFlashTimer > 0) {
            m.emissive.setHex(flashColor);
            m.emissiveIntensity = 0.68;
          } else if (e.isBoss) {
            m.emissive.setHex(0x281814);
            m.emissiveIntensity = 0.32;
          } else {
            m.emissive.setHex(0x000000);
            m.emissiveIntensity = 0;
          }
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

      e.hpBarBg.lookAt(cameraPos);
      e.hpBarFill.lookAt(cameraPos);

      if (e.auraRing) {
        e.auraRing.rotation.z = elapsed * (e.isBoss ? 1.5 : 2.1);
        e.auraRing.scale.setScalar(1 + Math.sin(elapsed * 4.5) * 0.08);
      }

      const toPlayerX = playerPos.x - e.pos.x;
      const toPlayerZ = playerPos.z - e.pos.z;
      const dist = Math.hypot(toPlayerX, toPlayerZ);
      const nx = dist > 1e-4 ? toPlayerX / dist : 0;
      const nz = dist > 1e-4 ? toPlayerZ / dist : 1;

      if (e.isBoss) {
        this.updateBossAi(
          e,
          dt,
          dist,
          nx,
          nz,
          playerPos,
          arena,
          combatPool,
          onPlayerMeleeHit,
          onBossShockwave,
        );
      } else {
        this.updateHighIqNpcAi(
          e,
          dt,
          dist,
          nx,
          nz,
          playerPos,
          arena,
          combatPool,
          onEnemyShoot,
        );
      }

      // Soft separation between living enemies so squads spread organically!
      for (const other of this.enemies) {
        if (other === e || !other.alive) continue;
        const sx = e.pos.x - other.pos.x;
        const sz = e.pos.z - other.pos.z;
        const minSep = e.radius + other.radius + 0.45;
        const dSq = sx * sx + sz * sz;
        if (dSq > 1e-5 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 0.45;
          e.pos.x += (sx / d) * push;
          e.pos.z += (sz / d) * push;
        }
      }

      // Resolve horizontal wall collision & ground elevation (allowing Boss jump height!)
      arena.resolveHorizontalMovement(e.pos, e.radius);
      const groundY = arena.getGroundHeight(e.pos.x, e.pos.z, e.pos.y);
      if (e.isBoss && e.bossJumpVelY !== 0) {
        e.bossJumpVelY -= 19.5 * dt;
        e.pos.y += e.bossJumpVelY * dt;
        if (e.pos.y <= groundY) {
          e.pos.y = groundY;
          e.bossJumpVelY = 0;
        }
      } else {
        e.pos.y = THREE.MathUtils.lerp(e.pos.y, groundY, Math.min(1, dt * 16));
      }
      e.root.position.set(e.pos.x, e.pos.y, e.pos.z);
    }
  }

  /**
   * HIGH-INTELLIGENCE TACTICAL NPC 1 AI:
   * - Staggered Line-of-Sight wall raycast (~6Hz) so NPCs NEVER shoot blindly into walls!
   * - Corner-probing obstacle avoidance when chasing around Dust2 doorways & crates.
   * - Role-specific range management (AWM Marksmen hold distance, Breachers flank close, Riflemen strafe & peek).
   * - Tactical Cover & Reload states when burst clip empties or taking heavy fire!
   */
  private updateHighIqNpcAi(
    e: EnemyEntity,
    dt: number,
    dist: number,
    nx: number,
    nz: number,
    playerPos: THREE.Vector3,
    arena: ArenaEnvironment,
    combatPool: CombatPool,
    onEnemyShoot?: (isBoss: boolean) => void,
  ): void {
    const cfg = NPC_WEAPON_LOADOUTS[e.role];

    // Smooth yaw turn toward player
    const desiredYaw = Math.atan2(nx, nz);
    let dyaw = desiredYaw - e.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    e.yaw += dyaw * Math.min(1, dt * 11);
    e.root.rotation.y = e.yaw;

    // Staggered Line-Of-Sight check (~6Hz) — blazingly cheap on mobile & PC!
    e.losTimer -= dt;
    if (e.losTimer <= 0) {
      e.losTimer = 0.16 + Math.random() * 0.04;
      this.tmpEyeA.set(e.pos.x, e.pos.y + 1.68, e.pos.z);
      this.tmpEyeB.set(playerPos.x, playerPos.y + 1.5, playerPos.z);
      e.hasLos = dist < 44 && arena.hasLineOfSight(this.tmpEyeA, this.tmpEyeB);
    }

    e.aiTimer -= dt;
    if (e.aiTimer <= 0) {
      if (e.aiState === "take_cover") {
        // Reloaded behind cover -> peek aggressively!
        e.burstLeft = cfg.burstSize;
        e.aiState = "peek";
        e.aiTimer = 1.6 + Math.random() * 0.8;
      } else if (!e.hasLos) {
        e.aiState = "flank";
        e.aiTimer = 1.4 + Math.random() * 1.0;
        e.strafeDir = Math.random() > 0.5 ? 1 : -1;
      } else {
        e.aiState = Math.random() < 0.35 ? "flank" : "engage";
        e.aiTimer = 1.8 + Math.random() * 1.4;
        if (Math.random() < 0.5) e.strafeDir = -e.strafeDir;
      }
    }

    // Compute smart movement vector with wall-corner probing when LOS is blocked
    let moveX = 0;
    let moveZ = 0;
    const strafeX = -nz * e.strafeDir;
    const strafeZ = nx * e.strafeDir;

    if (!e.hasLos) {
      // Probe straight, +45 deg, -45 deg, +90 deg, -90 deg to navigate cleanly around Dust2 corners!
      const baseAngle = Math.atan2(nx, nz);
      const offsets = [0, 0.72 * e.strafeDir, -0.72 * e.strafeDir, 1.35 * e.strafeDir, -1.35 * e.strafeDir];
      let chosenAngle = baseAngle + 0.6 * e.strafeDir;
      this.tmpEyeA.set(e.pos.x, e.pos.y + 1.15, e.pos.z);
      for (const off of offsets) {
        const a = baseAngle + off;
        this.tmpProbe.set(e.pos.x + Math.sin(a) * 3.4, e.pos.y + 1.15, e.pos.z + Math.cos(a) * 3.4);
        if (arena.hasLineOfSight(this.tmpEyeA, this.tmpProbe)) {
          chosenAngle = a;
          break;
        }
      }
      moveX = Math.sin(chosenAngle);
      moveZ = Math.cos(chosenAngle);
    } else if (e.aiState === "take_cover") {
      // Tactical retreat & lateral strafe while reloading clip
      moveX = -nx * 0.45 + strafeX * 0.85;
      moveZ = -nz * 0.45 + strafeZ * 0.85;
    } else if (dist > cfg.preferredMax) {
      // Advance along squad's unique flanking arc so NPCs surround the player instead of forming a line!
      const cosF = Math.cos(e.flankAngle * 0.55);
      const sinF = Math.sin(e.flankAngle * 0.55);
      moveX = nx * cosF - nz * sinF;
      moveZ = nx * sinF + nz * cosF;
    } else if (dist < cfg.preferredMin) {
      // Marksmen & riflemen backpedal tactically while strafing
      moveX = -nx * 0.72 + strafeX * 0.68;
      moveZ = -nz * 0.72 + strafeZ * 0.68;
    } else {
      // Optimal tactical combat zone: crisp lateral strafe!
      moveX = strafeX * 0.82;
      moveZ = strafeZ * 0.82;
    }

    const mLen = Math.hypot(moveX, moveZ);
    if (mLen > 0.05) {
      const spdMult = e.aiState === "take_cover" ? 1.1 : e.aiState === "flank" ? 1.05 : 0.88;
      e.pos.x += (moveX / mLen) * e.speed * spdMult * dt;
      e.pos.z += (moveZ / mLen) * e.speed * spdMult * dt;
    }

    // Tactical firing (ONLY when NPC has real Line-Of-Sight and isn't reloading in cover!)
    e.attackTimer -= dt;
    if (e.hasLos && e.aiState !== "take_cover" && e.attackTimer <= 0 && dist < 42) {
      if (e.burstLeft <= 0) {
        // Empty tactical burst -> duck for cover & reload!
        e.aiState = "take_cover";
        e.aiTimer = 1.35;
        e.attackTimer = 0.6;
        return;
      }

      e.burstLeft -= 1;
      e.attackTimer = e.burstLeft > 0 ? Math.min(0.26, cfg.cooldown * 0.25) : cfg.cooldown + Math.random() * 0.35;
      this.playEnemyAnim(e, "attack", true, 1.15);
      onEnemyShoot?.(false);

      if (e.gunMuzzle) {
        e.gunMuzzle.getWorldPosition(this.tmpVec);
      } else {
        this.tmpVec.set(e.pos.x + nx * 0.8, e.pos.y + 1.54, e.pos.z + nz * 0.8);
      }
      combatPool.triggerMuzzleFlash(this.tmpVec, cfg.colorHex);

      // Lead slightly on moving player with role-calibrated accuracy
      for (let p = 0; p < cfg.pellets; p++) {
        this.tmpAimVec
          .set(
            playerPos.x - this.tmpVec.x + (Math.random() - 0.5) * dist * cfg.spread,
            playerPos.y + 1.32 - this.tmpVec.y + (Math.random() - 0.5) * dist * cfg.spread * 0.5,
            playerPos.z - this.tmpVec.z + (Math.random() - 0.5) * dist * cfg.spread,
          )
          .normalize();
        combatPool.spawnProjectile({
          fromPlayer: false,
          style: e.role === "marksman" ? "sniper" : "enemy_bolt",
          caliber: WEAPON_BY_ID[e.weaponId]?.caliber ?? "762",
          origin: this.tmpVec,
          direction: this.tmpAimVec,
          speed: cfg.projSpeed,
          damage: cfg.damage,
          range: 46,
          splashRadius: 0,
          colorHex: cfg.colorHex,
        });
      }
    } else if (e.attackTimer < cfg.cooldown - 0.42 || !e.hasLos) {
      this.playEnemyAnim(e, mLen > 0.1 ? "run" : "idle");
    }
  }

  /**
   * HUGE ANIMATED BOSS AI — VORGULTH: The Plaguebelly Devourer!
   * Cycles intelligently through ALL baked Mixamo boss animations:
   * - `boss_run` (heavy pursuit)
   * - `boss_block_idle` (armored Iron Guard stance reducing frontal damage!)
   * - `boss_melee_combo` (sweeping giant spiked cleaver double-slash!)
   * - `boss_smashed` (colossal ground-pound shockwave — jump with Space or Dodge with F!)
   * - `boss_run_jump_attack` & `boss_jump` (gap-closing airborne leap slam!)
   */
  private updateBossAi(
    e: EnemyEntity,
    dt: number,
    dist: number,
    nx: number,
    nz: number,
    playerPos: THREE.Vector3,
    arena: ArenaEnvironment,
    combatPool: CombatPool,
    onPlayerMeleeHit: (damage: number, hitPos: THREE.Vector3, isBoss: boolean) => void,
    onBossShockwave?: (origin: THREE.Vector3, radius: number, damage: number) => void,
  ): void {
    // Rotate toward player smoothly (slightly slower during heavy attacks so Dodge/flanking feels awesome!)
    const turnRate = e.bossState === "pursue" || e.bossState === "block" ? 6.5 : 2.6;
    const targetYaw = Math.atan2(nx, nz);
    let dyaw = targetYaw - e.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    e.yaw += dyaw * Math.min(1, dt * turnRate);
    e.root.rotation.y = e.yaw;

    e.bossStateTimer -= dt;

    if (e.bossState === "pursue") {
      e.bossBlocking = false;
      this.playEnemyAnim(e, "boss_run", false, 0.88);
      if (dist > 4.2) {
        // Smart wall probe if a Dust2 wall is in front of VORGULTH
        const baseA = Math.atan2(nx, nz);
        let moveA = baseA;
        this.tmpEyeA.set(e.pos.x, e.pos.y + 1.8, e.pos.z);
        this.tmpProbe.set(e.pos.x + nx * 3.8, e.pos.y + 1.8, e.pos.z + nz * 3.8);
        if (!arena.hasLineOfSight(this.tmpEyeA, this.tmpProbe)) {
          moveA = baseA + 0.85 * e.strafeDir;
        }
        e.pos.x += Math.sin(moveA) * e.speed * dt;
        e.pos.z += Math.cos(moveA) * e.speed * dt;
      }

      if (dist < 5.4 && e.bossStateTimer <= 0.8) {
        // Close range: either Cleaver Combo or Colossal Ground Smash!
        if (Math.random() < 0.56) {
          e.bossState = "melee_combo";
          e.bossStateTimer = 1.95;
          e.bossActionHitApplied = false;
          this.playEnemyAnim(e, "boss_melee_combo", true, 1.05);
        } else {
          e.bossState = "smash";
          e.bossStateTimer = 1.55;
          e.bossActionHitApplied = false;
          this.playEnemyAnim(e, "boss_smashed", true, 0.95);
        }
      } else if (e.bossStateTimer <= 0) {
        // Mid/long range decision: Leap Slam gap-closer, Jump, or Iron Guard Block!
        const roll = Math.random();
        if (dist >= 7.5 && dist <= 22 && roll < 0.52) {
          e.bossState = "leap_attack";
          e.bossStateTimer = 1.65;
          e.bossActionHitApplied = false;
          e.bossJumpVelY = 8.4;
          e.bossLeapDirX = nx;
          e.bossLeapDirZ = nz;
          this.playEnemyAnim(e, "boss_run_jump_attack", true, 1.05);
        } else if (dist > 14 && roll < 0.78) {
          e.bossState = "jump";
          e.bossStateTimer = 1.2;
          e.bossActionHitApplied = false;
          e.bossJumpVelY = 7.6;
          e.bossLeapDirX = nx;
          e.bossLeapDirZ = nz;
          this.playEnemyAnim(e, "boss_jump", true, 1.05);
        } else {
          e.bossState = "block";
          e.bossBlocking = true;
          e.bossStateTimer = 1.85;
          this.playEnemyAnim(e, "boss_block_idle", true, 1.0);
        }
      }
    } else if (e.bossState === "block") {
      e.bossBlocking = true;
      // Slowly stalk forward in armored Iron Guard!
      if (dist > 5.0) {
        e.pos.x += nx * e.speed * 0.35 * dt;
        e.pos.z += nz * e.speed * 0.35 * dt;
      }
      if (e.bossStateTimer <= 0 || dist < 4.4) {
        e.bossBlocking = false;
        e.bossState = "pursue";
        e.bossStateTimer = 1.5;
      }
    } else if (e.bossState === "melee_combo") {
      e.bossBlocking = false;
      // Slight forward lunge during cleaver swing
      if (e.bossStateTimer > 0.6 && dist > 3.2) {
        e.pos.x += nx * e.speed * 0.65 * dt;
        e.pos.z += nz * e.speed * 0.65 * dt;
      }
      // Mid-swing impact check!
      if (!e.bossActionHitApplied && e.bossStateTimer <= 1.05) {
        e.bossActionHitApplied = true;
        combatPool.spawnSlashWave(e.pos, e.yaw, 0xff2a42, 2.35);
        if (dist < 6.1) {
          onPlayerMeleeHit(24, playerPos, true);
        }
      }
      if (e.bossStateTimer <= 0) {
        e.bossState = "pursue";
        e.bossStateTimer = 1.4 + Math.random() * 0.7;
      }
    } else if (e.bossState === "smash") {
      e.bossBlocking = false;
      if (!e.bossActionHitApplied && e.bossStateTimer <= 0.72) {
        e.bossActionHitApplied = true;
        combatPool.spawnSlashWave(e.pos, e.yaw, 0x7aff3b, 2.9);
        this.tmpVec.set(e.pos.x, e.pos.y + 0.5, e.pos.z);
        combatPool.spawnImpactBurst(this.tmpVec, 0x7aff3b, 24);
        onBossShockwave?.(e.pos, 8.2, 26);
      }
      if (e.bossStateTimer <= 0) {
        e.bossState = "pursue";
        e.bossStateTimer = 1.7 + Math.random() * 0.7;
      }
    } else if (e.bossState === "leap_attack" || e.bossState === "jump") {
      e.bossBlocking = false;
      if (e.bossStateTimer > 0.45) {
        const leapSpd = e.bossState === "leap_attack" ? 10.5 : 8.5;
        e.pos.x += e.bossLeapDirX * leapSpd * dt;
        e.pos.z += e.bossLeapDirZ * leapSpd * dt;
      }
      if (e.bossState === "leap_attack" && !e.bossActionHitApplied && e.bossStateTimer <= 0.52) {
        e.bossActionHitApplied = true;
        combatPool.spawnSlashWave(e.pos, e.yaw, 0xff5a1f, 2.8);
        this.tmpVec.set(e.pos.x, e.pos.y + 0.5, e.pos.z);
        combatPool.spawnImpactBurst(this.tmpVec, 0xff5a1f, 22);
        onBossShockwave?.(e.pos, 7.6, 28);
      }
      if (e.bossStateTimer <= 0) {
        e.bossState = "pursue";
        e.bossStateTimer = 1.6 + Math.random() * 0.7;
      }
    }
  }

  private removeEnemyAt(index: number): void {
    const [e] = this.enemies.splice(index, 1);
    if (!e) return;
    e.mixer.stopAllAction();
    e.mixer.uncacheRoot(e.root);
    for (const m of e.materials) m.dispose();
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
    this.hpBarBgMat.dispose();
    this.captainRingGeo.dispose();
    this.bossAuraGeo.dispose();
    for (const gun of this.npcGunTemplates.values()) {
      gun.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) mat.dispose();
        }
      });
    }
    this.npcGunTemplates.clear();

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
