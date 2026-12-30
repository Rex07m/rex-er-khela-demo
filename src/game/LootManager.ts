import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assetUrl } from "../lib/assetUrl";
import type { ArenaEnvironment } from "./ArenaEnvironment";

export type LootKind = "medkit" | "cash" | "chest" | "ammo";

export interface LootPickupEvent {
  kind: LootKind;
  amount: number;
  label: string;
}

interface ActiveLootItem {
  id: number;
  kind: LootKind;
  amount: number;
  baseY: number;
  age: number;
  pos: THREE.Vector3;
  root: THREE.Group;
  ring: THREE.Mesh;
  beam?: THREE.Mesh;
}

const LOOT_URLS: Record<LootKind, string> = {
  medkit: assetUrl("/models/loot/medkit.glb"),
  cash: assetUrl("/models/loot/cash_bundle.glb"),
  chest: assetUrl("/models/loot/treasure_chest.glb"),
  ammo: assetUrl("/models/loot/ammo_crate.glb"),
};

export class LootManager {
  readonly group = new THREE.Group();
  private readonly items: ActiveLootItem[] = [];
  private readonly templates = new Map<LootKind, THREE.Object3D>();
  private readonly loader = new GLTFLoader();
  private nextId = 1;

  private readonly ringGeo = new THREE.RingGeometry(0.45, 0.64, 24);
  private readonly chestRingGeo = new THREE.RingGeometry(0.95, 1.32, 32);
  private readonly chestBeamGeo = new THREE.CylinderGeometry(0.35, 0.72, 10.5, 16, 1, true);

  constructor(scene: THREE.Scene) {
    this.group.name = "ArenaLootDrops";
    scene.add(this.group);
  }

  async loadTemplates(): Promise<void> {
    const kinds: LootKind[] = ["medkit", "cash", "chest", "ammo"];
    await Promise.all(
      kinds.map(async (kind) => {
        const gltf = await this.loader.loadAsync(LOOT_URLS[kind]);
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = true;
          }
        });
        this.templates.set(kind, gltf.scene);
      }),
    );
  }

  spawnNpcDrops(
    pos: THREE.Vector3,
    arena: ArenaEnvironment,
    playerHpFraction: number,
    reserveAmmo: number,
  ): void {
    const baseAngle = Math.random() * Math.PI * 2;

    // 1) Old Ammo Crate drop (+45 Reserve Ammo) — guaranteed when < 130 reserve ammo, 80% otherwise!
    if (reserveAmmo < 130 || Math.random() < 0.8) {
      const ax = pos.x + Math.cos(baseAngle) * 0.78;
      const az = pos.z + Math.sin(baseAngle) * 0.78;
      this.spawnItem("ammo", ax, az, arena.getGroundHeight(ax, az, pos.y + 0.5), 45);
    }

    // 2) Bonus Coin Bundle drop (+40 to +85 Coins)
    const coinAmt = 40 + Math.floor(Math.random() * 46);
    const angle2 = baseAngle + Math.PI * 0.68;
    const cx = pos.x + Math.cos(angle2) * 0.86;
    const cz = pos.z + Math.sin(angle2) * 0.86;
    this.spawnItem("cash", cx, cz, arena.getGroundHeight(cx, cz, pos.y + 0.5), coinAmt);

    // 3) Medikit drop (+35 HP) — guaranteed when hurt (< 82% HP), 55% otherwise!
    if (playerHpFraction < 0.82 || Math.random() < 0.55) {
      const angle3 = baseAngle + Math.PI * 1.36;
      const mx = pos.x + Math.cos(angle3) * 0.92;
      const mz = pos.z + Math.sin(angle3) * 0.92;
      this.spawnItem("medkit", mx, mz, arena.getGroundHeight(mx, mz, pos.y + 0.5), 35);
    }
  }

  spawnBossTreasureChest(pos: THREE.Vector3, arena: ArenaEnvironment): void {
    // Huge Boss Jackpot: 1,000 to 2,000 Coins!
    const jackpot = 1000 + Math.floor(Math.random() * 1001);
    const groundY = arena.getGroundHeight(pos.x, pos.z, pos.y + 0.5);
    this.spawnItem("chest", pos.x, pos.z, groundY, jackpot);
  }

  hasUnclaimedChest(): boolean {
    return this.items.some((i) => i.kind === "chest");
  }

  private spawnItem(kind: LootKind, x: number, z: number, groundY: number, amount: number): void {
    const tpl = this.templates.get(kind);
    if (!tpl) return;

    const root = new THREE.Group();
    root.position.set(x, groundY, z);

    const mesh = tpl.clone(true);
    if (kind === "ammo") {
      mesh.scale.setScalar(1.22);
      mesh.position.y = 0.06;
    } else if (kind === "cash") {
      mesh.scale.setScalar(1.32);
      mesh.position.y = 0.16;
    } else if (kind === "medkit") {
      mesh.scale.setScalar(1.18);
      mesh.position.y = 0.12;
    } else {
      mesh.scale.setScalar(1.35);
      mesh.position.y = 0.04;
    }
    root.add(mesh);

    const ringColor =
      kind === "ammo" ? 0xffae2b : kind === "medkit" ? 0x35ff8d : kind === "cash" ? 0x2ce6ff : 0xffcb3c;
    const ring = new THREE.Mesh(
      kind === "chest" ? this.chestRingGeo : this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    root.add(ring);

    let beam: THREE.Mesh | undefined;
    if (kind === "chest") {
      beam = new THREE.Mesh(
        this.chestBeamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffd24d,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        }),
      );
      beam.position.y = 5.2;
      root.add(beam);
    }

    this.group.add(root);
    this.items.push({
      id: this.nextId++,
      kind,
      amount,
      baseY: groundY,
      age: 0,
      pos: new THREE.Vector3(x, groundY, z),
      root,
      ring,
      beam,
    });
  }

  update(dt: number, playerPos: THREE.Vector3, onPickup: (evt: LootPickupEvent, worldPos: THREE.Vector3) => void): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.age += dt;

      const pop = item.age < 0.35 ? Math.sin((item.age / 0.35) * Math.PI) * 0.55 : 0;
      const bob = item.kind === "chest" ? 0 : Math.sin(item.age * 3.2) * 0.085;
      item.root.position.set(item.pos.x, item.baseY + pop + bob, item.pos.z);

      const modelChild = item.root.children[0];
      if (modelChild) {
        modelChild.rotation.y += dt * (item.kind === "chest" ? 0.65 : 1.55);
      }

      item.ring.rotation.z += dt * 1.4;
      const pulse = 1 + Math.sin(item.age * 4.2) * 0.12;
      item.ring.scale.setScalar(pulse);
      if (item.beam) {
        item.beam.rotation.y -= dt * 0.9;
      }

      const dx = playerPos.x - item.pos.x;
      const dz = playerPos.z - item.pos.z;
      const pickupR = item.kind === "chest" ? 2.65 : 2.05;
      if (dx * dx + dz * dz <= pickupR * pickupR) {
        const label =
          item.kind === "ammo"
            ? `+${item.amount} AMMO CRATE`
            : item.kind === "medkit"
              ? `+${item.amount} HP MEDIKIT`
              : item.kind === "cash"
                ? `+${item.amount} COINS`
                : `BOSS CHEST +${item.amount.toLocaleString()} COINS!`;
        onPickup({ kind: item.kind, amount: item.amount, label }, item.pos.clone());
        this.removeItemAt(i);
      }
    }
  }

  private removeItemAt(index: number): void {
    const [item] = this.items.splice(index, 1);
    if (!item) return;
    (item.ring.material as THREE.Material).dispose();
    if (item.beam) (item.beam.material as THREE.Material).dispose();
    item.root.removeFromParent();
  }

  clearAll(): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      this.removeItemAt(i);
    }
  }

  dispose(): void {
    this.clearAll();
    this.ringGeo.dispose();
    this.chestRingGeo.dispose();
    this.chestBeamGeo.dispose();
    for (const tpl of this.templates.values()) {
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
    this.templates.clear();
    this.group.removeFromParent();
  }
}
