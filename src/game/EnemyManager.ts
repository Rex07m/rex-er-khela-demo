import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { assetUrl } from "../lib/assetUrl";
import type { ArenaEnvironment } from "./ArenaEnvironment";
import type { CombatPool, ProjectileHitTarget } from "./CombatPool";
import { SCOPE_URLS, WEAPON_BY_ID, type WeaponId } from "./weaponsData";

export type EnemyArchetype = "npc_1" | "boss_level_1";

export type NpcTacticalRole = "rifleman" | "rusher" | "breacher" | "marksman" | "captain";

type NpcAiState = "engage" | "flank" | "take_cover" | "peek" | "hunt_lkp";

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
  isCaptain: boolean;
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
  // Natural inertial movement & human-like combat cadence
  velX: number;
  velZ: number;
  smoothSpeed: number;
  magAmmo: number;
  maxMagAmmo: number;
  reloadTimer: number;
  firingHoldTimer: number;
  recentDamage: number;
  coverDirX: number;
  coverDirZ: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  // Empowered Multi-Phase Boss AI fields
  bossPhase: 1 | 2;
  bossEnragedTriggered: boolean;
  bossState: BossAiState;
  bossStateTimer: number;
  bossBlocking: boolean;
  bossComboStep: number;
  bossVolleyCooldown: number;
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
  phase: 1 | 2;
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
    magSize: number;
    burstGap: number;
    reloadSec: number;
    leadSkill: number;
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
    hp: 112,
    speed: 4.35,
    preferredMin: 9.5,
    preferredMax: 19.5,
    cooldown: 1.18,
    magSize: 9,
    burstGap: 0.22,
    reloadSec: 1.65,
    leadSkill: 0.58,
    damage: 9,
    projSpeed: 28,
    spread: 0.048,
    pellets: 1,
    colorHex: 0xff6b35,
  },
  rusher: {
    name: "SMG Flanker",
    weapons: ["smg"],
    hp: 102,
    speed: 5.35,
    preferredMin: 4.8,
    preferredMax: 11.0,
    cooldown: 0.85,
    magSize: 12,
    burstGap: 0.14,
    reloadSec: 1.45,
    leadSkill: 0.48,
    damage: 7,
    projSpeed: 28,
    spread: 0.068,
    pellets: 1,
    colorHex: 0x2ce6ff,
  },
  breacher: {
    name: "Shotgun Breacher",
    weapons: ["shotgun"],
    hp: 138,
    speed: 4.95,
    preferredMin: 3.6,
    preferredMax: 8.4,
    cooldown: 1.48,
    magSize: 4,
    burstGap: 0.55,
    reloadSec: 1.8,
    leadSkill: 0.45,
    damage: 6,
    projSpeed: 27,
    spread: 0.13,
    pellets: 4,
    colorHex: 0xff3b5c,
  },
  marksman: {
    name: "AWM Marksman",
    weapons: ["sniper"],
    hp: 96,
    speed: 3.75,
    preferredMin: 18.0,
    preferredMax: 35.0,
    cooldown: 2.15,
    magSize: 3,
    burstGap: 0.9,
    reloadSec: 1.95,
    leadSkill: 0.78,
    damage: 21,
    projSpeed: 46,
    spread: 0.015,
    pellets: 1,
    colorHex: 0x5ef2ff,
  },
  captain: {
    name: "SQUAD CAPTAIN (HVT)",
    weapons: ["scar_l", "assault_ak"],
    hp: 168,
    speed: 4.75,
    preferredMin: 10.5,
    preferredMax: 19.5,
    cooldown: 1.08,
    magSize: 12,
    burstGap: 0.2,
    reloadSec: 1.55,
    leadSkill: 0.68,
    damage: 11,
    projSpeed: 30,
    spread: 0.036,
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

  // Shared Squad Radio Intelligence (Last Known Player Position + Alert Window)
  private readonly squadLastKnownPos = new THREE.Vector3();
  private squadAlertTimer = 0;

  private readonly hpBarBgGeo = new THREE.PlaneGeometry(1.18, 0.13);
  private readonly hpBarFillGeo = new THREE.PlaneGeometry(1.14, 0.09);
  private readonly hpBarBgMat = new THREE.MeshBasicMaterial({ color: 0x0a0912, transparent: true, opacity: 0.8 });
  private readonly captainRingGeo = new THREE.RingGeometry(0.75, 0.98, 24);
  private readonly bossAuraGeo = new THREE.RingGeometry(1.85, 2.42, 32);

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

  spawnWave(waveNumber: number, playerPos: THREE.Vector3, arena: ArenaEnvironment): WaveSpawnInfo {
    this.squadLastKnownPos.copy(playerPos);
    this.squadAlertTimer = 8.0;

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
          : `WAVE ${waveNumber} · VORGULTH OVERLORD`;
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

    const hpScale = 1 + Math.max(0, waveNumber - 1) * 0.12;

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

  private spawnBossReinforcements(playerPos: THREE.Vector3, arena: ArenaEnvironment): void {
    const roles: NpcTacticalRole[] = ["rusher", "rifleman"];
    roles.forEach((role, idx) => {
      const sp = arena.getRandomSpawnPoint(playerPos, 15, 36, 17 + idx * 7);
      this.spawnOne("npc_1", role, sp.x, sp.y, sp.z, 1.2, idx, 2);
    });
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
                m.emissiveIntensity = 0.34;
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
              obj.material.emissiveIntensity = 0.34;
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
    const radius = isBoss ? 1.7 : 0.7;

    const hpBarBg = new THREE.Mesh(this.hpBarBgGeo, this.hpBarBgMat);
    hpBarBg.position.set(0, height + (isBoss ? 0.52 : 0.34), 0);
    if (isBoss) hpBarBg.scale.set(2.2, 1.5, 1);
    root.add(hpBarBg);

    const barColor = isBoss ? 0xff2a42 : role === "captain" ? 0xffd24d : roleCfg.colorHex;
    const hpBarFill = new THREE.Mesh(this.hpBarFillGeo, new THREE.MeshBasicMaterial({ color: barColor }));
    hpBarFill.position.set(0, height + (isBoss ? 0.52 : 0.34), 0.015);
    if (isBoss) hpBarFill.scale.set(2.2, 1.5, 1);
    root.add(hpBarFill);

    let auraRing: THREE.Mesh | undefined;
    if (isBoss) {
      auraRing = new THREE.Mesh(
        this.bossAuraGeo,
        new THREE.MeshBasicMaterial({
          color: 0x7aff3b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.8,
        }),
      );
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.06;
      root.add(auraRing);
    } else if (role === "captain") {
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

    // Much more powerful Boss HP (~2,750 base on Wave 5, scaling in Endless!)
    const maxHp = isBoss ? Math.round(2400 * (hpScale * 0.85)) : Math.round(roleCfg.hp * hpScale);
    const flankSpan = Math.PI * 1.15;
    const flankAngle =
      squadCount > 1 ? -flankSpan * 0.5 + (flankSpan * squadIndex) / (squadCount - 1) : 0;

    const entity: EnemyEntity = {
      id: this.nextId++,
      type,
      role,
      weaponId,
      displayName: isBoss ? "VORGULTH · PLAGUEBELLY OVERLORD" : `${roleCfg.name} (${WEAPON_BY_ID[weaponId].shortName})`,
      isBoss,
      isCaptain: !isBoss && role === "captain",
      pos: new THREE.Vector3(x, y, z),
      radius,
      height,
      alive: true,
      hp: maxHp,
      maxHp,
      speed: isBoss ? 5.25 : roleCfg.speed,
      scoreValue: isBoss ? 3500 : role === "captain" ? 320 : 150,
      attackCooldown: isBoss ? 1.55 : roleCfg.cooldown,
      attackTimer: 0.55 + Math.random() * 0.55,
      strafeDir: squadIndex % 2 === 0 ? 1 : -1,
      flankAngle,
      aiState: "engage",
      aiTimer: 1.8 + Math.random() * 1.4,
      losTimer: (squadIndex * 0.03) % 0.14,
      hasLos: false,
      velX: 0,
      velZ: 0,
      smoothSpeed: 0,
      magAmmo: roleCfg.magSize,
      maxMagAmmo: roleCfg.magSize,
      reloadTimer: 0,
      firingHoldTimer: 0,
      recentDamage: 0,
      coverDirX: 0,
      coverDirZ: 0,
      stuckTimer: 0,
      lastCheckX: x,
      lastCheckZ: z,
      bossPhase: 1,
      bossEnragedTriggered: false,
      bossState: "pursue",
      bossStateTimer: 1.65,
      bossBlocking: false,
      bossComboStep: 0,
      bossVolleyCooldown: 2.8,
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

    this.playEnemyAnim(entity, isBoss ? "boss_run" : "idle", true);
    this.group.add(root);
    this.enemies.push(entity);
  }

  private playEnemyAnim(e: EnemyEntity, state: string, force = false, timeScale = 1.0, fade = 0.18): void {
    const next =
      e.actions.get(state) ??
      e.actions.get(e.isBoss ? "boss_block_idle" : "idle") ??
      e.actions.values().next().value;
    if (!next) return;

    if (!force && e.animState === state) {
      next.setEffectiveTimeScale(timeScale);
      return;
    }

    const prev = e.actions.get(e.animState);
    next.enabled = true;
    next.setEffectiveWeight(1.0);
    next.setEffectiveTimeScale(timeScale);
    next.reset();

    const isDeath = state === "death" || state === "boss_death";
    const isOneShot =
      isDeath ||
      state === "boss_smashed" ||
      state === "boss_jump" ||
      state === "boss_melee_combo" ||
      state === "boss_run_jump_attack";

    if (isDeath || isOneShot) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = false;
    }

    if (prev && prev !== next) {
      next.crossFadeFrom(prev, Math.max(0.08, fade), false);
    }
    next.play();
    e.animState = state;
  }

  retreatRemainingSquad(): number {
    let spared = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.isBoss) continue;
      e.alive = false;
      e.deathTimer = 0.55;
      e.hpBarBg.visible = false;
      e.hpBarFill.visible = false;
      if (e.auraRing) e.auraRing.visible = false;
      this.playEnemyAnim(e, "run", true, 1.25, 0.12);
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

      // Empowered Boss Iron Guard reduces frontal damage by 60%!
      if (e.isBoss && e.bossBlocking) {
        dmg = Math.max(4, Math.round(dmg * 0.4));
        onBossBlocked?.();
      }

      e.hp = Math.max(0, e.hp - dmg);
      e.hitFlashTimer = 0.13;

      // Human-level reaction under fire: track damage burst, juke strafe, and seek real cover when hurt!
      if (!e.isBoss && e.hp > 0) {
        e.recentDamage += dmg;
        if (Math.random() < 0.65) e.strafeDir = -e.strafeDir;
        if (e.recentDamage >= 34 && e.aiState !== "take_cover") {
          e.aiState = "take_cover";
          e.aiTimer = 1.45;
          e.recentDamage = 0;
        }
      }

      const frac = Math.max(0.001, e.hp / e.maxHp);
      const baseScaleX = e.isBoss ? 2.2 : 1.0;
      e.hpBarFill.scale.x = frac * baseScaleX;
      e.hpBarFill.position.x = -(1 - frac) * 0.57 * baseScaleX;

      if (e.hp <= 0) {
        e.alive = false;
        e.bossBlocking = false;
        e.deathTimer = e.isBoss ? 2.6 : 1.5;
        e.hpBarBg.visible = false;
        e.hpBarFill.visible = false;
        if (e.auraRing) e.auraRing.visible = false;
        this.playEnemyAnim(e, e.isBoss ? "boss_death" : "death", true, e.isBoss ? 1.15 : 1.0, 0.1);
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
      return { active: false, name: "", hp: 0, maxHp: 1, phase: 1, blocking: false, actionLabel: "" };
    }
    const phasePrefix = boss.bossPhase === 2 ? "PHASE II RAGE · " : "";
    const labelMap: Record<BossAiState, string> = {
      pursue: `${phasePrefix}CHARGING`,
      block: `${phasePrefix}IRON GUARD (-60% DMG)`,
      melee_combo: `${phasePrefix}TWIN CLEAVER COMBO!`,
      smash: `${phasePrefix}PLAGUE SMASH + ORBS!`,
      leap_attack: `${phasePrefix}CRATER LEAP SLAM!`,
      jump: `${phasePrefix}AIRBORNE LEAP`,
    };
    return {
      active: true,
      name: boss.displayName,
      hp: boss.hp,
      maxHp: boss.maxHp,
      phase: boss.bossPhase,
      blocking: boss.bossBlocking,
      actionLabel: labelMap[boss.bossState],
    };
  }

  update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerVelX: number,
    playerVelZ: number,
    cameraPos: THREE.Vector3,
    arena: ArenaEnvironment,
    combatPool: CombatPool,
    onPlayerMeleeHit: (damage: number, hitPos: THREE.Vector3, isBoss: boolean) => void,
    onEnemyShoot?: (isBoss: boolean) => void,
    onBossShockwave?: (origin: THREE.Vector3, radius: number, damage: number) => void,
    onBossEnrage?: () => void,
  ): void {
    if (this.squadAlertTimer > 0) {
      this.squadAlertTimer = Math.max(0, this.squadAlertTimer - dt);
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.mixer.update(dt);

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        const flashColor = e.isBoss && e.bossBlocking ? 0x2ce6ff : 0xff4255;
        for (const m of e.materials) {
          if (e.hitFlashTimer > 0) {
            m.emissive.setHex(flashColor);
            m.emissiveIntensity = 0.7;
          } else if (e.isBoss) {
            m.emissive.setHex(e.bossPhase === 2 ? 0x5c1410 : 0x281814);
            m.emissiveIntensity = e.bossPhase === 2 ? 0.52 : 0.34;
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
        const pulseRate = e.isBoss ? (e.bossPhase === 2 ? 2.8 : 1.5) : 2.1;
        e.auraRing.rotation.z = elapsed * pulseRate;
        e.auraRing.scale.setScalar(1 + Math.sin(elapsed * (e.bossPhase === 2 ? 7.0 : 4.5)) * 0.09);
      }

      const toPlayerX = playerPos.x - e.pos.x;
      const toPlayerZ = playerPos.z - e.pos.z;
      const dist = Math.hypot(toPlayerX, toPlayerZ);
      const nx = dist > 1e-4 ? toPlayerX / dist : 0;
      const nz = dist > 1e-4 ? toPlayerZ / dist : 1;

      if (e.isBoss) {
        this.updateEmpoweredBossAi(
          e,
          dt,
          dist,
          nx,
          nz,
          playerPos,
          playerVelX,
          playerVelZ,
          arena,
          combatPool,
          onPlayerMeleeHit,
          onEnemyShoot,
          onBossShockwave,
          onBossEnrage,
        );
      } else {
        this.updateHumanIqNpcAi(
          e,
          dt,
          dist,
          nx,
          nz,
          playerPos,
          playerVelX,
          playerVelZ,
          arena,
          combatPool,
          onEnemyShoot,
        );
      }

      // Soft squad spacing so enemies spread out into authentic fireteams
      for (const other of this.enemies) {
        if (other === e || !other.alive) continue;
        const sx = e.pos.x - other.pos.x;
        const sz = e.pos.z - other.pos.z;
        const minSep = e.radius + other.radius + 0.65;
        const dSq = sx * sx + sz * sz;
        if (dSq > 1e-5 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 0.42;
          e.pos.x += (sx / d) * push;
          e.pos.z += (sz / d) * push;
        }
      }

      // Resolve wall collision & Dust2 elevation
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
   * HUMAN-LEVEL TACTICAL NPC 1 AI + NATURAL VELOCITY-SYNCED ANIMATIONS:
   * - Shared Squad Radio broadcasts REX's Last Known Position so teammates coordinate pincer flanks around Dust2 doors.
   * - Geometric cover probing finds actual occluded Dust2 cover spots to reload magazines or recover under fire.
   * - Velocity inertia + speed-calibrated `run` / `idle` / `attack` transitions eliminate robotic ice-skating & snapping.
   * - Predictive velocity target leading punishes straight-line sprints while rewarding jukes & Dodge Rolls (F).
   */
  private updateHumanIqNpcAi(
    e: EnemyEntity,
    dt: number,
    dist: number,
    nx: number,
    nz: number,
    playerPos: THREE.Vector3,
    playerVelX: number,
    playerVelZ: number,
    arena: ArenaEnvironment,
    combatPool: CombatPool,
    onEnemyShoot?: (isBoss: boolean) => void,
  ): void {
    const cfg = NPC_WEAPON_LOADOUTS[e.role];
    e.recentDamage = Math.max(0, e.recentDamage - dt * 12);
    if (e.firingHoldTimer > 0) e.firingHoldTimer = Math.max(0, e.firingHoldTimer - dt);

    // 1. Staggered Line-of-Sight check (~7Hz) + Squad Radio Callout!
    e.losTimer -= dt;
    if (e.losTimer <= 0) {
      e.losTimer = 0.14 + Math.random() * 0.04;
      this.tmpEyeA.set(e.pos.x, e.pos.y + 1.68, e.pos.z);
      this.tmpEyeB.set(playerPos.x, playerPos.y + 1.5, playerPos.z);
      e.hasLos = dist < 48 && arena.hasLineOfSight(this.tmpEyeA, this.tmpEyeB);
      if (e.hasLos) {
        // Relay visual contact to entire fireteam!
        this.squadLastKnownPos.copy(playerPos);
        this.squadAlertTimer = 9.0;
      }
    }

    // 2. Magazine reload state
    if (e.reloadTimer > 0) {
      e.reloadTimer -= dt;
      if (e.reloadTimer <= 0) {
        e.magAmmo = e.maxMagAmmo;
        e.aiState = "peek";
        e.aiTimer = 1.65;
      }
    }

    // 3. Periodic stuck detector (smoothly unsticks around Dust2 crate corners!)
    e.stuckTimer += dt;
    if (e.stuckTimer >= 0.45) {
      const moved = Math.hypot(e.pos.x - e.lastCheckX, e.pos.z - e.lastCheckZ);
      e.lastCheckX = e.pos.x;
      e.lastCheckZ = e.pos.z;
      e.stuckTimer = 0;
      if (moved < 0.28 && e.smoothSpeed > 1.1) {
        e.strafeDir = -e.strafeDir;
        e.flankAngle = -e.flankAngle;
      }
    }

    // 4. Tactical State Transitions
    e.aiTimer -= dt;
    if (e.aiTimer <= 0) {
      if (e.reloadTimer > 0) {
        e.aiState = "take_cover";
        e.aiTimer = 0.6;
      } else if (!e.hasLos) {
        e.aiState = this.squadAlertTimer > 0 ? "hunt_lkp" : "flank";
        e.aiTimer = 1.3 + Math.random() * 0.9;
      } else if (e.aiState === "take_cover") {
        // Shoulder-peek back out of cover!
        e.aiState = "peek";
        e.aiTimer = 1.5 + Math.random() * 0.8;
      } else {
        const r = Math.random();
        e.aiState = r < 0.34 ? "flank" : r < 0.52 ? "peek" : "engage";
        e.aiTimer = 1.6 + Math.random() * 1.4;
        if (Math.random() < 0.5) e.strafeDir = -e.strafeDir;
      }
    }

    // 5. Compute desired human movement vector
    let desiredX = 0;
    let desiredZ = 0;
    let desiredSpeedMult = 0.88;
    const strafeX = -nz * e.strafeDir;
    const strafeZ = nx * e.strafeDir;

    if (e.aiState === "take_cover" || e.reloadTimer > 0) {
      // Probe left/right lateral cover spots where Dust2 walls actually break LOS to REX!
      if (!e.hasLos) {
        // Already safely behind cover -> slow crouch/hold while reloading!
        desiredX = 0;
        desiredZ = 0;
        desiredSpeedMult = 0;
      } else {
        let foundCover = false;
        const baseA = Math.atan2(nx, nz);
        const coverOffsets = [
          1.45 * e.strafeDir,
          -1.45 * e.strafeDir,
          2.15 * e.strafeDir,
          -2.15 * e.strafeDir,
          Math.PI,
        ];
        this.tmpEyeB.set(playerPos.x, playerPos.y + 1.5, playerPos.z);
        for (const off of coverOffsets) {
          const a = baseA + off;
          this.tmpProbe.set(e.pos.x + Math.sin(a) * 3.8, e.pos.y + 1.55, e.pos.z + Math.cos(a) * 3.8);
          this.tmpEyeA.set(e.pos.x, e.pos.y + 1.2, e.pos.z);
          if (arena.hasLineOfSight(this.tmpEyeA, this.tmpProbe) && !arena.hasLineOfSight(this.tmpProbe, this.tmpEyeB)) {
            desiredX = Math.sin(a);
            desiredZ = Math.cos(a);
            foundCover = true;
            break;
          }
        }
        if (!foundCover) {
          desiredX = -nx * 0.55 + strafeX * 0.82;
          desiredZ = -nz * 0.55 + strafeZ * 0.82;
        }
        desiredSpeedMult = 1.08;
      }
    } else if (!e.hasLos) {
      // Hunt toward shared squad Last Known Position using 9-ray obstacle-aware corridor probing!
      const tgtX = this.squadAlertTimer > 0 ? this.squadLastKnownPos.x : playerPos.x;
      const tgtZ = this.squadAlertTimer > 0 ? this.squadLastKnownPos.z : playerPos.z;
      const toTgtX = tgtX - e.pos.x;
      const toTgtZ = tgtZ - e.pos.z;
      const baseAngle = Math.atan2(toTgtX, toTgtZ) + e.flankAngle * 0.28;
      const offsets = [
        0,
        0.55 * e.strafeDir,
        -0.55 * e.strafeDir,
        1.1 * e.strafeDir,
        -1.1 * e.strafeDir,
        1.65 * e.strafeDir,
        -1.65 * e.strafeDir,
      ];
      let chosenAngle = baseAngle + 0.6 * e.strafeDir;
      this.tmpEyeA.set(e.pos.x, e.pos.y + 1.15, e.pos.z);
      for (const off of offsets) {
        const a = baseAngle + off;
        this.tmpProbe.set(e.pos.x + Math.sin(a) * 3.8, e.pos.y + 1.15, e.pos.z + Math.cos(a) * 3.8);
        if (arena.hasLineOfSight(this.tmpEyeA, this.tmpProbe)) {
          chosenAngle = a;
          break;
        }
      }
      desiredX = Math.sin(chosenAngle);
      desiredZ = Math.cos(chosenAngle);
      desiredSpeedMult = 1.02;
    } else if (dist > cfg.preferredMax) {
      // Coordinated pincer advance along unique squad arc
      const cosF = Math.cos(e.flankAngle * 0.5);
      const sinF = Math.sin(e.flankAngle * 0.5);
      desiredX = nx * cosF - nz * sinF;
      desiredZ = nx * sinF + nz * cosF;
      desiredSpeedMult = 0.98;
    } else if (dist < cfg.preferredMin) {
      // Tactical backpedal + strafe to keep optimal weapon range
      desiredX = -nx * 0.72 + strafeX * 0.68;
      desiredZ = -nz * 0.72 + strafeZ * 0.68;
      desiredSpeedMult = 0.76;
    } else if (e.aiState === "peek") {
      // Marksmen & riflemen plant feet briefly for crisp aimed shots!
      if (e.role === "marksman" || e.firingHoldTimer > 0.15) {
        desiredX = strafeX * 0.25;
        desiredZ = strafeZ * 0.25;
        desiredSpeedMult = 0.35;
      } else {
        desiredX = strafeX * 0.75;
        desiredZ = strafeZ * 0.75;
        desiredSpeedMult = 0.68;
      }
    } else {
      // Active tactical strafing fire
      desiredX = strafeX * 0.85 + (e.aiState === "flank" ? nx * 0.32 : 0);
      desiredZ = strafeZ * 0.85 + (e.aiState === "flank" ? nz * 0.32 : 0);
      desiredSpeedMult = e.aiState === "flank" ? 0.92 : 0.72;
    }

    // 6. Smooth Inertial Velocity (natural human acceleration, cornering & braking!)
    const dLen = Math.hypot(desiredX, desiredZ);
    const targetVx = dLen > 0.05 ? (desiredX / dLen) * e.speed * desiredSpeedMult : 0;
    const targetVz = dLen > 0.05 ? (desiredZ / dLen) * e.speed * desiredSpeedMult : 0;
    const accel = dLen > 0.05 ? 7.2 : 9.6;
    const velAlpha = 1 - Math.exp(-dt * accel);
    e.velX += (targetVx - e.velX) * velAlpha;
    e.velZ += (targetVz - e.velZ) * velAlpha;
    e.pos.x += e.velX * dt;
    e.pos.z += e.velZ * dt;
    e.smoothSpeed = Math.hypot(e.velX, e.velZ);

    // 7. Natural Head/Body Facing (face player when engaging/peeking; face travel direction when sprinting around cover!)
    const faceTargetYaw =
      e.hasLos || e.smoothSpeed < 0.75
        ? Math.atan2(nx, nz)
        : Math.atan2(e.velX, e.velZ);
    let dyaw = faceTargetYaw - e.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    e.yaw += dyaw * (1 - Math.exp(-dt * 9.5));
    e.root.rotation.y = e.yaw;

    // 8. Human-Like Controlled Burst Firing with Predictive Target Leading!
    e.attackTimer -= dt;
    const facingPlayerDot = Math.sin(e.yaw) * nx + Math.cos(e.yaw) * nz;
    if (
      e.hasLos &&
      e.reloadTimer <= 0 &&
      e.aiState !== "take_cover" &&
      e.attackTimer <= 0 &&
      dist < 46 &&
      facingPlayerDot > 0.65
    ) {
      if (e.magAmmo <= 0) {
        // Empty clip -> duck behind Dust2 cover to reload!
        e.reloadTimer = cfg.reloadSec;
        e.aiState = "take_cover";
        e.aiTimer = cfg.reloadSec + 0.25;
        return;
      }

      e.magAmmo -= 1;
      const inBurst = e.magAmmo % 3 !== 0 && e.magAmmo > 0 && cfg.pellets === 1;
      e.attackTimer = inBurst ? cfg.burstGap : cfg.cooldown + Math.random() * 0.32;
      e.firingHoldTimer = 0.42;
      onEnemyShoot?.(false);

      if (e.gunMuzzle) {
        e.gunMuzzle.getWorldPosition(this.tmpVec);
      } else {
        this.tmpVec.set(e.pos.x + nx * 0.8, e.pos.y + 1.54, e.pos.z + nz * 0.8);
      }
      combatPool.triggerMuzzleFlash(this.tmpVec, cfg.colorHex);

      // Predictive target leading based on REX's movement velocity!
      const leadSec = Math.min(0.32, dist / Math.max(cfg.projSpeed, 12)) * cfg.leadSkill;
      const predX = playerPos.x + playerVelX * leadSec;
      const predZ = playerPos.z + playerVelZ * leadSec;

      for (let p = 0; p < cfg.pellets; p++) {
        this.tmpAimVec
          .set(
            predX - this.tmpVec.x + (Math.random() - 0.5) * dist * cfg.spread,
            playerPos.y + 1.32 - this.tmpVec.y + (Math.random() - 0.5) * dist * cfg.spread * 0.5,
            predZ - this.tmpVec.z + (Math.random() - 0.5) * dist * cfg.spread,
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
          range: 50,
          splashRadius: 0,
          colorHex: cfg.colorHex,
        });
      }
    }

    // 9. Accurate, Smooth Animation Selection Using All Existing NPC Clips (`idle`, `run`, `attack`)
    if (e.firingHoldTimer > 0 && e.smoothSpeed < 2.2) {
      this.playEnemyAnim(e, "attack", false, e.role === "rusher" ? 1.25 : 1.05, 0.14);
    } else if (e.smoothSpeed > 0.55) {
      // Scale `run` (0.800s clip) proportionally to real ground velocity -> ZERO ice-skating!
      const runScale = THREE.MathUtils.clamp(e.smoothSpeed / 4.2, 0.44, 1.26);
      this.playEnemyAnim(e, "run", false, runScale, 0.2);
    } else if (e.firingHoldTimer > 0) {
      this.playEnemyAnim(e, "attack", false, 1.1, 0.14);
    } else {
      this.playEnemyAnim(e, "idle", false, 0.94, 0.24);
    }
  }

  /**
   * EMPOWERED MULTI-PHASE BOSS AI — VORGULTH: The Plaguebelly Overlord!
   * - Phase 1 (100%..50% HP): Heavy armored pursuit, Iron Guard (-60% dmg), Twin Cleaver Combo, Plague Smash + 5-Orb Ring, Crater Leap Slam.
   * - Phase 2 (< 50% HP — PLAGUE RAGE): Emissive rage surge, 2x Dust2 Elite Reinforcements summon, +26% speed, faster cooldowns, +20% damage, and mid-range 3-Orb Toxic Barrages!
   */
  private updateEmpoweredBossAi(
    e: EnemyEntity,
    dt: number,
    dist: number,
    nx: number,
    nz: number,
    playerPos: THREE.Vector3,
    playerVelX: number,
    playerVelZ: number,
    arena: ArenaEnvironment,
    combatPool: CombatPool,
    onPlayerMeleeHit: (damage: number, hitPos: THREE.Vector3, isBoss: boolean) => void,
    onEnemyShoot?: (isBoss: boolean) => void,
    onBossShockwave?: (origin: THREE.Vector3, radius: number, damage: number) => void,
    onBossEnrage?: () => void,
  ): void {
    // Trigger Phase 2 Plague Rage at <= 50% HP!
    if (!e.bossEnragedTriggered && e.hp <= e.maxHp * 0.5) {
      e.bossEnragedTriggered = true;
      e.bossPhase = 2;
      e.speed = 6.6;
      if (e.auraRing) {
        (e.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xff2a42);
      }
      for (const m of e.materials) {
        m.emissive.setHex(0x5c1410);
        m.emissiveIntensity = 0.52;
      }
      combatPool.spawnSlashWave(e.pos, e.yaw, 0xff2a42, 3.4);
      this.tmpVec.set(e.pos.x, e.pos.y + 1.5, e.pos.z);
      combatPool.spawnImpactBurst(this.tmpVec, 0xff2a42, 26);
      this.spawnBossReinforcements(playerPos, arena);
      onBossEnrage?.();
    }

    const p2 = e.bossPhase === 2;
    const dmgMult = p2 ? 1.22 : 1.0;
    const cdMult = p2 ? 0.72 : 1.0;

    const turnRate = e.bossState === "pursue" || e.bossState === "block" ? (p2 ? 8.2 : 6.8) : 3.2;
    const targetYaw = Math.atan2(nx, nz);
    let dyaw = targetYaw - e.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    e.yaw += dyaw * Math.min(1, dt * turnRate);
    e.root.rotation.y = e.yaw;

    e.bossStateTimer -= dt;
    e.bossVolleyCooldown -= dt;

    if (e.bossState === "pursue") {
      e.bossBlocking = false;
      this.playEnemyAnim(e, "boss_run", false, p2 ? 1.05 : 0.9, 0.16);

      if (dist > 4.4) {
        const baseA = Math.atan2(nx, nz);
        let moveA = baseA;
        this.tmpEyeA.set(e.pos.x, e.pos.y + 1.8, e.pos.z);
        this.tmpProbe.set(e.pos.x + nx * 4.0, e.pos.y + 1.8, e.pos.z + nz * 4.0);
        if (!arena.hasLineOfSight(this.tmpEyeA, this.tmpProbe)) {
          moveA = baseA + 0.85 * e.strafeDir;
        }
        e.pos.x += Math.sin(moveA) * e.speed * dt;
        e.pos.z += Math.cos(moveA) * e.speed * dt;
      }

      // Anti-camping ranged 3-Orb Toxic Plague Barrage!
      if (dist > 11.5 && e.bossVolleyCooldown <= 0) {
        e.bossVolleyCooldown = p2 ? 3.1 : 4.6;
        onEnemyShoot?.(true);
        this.tmpVec.set(e.pos.x + nx * 1.6, e.pos.y + 2.75, e.pos.z + nz * 1.6);
        combatPool.triggerMuzzleFlash(this.tmpVec, p2 ? 0xff2a42 : 0x7aff3b);
        const lead = Math.min(0.4, dist / 24) * 0.55;
        const aimX = playerPos.x + playerVelX * lead - this.tmpVec.x;
        const aimY = playerPos.y + 1.25 - this.tmpVec.y;
        const aimZ = playerPos.z + playerVelZ * lead - this.tmpVec.z;
        const baseA = Math.atan2(aimX, aimZ);
        const orbAngles = p2 ? [-0.22, -0.07, 0.07, 0.22] : [-0.16, 0, 0.16];
        const horizLen = Math.max(1, Math.hypot(aimX, aimZ));
        for (const spreadA of orbAngles) {
          const a = baseA + spreadA;
          this.tmpAimVec.set(Math.sin(a) * horizLen, aimY, Math.cos(a) * horizLen).normalize();
          combatPool.spawnProjectile({
            fromPlayer: false,
            style: "boss_orb",
            origin: this.tmpVec,
            direction: this.tmpAimVec,
            speed: p2 ? 25 : 21,
            damage: Math.round(18 * dmgMult),
            range: 48,
            splashRadius: 0,
            colorHex: p2 ? 0xff3b5c : 0x7aff3b,
          });
        }
      }

      if (dist < 6.1 && e.bossStateTimer <= 0.85) {
        if (Math.random() < 0.54) {
          e.bossState = "melee_combo";
          e.bossStateTimer = 1.9;
          e.bossComboStep = 0;
          this.playEnemyAnim(e, "boss_melee_combo", true, p2 ? 1.2 : 1.08, 0.12);
        } else {
          e.bossState = "smash";
          e.bossStateTimer = 1.5;
          e.bossComboStep = 0;
          this.playEnemyAnim(e, "boss_smashed", true, p2 ? 1.12 : 0.98, 0.12);
        }
      } else if (e.bossStateTimer <= 0) {
        const roll = Math.random();
        if (dist >= 7.0 && dist <= 26 && roll < 0.58) {
          e.bossState = "leap_attack";
          e.bossStateTimer = 1.58;
          e.bossComboStep = 0;
          e.bossJumpVelY = 9.0;
          e.bossLeapDirX = nx;
          e.bossLeapDirZ = nz;
          this.playEnemyAnim(e, "boss_run_jump_attack", true, p2 ? 1.16 : 1.05, 0.12);
        } else if (dist > 14 && roll < 0.8) {
          e.bossState = "jump";
          e.bossStateTimer = 1.15;
          e.bossComboStep = 0;
          e.bossJumpVelY = 8.0;
          e.bossLeapDirX = nx;
          e.bossLeapDirZ = nz;
          this.playEnemyAnim(e, "boss_jump", true, 1.08, 0.12);
        } else {
          e.bossState = "block";
          e.bossBlocking = true;
          e.bossStateTimer = 1.7 * cdMult;
          this.playEnemyAnim(e, "boss_block_idle", true, 1.0, 0.14);
        }
      }
    } else if (e.bossState === "block") {
      e.bossBlocking = true;
      if (dist > 5.0) {
        e.pos.x += nx * e.speed * 0.44 * dt;
        e.pos.z += nz * e.speed * 0.44 * dt;
      }
      // Punish greedy close-range rushing out of Iron Guard!
      if (dist < 5.6 && e.bossStateTimer < 1.15) {
        e.bossBlocking = false;
        e.bossState = "melee_combo";
        e.bossStateTimer = 1.85;
        e.bossComboStep = 0;
        this.playEnemyAnim(e, "boss_melee_combo", true, p2 ? 1.22 : 1.1, 0.1);
      } else if (e.bossStateTimer <= 0) {
        e.bossBlocking = false;
        e.bossState = "pursue";
        e.bossStateTimer = 1.3 * cdMult;
      }
    } else if (e.bossState === "melee_combo") {
      e.bossBlocking = false;
      if (e.bossStateTimer > 0.45 && dist > 3.2) {
        e.pos.x += nx * e.speed * 0.72 * dt;
        e.pos.z += nz * e.speed * 0.72 * dt;
      }
      // Twin Cleaver Slash Hit 1!
      if (e.bossComboStep === 0 && e.bossStateTimer <= 1.18) {
        e.bossComboStep = 1;
        combatPool.spawnSlashWave(e.pos, e.yaw, 0xff2a42, 2.55);
        if (dist < 6.8) {
          onPlayerMeleeHit(Math.round(28 * dmgMult), playerPos, true);
        }
      }
      // Twin Cleaver Slash Hit 2!
      if (e.bossComboStep === 1 && e.bossStateTimer <= 0.48) {
        e.bossComboStep = 2;
        combatPool.spawnSlashWave(e.pos, e.yaw + 0.3, 0xff5a1f, 2.85);
        if (dist < 7.0) {
          onPlayerMeleeHit(Math.round(32 * dmgMult), playerPos, true);
        }
      }
      if (e.bossStateTimer <= 0) {
        e.bossState = "pursue";
        e.bossStateTimer = (1.25 + Math.random() * 0.55) * cdMult;
      }
    } else if (e.bossState === "smash") {
      e.bossBlocking = false;
      if (e.bossComboStep === 0 && e.bossStateTimer <= 0.72) {
        e.bossComboStep = 1;
        combatPool.spawnSlashWave(e.pos, e.yaw, 0x7aff3b, 3.35);
        this.tmpVec.set(e.pos.x, e.pos.y + 0.65, e.pos.z);
        combatPool.spawnImpactBurst(this.tmpVec, 0x7aff3b, 26);
        onBossShockwave?.(e.pos, 9.8, Math.round(36 * dmgMult));

        // Unleash radial 5-orb Plague Ring outward on every Ground Smash!
        const ringCount = p2 ? 7 : 5;
        const baseA = Math.atan2(nx, nz);
        for (let k = 0; k < ringCount; k++) {
          const a = baseA + (k - (ringCount - 1) * 0.5) * 0.48;
          this.tmpAimVec.set(Math.sin(a), 0.03, Math.cos(a)).normalize();
          this.tmpVec.set(e.pos.x + Math.sin(a) * 1.4, e.pos.y + 1.35, e.pos.z + Math.cos(a) * 1.4);
          combatPool.spawnProjectile({
            fromPlayer: false,
            style: "boss_orb",
            origin: this.tmpVec,
            direction: this.tmpAimVec,
            speed: p2 ? 23 : 19,
            damage: Math.round(20 * dmgMult),
            range: 42,
            splashRadius: 0,
            colorHex: 0x7aff3b,
          });
        }
      }
      if (e.bossStateTimer <= 0) {
        e.bossState = "pursue";
        e.bossStateTimer = (1.45 + Math.random() * 0.6) * cdMult;
      }
    } else if (e.bossState === "leap_attack" || e.bossState === "jump") {
      e.bossBlocking = false;
      if (e.bossStateTimer > 0.42) {
        const leapSpd = e.bossState === "leap_attack" ? (p2 ? 13.0 : 11.4) : 9.4;
        e.pos.x += e.bossLeapDirX * leapSpd * dt;
        e.pos.z += e.bossLeapDirZ * leapSpd * dt;
      }
      if (e.bossState === "leap_attack" && e.bossComboStep === 0 && e.bossStateTimer <= 0.52) {
        e.bossComboStep = 1;
        combatPool.spawnSlashWave(e.pos, e.yaw, 0xff5a1f, 3.15);
        this.tmpVec.set(e.pos.x, e.pos.y + 0.55, e.pos.z);
        combatPool.spawnImpactBurst(this.tmpVec, 0xff5a1f, 24);
        onBossShockwave?.(e.pos, 8.6, Math.round(34 * dmgMult));

        // 3 scatter crater orbs on Leap Slam impact!
        const baseA = Math.atan2(nx, nz);
        for (const off of [-0.42, 0, 0.42]) {
          const a = baseA + off;
          this.tmpAimVec.set(Math.sin(a), 0.04, Math.cos(a)).normalize();
          this.tmpVec.set(e.pos.x + Math.sin(a) * 1.4, e.pos.y + 1.35, e.pos.z + Math.cos(a) * 1.4);
          combatPool.spawnProjectile({
            fromPlayer: false,
            style: "boss_orb",
            origin: this.tmpVec,
            direction: this.tmpAimVec,
            speed: p2 ? 24 : 20,
            damage: Math.round(18 * dmgMult),
            range: 36,
            splashRadius: 0,
            colorHex: 0xff5a1f,
          });
        }
      }
      if (e.bossStateTimer <= 0) {
        e.bossState = "pursue";
        e.bossStateTimer = (1.35 + Math.random() * 0.55) * cdMult;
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
    this.squadAlertTimer = 0;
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
