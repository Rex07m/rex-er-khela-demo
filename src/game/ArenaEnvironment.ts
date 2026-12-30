import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assetUrl } from "../lib/assetUrl";

export interface ArenaObstacle {
  shape: "circle" | "obb";
  x: number;
  z: number;
  radius: number;
  halfW: number;
  halfD: number;
  rotY: number;
  baseY: number;
  height: number;
}

interface FloorTri {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  cx: number;
  cy: number;
  cz: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

interface WallTri {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  cx: number;
  cy: number;
  cz: number;
  nx: number;
  ny: number;
  nz: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export const ARENA_HALF_SIZE = 54.0;
const CELL_SIZE = 4.0;

/** Verified open walkable Counter-Strike de_dust2 coordinates (glTF Y-up meters, centered horizontally). */
export const DUST2_LOBBY_SPOT: readonly [number, number, number] = [20, 0.0, 30];
export const DUST2_PLAYER_SPAWN: readonly [number, number, number] = [44, 0.0, 2];

export const DUST2_SPAWN_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  // Long A & A-Site Ramp corridor
  [44, 0.0, -6],
  [44, 0.0, -14],
  [44, 0.0, -22],
  [36, 0.0, -26],
  [44, 0.0, -30],
  [44, 0.0, 2],
  [36, 0.0, 14],
  // Bombsite A elevated platform
  [32, 2.44, -34],
  [24, 2.44, -34],
  [20, 2.44, -30],
  // Outside Long A Doors & T-Long approach
  [24, 0.0, 6],
  [28, 0.0, 6],
  [24, 0.0, 26],
  [20, 0.0, 30],
  [16, 0.0, 26],
  [16, 0.0, 34],
  // Mid & Catwalk Plaza
  [8, 0.0, 18],
  [4, 0.0, 18],
  [0, 0.0, 14],
  [0, 0.0, 10],
  [-4, 0.0, 18],
  [4, 0.0, -10],
  // T-Spawn Courtyard & B-Approach
  [-28, 3.25, 42],
  [-32, 3.25, 46],
  [-36, 0.0, 22],
  [-40, 0.0, 26],
  [-36, 0.0, -22],
  [-32, 0.0, -26],
];

function cellKey(cx: number, cz: number): number {
  return (cx + 1024) * 2048 + (cz + 1024);
}

/** Closest point on 3D triangle ABC to point P (Ericson Real-Time Collision Detection, zero GC). */
function closestPointOnTriangle(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return out.set(ax, ay, az);

  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return out.set(bx, by, bz);

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return out.set(ax + abx * v, ay + aby * v, az + abz * v);
  }

  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return out.set(cx, cy, cz);

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return out.set(ax + acx * w, ay + acy * w, az + acz * w);
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return out.set(bx + (cx - bx) * w, by + (cy - by) * w, bz + (cz - bz) * w);
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return out.set(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}

export class ArenaEnvironment {
  readonly group = new THREE.Group();
  readonly obstacles: ArenaObstacle[] = [];
  readonly raycastMeshes: THREE.Object3D[] = [];

  private dustMap: THREE.Object3D | null = null;
  private readonly floorGrid = new Map<number, FloorTri[]>();
  private readonly wallGrid = new Map<number, WallTri[]>();

  private boundsMinX = -54;
  private boundsMaxX = 54;
  private boundsMinZ = -64;
  private boundsMaxZ = 64;

  private lobbyPadRing: THREE.Mesh | null = null;
  private lobbySpotLight: THREE.SpotLight | null = null;
  private readonly isLowQuality: boolean;
  private readonly loader = new GLTFLoader();

  // Reusable zero-GC scratch objects for collision & camera clipping
  private readonly tmpClosest = new THREE.Vector3();
  private readonly camRaycaster = new THREE.Raycaster();
  private readonly camRayDir = new THREE.Vector3();

  constructor(scene: THREE.Scene, isLowQuality: boolean) {
    this.isLowQuality = isLowQuality;
    this.group.name = "Dust2ArenaEnvironment";

    // Crisp golden Counter-Strike de_dust2 daylight sky & desert haze
    scene.background = new THREE.Color("#7eaad8");
    scene.fog = new THREE.FogExp2("#ccb48e", isLowQuality ? 0.0052 : 0.0044);

    // Warm sunlit sky + sand bounce hemisphere lighting
    const hemi = new THREE.HemisphereLight(0xdff0ff, 0x9c7b54, 1.05);
    this.group.add(hemi);

    // High-noon golden desert sun
    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
    sunLight.position.set(34, 52, 26);
    if (!isLowQuality) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 8;
      sunLight.shadow.camera.far = 150;
      sunLight.shadow.camera.left = -58;
      sunLight.shadow.camera.right = 58;
      sunLight.shadow.camera.top = 58;
      sunLight.shadow.camera.bottom = -58;
      sunLight.shadow.bias = -0.0005;
    }
    this.group.add(sunLight);

    // Soft cool shadow fill so dark Dust2 interiors & tunnels stay crisp and readable
    const fillLight = new THREE.DirectionalLight(0x8ec2ff, 0.58);
    fillLight.position.set(-32, 24, -28);
    this.group.add(fillLight);

    scene.add(this.group);
  }

  /** Loads de_dust2.glb (1.0 MB, 4,002 polys!) and builds an O(1) 4m spatial triangle collision grid! */
  async loadMoonMap(): Promise<void> {
    const gltf = await this.loader.loadAsync(assetUrl("/models/maps/de_dust2.glb"));
    this.dustMap = gltf.scene;
    this.dustMap.updateMatrixWorld(true);

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const norm = new THREE.Vector3();

    this.dustMap.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.frustumCulled = true;
      obj.receiveShadow = !this.isLowQuality;
      obj.castShadow = !this.isLowQuality;
      this.raycastMeshes.push(obj);

      // Ensure crisp desert readability on single-sided / double-sided Dust2 geometry
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.roughness = 0.88;
          m.metalness = 0.0;
          if (m.map) {
            m.map.anisotropy = this.isLowQuality ? 2 : 4;
          }
        }
      }

      const geo = obj.geometry;
      const posAttr = geo.attributes.position;
      if (!posAttr) return;
      const idxAttr = geo.index;
      const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3;
      const matWorld = obj.matrixWorld;

      for (let t = 0; t < triCount; t++) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

        a.fromBufferAttribute(posAttr, i0).applyMatrix4(matWorld);
        b.fromBufferAttribute(posAttr, i1).applyMatrix4(matWorld);
        c.fromBufferAttribute(posAttr, i2).applyMatrix4(matWorld);

        ab.subVectors(b, a);
        ac.subVectors(c, a);
        norm.crossVectors(ab, ac);
        const area2 = norm.length();
        if (area2 < 1e-5) continue;
        norm.divideScalar(area2);

        const minX = Math.min(a.x, b.x, c.x);
        const maxX = Math.max(a.x, b.x, c.x);
        const minY = Math.min(a.y, b.y, c.y);
        const maxY = Math.max(a.y, b.y, c.y);
        const minZ = Math.min(a.z, b.z, c.z);
        const maxZ = Math.max(a.z, b.z, c.z);

        const cx0 = Math.floor(minX / CELL_SIZE);
        const cx1 = Math.floor(maxX / CELL_SIZE);
        const cz0 = Math.floor(minZ / CELL_SIZE);
        const cz1 = Math.floor(maxZ / CELL_SIZE);

        if (norm.y > 0.6) {
          // Walkable floor / ramp / crate top
          const tri: FloorTri = {
            ax: a.x, ay: a.y, az: a.z,
            bx: b.x, by: b.y, bz: b.z,
            cx: c.x, cy: c.y, cz: c.z,
            minX, maxX, minZ, maxZ, maxY,
          };
          for (let gx = cx0; gx <= cx1; gx++) {
            for (let gz = cz0; gz <= cz1; gz++) {
              const k = cellKey(gx, gz);
              let bucket = this.floorGrid.get(k);
              if (!bucket) {
                bucket = [];
                this.floorGrid.set(k, bucket);
              }
              bucket.push(tri);
            }
          }
        } else if (norm.y > -0.6) {
          // Solid vertical/steep wall, doorway jamb, or crate side
          const tri: WallTri = {
            ax: a.x, ay: a.y, az: a.z,
            bx: b.x, by: b.y, bz: b.z,
            cx: c.x, cy: c.y, cz: c.z,
            nx: norm.x, ny: norm.y, nz: norm.z,
            minX, maxX, minY, maxY, minZ, maxZ,
          };
          for (let gx = cx0; gx <= cx1; gx++) {
            for (let gz = cz0; gz <= cz1; gz++) {
              const k = cellKey(gx, gz);
              let bucket = this.wallGrid.get(k);
              if (!bucket) {
                bucket = [];
                this.wallGrid.set(k, bucket);
              }
              bucket.push(tri);
            }
          }
        }
      }
    });

    this.group.add(this.dustMap);

    const box = new THREE.Box3().setFromObject(this.dustMap);
    this.boundsMinX = box.min.x + 1.5;
    this.boundsMaxX = box.max.x - 1.5;
    this.boundsMinZ = box.min.z + 1.5;
    this.boundsMaxZ = box.max.z - 1.5;

    this.buildLobbyLandingPad();
  }

  private buildLobbyLandingPad(): void {
    const [lx, , lz] = DUST2_LOBBY_SPOT;
    const baseY = this.getGroundHeight(lx, lz, 0.5);

    const padGroup = new THREE.Group();
    padGroup.position.set(lx, baseY + 0.02, lz);

    const padDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 2.05, 0.14, 24),
      new THREE.MeshStandardMaterial({
        color: 0x2a241e,
        roughness: 0.55,
        metalness: 0.45,
      }),
    );
    padDisc.position.y = 0.07;
    padGroup.add(padDisc);

    this.lobbyPadRing = new THREE.Mesh(
      new THREE.RingGeometry(1.52, 1.72, 32),
      new THREE.MeshBasicMaterial({
        color: 0xff9f2e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
      }),
    );
    this.lobbyPadRing.rotation.x = -Math.PI / 2;
    this.lobbyPadRing.position.y = 0.15;
    padGroup.add(this.lobbyPadRing);

    this.lobbySpotLight = new THREE.SpotLight(0xfff5e0, 12, 14, Math.PI / 3.8, 0.5, 1.2);
    this.lobbySpotLight.position.set(lx + 1.8, baseY + 5.2, lz + 3.2);
    this.lobbySpotLight.target.position.set(lx, baseY + 1.1, lz);
    this.group.add(this.lobbySpotLight);
    this.group.add(this.lobbySpotLight.target);
    this.group.add(padGroup);
  }

  getLobbySpot(): { x: number; y: number; z: number } {
    const [lx, , lz] = DUST2_LOBBY_SPOT;
    return { x: lx, y: this.getGroundHeight(lx, lz, 0.5) + 0.16, z: lz };
  }

  getPlayerSpawn(): { x: number; y: number; z: number } {
    const [px, , pz] = DUST2_PLAYER_SPAWN;
    return { x: px, y: this.getGroundHeight(px, pz, 0.5), z: pz };
  }

  getLobbyPadTopY(): number {
    return this.getLobbySpot().y;
  }

  setLobbySpotlightEnabled(enabled: boolean): void {
    if (this.lobbySpotLight) this.lobbySpotLight.visible = enabled;
    if (this.lobbyPadRing) this.lobbyPadRing.visible = enabled;
  }

  /** Picks a verified walkable Dust2 spawn point at safe tactical distance from player. */
  getRandomSpawnPoint(
    playerPos: THREE.Vector3,
    minDist = 11,
    maxDist = 36,
    indexHint = 0,
  ): { x: number; y: number; z: number } {
    const good: Array<readonly [number, number, number]> = [];
    const fallback: Array<readonly [number, number, number]> = [];

    for (const pt of DUST2_SPAWN_POINTS) {
      const d = Math.hypot(pt[0] - playerPos.x, pt[2] - playerPos.z);
      if (d >= minDist && d <= maxDist) {
        good.push(pt);
      } else if (d >= 7.5) {
        fallback.push(pt);
      }
    }

    const pool = good.length > 0 ? good : fallback.length > 0 ? fallback : DUST2_SPAWN_POINTS;
    const picked = pool[(indexHint + Math.floor(Math.random() * pool.length)) % pool.length];
    const jitterX = (Math.random() - 0.5) * 1.6;
    const jitterZ = (Math.random() - 0.5) * 1.6;
    const sx = picked[0] + jitterX;
    const sz = picked[2] + jitterZ;
    const sy = this.getGroundHeight(sx, sz, picked[1] + 0.4);
    return { x: sx, y: sy, z: sz };
  }

  /**
   * Fast O(1) multi-level Dust2 floor height lookup using 4m spatial triangle grid.
   * Respects step-up height (`refY + 1.15m`) so players walk smoothly up Dust2 ramps and through tunnels!
   */
  getGroundHeight(x: number, z: number, refY?: number): number {
    const cx = Math.floor(x / CELL_SIZE);
    const cz = Math.floor(z / CELL_SIZE);
    const tris = this.floorGrid.get(cellKey(cx, cz));
    if (!tris || tris.length === 0) {
      return refY ?? 0;
    }

    const maxAllowedY = refY !== undefined ? refY + 1.15 : Infinity;
    let bestY = -Infinity;
    let fallbackClosestY = -Infinity;
    let fallbackDist = Infinity;

    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      if (x < t.minX - 0.02 || x > t.maxX + 0.02 || z < t.minZ - 0.02 || z > t.maxZ + 0.02) {
        continue;
      }

      // 2D barycentric coordinates on XZ plane
      const v0x = t.cx - t.ax, v0z = t.cz - t.az;
      const v1x = t.bx - t.ax, v1z = t.bz - t.az;
      const v2x = x - t.ax, v2z = z - t.az;

      const dot00 = v0x * v0x + v0z * v0z;
      const dot01 = v0x * v1x + v0z * v1z;
      const dot02 = v0x * v2x + v0z * v2z;
      const dot11 = v1x * v1x + v1z * v1z;
      const dot12 = v1x * v2x + v1z * v2z;

      const denom = dot00 * dot11 - dot01 * dot01;
      if (Math.abs(denom) < 1e-7) continue;
      const inv = 1 / denom;
      const u = (dot11 * dot02 - dot01 * dot12) * inv;
      const v = (dot00 * dot12 - dot01 * dot02) * inv;
      if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;

      const y = t.ay + u * (t.cy - t.ay) + v * (t.by - t.ay);
      if (y <= maxAllowedY && y > bestY) {
        bestY = y;
      }
      if (refY !== undefined) {
        const d = Math.abs(y - refY);
        if (d < fallbackDist) {
          fallbackDist = d;
          fallbackClosestY = y;
        }
      }
    }

    if (bestY > -Infinity) return bestY;
    if (fallbackClosestY > -Infinity) return fallbackClosestY;
    return refY ?? 0;
  }

  isInsideLava(_pos: THREE.Vector3): boolean {
    return false;
  }

  /**
   * Solid 3D Dust2 wall & crate sliding collision (O(1) spatial grid, zero GC, 2 solver passes!).
   */
  resolveHorizontalMovement(pos: THREE.Vector3, radius: number): void {
    pos.x = Math.max(this.boundsMinX + radius, Math.min(this.boundsMaxX - radius, pos.x));
    pos.z = Math.max(this.boundsMinZ + radius, Math.min(this.boundsMaxZ - radius, pos.z));

    const footY = pos.y + 0.42;
    const headY = pos.y + 1.52;
    const midY = pos.y + 0.96;
    const rSq = radius * radius;

    for (let pass = 0; pass < 2; pass++) {
      const cx = Math.floor(pos.x / CELL_SIZE);
      const cz = Math.floor(pos.z / CELL_SIZE);

      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gz = cz - 1; gz <= cz + 1; gz++) {
          const tris = this.wallGrid.get(cellKey(gx, gz));
          if (!tris) continue;
          for (let i = 0; i < tris.length; i++) {
            const t = tris[i];
            if (t.maxY < footY || t.minY > headY) continue;
            if (
              pos.x + radius < t.minX ||
              pos.x - radius > t.maxX ||
              pos.z + radius < t.minZ ||
              pos.z - radius > t.maxZ
            ) {
              continue;
            }

            const q = closestPointOnTriangle(
              pos.x, midY, pos.z,
              t.ax, t.ay, t.az,
              t.bx, t.by, t.bz,
              t.cx, t.cy, t.cz,
              this.tmpClosest,
            );
            if (q.y < footY - 0.15 || q.y > headY + 0.15) continue;

            const dx = pos.x - q.x;
            const dz = pos.z - q.z;
            const distSq = dx * dx + dz * dz;
            if (distSq < rSq) {
              if (distSq > 1e-6) {
                const dist = Math.sqrt(distSq);
                const push = radius - dist;
                pos.x += (dx / dist) * push;
                pos.z += (dz / dist) * push;
              } else {
                const nLen = Math.hypot(t.nx, t.nz) || 1;
                pos.x += (t.nx / nLen) * radius;
                pos.z += (t.nz / nLen) * radius;
              }
            }
          }
        }
      }
    }
  }

  resolveMovement(pos: THREE.Vector3, radius: number): void {
    this.resolveHorizontalMovement(pos, radius);
    pos.y = this.getGroundHeight(pos.x, pos.z, pos.y);
  }

  /** Pulls the 3rd-person camera cleanly forward whenever a Dust2 wall is between REX and the camera! */
  clampCameraToWalls(pivot: THREE.Vector3, desiredCamPos: THREE.Vector3): void {
    if (this.raycastMeshes.length === 0) return;
    this.camRayDir.subVectors(desiredCamPos, pivot);
    const maxDist = this.camRayDir.length();
    if (maxDist < 0.2) return;
    this.camRayDir.divideScalar(maxDist);
    this.camRaycaster.set(pivot, this.camRayDir);
    this.camRaycaster.near = 0.2;
    this.camRaycaster.far = maxDist;
    const hits = this.camRaycaster.intersectObjects(this.raycastMeshes, false);
    if (hits.length > 0 && hits[0].distance < maxDist) {
      const safeDist = Math.max(0.55, hits[0].distance - 0.28);
      desiredCamPos.copy(pivot).addScaledVector(this.camRayDir, safeDist);
    }
  }

  /** Fast O(1) spatial-grid segment Line-Of-Sight check for High-IQ Tactical NPCs & Boss wall avoidance! */
  hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.8) return true;
    const steps = Math.min(28, Math.max(2, Math.ceil(dist / 1.15)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.hitsObstacle(from.x + dx * t, from.y + dy * t, from.z + dz * t)) {
        return false;
      }
    }
    return true;
  }

  /** O(1) bullet impact check against Dust2 walls, crates, and floors! */
  hitsObstacle(x: number, y: number, z: number): boolean {
    if (x < this.boundsMinX || x > this.boundsMaxX || z < this.boundsMinZ || z > this.boundsMaxZ) {
      return true;
    }
    const cx = Math.floor(x / CELL_SIZE);
    const cz = Math.floor(z / CELL_SIZE);
    const wallTris = this.wallGrid.get(cellKey(cx, cz));
    if (wallTris) {
      const hitR = 0.24;
      const hitRSq = hitR * hitR;
      for (let i = 0; i < wallTris.length; i++) {
        const t = wallTris[i];
        if (
          y + hitR < t.minY || y - hitR > t.maxY ||
          x + hitR < t.minX || x - hitR > t.maxX ||
          z + hitR < t.minZ || z - hitR > t.maxZ
        ) {
          continue;
        }
        const q = closestPointOnTriangle(
          x, y, z,
          t.ax, t.ay, t.az,
          t.bx, t.by, t.bz,
          t.cx, t.cy, t.cz,
          this.tmpClosest,
        );
        const dx = x - q.x, dy = y - q.y, dz = z - q.z;
        if (dx * dx + dy * dy + dz * dz <= hitRSq) {
          return true;
        }
      }
    }

    const groundY = this.getGroundHeight(x, z, y);
    if (y < groundY + 0.04) return true;
    return false;
  }

  update(elapsed: number): void {
    if (this.lobbyPadRing && this.lobbyPadRing.visible) {
      this.lobbyPadRing.rotation.z = elapsed * 0.48;
    }
  }

  dispose(): void {
    this.floorGrid.clear();
    this.wallGrid.clear();
    this.raycastMeshes.length = 0;
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          for (const val of Object.values(m)) {
            if (val instanceof THREE.Texture) val.dispose();
          }
          m.dispose();
        }
      }
    });
    this.group.removeFromParent();
  }
}
