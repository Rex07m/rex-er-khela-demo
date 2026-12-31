import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assetUrl } from "../lib/assetUrl";
import type { MovementGait } from "./AudioManager";
import type { ScopeType, WeaponDef, WeaponId } from "./weaponsData";
import { SCOPE_URLS, WEAPON_BY_ID } from "./weaponsData";

export type HeroAnimState =
  | "idle"
  | "rifle_idle_rest"
  | "free_hand_idle"
  | "orc_idle"
  | "walk"
  | "walk_back"
  | "run"
  | "sprint_fwd"
  | "sprint_fwd_left"
  | "sprint_fwd_right"
  | "sprint_left"
  | "sprint_right"
  | "sprint_back"
  | "sprint_back_left"
  | "sprint_back_right"
  | "stand_turn_left"
  | "stand_turn_right"
  | "crouch"
  | "crouch_walk_fwd"
  | "crouch_walk_fwd_left"
  | "crouch_walk_back_right"
  | "turn_left"
  | "turn_right"
  | "stairs_up"
  | "stairs_down"
  | "stairs_run_up"
  | "dodge_roll"
  | "shoot"
  | "reload"
  | "hit"
  | "death"
  | "dance"
  | "sword_idle"
  | "sword_run"
  | "sword_crouch"
  | "sword_slash"
  | "jump_rifle"
  | "jump_rifle_land"
  | "jump_melee"
  | "jump_free"
  | "jump_loop";

export interface HeroUpdateInput {
  dt: number;
  gait: MovementGait;
  horizontalSpeed: number;
  slopeRate: number; // vertical terrain change (m/s) for automatic Stairs Climbing animations!
  localFwd: number;
  localRight: number;
  yawVelocity: number;
  camPitch: number;
  isCrouching: boolean;
  isSprinting: boolean;
  isDodging: boolean;
  isAds: boolean;
  isAirborne: boolean;
  airTime: number; // seconds continuously airborne (triggers Jump_Loop when jumping/falling for long!)
  verticalVel: number;
  idleTime: number; // seconds continuously standing idle (triggers Rifle_Idle at >= 10s!)
  isFreeHand: boolean; // Slot 3: unarmed fast run + free_hand_Idle!
  isDead: boolean;
  isVictory: boolean;
  isLobby: boolean;
  aimDirWorld?: THREE.Vector3;
}

/** Slightly bigger heroic character scale for Counter-Strike de_dust2 architecture (~2.05m tall). */
export const HERO_VISUAL_SCALE = 1.16;

/**
 * Calibrated directly from actual baked clip durations in hero.glb so EVERY locomotion cycle plays at realistic human stride cadence:
 * - walk / walk_back (0.433s baked -> ~1.05s real 2-step walk stride => ~0.41x at 2.65 m/s)
 * - run (0.233s baked -> ~0.76s real tactical jog => ~0.31x at 3.5 m/s)
 * - sprint_* (0.167s baked -> ~0.58s real athletic sprint => ~0.29x at 5.55 m/s)
 * - sword_run (0.200s baked -> ~0.66s sprint / ~0.96s walk => ~0.30x sprint, ~0.20x walk)
 * - crouch_walk_* (0.333s baked -> ~0.96s real stealth crouch walk => ~0.34x at 1.75 m/s)
 * - stairs_up (0.550s) / stairs_down (0.383s) / stairs_run_up (0.250s)
 */
const CLIP_NATIVE_SPEED: Partial<Record<HeroAnimState, number>> = {
  walk: 6.45,
  walk_back: 4.75,
  run: 11.4,
  sprint_fwd: 19.2,
  sprint_fwd_left: 19.2,
  sprint_fwd_right: 19.2,
  sprint_left: 19.0,
  sprint_right: 19.0,
  sprint_back: 18.4,
  sprint_back_left: 18.6,
  sprint_back_right: 18.6,
  sword_run: 16.4,
  crouch_walk_fwd: 5.2,
  crouch_walk_fwd_left: 5.2,
  crouch_walk_back_right: 5.2,
  stairs_up: 4.4,
  stairs_down: 5.5,
  stairs_run_up: 13.5,
};

const ONE_SHOT_STATES = new Set<HeroAnimState>([
  "hit",
  "reload",
  "dodge_roll",
  "sword_slash",
  "jump_rifle",
  "jump_rifle_land",
  "jump_melee",
  "jump_free",
]);

const GRIP_RIGHT_GUN_POS = new THREE.Vector3(-0.01, 0.082, 0.016);
const GRIP_RIGHT_GUN_QUAT = new THREE.Quaternion(-0.5, -0.5, -0.5, 0.5).normalize();

const GRIP_MELEE_POS = new THREE.Vector3(-0.01, 0.092, 0.016);
const GRIP_MELEE_QUAT = new THREE.Quaternion(-0.5, -0.5, -0.5, 0.5).normalize();

export class HeroController {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3(0, 0, 8);
  yaw = Math.PI;

  private modelRoot: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private currentState: HeroAnimState = "orc_idle";
  private actionLockTimer = 0;
  private isReloadingAnim = false;

  private rightHandBone: THREE.Object3D | null = null;
  private leftHandBone: THREE.Object3D | null = null;
  private spine1Bone: THREE.Object3D | null = null;
  private spine2Bone: THREE.Object3D | null = null;

  private readonly weaponContainer = new THREE.Group();
  private readonly weaponCache = new Map<WeaponId, THREE.Object3D>();
  private readonly scopeTemplates = new Map<Exclude<ScopeType, "none">, THREE.Object3D>();
  private activeWeaponId: WeaponId = "assault_m4";
  private activeWeaponObj: THREE.Object3D | null = null;
  private freeHandActive = false;
  private firstPersonScopeHidden = false;

  private recoilPos = 0;
  private recoilVel = 0;
  private recoilPitch = 0;
  private recoilPitchVel = 0;
  private equipBlend = 1;
  private weaponPoseInitialized = false;
  private readonly smoothWeaponPos = new THREE.Vector3();
  private readonly smoothWeaponQuat = new THREE.Quaternion();
  private smoothSpinePitch = 0;
  private smoothTimeScale = 1;
  private hitFlashTimer = 0;
  private shieldFlashTimer = 0;
  private invincibleAuraActive = false;
  private readonly heroMaterials: THREE.MeshStandardMaterial[] = [];

  private readonly loader = new GLTFLoader();

  // Pre-allocated scratch math objects (ZERO per-frame GC allocations!)
  private readonly tmpRh = new THREE.Vector3();
  private readonly tmpLh = new THREE.Vector3();
  private readonly tmpFwd = new THREE.Vector3();
  private readonly tmpAim = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpTargetPos = new THREE.Vector3();
  private readonly tmpLocalPos = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpBoneQuat = new THREE.Quaternion();
  private readonly tmpTargetQuat = new THREE.Quaternion();
  private readonly tmpAimQuat = new THREE.Quaternion();
  private readonly tmpRecoilQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.root.name = "REX_HeroRoot";
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    this.weaponContainer.name = "REX_WeaponMount";
    this.weaponContainer.scale.setScalar(1.12);
    scene.add(this.root);
    scene.add(this.weaponContainer);
  }

  async load(
    onProgress?: (pct: number) => void,
    isLowQuality = false,
    initialWeapon: WeaponId = "assault_m4",
  ): Promise<void> {
    const gltf = await new Promise<Awaited<ReturnType<GLTFLoader["loadAsync"]>>>((resolve, reject) => {
      this.loader.load(
        assetUrl("/models/hero.glb"),
        resolve,
        (evt) => {
          if (onProgress && evt.total > 0) {
            onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
          }
        },
        reject,
      );
    });

    this.modelRoot = gltf.scene;
    this.modelRoot.scale.setScalar(HERO_VISUAL_SCALE);
    this.modelRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        obj.castShadow = !isLowQuality;
        obj.receiveShadow = !isLowQuality;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            this.heroMaterials.push(m);
          }
        }
      }
      const n = obj.name.replace(":", "");
      if (n === "mixamorigRightHand") this.rightHandBone = obj;
      else if (n === "mixamorigLeftHand") this.leftHandBone = obj;
      else if (n === "mixamorigSpine1") this.spine1Bone = obj;
      else if (n === "mixamorigSpine2") this.spine2Bone = obj;
    });

    this.root.add(this.modelRoot);
    this.mixer = new THREE.AnimationMixer(this.modelRoot);

    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip);
      this.actions.set(clip.name.toLowerCase(), action);
    }

    this.activeWeaponId = initialWeapon;
    this.weaponContainer.visible = false;
    this.transitionTo("orc_idle", { hardReset: true });

    await Promise.all([
      ...(Object.entries(SCOPE_URLS) as Array<[Exclude<ScopeType, "none">, string]>).map(async ([scopeKey, url]) => {
        try {
          const sGltf = await this.loader.loadAsync(url);
          sGltf.scene.traverse((c) => {
            if (c instanceof THREE.Mesh) {
              c.frustumCulled = true;
              c.castShadow = false;
            }
          });
          this.scopeTemplates.set(scopeKey, sGltf.scene);
        } catch {
          // Non-fatal scope fallback
        }
      }),
      // Load lightweight extracted Mixamo clips (Rifle_Idle, Jump_Loop, free_hand_Idle)
      (async () => {
        try {
          const res = await fetch(assetUrl("/models/hero_extra_anims.json"));
          if (!res.ok || !this.mixer) return;
          const json = (await res.json()) as { clips?: unknown[] };
          if (!Array.isArray(json.clips)) return;
          for (const rawClip of json.clips) {
            const clip = THREE.AnimationClip.parse(rawClip as Parameters<typeof THREE.AnimationClip.parse>[0]);
            const action = this.mixer.clipAction(clip);
            this.actions.set(clip.name.toLowerCase(), action);
          }
        } catch {
          // Non-fatal extra animation pack guard
        }
      })(),
    ]);

    await this.equipWeapon(initialWeapon, false);
  }

  setFreeHandMode(active: boolean): void {
    this.freeHandActive = active;
    this.isReloadingAnim = false;
    this.weaponContainer.visible = !active && !this.firstPersonScopeHidden && this.currentState !== "orc_idle" && this.currentState !== "dance";
  }

  setFirstPersonScopeHide(hidden: boolean): void {
    if (this.firstPersonScopeHidden === hidden) return;
    this.firstPersonScopeHidden = hidden;
    if (this.modelRoot) this.modelRoot.visible = !hidden;
    if (hidden || this.freeHandActive) {
      this.weaponContainer.visible = false;
    } else if (this.currentState !== "orc_idle" && this.currentState !== "dance") {
      this.weaponContainer.visible = true;
    }
  }

  async equipWeapon(id: WeaponId, showInHand = true): Promise<void> {
    this.activeWeaponId = id;
    let obj = this.weaponCache.get(id);
    if (!obj) {
      const def = WEAPON_BY_ID[id];
      const gltf = await this.loader.loadAsync(def.modelUrl);
      obj = gltf.scene;
      obj.scale.setScalar(def.scale);
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.frustumCulled = true;
          child.castShadow = false;
        }
      });

      if (def.scopeType !== "none") {
        const scopeTpl = this.scopeTemplates.get(def.scopeType);
        if (scopeTpl) {
          const scopeInst = scopeTpl.clone(true);
          scopeInst.position.set(def.scopeOffset[0], def.scopeOffset[1], def.scopeOffset[2]);
          scopeInst.scale.setScalar(def.scopeScale);
          obj.add(scopeInst);
        }
      }

      this.weaponCache.set(id, obj);
    }

    if (this.activeWeaponId !== id) return;
    if (this.activeWeaponObj) {
      this.weaponContainer.remove(this.activeWeaponObj);
    }
    this.activeWeaponObj = obj;
    this.weaponContainer.add(obj);
    this.freeHandActive = false;
    this.weaponContainer.visible = showInHand && !this.firstPersonScopeHidden;
    this.equipBlend = 0;
    this.isReloadingAnim = false;
  }

  setWeaponVisible(visible: boolean): void {
    this.weaponContainer.visible = visible;
  }

  getCurrentAnimState(): HeroAnimState {
    return this.currentState;
  }

  enterLobbyPose(x: number, y: number, z: number, faceYaw = 0.25): void {
    this.pos.set(x, y, z);
    this.yaw = faceYaw;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.actionLockTimer = 0;
    this.isReloadingAnim = false;
    this.recoilPos = 0;
    this.recoilVel = 0;
    this.recoilPitch = 0;
    this.recoilPitchVel = 0;
    this.smoothSpinePitch = 0;
    this.hitFlashTimer = 0;
    this.shieldFlashTimer = 0;
    this.invincibleAuraActive = false;
    this.freeHandActive = false;
    this.weaponPoseInitialized = false;
    this.weaponContainer.visible = false;
    this.setEmissiveHex(0x000000, 0);

    this.transitionTo("orc_idle", { hardReset: true });
  }

  private transitionTo(
    state: HeroAnimState,
    opts: { fade?: number; restart?: boolean; timeScale?: number; hardReset?: boolean } = {},
  ): void {
    if (!this.mixer) return;
    const { fade = 0.18, restart = false, timeScale = 1.0, hardReset = false } = opts;
    if (!hardReset && !restart && this.currentState === state) return;
    if (!hardReset && this.currentState === "death") return;

    const next = this.actions.get(state) ?? this.actions.get("idle") ?? this.actions.get("orc_idle");
    const prev = this.actions.get(this.currentState);
    if (!next) return;

    if (hardReset) {
      this.mixer.stopAllAction();
    } else {
      for (const [key, act] of this.actions) {
        if (key === "death" && state !== "death") {
          act.stop();
        } else if (act !== next && act !== prev && act.isRunning() && act.getEffectiveWeight() < 0.01) {
          act.stop();
        }
      }
    }

    next.enabled = true;
    next.setEffectiveWeight(1.0);
    next.setEffectiveTimeScale(timeScale);

    if (state === "death" || ONE_SHOT_STATES.has(state)) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = false;
    }

    const canCrossfadeFromPrev =
      Boolean(prev) &&
      prev !== next &&
      !hardReset &&
      Boolean(prev?.enabled) &&
      (prev?.getEffectiveWeight() ?? 0) > 0.05;

    if (canCrossfadeFromPrev && prev) {
      next.reset();
      next.play();
      next.crossFadeFrom(prev, Math.max(0.05, fade), false);
    } else {
      if (prev && prev !== next) {
        prev.stop();
      }
      next.reset();
      next.play();
    }

    this.currentState = state;
  }

  triggerDodge(durationSec: number): void {
    if (this.currentState === "death") return;
    this.isReloadingAnim = false;
    this.actionLockTimer = durationSec;
    this.shieldFlashTimer = durationSec;
    const rollAct = this.actions.get("dodge_roll");
    const clipDur = rollAct ? rollAct.getClip().duration : 1.5;
    // Play full athletic roll briskly within the dodge window!
    const ts = THREE.MathUtils.clamp(clipDur / Math.max(0.45, durationSec * 1.45), 1.6, 3.8);
    this.transitionTo("dodge_roll", { fade: 0.07, restart: true, timeScale: ts });
  }

  triggerJump(): void {
    if (this.currentState === "death") return;
    this.isReloadingAnim = false;
    if (this.freeHandActive || !this.weaponContainer.visible) {
      this.actionLockTimer = 0.34;
      this.transitionTo("jump_free", { fade: 0.08, restart: true, timeScale: 0.56 });
      return;
    }
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.handMode === "right_melee") {
      this.actionLockTimer = 0.34;
      this.transitionTo("jump_melee", { fade: 0.09, restart: true, timeScale: 0.56 });
    } else {
      this.actionLockTimer = 0.34;
      this.transitionTo("jump_rifle", { fade: 0.08, restart: true, timeScale: 0.48 });
    }
  }

  triggerLand(horizontalSpeed: number): void {
    if (this.currentState === "death") return;
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (
      !this.freeHandActive &&
      this.weaponContainer.visible &&
      (def.handMode === "two_hand_rifle" || def.handMode === "right_pistol")
    ) {
      this.actionLockTimer = horizontalSpeed > 3.2 ? 0.16 : 0.24;
      this.transitionTo("jump_rifle_land", { fade: 0.08, restart: true, timeScale: 0.78 });
    } else {
      this.actionLockTimer = Math.min(this.actionLockTimer, 0.08);
    }
  }

  triggerShoot(def: WeaponDef, isCrouching: boolean): void {
    if (this.currentState === "death") return;
    this.isReloadingAnim = false;

    const heavy = def.fireStyle === "sniper" || def.fireStyle === "shotgun";
    this.recoilVel += heavy ? 1.55 : 0.72;
    this.recoilPitchVel += heavy ? 2.4 : def.fireStyle === "bullet" ? 0.95 : 0.45;

    if (def.handMode === "right_melee") {
      this.actionLockTimer = 0.46;
      this.transitionTo("sword_slash", { fade: 0.09, restart: true, timeScale: 2.05 });
      return;
    }
    if (!isCrouching) {
      this.actionLockTimer = Math.max(this.actionLockTimer, 0.15);
      this.transitionTo("shoot", { fade: 0.06, restart: true, timeScale: 0.65 });
    }
  }

  triggerReload(duration: number): void {
    if (this.currentState === "death") return;
    this.isReloadingAnim = true;
    this.actionLockTimer = duration;
    const reloadAct = this.actions.get("reload");
    const clipDur = reloadAct ? reloadAct.getClip().duration : 1.07;
    const clipScale = THREE.MathUtils.clamp(clipDur / Math.max(0.75, duration), 0.55, 1.35);
    this.transitionTo("reload", { fade: 0.14, restart: true, timeScale: clipScale });
  }

  triggerHit(): void {
    if (this.currentState === "death") return;
    this.hitFlashTimer = 0.16;
    if (this.actionLockTimer <= 0 && !this.isCrouchState(this.currentState)) {
      this.actionLockTimer = 0.22;
      this.transitionTo("hit", { fade: 0.08, restart: true, timeScale: 0.68 });
    }
  }

  triggerShieldGlow(duration: number): void {
    this.shieldFlashTimer = Math.max(this.shieldFlashTimer, duration);
  }

  setInvincibleAura(active: boolean): void {
    if (this.invincibleAuraActive === active) return;
    this.invincibleAuraActive = active;
    if (!active && this.hitFlashTimer <= 0 && this.shieldFlashTimer <= 0) {
      this.setEmissiveHex(0x000000, 0);
    }
  }

  triggerDeath(): void {
    this.actionLockTimer = 999;
    this.isReloadingAnim = false;
    this.transitionTo("death", { hardReset: true });
  }

  triggerVictoryDance(): void {
    this.actionLockTimer = 999;
    this.isReloadingAnim = false;
    this.weaponContainer.visible = false;
    this.transitionTo("dance", { hardReset: true });
  }

  reset(spawnX: number, spawnY: number, spawnZ: number, faceYaw = Math.PI): void {
    this.pos.set(spawnX, spawnY, spawnZ);
    this.yaw = faceYaw;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.actionLockTimer = 0;
    this.isReloadingAnim = false;
    this.recoilPos = 0;
    this.recoilVel = 0;
    this.recoilPitch = 0;
    this.recoilPitchVel = 0;
    this.smoothSpinePitch = 0;
    this.smoothTimeScale = 1;
    this.hitFlashTimer = 0;
    this.shieldFlashTimer = 0;
    this.equipBlend = 1;
    this.weaponPoseInitialized = false;
    this.weaponContainer.visible = true;
    this.setEmissiveHex(0x000000, 0);

    const idleState = this.getIdleStateForActiveWeapon();
    this.transitionTo(idleState, { hardReset: true });
  }

  private isCrouchState(s: HeroAnimState): boolean {
    return (
      s === "crouch" ||
      s === "sword_crouch" ||
      s === "crouch_walk_fwd" ||
      s === "crouch_walk_fwd_left" ||
      s === "crouch_walk_back_right" ||
      s === "turn_left" ||
      s === "turn_right"
    );
  }

  private getIdleStateForActiveWeapon(): HeroAnimState {
    if (this.freeHandActive) return "free_hand_idle";
    if (!this.weaponContainer.visible) return "orc_idle";
    const mode = WEAPON_BY_ID[this.activeWeaponId].handMode;
    if (mode === "right_melee") return "sword_idle";
    return "idle";
  }

  private pick8WaySprintState(localFwd: number, localRight: number): HeroAnimState {
    const angleDeg = (Math.atan2(localRight, localFwd) * 180) / Math.PI;
    if (angleDeg >= -22.5 && angleDeg < 22.5) return "sprint_fwd";
    if (angleDeg >= 22.5 && angleDeg < 67.5) return "sprint_fwd_right";
    if (angleDeg >= 67.5 && angleDeg < 112.5) return "sprint_right";
    if (angleDeg >= 112.5 && angleDeg < 157.5) return "sprint_back_right";
    if (angleDeg >= 157.5 || angleDeg < -157.5) return "sprint_back";
    if (angleDeg >= -157.5 && angleDeg < -112.5) return "sprint_back_left";
    if (angleDeg >= -112.5 && angleDeg < -67.5) return "sprint_left";
    return "sprint_fwd_left";
  }

  private pickLocomotionState(input: HeroUpdateInput): HeroAnimState {
    const mode = WEAPON_BY_ID[this.activeWeaponId].handMode;
    const moving = input.horizontalSpeed > 0.2;
    const turning = !moving && Math.abs(input.yawVelocity) > 0.72;
    const { localFwd, localRight, isCrouching, isSprinting, isAds, slopeRate, isFreeHand, idleTime } = input;

    // AUTOMATIC STAIRS / RAMP CLIMBING & DESCENDING ANIMATIONS (Ascending Stairs / Running Up Stairs / Descending Stairs)!
    if (moving && !isCrouching && !isAds && localFwd > 0.15) {
      if (slopeRate > 0.42) {
        return isSprinting ? "stairs_run_up" : "stairs_up";
      }
      if (slopeRate < -0.42) {
        return "stairs_down";
      }
    }

    // SLOT 3 — FREE HAND UNARMED FAST RUN & FREE HAND IDLE!
    if (isFreeHand) {
      if (isCrouching) {
        if (moving) {
          if (localFwd < -0.28) return "crouch_walk_back_right";
          if (localRight < -0.3) return "crouch_walk_fwd_left";
          return "crouch_walk_fwd";
        }
        return "crouch";
      }
      if (moving) {
        if (isSprinting) {
          return this.pick8WaySprintState(localFwd, localRight);
        }
        if (localFwd < -0.35 && Math.abs(localFwd) >= Math.abs(localRight)) {
          return "walk_back";
        }
        return "walk";
      }
      if (turning) {
        return input.yawVelocity > 0 ? "stand_turn_left" : "stand_turn_right";
      }
      return "free_hand_idle";
    }

    // SLOT 4 — MELEE WEAPONS (Katana, Fire Axe, Knife, Frying Pan)
    if (mode === "right_melee") {
      if (isCrouching) {
        if (moving) {
          if (localFwd < -0.3) return "crouch_walk_back_right";
          if (localRight < -0.32) return "crouch_walk_fwd_left";
          return "crouch_walk_fwd";
        }
        return "sword_crouch";
      }
      if (moving) return "sword_run";
      return "sword_idle";
    }

    // SLOTS 1 & 2 — RIFLES & SIDEARMS
    if (isCrouching) {
      if (moving) {
        if (localFwd < -0.28) return "crouch_walk_back_right";
        if (localRight < -0.3) return "crouch_walk_fwd_left";
        return "crouch_walk_fwd";
      }
      if (turning) {
        return input.yawVelocity > 0 ? "turn_left" : "turn_right";
      }
      return "crouch";
    }

    if (moving) {
      if (isAds) {
        return localFwd < -0.32 ? "walk_back" : "walk";
      }
      if (isSprinting) {
        return this.pick8WaySprintState(localFwd, localRight);
      }
      if (localFwd < -0.35 && Math.abs(localFwd) >= Math.abs(localRight)) {
        return "walk_back";
      }
      return "walk";
    }

    if (turning) {
      return input.yawVelocity > 0 ? "stand_turn_left" : "stand_turn_right";
    }

    // 10-SECOND RIFLE REST IDLE (Rifle_Idle.fbx) when REX stays standing idle with a gun for >= 10s!
    if (!isAds && idleTime >= 10.0) {
      return "rifle_idle_rest";
    }

    return "idle";
  }

  private setEmissiveHex(hex: number, intensity: number): void {
    for (const m of this.heroMaterials) {
      m.emissive.setHex(hex);
      m.emissiveIntensity = intensity;
    }
  }

  update(input: HeroUpdateInput): void {
    const { dt, isDead, isVictory, isLobby, isAirborne, isDodging, aimDirWorld } = input;

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.setEmissiveHex(0xff2a42, this.hitFlashTimer > 0 ? 0.55 : 0);
    } else if (this.shieldFlashTimer > 0) {
      this.shieldFlashTimer -= dt;
      this.setEmissiveHex(0x2ce6ff, this.shieldFlashTimer > 0 ? 0.28 : 0);
    } else if (this.invincibleAuraActive) {
      // Keep REX's red hoodie & colors crisp while adding a subtle protective cyan sheen
      this.setEmissiveHex(0x2ce6ff, 0.035);
    }

    if (this.equipBlend < 1) {
      this.equipBlend = Math.min(1, this.equipBlend + dt * 5.8);
    }

    const springK = 165;
    const dampC = 22;
    this.recoilVel += (-springK * this.recoilPos - dampC * this.recoilVel) * dt;
    this.recoilPos = THREE.MathUtils.clamp(this.recoilPos + this.recoilVel * dt, -0.02, 0.14);

    this.recoilPitchVel += (-140 * this.recoilPitch - 20 * this.recoilPitchVel) * dt;
    this.recoilPitch = THREE.MathUtils.clamp(this.recoilPitch + this.recoilPitchVel * dt, -0.04, 0.24);

    if (isLobby) {
      this.transitionTo("orc_idle", { fade: 0.2 });
    } else if (!isDead && !isVictory) {
      // Mid-air / long fall Jump Loop (Jump_Loop.fbx)!
      const shouldJumpLoop =
        isAirborne &&
        !isDodging &&
        (input.airTime > 0.34 || (input.airTime > 0.16 && input.verticalVel < -3.0));

      if (shouldJumpLoop) {
        this.actionLockTimer = 0;
        this.transitionTo("jump_loop", { fade: 0.14, timeScale: 1.0 });
      } else if (this.actionLockTimer > 0) {
        this.actionLockTimer -= dt;
        if (this.actionLockTimer <= 0) {
          this.isReloadingAnim = false;
        }
      } else if (!isAirborne && !isDodging) {
        const desired = this.pickLocomotionState(input);
        const fadeDur =
          desired === "rifle_idle_rest" || desired === "free_hand_idle"
            ? 0.4
            : desired === "stairs_up" || desired === "stairs_down" || desired === "stairs_run_up"
              ? 0.15
              : desired === "stand_turn_left" ||
                  desired === "stand_turn_right" ||
                  desired === "turn_left" ||
                  desired === "turn_right"
                ? 0.16
                : this.isCrouchState(desired) !== this.isCrouchState(this.currentState)
                  ? 0.22
                  : 0.18;

        this.transitionTo(desired, { fade: fadeDur });

        const nativeSpd = CLIP_NATIVE_SPEED[desired];
        const activeAct = this.actions.get(this.currentState);
        if (activeAct && nativeSpd && input.horizontalSpeed > 0.12) {
          const targetScale = THREE.MathUtils.clamp(input.horizontalSpeed / nativeSpd, 0.18, 0.88);
          this.smoothTimeScale = THREE.MathUtils.lerp(this.smoothTimeScale, targetScale, Math.min(1, dt * 10));
          activeAct.setEffectiveTimeScale(this.smoothTimeScale);
        } else if (activeAct && !nativeSpd) {
          this.smoothTimeScale = THREE.MathUtils.lerp(this.smoothTimeScale, 1.0, Math.min(1, dt * 10));
          if (
            desired === "stand_turn_left" ||
            desired === "stand_turn_right" ||
            desired === "turn_left" ||
            desired === "turn_right"
          ) {
            const turnScale = THREE.MathUtils.clamp(Math.abs(input.yawVelocity) * 0.35, 0.4, 0.78);
            activeAct.setEffectiveTimeScale(turnScale);
          } else {
            activeAct.setEffectiveTimeScale(1.0);
          }
        }
      }
    }

    if (this.mixer) {
      this.mixer.update(dt);
    }

    const allowSpineAim =
      !isLobby &&
      !isDead &&
      !isVictory &&
      !this.isReloadingAnim &&
      !this.freeHandActive &&
      this.currentState !== "rifle_idle_rest" &&
      this.currentState !== "jump_loop" &&
      this.currentState !== "dodge_roll";
    const targetPitch = allowSpineAim ? THREE.MathUtils.clamp(-input.camPitch * 0.42, -0.28, 0.28) : 0;
    this.smoothSpinePitch = THREE.MathUtils.lerp(this.smoothSpinePitch, targetPitch, Math.min(1, dt * 12));
    if (Math.abs(this.smoothSpinePitch) > 0.002) {
      if (this.spine1Bone) {
        this.tmpEuler.set(this.smoothSpinePitch * 0.45, 0, 0, "XYZ");
        this.tmpRecoilQuat.setFromEuler(this.tmpEuler);
        this.spine1Bone.quaternion.multiply(this.tmpRecoilQuat);
      }
      if (this.spine2Bone) {
        this.tmpEuler.set(this.smoothSpinePitch * 0.55, 0, 0, "XYZ");
        this.tmpRecoilQuat.setFromEuler(this.tmpEuler);
        this.spine2Bone.quaternion.multiply(this.tmpRecoilQuat);
      }
    }

    this.root.updateMatrixWorld(true);
    this.updateWeaponPlacement(dt, isLobby, isDead, isVictory, input.isAds, input.isSprinting, aimDirWorld);
  }

  private computeBoneGrip(
    bone: THREE.Object3D,
    localPos: THREE.Vector3,
    localQuat: THREE.Quaternion,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion,
  ): void {
    bone.getWorldPosition(outPos);
    bone.getWorldQuaternion(this.tmpBoneQuat);
    this.tmpLocalPos.copy(localPos).applyQuaternion(this.tmpBoneQuat);
    outPos.add(this.tmpLocalPos);
    outQuat.copy(this.tmpBoneQuat).multiply(localQuat);
  }

  private updateWeaponPlacement(
    dt: number,
    isLobby: boolean,
    isDead: boolean,
    isVictory: boolean,
    isAds: boolean,
    isSprinting: boolean,
    aimDirWorld?: THREE.Vector3,
  ): void {
    if (!this.activeWeaponObj || !this.rightHandBone || !this.weaponContainer.visible) {
      return;
    }

    const def = WEAPON_BY_ID[this.activeWeaponId];
    this.rightHandBone.getWorldPosition(this.tmpRh);
    this.tmpFwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));

    if (this.leftHandBone) {
      this.leftHandBone.getWorldPosition(this.tmpLh);
    } else {
      this.tmpLh.copy(this.tmpRh).addScaledVector(this.tmpFwd, 0.38);
    }

    const inActiveAim =
      !isLobby &&
      !isDead &&
      !isVictory &&
      !this.isReloadingAnim &&
      !this.freeHandActive &&
      this.currentState !== "rifle_idle_rest" &&
      this.currentState !== "jump_loop" &&
      this.currentState !== "dodge_roll" &&
      this.currentState !== "jump_rifle" &&
      this.currentState !== "jump_rifle_land" &&
      this.currentState !== "jump_melee" &&
      this.currentState !== "jump_free" &&
      this.currentState !== "hit";

    if (def.handMode === "two_hand_rifle") {
      this.computeBoneGrip(
        this.rightHandBone,
        GRIP_RIGHT_GUN_POS,
        GRIP_RIGHT_GUN_QUAT,
        this.tmpTargetPos,
        this.tmpTargetQuat,
      );

      if (inActiveAim && this.leftHandBone) {
        this.tmpAim.subVectors(this.tmpLh, this.tmpRh);
        if (this.tmpAim.lengthSq() < 0.015) {
          this.tmpAim.copy(this.tmpFwd);
        } else {
          this.tmpAim.normalize();
        }
        if (aimDirWorld) {
          const aimPull = isAds ? 0.62 : isSprinting ? 0.12 : 0.38;
          this.tmpAim.lerp(aimDirWorld, aimPull).normalize();
        }
        this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
        this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
        this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);
        this.tmpAimQuat.setFromRotationMatrix(this.tmpMat);

        this.tmpTargetQuat.slerp(this.tmpAimQuat, isAds ? 0.84 : isSprinting ? 0.72 : 0.68);
        this.tmpTargetPos.addScaledVector(this.tmpAim, -this.recoilPos);
        if (Math.abs(this.recoilPitch) > 0.001) {
          this.tmpEuler.set(-this.recoilPitch, 0, 0, "XYZ");
          this.tmpRecoilQuat.setFromEuler(this.tmpEuler);
          this.tmpTargetQuat.multiply(this.tmpRecoilQuat);
        }
      }
    } else if (def.handMode === "right_pistol") {
      this.computeBoneGrip(
        this.rightHandBone,
        GRIP_RIGHT_GUN_POS,
        GRIP_RIGHT_GUN_QUAT,
        this.tmpTargetPos,
        this.tmpTargetQuat,
      );

      if (inActiveAim && aimDirWorld) {
        this.tmpAim.copy(aimDirWorld).normalize();
        this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
        this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
        this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);
        this.tmpAimQuat.setFromRotationMatrix(this.tmpMat);

        this.tmpTargetQuat.slerp(this.tmpAimQuat, isAds ? 0.82 : 0.56);
        this.tmpTargetPos.addScaledVector(this.tmpAim, -this.recoilPos * 0.85);
        if (Math.abs(this.recoilPitch) > 0.001) {
          this.tmpEuler.set(-this.recoilPitch * 1.35, 0, 0, "XYZ");
          this.tmpRecoilQuat.setFromEuler(this.tmpEuler);
          this.tmpTargetQuat.multiply(this.tmpRecoilQuat);
        }
      }
    } else {
      this.computeBoneGrip(
        this.rightHandBone,
        GRIP_MELEE_POS,
        GRIP_MELEE_QUAT,
        this.tmpTargetPos,
        this.tmpTargetQuat,
      );
    }

    if (this.equipBlend < 1) {
      const e = 1 - (1 - this.equipBlend) * (1 - this.equipBlend);
      this.tmpTargetPos.y -= (1 - e) * 0.18;
    }

    if (!this.weaponPoseInitialized) {
      this.smoothWeaponPos.copy(this.tmpTargetPos);
      this.smoothWeaponQuat.copy(this.tmpTargetQuat);
      this.weaponPoseInitialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-dt * 42);
      const rotAlpha = 1 - Math.exp(-dt * (this.equipBlend < 0.99 ? 16 : 28));
      this.smoothWeaponPos.lerp(this.tmpTargetPos, posAlpha);
      this.smoothWeaponQuat.slerp(this.tmpTargetQuat, rotAlpha);
    }

    this.weaponContainer.position.copy(this.smoothWeaponPos);
    this.weaponContainer.quaternion.copy(this.smoothWeaponQuat);
  }

  getMuzzleWorldPos(out: THREE.Vector3, isCrouching = false): THREE.Vector3 {
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (this.activeWeaponObj && this.weaponContainer.visible) {
      this.weaponContainer.updateMatrixWorld(true);
      out.set(def.muzzleOffset[0], def.muzzleOffset[1], def.muzzleOffset[2]);
      out.applyMatrix4(this.weaponContainer.matrixWorld);
      return out;
    }
    return out.set(
      this.pos.x + Math.sin(this.yaw) * 0.78,
      this.pos.y + (isCrouching ? 1.02 : 1.54),
      this.pos.z + Math.cos(this.yaw) * 0.78,
    );
  }

  dispose(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      if (this.modelRoot) this.mixer.uncacheRoot(this.modelRoot);
    }

    const disposeTree = (rootObj: THREE.Object3D | null) => {
      if (!rootObj) return;
      rootObj.traverse((obj) => {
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
    };

    disposeTree(this.modelRoot);
    for (const w of this.weaponCache.values()) {
      disposeTree(w);
    }
    this.weaponCache.clear();
    for (const s of this.scopeTemplates.values()) {
      disposeTree(s);
    }
    this.scopeTemplates.clear();
    this.root.removeFromParent();
    this.weaponContainer.removeFromParent();
  }
}
