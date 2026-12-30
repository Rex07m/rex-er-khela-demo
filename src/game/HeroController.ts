import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { MovementGait } from "./AudioManager";
import type { WeaponDef, WeaponId } from "./weaponsData";
import { WEAPON_BY_ID } from "./weaponsData";

export type HeroAnimState = "idle" | "walk" | "run" | "crouch" | "shoot" | "reload" | "hit" | "death" | "dance";

export class HeroController {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3(0, 0, 8);
  yaw = Math.PI;

  private modelRoot: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private currentState: HeroAnimState = "idle";
  private actionLockTimer = 0;

  private rightHandBone: THREE.Object3D | null = null;
  private leftHandBone: THREE.Object3D | null = null;

  private readonly weaponContainer = new THREE.Group();
  private readonly weaponCache = new Map<WeaponId, THREE.Object3D>();
  private activeWeaponId: WeaponId = "assault_m4";
  private activeWeaponObj: THREE.Object3D | null = null;

  private meleeSwingTimer = 0;
  private recoilKick = 0;
  private hitFlashTimer = 0;
  private crouchWalkBob = 0;
  private readonly heroMaterials: THREE.MeshStandardMaterial[] = [];

  private readonly loader = new GLTFLoader();
  private readonly tmpRh = new THREE.Vector3();
  private readonly tmpLh = new THREE.Vector3();
  private readonly tmpAim = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.root.name = "REX_HeroRoot";
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    this.weaponContainer.name = "REX_WeaponMount";
    scene.add(this.root);
    scene.add(this.weaponContainer);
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
      if (obj.name === "mixamorig:RightHand" || obj.name === "mixamorigRightHand") {
        this.rightHandBone = obj;
      } else if (obj.name === "mixamorig:LeftHand" || obj.name === "mixamorigLeftHand") {
        this.leftHandBone = obj;
      }
    });

    this.root.add(this.modelRoot);
    this.mixer = new THREE.AnimationMixer(this.modelRoot);

    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip);
      this.actions.set(clip.name.toLowerCase(), action);
    }

    this.playState("idle", true);
    await this.equipWeapon(initialWeapon);
  }

  async equipWeapon(id: WeaponId): Promise<void> {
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
  }

  playState(state: HeroAnimState, force = false): void {
    if (!this.mixer) return;
    if (!force && this.currentState === state) return;
    if (!force && this.currentState === "death") return;

    const next = this.actions.get(state) ?? this.actions.get("idle");
    const prev = this.actions.get(this.currentState);
    if (!next) return;

    next.enabled = true;
    next.reset();
    next.timeScale = 1.0;

    if (state === "death") {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else if (state === "hit" || state === "reload") {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = false;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = false;
    }

    if (prev && prev !== next) {
      next.crossFadeFrom(prev, state === "shoot" || state === "hit" ? 0.08 : 0.16, false);
    }
    next.play();
    this.currentState = state;
  }

  triggerShoot(def: WeaponDef, isCrouching: boolean): void {
    if (this.currentState === "death") return;
    this.recoilKick = def.fireStyle === "sniper" || def.fireStyle === "shotgun" ? 0.11 : 0.055;
    if (def.fireStyle === "melee") {
      this.meleeSwingTimer = 0.28;
    }
    if (!isCrouching) {
      this.actionLockTimer = Math.max(this.actionLockTimer, 0.22);
      this.playState("shoot", true);
    }
  }

  triggerReload(duration: number): void {
    if (this.currentState === "death") return;
    this.actionLockTimer = duration;
    this.playState("reload", true);
  }

  triggerHit(): void {
    if (this.currentState === "death") return;
    this.hitFlashTimer = 0.16;
    if (this.actionLockTimer <= 0 && this.currentState !== "crouch") {
      this.actionLockTimer = 0.22;
      this.playState("hit", true);
    }
  }

  triggerDeath(): void {
    this.actionLockTimer = 999;
    this.playState("death", true);
  }

  triggerVictoryDance(): void {
    this.actionLockTimer = 999;
    this.weaponContainer.visible = false;
    this.playState("dance", true);
  }

  reset(spawnX: number, spawnY: number, spawnZ: number, faceYaw = Math.PI): void {
    this.pos.set(spawnX, spawnY, spawnZ);
    this.yaw = faceYaw;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.actionLockTimer = 0;
    this.meleeSwingTimer = 0;
    this.recoilKick = 0;
    this.hitFlashTimer = 0;
    this.crouchWalkBob = 0;
    this.weaponContainer.visible = true;
    this.setEmissiveHex(0x000000, 0);
    this.currentState = "idle";
    this.playState("idle", true);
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
    isDead: boolean,
    isVictory: boolean,
    aimDirWorld?: THREE.Vector3,
  ): void {
    if (isCrouching && gait === "crouch") {
      this.crouchWalkBob += dt * 7.5;
    } else {
      this.crouchWalkBob = 0;
    }

    const bobY = isCrouching && gait === "crouch" ? Math.abs(Math.sin(this.crouchWalkBob)) * 0.045 : 0;
    this.root.position.set(this.pos.x, this.pos.y + bobY, this.pos.z);
    this.root.rotation.y = this.yaw;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.setEmissiveHex(0xff2a42, this.hitFlashTimer > 0 ? 0.55 : 0);
    }

    if (this.recoilKick > 0) {
      this.recoilKick = Math.max(0, this.recoilKick - dt * 0.65);
    }

    if (this.meleeSwingTimer > 0) {
      this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
    }

    if (!isDead && !isVictory) {
      if (this.actionLockTimer > 0) {
        this.actionLockTimer -= dt;
      } else if (isCrouching) {
        this.playState("crouch");
      } else if (gait === "run") {
        this.playState("run");
      } else if (gait === "walk") {
        this.playState("walk");
      } else {
        this.playState("idle");
      }
    }

    if (this.mixer) {
      this.mixer.update(dt);
    }

    this.root.updateMatrixWorld(true);
    this.updateWeaponPlacement(aimDirWorld);
  }

  private updateWeaponPlacement(aimDirWorld?: THREE.Vector3): void {
    if (!this.activeWeaponObj || !this.rightHandBone || !this.weaponContainer.visible) return;
    const def = WEAPON_BY_ID[this.activeWeaponId];

    this.rightHandBone.getWorldPosition(this.tmpRh);
    if (this.leftHandBone) {
      this.leftHandBone.getWorldPosition(this.tmpLh);
    } else {
      this.tmpLh.copy(this.tmpRh).add(new THREE.Vector3(Math.sin(this.yaw) * 0.35, 0, Math.cos(this.yaw) * 0.35));
    }

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);

    if (def.handMode === "two_hand_rifle" && this.leftHandBone) {
      this.tmpAim.subVectors(this.tmpLh, this.tmpRh);
      if (this.tmpAim.lengthSq() < 0.01) {
        this.tmpAim.set(fwdX, 0, fwdZ);
      } else {
        this.tmpAim.normalize();
      }
      if (aimDirWorld) {
        this.tmpAim.lerp(aimDirWorld, 0.35).normalize();
      } else {
        this.tmpAim.lerp(new THREE.Vector3(fwdX, 0, fwdZ), 0.25).normalize();
      }

      this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
      this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
      this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);

      this.weaponContainer.position.copy(this.tmpRh);
      this.weaponContainer.position.addScaledVector(this.tmpAim, 0.05 - this.recoilKick);
      this.weaponContainer.position.y -= 0.03;
      this.weaponContainer.quaternion.setFromRotationMatrix(this.tmpMat);
    } else if (def.handMode === "right_pistol") {
      if (aimDirWorld) {
        this.tmpAim.copy(aimDirWorld).normalize();
      } else {
        this.tmpAim.set(fwdX, 0, fwdZ).normalize();
      }
      this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
      this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
      this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);

      this.weaponContainer.position.copy(this.tmpRh);
      this.weaponContainer.position.addScaledVector(this.tmpAim, 0.09 - this.recoilKick);
      this.weaponContainer.position.y += 0.02;
      this.weaponContainer.quaternion.setFromRotationMatrix(this.tmpMat);
    } else if (def.handMode === "left_bow" && this.leftHandBone) {
      this.tmpAim.set(fwdX, aimDirWorld ? aimDirWorld.y * 0.45 : 0, fwdZ).normalize();
      this.tmpSide.crossVectors(this.worldUp, this.tmpAim).normalize();
      this.tmpUp.crossVectors(this.tmpAim, this.tmpSide).normalize();
      this.tmpMat.makeBasis(this.tmpSide, this.tmpUp, this.tmpAim);

      this.weaponContainer.position.copy(this.tmpLh);
      this.weaponContainer.position.addScaledVector(this.tmpAim, 0.06);
      this.weaponContainer.quaternion.setFromRotationMatrix(this.tmpMat);
    } else if (def.handMode === "right_melee") {
      const swingProg = this.meleeSwingTimer > 0 ? 1 - this.meleeSwingTimer / 0.28 : 0;
      const swingYawOffset = this.meleeSwingTimer > 0 ? -1.1 + swingProg * 2.3 : -0.35;
      const swingPitch = this.meleeSwingTimer > 0 ? 1.15 : 0.45;

      this.weaponContainer.position.copy(this.tmpRh);
      this.weaponContainer.position.x += fwdX * 0.08;
      this.weaponContainer.position.z += fwdZ * 0.08;
      this.weaponContainer.rotation.set(swingPitch, this.yaw + swingYawOffset, 0.22, "YXZ");
    } else {
      const castTilt = this.recoilKick > 0 ? 0.55 : 0.22;
      this.weaponContainer.position.copy(this.tmpRh);
      this.weaponContainer.position.x += fwdX * 0.09;
      this.weaponContainer.position.z += fwdZ * 0.09;
      this.weaponContainer.rotation.set(castTilt, this.yaw, 0.08, "YXZ");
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
    this.root.removeFromParent();
    this.weaponContainer.removeFromParent();
  }
}
