import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { MovementGait } from "./AudioManager";
import type { WeaponDef, WeaponId } from "./weaponsData";
import { WEAPON_BY_ID } from "./weaponsData";

export type HeroAnimState =
  | "idle"
  | "orc_idle"
  | "walk"
  | "run"
  | "crouch"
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
  | "jump_rifle"
  | "jump_melee"
  | "jump_free";

export class HeroController {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3(0, 0, 8);
  yaw = Math.PI;

  private modelRoot: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private currentState: HeroAnimState = "orc_idle";
  private actionLockTimer = 0;

  // Named Mixamo humanoid bones for crisp weapon & archery bow posture!
  private rightHandBone: THREE.Object3D | null = null;
  private leftHandBone: THREE.Object3D | null = null;
  private spineBone: THREE.Object3D | null = null;
  private leftArmBone: THREE.Object3D | null = null;
  private leftForeArmBone: THREE.Object3D | null = null;
  private rightArmBone: THREE.Object3D | null = null;
  private rightForeArmBone: THREE.Object3D | null = null;

  private readonly weaponContainer = new THREE.Group();
  private readonly weaponCache = new Map<WeaponId, THREE.Object3D>();
  private activeWeaponId: WeaponId = "assault_m4";
  private activeWeaponObj: THREE.Object3D | null = null;

  // Visible glowing emerald nocked arrow when holding Ranger Bow!
  private readonly nockedArrow: THREE.Mesh;
  private arrowReNockTimer = 0;

  private recoilKick = 0;
  private hitFlashTimer = 0;
  private crouchWalkBob = 0;
  private readonly heroMaterials: THREE.MeshStandardMaterial[] = [];

  private readonly loader = new GLTFLoader();
  // Pre-allocated scratch objects (ZERO per-frame GC allocations!)
  private readonly tmpRh = new THREE.Vector3();
  private readonly tmpLh = new THREE.Vector3();
  private readonly tmpFwd = new THREE.Vector3();
  private readonly tmpAim = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpBoneOffsetQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.root.name = "REX_HeroRoot";
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    this.weaponContainer.name = "REX_WeaponMount";
    scene.add(this.root);
    scene.add(this.weaponContainer);

    const arrowGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.78, 6);
    arrowGeo.rotateX(Math.PI / 2);
    this.nockedArrow = new THREE.Mesh(
      arrowGeo,
      new THREE.MeshBasicMaterial({ color: 0x4dff9b }),
    );
    this.nockedArrow.visible = false;
    scene.add(this.nockedArrow);
  }

  async load(onProgress?: (pct: number) => void, isLowQuality = false, initialWeapon: WeaponId = "assault_m4"): Promise<void> {
    const gltf = await new Promise<Awaited<ReturnType<GLTFLoader["loadAsync"]>>>((resolve, reject) => {
      this.loader.load(
        "/models/hero.glb",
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
      else if (n === "mixamorigSpine2" || n === "mixamorigSpine1") this.spineBone = obj;
      else if (n === "mixamorigLeftArm") this.leftArmBone = obj;
      else if (n === "mixamorigLeftForeArm") this.leftForeArmBone = obj;
      else if (n === "mixamorigRightArm") this.rightArmBone = obj;
      else if (n === "mixamorigRightForeArm") this.rightForeArmBone = obj;
    });

    this.root.add(this.modelRoot);
    this.mixer = new THREE.AnimationMixer(this.modelRoot);

    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip);
      this.actions.set(clip.name.toLowerCase(), action);
    }

    this.activeWeaponId = initialWeapon;
    // Start straight & weapon-less in Lobby `orc_idle`!
    this.weaponContainer.visible = false;
    this.playState("orc_idle", true);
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
    if (!showInHand) {
      this.nockedArrow.visible = false;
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
    this.recoilKick = 0;
    this.hitFlashTimer = 0;
    this.crouchWalkBob = 0;
    this.weaponContainer.visible = false;
    this.nockedArrow.visible = false;
    this.setEmissiveHex(0x000000, 0);

    // CRITICAL BUG FIX: stop EVERY previous AnimationAction (e.g. clamped `death` / `crouch`) before starting `orc_idle`!
    this.mixer?.stopAllAction();
    this.currentState = "orc_idle";
    this.playState("orc_idle", true);
  }

  playState(state: HeroAnimState, force = false, timeScale = 1.0): void {
    if (!this.mixer) return;
    if (!force && this.currentState === state) return;
    if (!force && this.currentState === "death") return;

    const next = this.actions.get(state) ?? this.actions.get("idle") ?? this.actions.get("orc_idle");
    const prev = this.actions.get(this.currentState);
    if (!next) return;

    // Ensure no zombie actions linger at weight > 0 when forcing a clean reset!
    if (force && (state === "orc_idle" || state === "death" || state === "dance")) {
      this.mixer.stopAllAction();
    } else {
      for (const [key, act] of this.actions) {
        if (act !== next && act !== prev && act.isRunning()) {
          act.stop();
        }
        // Explicitly prevent a finished clamped `death` clip from ever bleeding into living states
        if (key === "death" && state !== "death") {
          act.stop();
        }
      }
    }

    next.enabled = true;
    next.setEffectiveWeight(1.0);
    next.setEffectiveTimeScale(timeScale);
    next.reset();

    if (state === "death") {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else if (
      state === "hit" ||
      state === "reload" ||
      state === "sword_slash" ||
      state === "staff_slash" ||
      state === "jump_rifle" ||
      state === "jump_melee" ||
      state === "jump_free"
    ) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = false;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = false;
    }

    if (prev && prev !== next && !force) {
      next.crossFadeFrom(prev, state === "shoot" || state === "hit" ? 0.08 : 0.14, false);
    } else if (prev && prev !== next) {
      prev.stop();
    }
    next.play();
    this.currentState = state;
  }

  triggerJump(): void {
    if (this.currentState === "death") return;
    if (!this.weaponContainer.visible) {
      this.actionLockTimer = 0.58;
      this.playState("jump_free", true, 1.15);
      return;
    }
    const def = WEAPON_BY_ID[this.activeWeaponId];
    if (def.handMode === "right_melee" || def.handMode === "right_staff" || def.handMode === "left_bow") {
      this.actionLockTimer = 0.62;
      this.playState("jump_melee", true, 1.18);
    } else {
      this.actionLockTimer = 0.55;
      this.playState("jump_rifle", true, 1.05);
    }
  }

  triggerShoot(def: WeaponDef, isCrouching: boolean): void {
    if (this.currentState === "death") return;
    this.recoilKick = def.fireStyle === "sniper" || def.fireStyle === "shotgun" ? 0.11 : 0.055;

    if (def.handMode === "right_melee") {
      this.actionLockTimer = 0.55;
      this.playState("sword_slash", true, 2.2);
      return;
    }
    if (def.handMode === "right_staff") {
      this.actionLockTimer = 0.55;
      this.playState("staff_slash", true, 1.55);
      return;
    }
    if (def.handMode === "left_bow") {
      this.arrowReNockTimer = 0.28;
      this.recoilKick = 0.08;
      return;
    }
    if (!isCrouching) {
      this.actionLockTimer = Math.max(this.actionLockTimer, 0.2);
      this.playState("shoot", true, 1.0);
    }
  }

  triggerReload(duration: number): void {
    if (this.currentState === "death") return;
    this.actionLockTimer = duration;
    this.playState("reload", true, 1.0);
  }

  triggerHit(): void {
    if (this.currentState === "death") return;
    this.hitFlashTimer = 0.16;
    if (this.actionLockTimer <= 0 && this.currentState !== "crouch" && this.currentState !== "sword_crouch") {
      this.actionLockTimer = 0.22;
      this.playState("hit", true, 1.0);
    }
  }

  triggerDeath(): void {
    this.actionLockTimer = 999;
    this.nockedArrow.visible = false;
    this.playState("death", true, 1.0);
  }

  triggerVictoryDance(): void {
    this.actionLockTimer = 999;
    this.weaponContainer.visible = false;
    this.nockedArrow.visible = false;
    this.playState("dance", true, 1.0);
  }

  reset(spawnX: number, spawnY: number, spawnZ: number, faceYaw = Math.PI): void {
    this.pos.set(spawnX, spawnY, spawnZ);
    this.yaw = faceYaw;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.actionLockTimer = 0;
    this.recoilKick = 0;
    this.hitFlashTimer = 0;
    this.crouchWalkBob = 0;
    this.arrowReNockTimer = 0;
    this.weaponContainer.visible = true;
    this.setEmissiveHex(0x000000, 0);

    // CRITICAL: wipe all running/clamped actions cleanly!
    this.mixer?.stopAllAction();
    const idleForWeapon = this.getIdleStateForActiveWeapon();
    this.currentState = idleForWeapon;
    this.playState(idleForWeapon, true);
  }

  private getIdleStateForActiveWeapon(): HeroAnimState {
    if (!this.weaponContainer.visible) return "orc_idle";
    const mode = WEAPON_BY_ID[this.activeWeaponId].handMode;
    if (mode === "right_melee") return "sword_idle";
    if (mode === "right_staff") return "staff_idle";
    return "idle";
  }

  private setEmissiveHex(hex: number, intensity: number): void {
    for (const m of this.heroMaterials) {
      m.emissive.setHex(hex);
      m.emissiveIntensity = intensity;
    }
  }

  update(
    dt: number,
    gait: MovementGait,
    isCrouching: boolean,
    isAirborne: boolean,
    isDead: boolean,
    isVictory: boolean,
    isLobby: boolean,
    aimDirWorld?: THREE.Vector3,
  ): void {
    if (isCrouching && gait === "crouch" && !isAirborne) {
      this.crouchWalkBob += dt * 7.5;
    } else {
      this.crouchWalkBob = 0;
    }

    const bobY = isCrouching && gait === "crouch" && !isAirborne ? Math.abs(Math.sin(this.crouchWalkBob)) * 0.045 : 0;
    this.root.position.set(this.pos.x, this.pos.y + bobY, this.pos.z);
    this.root.rotation.y = this.yaw;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.setEmissiveHex(0xff2a42, this.hitFlashTimer > 0 ? 0.55 : 0);
    }
    if (this.recoilKick > 0) {
      this.recoilKick = Math.max(0, this.recoilKick - dt * 0.65);
    }
    if (this.arrowReNockTimer > 0) {
      this.arrowReNockTimer = Math.max(0, this.arrowReNockTimer - dt);
    }

    if (isLobby) {
      this.playState("orc_idle");
    } else if (!isDead && !isVictory) {
      if (this.actionLockTimer > 0) {
        this.actionLockTimer -= dt;
      } else if (!isAirborne) {
        const mode = WEAPON_BY_ID[this.activeWeaponId].handMode;
        const isBladeOrStaff = mode === "right_melee" || mode === "right_staff";
        if (isCrouching) {
          this.playState(isBladeOrStaff ? "sword_crouch" : "crouch");
        } else if (gait === "run") {
          this.playState(isBladeOrStaff ? "sword_run" : "run");
        } else if (gait === "walk") {
          this.playState(isBladeOrStaff ? "sword_run" : "walk", false, isBladeOrStaff ? 0.72 : 1.0);
        } else {
          this.playState(this.getIdleStateForActiveWeapon());
        }
      }
    }

    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Apply proper upper-body Archery Bow-Holding Posture when Ranger Bow is equipped in-match!
    const def = WEAPON_BY_ID[this.activeWeaponId];
    const isBowMode = !isLobby && !isDead && !isVictory && this.weaponContainer.visible && def.handMode === "left_bow";
    if (isBowMode) {
      this.applyBowArcheryPosture();
    }

    this.root.updateMatrixWorld(true);
    this.updateWeaponPlacement(isBowMode, aimDirWorld);
  }

  /**
   * Sculpt REX's upper body into a proper archery draw stance after AnimationMixer updates:
   * - Slight sideways torso twist
   * - Left arm extended straight forward holding the Ranger Bow steady
   * - Right arm bent back drawing the bowstring toward REX's right cheek
   */
  private applyBowArcheryPosture(): void {
    if (this.spineBone) {
      this.tmpEuler.set(0, -0.42, 0, "YXZ");
      this.tmpBoneOffsetQuat.setFromEuler(this.tmpEuler);
      this.spineBone.quaternion.multiply(this.tmpBoneOffsetQuat);
    }
    if (this.leftArmBone) {
      this.tmpEuler.set(-0.22, 0.35, 0.28, "XYZ");
      this.tmpBoneOffsetQuat.setFromEuler(this.tmpEuler);
      this.leftArmBone.quaternion.multiply(this.tmpBoneOffsetQuat);
    }
    if (this.leftForeArmBone) {
      this.tmpEuler.set(0.18, -0.15, -0.18, "XYZ");
      this.tmpBoneOffsetQuat.setFromEuler(this.tmpEuler);
      this.leftForeArmBone.quaternion.multiply(this.tmpBoneOffsetQuat);
    }
    if (this.rightArmBone) {
      const pull = this.arrowReNockTimer > 0 ? 0.12 : 0.48;
      this.tmpEuler.set(-0.18, -pull, -0.32, "XYZ");
      this.tmpBoneOffsetQuat.setFromEuler(this.tmpEuler);
      this.rightArmBone.quaternion.multiply(this.tmpBoneOffsetQuat);
    }
    if (this.rightForeArmBone) {
      this.tmpEuler.set(0.25, 0.55, 0.22, "XYZ");
      this.tmpBoneOffsetQuat.setFromEuler(this.tmpEuler);
      this.rightForeArmBone.quaternion.multiply(this.tmpBoneOffsetQuat);
    }
  }

  private updateWeaponPlacement(isBowMode: boolean, aimDirWorld?: THREE.Vector3): void {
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
      this.tmpLh.copy(this.tmpRh).addScaledVector(this.tmpFwd, 0.35);
    }

    if (def.handMode === "two_hand_rifle" && this.leftHandBone) {
      this.nockedArrow.visible = false;
      this.tmpAim.subVectors(this.tmpLh, this.tmpRh);
      if (this.tmpAim.lengthSq() < 0.01) {
        this.tmpAim.copy(this.tmpFwd);
      } else {
        this.tmpAim.normalize();
      }
      if (aimDirWorld) {
        this.tmpAim.lerp(aimDirWorld, 0.35).normalize();
      } else {
        this.tmpAim.lerp(this.tmpFwd, 0.25).normalize();
      }

      this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
      this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
      this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);

      this.weaponContainer.position.copy(this.tmpRh);
      this.weaponContainer.position.addScaledVector(this.tmpAim, 0.05 - this.recoilKick);
      this.weaponContainer.position.y -= 0.03;
      this.weaponContainer.quaternion.setFromRotationMatrix(this.tmpMat);
    } else if (def.handMode === "right_pistol") {
      this.nockedArrow.visible = false;
      if (aimDirWorld) {
        this.tmpAim.copy(aimDirWorld).normalize();
      } else {
        this.tmpAim.copy(this.tmpFwd);
      }
      this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
      this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
      this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);

      this.weaponContainer.position.copy(this.tmpRh);
      this.weaponContainer.position.addScaledVector(this.tmpAim, 0.09 - this.recoilKick);
      this.weaponContainer.position.y += 0.02;
      this.weaponContainer.quaternion.setFromRotationMatrix(this.tmpMat);
    } else if (isBowMode && this.leftHandBone) {
      // Hold Ranger Bow vertically in extended LeftHand aimed straight down the crosshair!
      if (aimDirWorld) {
        this.tmpAim.copy(aimDirWorld).normalize();
      } else {
        this.tmpAim.copy(this.tmpFwd);
      }
      this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
      this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
      this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);

      this.weaponContainer.position.copy(this.tmpLh);
      this.weaponContainer.position.addScaledVector(this.tmpAim, 0.07);
      this.weaponContainer.quaternion.setFromRotationMatrix(this.tmpMat);

      // Show glowing emerald nocked arrow held neatly across the bow shelf ready to shoot!
      if (this.arrowReNockTimer <= 0) {
        this.nockedArrow.visible = true;
        this.nockedArrow.position.copy(this.tmpLh).addScaledVector(this.tmpAim, -0.05);
        this.nockedArrow.quaternion.setFromRotationMatrix(this.tmpMat);
      } else {
        this.nockedArrow.visible = false;
      }
    } else if (def.handMode === "right_melee") {
      this.nockedArrow.visible = false;
      // Attach Crimson Claymore directly to REX's animated RightHand bone so real Mixamo Sword_Slash / Sword_Idle drive the blade!
      this.rightHandBone.getWorldQuaternion(this.tmpQuat);
      this.tmpEuler.set(Math.PI * 0.48, 0, -Math.PI * 0.5, "XYZ");
      this.tmpBoneOffsetQuat.setFromEuler(this.tmpEuler);
      this.weaponContainer.position.copy(this.tmpRh);
      this.weaponContainer.quaternion.copy(this.tmpQuat).multiply(this.tmpBoneOffsetQuat);
      this.weaponContainer.translateY(0.06);
    } else {
      this.nockedArrow.visible = false;
      // Attach Sun Cleric Staff directly to REX's animated RightHand bone so real Mixamo staffIdle / staff_Slash drive the staff!
      this.rightHandBone.getWorldQuaternion(this.tmpQuat);
      this.tmpEuler.set(Math.PI * 0.5, 0, -Math.PI * 0.5, "XYZ");
      this.tmpBoneOffsetQuat.setFromEuler(this.tmpEuler);
      this.weaponContainer.position.copy(this.tmpRh);
      this.weaponContainer.quaternion.copy(this.tmpQuat).multiply(this.tmpBoneOffsetQuat);
    }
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
    this.nockedArrow.geometry.dispose();
    (this.nockedArrow.material as THREE.Material).dispose();
    this.nockedArrow.removeFromParent();
    this.root.removeFromParent();
    this.weaponContainer.removeFromParent();
  }
}
