import * as THREE from "three";

export interface ArenaObstacle {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
}

export const ARENA_HALF_SIZE = 21.5;

export class ArenaEnvironment {
  readonly group = new THREE.Group();
  readonly obstacles: ArenaObstacle[] = [];
  private readonly floorGlowRing: THREE.Mesh;

  constructor(scene: THREE.Scene, isLowQuality: boolean) {
    this.group.name = "CreatorArenaEnvironment";

    // Atmospheric cyber-studio backdrop
    scene.background = new THREE.Color("#07060d");
    scene.fog = new THREE.FogExp2("#07060d", 0.016);

    // Balanced 3-point esports studio lighting
    const hemi = new THREE.HemisphereLight(0xebe8ff, 0x161224, 1.05);
    this.group.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5ec, 1.85);
    key.position.set(14, 24, 14);
    if (!isLowQuality) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 4;
      key.shadow.camera.far = 65;
      key.shadow.camera.left = -24;
      key.shadow.camera.right = 24;
      key.shadow.camera.top = 24;
      key.shadow.camera.bottom = -24;
      key.shadow.bias = -0.0005;
    }
    this.group.add(key);

    const rimCyan = new THREE.DirectionalLight(0x2ce6ff, 0.9);
    rimCyan.position.set(-18, 12, -16);
    this.group.add(rimCyan);

    const rimCrimson = new THREE.DirectionalLight(0xff2a42, 0.7);
    rimCrimson.position.set(18, 9, -18);
    this.group.add(rimCrimson);

    // Procedural dark grid floor texture (zero extra HTTP requests!)
    const floorTex = this.createArenaFloorTexture();
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(11, 11);

    const floorGeo = new THREE.PlaneGeometry(ARENA_HALF_SIZE * 2 + 2, ARENA_HALF_SIZE * 2 + 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.62,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isLowQuality;
    this.group.add(floor);

    // Center REX crimson arena ring
    const ringGeo = new THREE.RingGeometry(4.4, 4.68, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2a42,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    this.floorGlowRing = new THREE.Mesh(ringGeo, ringMat);
    this.floorGlowRing.rotation.x = -Math.PI / 2;
    this.floorGlowRing.position.y = 0.015;
    this.group.add(this.floorGlowRing);

    // Outer cyan boundary ring
    const outerRingGeo = new THREE.RingGeometry(15.2, 15.42, 64);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x2ce6ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.32,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.012;
    this.group.add(outerRing);

    // Perimeter glowing walls
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x131122,
      roughness: 0.45,
      metalness: 0.5,
    });
    const trimCrimsonMat = new THREE.MeshBasicMaterial({ color: 0xff2a42 });
    const trimCyanMat = new THREE.MeshBasicMaterial({ color: 0x2ce6ff });

    const wallLen = ARENA_HALF_SIZE * 2 + 1.2;
    const wallHeight = 2.6;
    const wallDefs: Array<[number, number, number, number]> = [
      [0, -(ARENA_HALF_SIZE + 0.6), wallLen, 1.2],
      [0, ARENA_HALF_SIZE + 0.6, wallLen, 1.2],
      [-(ARENA_HALF_SIZE + 0.6), 0, 1.2, wallLen],
      [ARENA_HALF_SIZE + 0.6, 0, 1.2, wallLen],
    ];
    for (const [x, z, w, d] of wallDefs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallHeight, d), wallMat);
      wall.position.set(x, wallHeight * 0.5, z);
      this.group.add(wall);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w > d ? w : 0.14, 0.12, d > w ? d : 0.14),
        trimCrimsonMat,
      );
      trim.position.set(x, wallHeight + 0.04, z);
      this.group.add(trim);
    }

    // Tactical cover blocks & neon studio pillars (symmetrical arena layout)
    const coverLayout: Array<{ x: number; z: number; w: number; d: number; h: number; accent: "crimson" | "cyan" }> = [
      { x: -8.5, z: -8.5, w: 2.8, d: 2.8, h: 2.1, accent: "crimson" },
      { x: 8.5, z: -8.5, w: 2.8, d: 2.8, h: 2.1, accent: "cyan" },
      { x: -8.5, z: 8.5, w: 2.8, d: 2.8, h: 2.1, accent: "cyan" },
      { x: 8.5, z: 8.5, w: 2.8, d: 2.8, h: 2.1, accent: "crimson" },
      { x: 0, z: -12.5, w: 4.8, d: 1.4, h: 1.45, accent: "cyan" },
      { x: 0, z: 12.5, w: 4.8, d: 1.4, h: 1.45, accent: "crimson" },
      { x: -13.5, z: 0, w: 1.4, d: 4.8, h: 1.45, accent: "crimson" },
      { x: 13.5, z: 0, w: 1.4, d: 4.8, h: 1.45, accent: "cyan" },
    ];

    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1a172c,
      roughness: 0.42,
      metalness: 0.55,
    });

    for (const c of coverLayout) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), pillarMat);
      mesh.position.set(c.x, c.h * 0.5, c.z);
      mesh.castShadow = !isLowQuality;
      mesh.receiveShadow = !isLowQuality;
      this.group.add(mesh);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(c.w + 0.08, 0.1, c.d + 0.08),
        c.accent === "crimson" ? trimCrimsonMat : trimCyanMat,
      );
      cap.position.set(c.x, c.h + 0.05, c.z);
      this.group.add(cap);

      this.obstacles.push({
        x: c.x,
        z: c.z,
        halfW: c.w * 0.5,
        halfD: c.d * 0.5,
        height: c.h,
      });
    }

    scene.add(this.group);
  }

  private createArenaFloorTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#100e1c";
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = "rgba(44, 230, 255, 0.14)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, size - 2, size - 2);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
      ctx.lineWidth = 1;
      for (let i = 64; i < size; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }

      // Subtle corner tech ticks
      ctx.fillStyle = "rgba(255, 42, 66, 0.35)";
      ctx.fillRect(0, 0, 10, 3);
      ctx.fillRect(0, 0, 3, 10);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  resolveMovement(pos: THREE.Vector3, radius: number): void {
    const limit = ARENA_HALF_SIZE - radius;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));

    for (const ob of this.obstacles) {
      const closestX = Math.max(ob.x - ob.halfW, Math.min(pos.x, ob.x + ob.halfW));
      const closestZ = Math.max(ob.z - ob.halfD, Math.min(pos.z, ob.z + ob.halfD));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside AABB fallback: push out along nearest face
          const penX = ob.halfW + radius - Math.abs(pos.x - ob.x);
          const penZ = ob.halfD + radius - Math.abs(pos.z - ob.z);
          if (penX < penZ) {
            pos.x += pos.x >= ob.x ? penX : -penX;
          } else {
            pos.z += pos.z >= ob.z ? penZ : -penZ;
          }
        }
      }
    }
  }

  hitsObstacle(x: number, y: number, z: number): boolean {
    if (Math.abs(x) >= ARENA_HALF_SIZE || Math.abs(z) >= ARENA_HALF_SIZE) {
      return true;
    }
    for (const ob of this.obstacles) {
      if (
        y <= ob.height + 0.1 &&
        Math.abs(x - ob.x) <= ob.halfW + 0.12 &&
        Math.abs(z - ob.z) <= ob.halfD + 0.12
      ) {
        return true;
      }
    }
    return false;
  }

  update(elapsed: number): void {
    const mat = this.floorGlowRing.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.58 + Math.sin(elapsed * 2.4) * 0.18;
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
          m.dispose();
        }
      }
    });
    this.group.removeFromParent();
  }
}
