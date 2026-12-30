import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assetUrl } from "../lib/assetUrl";
import type { MovementGait } from "./AudioManager";
import type { WeaponDef, WeaponId } from "./weaponsData";
import { WEAPON_BY_ID } from "./weaponsData";

export type HeroAnimState =
  | "idle"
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
  | "shoot"
  | "reload"
  | "hit"
  | "death"
  | "dance"
  | "sword_idle"
  | "sword_run"
  | "sword_crouch"
  | "sword_slash"
  | "staff_idle"
  | "staff_slash"
  | "bow_aim_idle"
  | "bow_draw"
  | "bow_recoil"
  | "bow_run"
  | "bow_sprint"
  | "bow_crouch_walk_fwd"
  | "bow_crouch_walk_back"
  | "bow_crouch_walk_left"
  | "bow_crouch_turn_left"
  | "bow_crouch_turn_right"
  | "jump_rifle"
  | "jump_rifle_land"
  | "jump_bow"
  | "jump_melee"
  | "jump_free";

export interface HeroUpdateInput {
  dt: number;
  gait: MovementGait;
  horizontalSpeed: number;
  localFwd: number;
  localRight: number;
  yawVelocity: number;
  camPitch: number;
  isCrouching: boolean;
  isSprinting: boolean;
  isAds: boolean;
  isAirborne: boolean;
  isDead: boolean;
  isVictory: boolean;
  isLobby: boolean;
  aimDirWorld?: THREE.Vector3;
}

/**
 * Exact physical stride speeds (m/s) measured directly from the Mixamo FBX animations in Blender
 * before horizontal root-motion stripping -> keeps feet locked 1:1 to moon terrain with ZERO sliding!
 */
const CLIP_NATIVE_SPEED: Partial<Record<HeroAnimState, number>> = {
  walk: 0.89,
  walk_back: 1.06,
  run: 2.82,
  sprint_fwd: 6.47,
  sprint_fwd_left: 6.47,
  sprint_fwd_right: 6.47,
  sprint_left: 6.69,
  sprint_right: 6.47,
  sprint_back: 6.47,
  sprint_back_left: 6.53,
  sprint_back_right: 6.47,
  sword_run: 3.89,
  bow_run: 3.24,
  bow_sprint: 4.59,
  crouch_walk_fwd: 1.84,
  crouch_walk_fwd_left: 1.84,
  crouch_walk_back_right: 1.84,
  bow_crouch_walk_fwd: 1.55,
  bow_crouch_walk_back: 1.36,
  bow_crouch_walk_left: 1.59,
};

const ONE_SHOT_STATES = new Set<HeroAnimState>([
  "hit",
  "reload",
  "sword_slash",
  "staff_slash",
  "bow_draw",
  "bow_recoil",
  "jump_rifle",
  "jump_rifle_land",
  "jump_bow",
  "jump_melee",
  "jump_free",
]);

/**
 * Blender-calibrated bone-local weapon grip transforms in glTF Y-up space:
 * Verified visually via close-up weapon-in-hand renders (`grip2_claymore`, `grip2_pistol`, `grip2_staff`, `grip_bow_aim`).
 */
const GRIP_RIGHT_GUN_POS = new THREE.Vector3(-0.01, 0.075, 0.015);
const GRIP_RIGHT_GUN_QUAT = new THREE.Quaternion(-0.5, -0.5, -0.5, 0.5).normalize();

const GRIP_CLAYMORE_POS = new THREE.Vector3(-0.01, 0.085, 0.015);
const GRIP_CLAYMORE_QUAT = new THREE.Quaternion(-0.5, -0.5, -0.5, 0.5).normalize();

const GRIP_STAFF_POS = new THREE.Vector3(-0.015, 0.085, 0.025);
const GRIP_STAFF_QUAT = new THREE.Quaternion(-1, 0, 0, 0).normalize();

const GRIP_BOW_POS = new THREE.Vector3(0.0, 0.072, -0.022);
// Verified right-handed rotation mapping glTF Bow +Y (limbs UP) -> LeftHand -X (UP) & +Z (forward) -> LeftHand +Y (forward)
const GRIP_BOW_QUAT = new THREE.Quaternion(-0.5, 0.5, 0.5, 0.5).normalize();

export class HeroController {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3(0, 0, 8);
  yaw = Math.PI;

  private modelRoot: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private currentState: HeroAnimState = "orc_idle";
  private actionLockTimer = 0;
  private queuedBowDraw = false;
  private isReloadingAnim = false;

  // Named Mixamo humanoid bones for smooth calibrated weapon grips & upper-body aim pitch
  private rightHandBone: THREE.Object3D | null = null;
  private leftHandBone: THREE.Object3D | null = null;
  private spine1Bone: THREE.Object3D | null = null;
  private spine2Bone: THREE.Object3D | null = null;

  private readonly weaponContainer = new THREE.Group();
  private readonly weaponCache = new Map<WeaponId, THREE.Object3D>();
  private activeWeaponId: WeaponId = "assault_m4";
  private activeWeaponObj: THREE.Object3D | null = null;

  // Visible glowing emerald arrow (shaft + arrowhead) drawn cleanly between RightHand (bowstring) and LeftHand (bow grip)!
  private readonly nockedArrow = new THREE.Group();
  private arrowHideTimer = 0;

  // Smooth spring recoil + smooth weapon transform damping + stride timeScale smoothing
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
    scene.add(this.root);
    scene.add(this.weaponContainer);

    const arrowShaftGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.94, 6);
    arrowShaftGeo.rotateX(Math.PI / 2);
    const arrowShaft = new THREE.Mesh(
      arrowShaftGeo,
      new THREE.MeshBasicMaterial({ color: 0x4dff9b }),
    );
    const arrowTipGeo = new THREE.ConeGeometry(0.036, 0.13, 6);
    arrowTipGeo.rotateX(Math.PI / 2);
    const arrowTip = new THREE.Mesh(
      arrowTipGeo,
      new THREE.MeshBasicMaterial({ color: 0xd8ffeb }),
    );
    arrowTip.position.set(0, 0, 0.51);
    this.nockedArrow.add(arrowShaft, arrowTip);
    this.nockedArrow.visible = false;
    scene.add(this.nockedArrow);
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
    await this.equipWeapon(initialWeapon, false);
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
          child.frustumCulled = false;
          child.castShadow = false;
        }
      });

      if (id === "cleric_staff") {
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xffd35a }),
        );
        orb.position.set(0, 0.72, 0);
        obj.add(orb);
      }
      this.weaponCache.set(id, obj);
    }

    if (this.activeWeaponId !== id) return;
    if (this.activeWeaponObj) {
      this.weaponContainer.remove(this.activeWeaponObj);
    }
    this.activeWeaponObj = obj;
    this.weaponContainer.add(obj);
    this.weaponContainer.visible = showInHand;
    this.equipBlend = 0;
    this.isReloadingAnim = false;
    this.queuedBowDraw = false;
    if (!showInHand) {
      this.nockedArrow.visible = false;
    } else if (WEAPON_BY_ID[id].handMode === "left_bow" && this.currentState !== "death") {
      // Smooth real Mixamo arrow draw animation whenever REX equips the Ranger Bow!
      this.actionLockTimer = 0.48;
      this.arrowHideTimer = 0.14;
      this.transitionTo("bow_draw", { fade: 0.14, restart: true, timeScale: 1.45 });
    }
  }

  setWeaponVisible(visible: boolean): void {
    this.weaponContainer.visible = visible;
    if (!visible) {
      this.nockedArrow.visible = false;
    }
  }

  /** Weapon-less Lobby stance using `orc_idle` with strict stopAllAction() so REX ALWAYS stands straight! */
  enterLobbyPose(x: number, y: number, z: number, faceYaw = 0.25): void {
    this.pos.set(x, y, z);
    this.yaw = faceYaw;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.actionLockTimer = 0;
    this.queuedBowDraw = false;
    this.isReloadingAnim = false;
    this.recoilPos = 0;
    this.recoilVel = 0;
    this.recoilPitch = 0;
    this.recoilPitchVel = 0;
    this.smoothSpinePitch = 0;
    this.hitFlashTimer = 0;
    this.weaponPoseInitialized = false;
    this.weaponContainer.visible = false;
    this.nockedArrow.visible = false;
    this.setEmissiveHex(0x000000, 0);

    this.transitionTo("orc_idle", { hardReset: true });
  }

  /**
   * Butter-smooth animation transition engine:
   * - ALWAYS crossfades cleanly (zero 1-frame teleport pops on shoot/jump/reload/slash/bow/crouch!).
   * - Uses `hardReset` strictly on Lobby entry, Match reset, Death, and Victory dance so clamped clips never leak.
   */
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
      // Never let a finished clamped `death` clip bleed into living animations, and prune fully faded-out tracks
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
      // CRITICAL FIX: clampWhenFinished=true holds the final athletic pose on all jumps/one-shots
      // so the AnimationMixer NEVER drops to 0 weight (bind T-pose) during long lunar falls or landings!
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

  triggerJump(): void {
    if (this.currentState === "death") return;
    this.queuedBowDraw = false;
    this.isReloadingAnim = false;
    if (!this.weaponContainer.visible) {
      this.actionLockTimer = 0.78;
      this.transitionTo("jump_free", { fade: 0.09, restart: true, timeScale: 0.96 });
      return;
    }
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.handMode === "left_bow") {
      // Dedicated Mixamo `bow_Jump.fbx` (1.47s) timed cleanly to ~0.87s lunar jump hang time (clamped on last frame!)
      this.arrowHideTimer = 0.78;
      this.actionLockTimer = 0.82;
      this.transitionTo("jump_bow", { fade: 0.1, restart: true, timeScale: 1.6 });
    } else if (def.handMode === "right_melee" || def.handMode === "right_staff") {
      this.actionLockTimer = 0.8;
      this.transitionTo("jump_melee", { fade: 0.1, restart: true, timeScale: 1.0 });
    } else {
      // Mixamo `Rifle_Jump_(1).fbx` (0.60s) @ 0.72x = 0.83s active arc, holding athletic landing pose if airborne longer!
      this.actionLockTimer = 0.8;
      this.transitionTo("jump_rifle", { fade: 0.08, restart: true, timeScale: 0.72 });
    }
  }

  /** Smooth landing knee-absorb (`Gun_Jump_Down.fbx`) when touching down with Rifles or Pistol — zero T-pose! */
  triggerLand(horizontalSpeed: number): void {
    if (this.currentState === "death") return;
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (
      this.weaponContainer.visible &&
      (def.handMode === "two_hand_rifle" || def.handMode === "right_pistol")
    ) {
      // Shorter cushion when sprinting so landing flows smoothly right back into 8-way sprint
      this.actionLockTimer = horizontalSpeed > 3.0 ? 0.16 : 0.26;
      this.transitionTo("jump_rifle_land", { fade: 0.08, restart: true, timeScale: 1.55 });
    } else {
      // Release lock quickly on touchdown for bow/melee so locomotion resumes seamlessly
      this.actionLockTimer = Math.min(this.actionLockTimer, 0.1);
    }
  }

  triggerShoot(def: WeaponDef, isCrouching: boolean): void {
    if (this.currentState === "death") return;
    this.isReloadingAnim = false;

    // Smooth spring-damped recoil impulse (kickback + subtle upward muzzle rise)
    const heavy = def.fireStyle === "sniper" || def.fireStyle === "shotgun";
    this.recoilVel += heavy ? 1.55 : def.fireStyle === "arrow" ? 0.85 : 0.72;
    this.recoilPitchVel += heavy ? 2.4 : def.fireStyle === "bullet" ? 0.95 : 0.45;

    if (def.handMode === "right_melee") {
      this.actionLockTimer = 0.52;
      this.transitionTo("sword_slash", { fade: 0.1, restart: true, timeScale: 2.25 });
      return;
    }
    if (def.handMode === "right_staff") {
      this.actionLockTimer = 0.52;
      this.transitionTo("staff_slash", { fade: 0.1, restart: true, timeScale: 1.6 });
      return;
    }
    if (def.handMode === "left_bow") {
      // Real Mixamo bow recoil release -> smoothly chains into real bow_draw to re-nock the next arrow!
      this.arrowHideTimer = 0.28;
      this.actionLockTimer = 0.24;
      this.queuedBowDraw = true;
      this.transitionTo("bow_recoil", { fade: 0.06, restart: true, timeScale: 1.45 });
      return;
    }
    if (!isCrouching) {
      this.actionLockTimer = Math.max(this.actionLockTimer, 0.18);
      this.transitionTo("shoot", { fade: 0.07, restart: true, timeScale: 1.05 });
    }
  }

  triggerReload(duration: number): void {
    if (this.currentState === "death") return;
    this.queuedBowDraw = false;
    this.isReloadingAnim = true;
    this.actionLockTimer = duration;
    // Scale the 3.3s Mixamo reload clip cleanly to match each weapon's exact reload duration!
    const clipScale = THREE.MathUtils.clamp(3.3 / Math.max(0.8, duration), 1.1, 2.8);
    this.transitionTo("reload", { fade: 0.14, restart: true, timeScale: clipScale });
  }

  triggerHit(): void {
    if (this.currentState === "death") return;
    this.hitFlashTimer = 0.16;
    if (this.actionLockTimer <= 0 && !this.isCrouchState(this.currentState)) {
      this.actionLockTimer = 0.22;
      this.transitionTo("hit", { fade: 0.08, restart: true, timeScale: 1.1 });
    }
  }

  triggerDeath(): void {
    this.actionLockTimer = 999;
    this.queuedBowDraw = false;
    this.isReloadingAnim = false;
    this.nockedArrow.visible = false;
    this.transitionTo("death", { hardReset: true });
  }

  triggerVictoryDance(): void {
    this.actionLockTimer = 999;
    this.queuedBowDraw = false;
    this.isReloadingAnim = false;
    this.weaponContainer.visible = false;
    this.nockedArrow.visible = false;
    this.transitionTo("dance", { hardReset: true });
  }

  reset(spawnX: number, spawnY: number, spawnZ: number, faceYaw = Math.PI): void {
    this.pos.set(spawnX, spawnY, spawnZ);
    this.yaw = faceYaw;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.actionLockTimer = 0;
    this.queuedBowDraw = false;
    this.isReloadingAnim = false;
    this.recoilPos = 0;
    this.recoilVel = 0;
    this.recoilPitch = 0;
    this.recoilPitchVel = 0;
    this.smoothSpinePitch = 0;
    this.smoothTimeScale = 1;
    this.hitFlashTimer = 0;
    this.arrowHideTimer = 0;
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
      s === "turn_right" ||
      s === "bow_crouch_walk_fwd" ||
      s === "bow_crouch_walk_back" ||
      s === "bow_crouch_walk_left" ||
      s === "bow_crouch_turn_left" ||
      s === "bow_crouch_turn_right"
    );
  }

  private getIdleStateForActiveWeapon(): HeroAnimState {
    if (!this.weaponContainer.visible) return "orc_idle";
    const mode = WEAPON_BY_ID[this.activeWeaponId].handMode;
    if (mode === "right_melee") return "sword_idle";
    if (mode === "right_staff") return "staff_idle";
    if (mode === "left_bow") return "bow_aim_idle";
    return "idle";
  }

  /** Maps any 360-degree movement direction (localFwd, localRight) to the exact 45-degree Sprint clip! */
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
    const { localFwd, localRight, isCrouching, isSprinting, isAds } = input;

    // 1. ARCHERY BOW (11 dedicated real Mixamo bow animations!)
    if (mode === "left_bow") {
      if (isCrouching) {
        if (moving) {
          if (localFwd < -0.32) return "bow_crouch_walk_back";
          if (Math.abs(localRight) > Math.abs(localFwd) * 0.95) return "bow_crouch_walk_left";
          return "bow_crouch_walk_fwd";
        }
        if (turning) {
          return input.yawVelocity > 0 ? "bow_crouch_turn_left" : "bow_crouch_turn_right";
        }
        return "crouch";
      }
      if (moving) {
        return isSprinting ? "bow_sprint" : "bow_run";
      }
      return "bow_aim_idle";
    }

    // 2. MELEE SWORD & CLERIC STAFF
    if (mode === "right_melee" || mode === "right_staff") {
      if (isCrouching) {
        if (moving) {
          if (localFwd < -0.3) return "crouch_walk_back_right";
          if (localRight < -0.32) return "crouch_walk_fwd_left";
          return "crouch_walk_fwd";
        }
        return "sword_crouch";
      }
      if (moving) return "sword_run";
      return mode === "right_melee" ? "sword_idle" : "staff_idle";
    }

    // 3. RIFLES & SIDEARM PISTOL (Full 8-way sprint, directional crouch walk, ADS aim-walk & turns!)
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
      // Precision ADS aim-walk uses slow deliberate walking.fbx / walking backwards.fbx
      if (isAds) {
        return localFwd < -0.32 ? "walk_back" : "walk";
      }
      // Full 360-degree 8-directional athletic sprinting (Shift + ANY WASD)!
      if (isSprinting) {
        return this.pick8WaySprintState(localFwd, localRight);
      }
      // Normal standing walk/jog
      if (localFwd < -0.35 && Math.abs(localFwd) >= Math.abs(localRight)) {
        return "walk_back";
      }
      return "run";
    }

    if (turning) {
      return input.yawVelocity > 0 ? "stand_turn_left" : "stand_turn_right";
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
    const { dt, isDead, isVictory, isLobby, isAirborne, aimDirWorld } = input;

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.setEmissiveHex(0xff2a42, this.hitFlashTimer > 0 ? 0.55 : 0);
    }
    if (this.arrowHideTimer > 0) {
      this.arrowHideTimer = Math.max(0, this.arrowHideTimer - dt);
    }
    if (this.equipBlend < 1) {
      this.equipBlend = Math.min(1, this.equipBlend + dt * 5.8);
    }

    // Critically-damped spring physics for smooth gun/bow recoil kickback & muzzle rise
    const springK = 165;
    const dampC = 22;
    this.recoilVel += (-springK * this.recoilPos - dampC * this.recoilVel) * dt;
    this.recoilPos = THREE.MathUtils.clamp(this.recoilPos + this.recoilVel * dt, -0.02, 0.14);

    this.recoilPitchVel += (-140 * this.recoilPitch - 20 * this.recoilPitchVel) * dt;
    this.recoilPitch = THREE.MathUtils.clamp(this.recoilPitch + this.recoilPitchVel * dt, -0.04, 0.24);

    if (isLobby) {
      this.transitionTo("orc_idle", { fade: 0.2 });
    } else if (!isDead && !isVictory) {
      if (this.actionLockTimer > 0) {
        this.actionLockTimer -= dt;
        if (this.actionLockTimer <= 0) {
          this.isReloadingAnim = false;
          // Auto-chain bow_recoil smoothly into bow_draw so REX re-nocks an arrow cleanly!
          if (this.queuedBowDraw && WEAPON_BY_ID[this.activeWeaponId].handMode === "left_bow" && !isAirborne) {
            this.queuedBowDraw = false;
            this.actionLockTimer = 0.36;
            this.transitionTo("bow_draw", { fade: 0.12, restart: true, timeScale: 1.7 });
          } else {
            this.queuedBowDraw = false;
          }
        }
      } else if (!isAirborne) {
        const desired = this.pickLocomotionState(input);
        const fadeDur =
          desired === "stand_turn_left" ||
          desired === "stand_turn_right" ||
          desired === "turn_left" ||
          desired === "turn_right" ||
          desired === "bow_crouch_turn_left" ||
          desired === "bow_crouch_turn_right"
            ? 0.16
            : this.isCrouchState(desired) !== this.isCrouchState(this.currentState)
              ? 0.22
              : 0.18;

        this.transitionTo(desired, { fade: fadeDur });

        // Dynamic stride-matched animation playback speed -> ZERO foot sliding!
        const nativeSpd = CLIP_NATIVE_SPEED[desired];
        const activeAct = this.actions.get(this.currentState);
        if (activeAct && nativeSpd && input.horizontalSpeed > 0.12) {
          const targetScale = THREE.MathUtils.clamp(input.horizontalSpeed / nativeSpd, 0.58, 1.42);
          this.smoothTimeScale = THREE.MathUtils.lerp(this.smoothTimeScale, targetScale, Math.min(1, dt * 12));
          activeAct.setEffectiveTimeScale(this.smoothTimeScale);
        } else if (activeAct && !nativeSpd) {
          this.smoothTimeScale = THREE.MathUtils.lerp(this.smoothTimeScale, 1.0, Math.min(1, dt * 10));
          if (
            desired === "stand_turn_left" ||
            desired === "stand_turn_right" ||
            desired === "turn_left" ||
            desired === "turn_right" ||
            desired === "bow_crouch_turn_left" ||
            desired === "bow_crouch_turn_right"
          ) {
            const turnScale = THREE.MathUtils.clamp(Math.abs(input.yawVelocity) * 0.65, 0.85, 1.55);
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

    // Subtle, silky upper-body spine pitch aiming so REX leans naturally when aiming up/down!
    const allowSpineAim = !isLobby && !isDead && !isVictory && !this.isReloadingAnim;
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

  /**
   * Computes exact hand-locked weapon grip from our Blender-calibrated bone-local offsets,
   * smoothly blended with crosshair aim during combat & critically damped for silky weapon handling.
   */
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
      this.nockedArrow.visible = false;
      return;
    }

    const def = WEAPON_BY_ID[this.activeWeaponId];
    this.rightHandBone.getWorldPosition(this.tmpRh);
    this.tmpFwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));

    if (this.leftHandBone) {
      this.leftHandBone.getWorldPosition(this.tmpLh);
    } else {
      this.tmpLh.copy(this.tmpRh).addScaledVector(this.tmpFwd, 0.34);
    }

    const inActiveAim =
      !isLobby &&
      !isDead &&
      !isVictory &&
      !this.isReloadingAnim &&
      this.currentState !== "jump_rifle" &&
      this.currentState !== "jump_rifle_land" &&
      this.currentState !== "jump_bow" &&
      this.currentState !== "jump_melee" &&
      this.currentState !== "jump_free" &&
      this.currentState !== "hit";

    if (def.handMode === "two_hand_rifle") {
      this.nockedArrow.visible = false;
      // 1. Exact Blender-calibrated RightHand pistol-grip anchor
      this.computeBoneGrip(
        this.rightHandBone,
        GRIP_RIGHT_GUN_POS,
        GRIP_RIGHT_GUN_QUAT,
        this.tmpTargetPos,
        this.tmpTargetQuat,
      );

      // 2. When aiming/walking/crouching/shooting (NOT reloading/jumping!), blend onto the two-hand palm support axis!
      if (inActiveAim && this.leftHandBone) {
        this.tmpAim.subVectors(this.tmpLh, this.tmpRh);
        if (this.tmpAim.lengthSq() < 0.015) {
          this.tmpAim.copy(this.tmpFwd);
        } else {
          this.tmpAim.normalize();
        }
        if (aimDirWorld) {
          // During low-carry athletic sprint, keep rifle tight to the hands; during ADS/aiming, track crosshair closely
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
      this.nockedArrow.visible = false;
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
    } else if (def.handMode === "left_bow" && this.leftHandBone) {
      // Exact Blender-calibrated LeftHand grip inside the emerald handguard!
      this.computeBoneGrip(
        this.leftHandBone,
        GRIP_BOW_POS,
        GRIP_BOW_QUAT,
        this.tmpTargetPos,
        this.tmpTargetQuat,
      );

      // Gentle aim alignment during bow_aim_idle / bow_recoil without fighting the real Mixamo arm animation
      if (
        inActiveAim &&
        aimDirWorld &&
        (this.currentState === "bow_aim_idle" || this.currentState === "bow_recoil")
      ) {
        this.tmpAim.copy(aimDirWorld).normalize();
        this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
        this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
        this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);
        this.tmpAimQuat.setFromRotationMatrix(this.tmpMat);
        this.tmpTargetQuat.slerp(this.tmpAimQuat, isAds ? 0.55 : 0.35);
      }

      // Dynamic Glowing Emerald Arrow connecting REX's RightHand (bowstring fingers) -> LeftHand (arrow rest)!
      const showArrow =
        inActiveAim &&
        this.arrowHideTimer <= 0 &&
        (this.currentState === "bow_aim_idle" || this.currentState === "bow_draw");
      if (showArrow) {
        this.tmpAim.subVectors(this.tmpLh, this.tmpRh);
        const drawDist = this.tmpAim.length();
        if (drawDist > 0.14) {
          this.tmpAim.divideScalar(drawDist);
          this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
          this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
          this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);
          this.nockedArrow.visible = true;
          // Anchor arrow across LeftHand bow shelf aimed straight from RightHand bowstring -> crosshair!
          this.nockedArrow.position.copy(this.tmpLh).addScaledVector(this.tmpAim, -0.18);
          this.nockedArrow.quaternion.setFromRotationMatrix(this.tmpMat);
        } else {
          this.nockedArrow.visible = false;
        }
      } else {
        this.nockedArrow.visible = false;
      }
    } else if (def.handMode === "right_melee") {
      this.nockedArrow.visible = false;
      // Exact Blender-verified upright Crimson Claymore grip (both hands on hilt, blade UP!)
      this.computeBoneGrip(
        this.rightHandBone,
        GRIP_CLAYMORE_POS,
        GRIP_CLAYMORE_QUAT,
        this.tmpTargetPos,
        this.tmpTargetQuat,
      );
    } else {
      this.nockedArrow.visible = false;
      // Exact Blender-verified upright Sun Cleric Staff grip (orb proud above shoulder!)
      this.computeBoneGrip(
        this.rightHandBone,
        GRIP_STAFF_POS,
        GRIP_STAFF_QUAT,
        this.tmpTargetPos,
        this.tmpTargetQuat,
      );
    }

    // Smooth weapon draw-in drop when swapping weapons
    if (this.equipBlend < 1) {
      const e = 1 - (1 - this.equipBlend) * (1 - this.equipBlend);
      this.tmpTargetPos.y -= (1 - e) * 0.18;
    }

    // Silky high-speed exponential damping eliminates micro-jitter & crossfade snaps while staying locked to the hand!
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
      this.pos.x + Math.sin(this.yaw) * 0.7,
      this.pos.y + (isCrouching ? 0.88 : 1.32),
      this.pos.z + Math.cos(this.yaw) * 0.7,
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
    disposeTree(this.nockedArrow);
    this.nockedArrow.removeFromParent();
    this.root.removeFromParent();
    this.weaponContainer.removeFromParent();
  }
}
