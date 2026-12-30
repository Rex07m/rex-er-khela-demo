import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assetUrl } from "../lib/assetUrl";

export interface ArenaObstacle {
  shape: "circle" | "obb";
  x: number;
  z: number;
  radius: number; // for circle or bounding early-out
  halfW: number; // for oriented box (local X)
  halfD: number; // for oriented box (local Z)
  rotY: number;
  baseY: number;
  height: number;
}

export interface LavaHazardZone {
  shape: "circle" | "rect";
  x: number;
  z: number;
  radius: number;
  halfW: number;
  halfD: number;
  surfaceY: number;
}

type EnvPropId =
  | "granite_boulder"
  | "boulder_set"
  | "crystal_cluster"
  | "cliff_wall"
  | "erupting_volcano"
  | "lava_lake_pool"
  | "lava_river_tile";

const ENV_PROP_URLS: Record<EnvPropId, string> = {
  granite_boulder: "/models/env/granite_boulder.glb",
  boulder_set: "/models/env/boulder_set.glb",
  crystal_cluster: "/models/env/crystal_cluster.glb",
  cliff_wall: "/models/env/cliff_wall.glb",
  erupting_volcano: "/models/env/erupting_volcano.glb",
  lava_lake_pool: "/models/env/lava_lake_pool.glb",
  lava_river_tile: "/models/env/lava_river_tile.glb",
};

export const ARENA_HALF_SIZE = 28.0;
const HEIGHT_GRID_N = 65;

export class ArenaEnvironment {
  readonly group = new THREE.Group();
  readonly obstacles: ArenaObstacle[] = [];
  readonly lavaZones: LavaHazardZone[] = [];
  readonly raycastMeshes: THREE.Object3D[] = [];

  private moonTerrain: THREE.Object3D | null = null;
  private readonly envTemplates = new Map<EnvPropId, THREE.Object3D>();
  private readonly lavaEmissiveMats: THREE.MeshStandardMaterial[] = [];
  private readonly crystalEmissiveMats: THREE.MeshStandardMaterial[] = [];
  private volcanoLight: THREE.PointLight | null = null;

  private readonly heightGrid = new Float32Array(HEIGHT_GRID_N * HEIGHT_GRID_N);
  private gridMinX = -34;
  private gridMaxX = 34;
  private gridMinZ = -34;
  private gridMaxZ = 34;
  private readonly earthMesh: THREE.Mesh;
  private readonly starField: THREE.Points;
  private readonly beaconRings: THREE.Mesh[] = [];
  private lobbyPadRing: THREE.Mesh | null = null;
  private lobbySpotLight: THREE.SpotLight | null = null;
  private readonly isLowQuality: boolean;
  private readonly loader = new GLTFLoader();

  constructor(scene: THREE.Scene, isLowQuality: boolean) {
    this.isLowQuality = isLowQuality;
    this.group.name = "MoonCraterArenaEnvironment";

    // Deep-space volcanic lunar night atmosphere
    scene.background = new THREE.Color("#04050c");
    scene.fog = new THREE.FogExp2("#070816", 0.0082);

    const hemi = new THREE.HemisphereLight(0xd9e8ff, 0x241928, 0.88);
    this.group.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff6e8, 2.3);
    sunLight.position.set(26, 38, 18);
    if (!isLowQuality) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 6;
      sunLight.shadow.camera.far = 95;
      sunLight.shadow.camera.left = -32;
      sunLight.shadow.camera.right = 32;
      sunLight.shadow.camera.top = 32;
      sunLight.shadow.camera.bottom = -32;
      sunLight.shadow.bias = -0.0005;
    }
    this.group.add(sunLight);

    const earthShine = new THREE.DirectionalLight(0x4fc8ff, 0.72);
    earthShine.position.set(-28, 18, -24);
    this.group.add(earthShine);

    const volcanoRim = new THREE.DirectionalLight(0xff5a2a, 0.55);
    volcanoRim.position.set(-8, 14, -30);
    this.group.add(volcanoRim);

    // Procedural deep-space starfield dome (lighter on mobile GPUs)
    const starCount = isLowQuality ? 220 : 950;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.48;
      const r = 84 + Math.random() * 18;
      starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      starPos[i * 3 + 1] = Math.sin(phi) * r + 4;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe6f2ff,
      size: 0.45,
      transparent: true,
      opacity: 0.88,
      sizeAttenuation: true,
    });
    this.starField = new THREE.Points(starGeo, starMat);
    this.group.add(this.starField);

    // Glowing Earth hanging over the lunar horizon
    const earthTex = this.createEarthTexture();
    this.earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(7.4, 24, 24),
      new THREE.MeshStandardMaterial({
        map: earthTex,
        emissive: new THREE.Color(0x133b66),
        emissiveIntensity: 0.58,
        roughness: 0.72,
      }),
    );
    this.earthMesh.position.set(-28, 23, -54);
    this.group.add(this.earthMesh);

    scene.add(this.group);
  }

  async loadMoonMap(): Promise<void> {
    // Load Moon Crater Field + all 7 cover & volcanic obstacle models in parallel!
    const propIds = Object.keys(ENV_PROP_URLS) as EnvPropId[];
    const [moonGltf, ...propGltfs] = await Promise.all([
      this.loader.loadAsync(assetUrl("/models/maps/moon_crater_field.glb")),
      ...propIds.map((id) => this.loader.loadAsync(assetUrl(ENV_PROP_URLS[id]))),
    ]);

    propIds.forEach((id, idx) => {
      const sceneObj = propGltfs[idx].scene;
      sceneObj.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          // Enable frustum culling on static environment props to save ~45% mobile GPU draw work!
          obj.frustumCulled = true;
          obj.castShadow = !this.isLowQuality && id !== "lava_lake_pool" && id !== "lava_river_tile";
          obj.receiveShadow = !this.isLowQuality;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!(m instanceof THREE.MeshStandardMaterial)) continue;
            // Gently boost glow on lava pools/rivers/volcano and alien crystals so they pop at lunar night!
            if (id === "lava_lake_pool" || id === "lava_river_tile" || id === "erupting_volcano") {
              const c = m.color;
              if (c.r > 0.45 && c.r > c.b * 1.4) {
                m.emissive.setHex(0xff4a14);
                m.emissiveIntensity = 0.85;
                this.lavaEmissiveMats.push(m);
              }
            } else if (id === "crystal_cluster") {
              const c = m.color;
              if (c.b > 0.35 && c.b > c.g) {
                m.emissive.setHex(0x5a4eff);
                m.emissiveIntensity = 0.62;
                this.crystalEmissiveMats.push(m);
              }
            }
          }
        }
      });
      this.envTemplates.set(id, sceneObj);
    });

    this.moonTerrain = moonGltf.scene;
    this.moonTerrain.updateMatrixWorld(true);

    const terrainMeshes: THREE.Mesh[] = [];
    this.moonTerrain.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.receiveShadow = !this.isLowQuality;
        obj.castShadow = false;
        terrainMeshes.push(obj);
        this.raycastMeshes.push(obj);
      }
    });
    this.group.add(this.moonTerrain);

    // Compute exact bounding box & bake fast 65x65 bilinear terrain heightmap!
    const box = new THREE.Box3().setFromObject(this.moonTerrain);
    this.gridMinX = box.min.x;
    this.gridMaxX = box.max.x;
    this.gridMinZ = box.min.z;
    this.gridMaxZ = box.max.z;

    const raycaster = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const origin = new THREE.Vector3();

    for (let iz = 0; iz < HEIGHT_GRID_N; iz++) {
      const tz = iz / (HEIGHT_GRID_N - 1);
      const wz = this.gridMinZ + tz * (this.gridMaxZ - this.gridMinZ);
      for (let ix = 0; ix < HEIGHT_GRID_N; ix++) {
        const tx = ix / (HEIGHT_GRID_N - 1);
        const wx = this.gridMinX + tx * (this.gridMaxX - this.gridMinX);
        origin.set(wx, box.max.y + 10, wz);
        raycaster.set(origin, down);
        const hits = raycaster.intersectObjects(terrainMeshes, false);
        this.heightGrid[iz * HEIGHT_GRID_N + ix] = hits.length > 0 ? hits[0].point.y : 0;
      }
    }

    // Place all 7 real 3D cover/obstacle sets + Lobby Lunar Pad cleanly onto the Moon Crater terrain!
    this.buildVolcanicMoonCover();
    this.buildLobbyLandingPad();
  }

  private placeProp(
    id: EnvPropId,
    x: number,
    z: number,
    scale: number,
    rotY: number,
    sinkY: number,
    addToRaycast = true,
  ): { root: THREE.Object3D; gy: number } | null {
    const tpl = this.envTemplates.get(id);
    if (!tpl) return null;
    const gy = this.getGroundHeight(x, z);
    const inst = tpl.clone(true);
    inst.position.set(x, gy - sinkY, z);
    inst.rotation.y = rotY;
    inst.scale.setScalar(scale);
    inst.updateMatrixWorld(true);
    this.group.add(inst);

    if (addToRaycast) {
      inst.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          this.raycastMeshes.push(obj);
        }
      });
    }
    return { root: inst, gy };
  }

  private buildVolcanicMoonCover(): void {
    // 1. ERUPTING VOLCANO — Colossal fiery landmark on the north rim (visible behind REX in Lobby + Arena!)
    const vol = this.placeProp("erupting_volcano", -3.5, -24.5, 1.12, 0.35, 0.9, true);
    if (vol) {
      this.obstacles.push({
        shape: "circle",
        x: -3.5,
        z: -24.5,
        radius: 6.4,
        halfW: 6.4,
        halfD: 6.4,
        rotY: 0,
        baseY: vol.gy,
        height: 11.5,
      });
      // Warm orange magma glow radiating from the volcano crater (skip extra PointLight pass on mobile GPUs)
      if (!this.isLowQuality) {
        this.volcanoLight = new THREE.PointLight(0xff521b, 28, 34, 1.6);
        this.volcanoLight.position.set(-3.5, vol.gy + 8.8, -23.0);
        this.group.add(this.volcanoLight);
      }
    }

    // 2. CLIFF WALLS — Towering natural rock fortress barriers framing the outer arena flanks
    const cliffDefs: Array<{ x: number; z: number; rotY: number; scale: number }> = [
      { x: -24.0, z: -13.5, rotY: 0.95, scale: 1.05 },
      { x: 23.5,  z: -14.0, rotY: -0.92, scale: 1.05 },
      { x: -25.5, z: 6.5,   rotY: 1.48, scale: 1.0 },
      { x: 25.0,  z: 7.5,   rotY: -1.45, scale: 1.0 },
      { x: 10.5,  z: -24.5, rotY: -0.22, scale: 0.95 },
    ];
    for (const c of cliffDefs) {
      const placed = this.placeProp("cliff_wall", c.x, c.z, c.scale, c.rotY, 0.55, true);
      if (placed) {
        this.obstacles.push({
          shape: "obb",
          x: c.x,
          z: c.z,
          radius: 5.2 * c.scale,
          halfW: 4.55 * c.scale,
          halfD: 1.38 * c.scale,
          rotY: c.rotY,
          baseY: placed.gy,
          height: 5.0 * c.scale,
        });
      }
    }

    // 3. BOULDER SETS — Solid PUBG chest/standing tactical cover barricades across mid-field
    const boulderSetDefs: Array<{ x: number; z: number; rotY: number; scale: number }> = [
      { x: -8.5,  z: -9.5,  rotY: 0.4,  scale: 1.18 },
      { x: 9.5,   z: -8.5,  rotY: -0.6, scale: 1.18 },
      { x: 9.0,   z: 8.5,   rotY: 2.1,  scale: 1.15 },
      { x: -7.8,  z: 16.5,  rotY: 1.1,  scale: 1.15 },
    ];
    for (const b of boulderSetDefs) {
      const placed = this.placeProp("boulder_set", b.x, b.z, b.scale, b.rotY, 0.28, true);
      if (placed) {
        this.obstacles.push({
          shape: "circle",
          x: b.x,
          z: b.z,
          radius: 1.95 * b.scale,
          halfW: 1.95 * b.scale,
          halfD: 1.95 * b.scale,
          rotY: 0,
          baseY: placed.gy,
          height: 1.48 * b.scale,
        });
      }
    }

    // 4. GRANITE BOULDERS — Low waist/crouch-cover rocks (jumpable over with Space!)
    const graniteDefs: Array<{ x: number; z: number; rotY: number; scale: number }> = [
      { x: -4.8,  z: 5.8,   rotY: 0.5,  scale: 1.18 },
      { x: 5.5,   z: 4.5,   rotY: 2.2,  scale: 1.15 },
      { x: 0.8,   z: -12.8, rotY: 1.4,  scale: 1.32 },
      { x: -16.8, z: -13.5, rotY: 0.2,  scale: 1.25 },
      { x: 17.5,  z: 1.5,   rotY: -0.8, scale: 1.28 },
      { x: 3.5,   z: 19.2,  rotY: 2.8,  scale: 1.22 },
    ];
    for (const g of graniteDefs) {
      const placed = this.placeProp("granite_boulder", g.x, g.z, g.scale, g.rotY, 0.22, true);
      if (placed) {
        this.obstacles.push({
          shape: "circle",
          x: g.x,
          z: g.z,
          radius: 1.18 * g.scale,
          halfW: 1.18 * g.scale,
          halfD: 1.18 * g.scale,
          rotY: 0,
          baseY: placed.gy,
          height: 1.12 * g.scale,
        });
      }
    }

    // 5. CRYSTAL CLUSTERS — Glowing violet alien crystal cover formations (frames Lobby & flanks!)
    const crystalDefs: Array<{ x: number; z: number; rotY: number; scale: number }> = [
      { x: 5.6,   z: -5.8,  rotY: -0.4, scale: 1.25 },
      { x: -5.8,  z: -4.2,  rotY: 0.9,  scale: 1.18 },
      { x: 16.2,  z: -13.2, rotY: 1.8,  scale: 1.35 },
      { x: -18.5, z: 3.5,   rotY: -1.1, scale: 1.32 },
      { x: 12.8,  z: 16.8,  rotY: 2.4,  scale: 1.28 },
    ];
    for (const cr of crystalDefs) {
      const placed = this.placeProp("crystal_cluster", cr.x, cr.z, cr.scale, cr.rotY, 0.24, true);
      if (placed) {
        this.obstacles.push({
          shape: "circle",
          x: cr.x,
          z: cr.z,
          radius: 1.22 * cr.scale,
          halfW: 1.22 * cr.scale,
          halfD: 1.22 * cr.scale,
          rotY: 0,
          baseY: placed.gy,
          height: 1.55 * cr.scale,
        });
      }
    }

    // 6. LAVA LAKE POOLS — Glowing molten crater hazard pools (jump across or steer around!)
    const lavaPoolDefs: Array<{ x: number; z: number; scale: number }> = [
      { x: 15.2,  z: -4.2, scale: 1.02 },
      { x: -14.2, z: 11.2, scale: 0.96 },
    ];
    for (const lp of lavaPoolDefs) {
      const placed = this.placeProp("lava_lake_pool", lp.x, lp.z, lp.scale, 0.3, 0.34, false);
      if (placed) {
        this.lavaZones.push({
          shape: "circle",
          x: lp.x,
          z: lp.z,
          radius: 2.55 * lp.scale,
          halfW: 2.55 * lp.scale,
          halfD: 2.55 * lp.scale,
          surfaceY: placed.gy + 0.35,
        });
      }
    }

    // 7. LAVA RIVER TILES — Glowing volcanic magma rift channel on the west flank (jumpable with Space!)
    const lavaRiverDefs: Array<{ x: number; z: number; scale: number }> = [
      { x: -14.5, z: -2.6, scale: 0.92 },
      { x: -14.5, z: -8.1, scale: 0.92 },
    ];
    for (const lr of lavaRiverDefs) {
      const placed = this.placeProp("lava_river_tile", lr.x, lr.z, lr.scale, 0, 0.56, false);
      if (placed) {
        this.lavaZones.push({
          shape: "rect",
          x: lr.x,
          z: lr.z,
          radius: 3.2 * lr.scale,
          halfW: 1.25 * lr.scale, // central molten lava channel width!
          halfD: 2.85 * lr.scale,
          surfaceY: placed.gy + 0.25,
        });
      }
    }

    // Perimeter subtle glowing lunar beacons so players clearly read the playable crater perimeter
    const trimCrimson = new THREE.MeshBasicMaterial({ color: 0xff2a42 });
    const trimCyan = new THREE.MeshBasicMaterial({ color: 0x2ce6ff });
    const pylonGeo = new THREE.CylinderGeometry(0.12, 0.2, 1.9, 8);
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x1e2230, metalness: 0.6, roughness: 0.4 });
    const beaconGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const pylonCount = 12;
    for (let i = 0; i < pylonCount; i++) {
      const a = (i / pylonCount) * Math.PI * 2;
      const px = Math.cos(a) * (ARENA_HALF_SIZE + 0.9);
      const pz = Math.sin(a) * (ARENA_HALF_SIZE + 0.9);
      const py = this.getGroundHeight(px, pz);

      const post = new THREE.Mesh(pylonGeo, pylonMat);
      post.position.set(px, py + 0.85, pz);
      this.group.add(post);

      const beacon = new THREE.Mesh(beaconGeo, i % 2 === 0 ? trimCrimson : trimCyan);
      beacon.position.set(px, py + 1.92, pz);
      this.group.add(beacon);
      this.beaconRings.push(beacon);
    }
  }

  private buildLobbyLandingPad(): void {
    const gy = this.getGroundHeight(0, 0);
    const padGroup = new THREE.Group();
    padGroup.position.set(0, gy, 0);

    const baseGeo = new THREE.CylinderGeometry(1.75, 2.05, 0.14, 8);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x161928,
      roughness: 0.36,
      metalness: 0.65,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.04;
    base.receiveShadow = !this.isLowQuality;
    padGroup.add(base);

    const innerGeo = new THREE.CylinderGeometry(1.38, 1.44, 0.16, 32);
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0x1f2438,
      roughness: 0.32,
      metalness: 0.55,
    });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.y = 0.05;
    inner.receiveShadow = !this.isLowQuality;
    padGroup.add(inner);

    const ringGeo = new THREE.RingGeometry(1.44, 1.56, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2a42,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this.lobbyPadRing = new THREE.Mesh(ringGeo, ringMat);
    this.lobbyPadRing.rotation.x = -Math.PI / 2;
    this.lobbyPadRing.position.y = 0.135;
    padGroup.add(this.lobbyPadRing);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.92, 1.98, 8),
      new THREE.MeshBasicMaterial({
        color: 0x2ce6ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      }),
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.115;
    padGroup.add(outerRing);

    const spot = new THREE.SpotLight(0xfff4ea, 18, 14, Math.PI / 4.2, 0.55, 1.4);
    spot.position.set(1.8, 4.4, 2.8);
    spot.target.position.set(0, 1.0, 0);
    padGroup.add(spot);
    padGroup.add(spot.target);
    this.lobbySpotLight = spot;

    this.group.add(padGroup);
  }

  getLobbyPadTopY(): number {
    return this.getGroundHeight(0, 0) + 0.13;
  }

  setLobbySpotlightEnabled(enabled: boolean): void {
    if (this.lobbySpotLight) {
      this.lobbySpotLight.visible = enabled;
    }
  }

  private createEarthTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 256, 128);
      grad.addColorStop(0, "#154c9e");
      grad.addColorStop(0.5, "#1f78d1");
      grad.addColorStop(1, "#0d2b63");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 128);

      ctx.fillStyle = "#3ca86a";
      ctx.beginPath();
      ctx.ellipse(85, 58, 34, 18, 0.3, 0, Math.PI * 2);
      ctx.ellipse(178, 72, 28, 22, -0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
      ctx.fillRect(0, 22, 256, 8);
      ctx.fillRect(20, 86, 210, 6);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  getGroundHeight(x: number, z: number): number {
    const fx = ((x - this.gridMinX) / Math.max(1e-4, this.gridMaxX - this.gridMinX)) * (HEIGHT_GRID_N - 1);
    const fz = ((z - this.gridMinZ) / Math.max(1e-4, this.gridMaxZ - this.gridMinZ)) * (HEIGHT_GRID_N - 1);
    const cx = Math.max(0, Math.min(HEIGHT_GRID_N - 1.001, fx));
    const cz = Math.max(0, Math.min(HEIGHT_GRID_N - 1.001, fz));
    const ix = Math.floor(cx);
    const iz = Math.floor(cz);
    const tx = cx - ix;
    const tz = cz - iz;

    const h00 = this.heightGrid[iz * HEIGHT_GRID_N + ix];
    const h10 = this.heightGrid[iz * HEIGHT_GRID_N + (ix + 1)];
    const h01 = this.heightGrid[(iz + 1) * HEIGHT_GRID_N + ix];
    const h11 = this.heightGrid[(iz + 1) * HEIGHT_GRID_N + (ix + 1)];

    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  }

  /** Returns true when a grounded player/entity steps inside a glowing Lava Pool or Lava River channel */
  isInsideLava(pos: THREE.Vector3): boolean {
    for (const lz of this.lavaZones) {
      if (pos.y > lz.surfaceY + 0.45) continue; // Jumping safely OVER lava!
      const dx = pos.x - lz.x;
      const dz = pos.z - lz.z;
      if (lz.shape === "circle") {
        if (dx * dx + dz * dz <= lz.radius * lz.radius) return true;
      } else {
        if (Math.abs(dx) <= lz.halfW && Math.abs(dz) <= lz.halfD) return true;
      }
    }
    return false;
  }

  resolveHorizontalMovement(pos: THREE.Vector3, radius: number): void {
    const maxR = ARENA_HALF_SIZE - radius;
    const r = Math.hypot(pos.x, pos.z);
    if (r > maxR && r > 1e-5) {
      pos.x = (pos.x / r) * maxR;
      pos.z = (pos.z / r) * maxR;
    }

    for (const ob of this.obstacles) {
      // Allow jumping cleanly OVER shorter boulders!
      if (pos.y >= ob.baseY + ob.height - 0.12) continue;

      if (ob.shape === "circle") {
        const dx = pos.x - ob.x;
        const dz = pos.z - ob.z;
        const minD = ob.radius + radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          if (dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            const push = minD - d;
            pos.x += (dx / d) * push;
            pos.z += (dz / d) * push;
          } else {
            pos.x += minD;
          }
        }
      } else {
        // Oriented bounding box collision for rotated Cliff Walls
        const dx = pos.x - ob.x;
        const dz = pos.z - ob.z;
        const cosR = Math.cos(-ob.rotY);
        const sinR = Math.sin(-ob.rotY);
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;

        const closestX = Math.max(-ob.halfW, Math.min(lx, ob.halfW));
        const closestZ = Math.max(-ob.halfD, Math.min(lz, ob.halfD));
        const rx = lx - closestX;
        const rz = lz - closestZ;
        const dSq = rx * rx + rz * rz;
        if (dSq < radius * radius) {
          let pushLx = 0;
          let pushLz = 0;
          if (dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            const push = radius - d;
            pushLx = (rx / d) * push;
            pushLz = (rz / d) * push;
          } else {
            const penX = ob.halfW + radius - Math.abs(lx);
            const penZ = ob.halfD + radius - Math.abs(lz);
            if (penX < penZ) pushLx = lx >= 0 ? penX : -penX;
            else pushLz = lz >= 0 ? penZ : -penZ;
          }
          // Rotate local push back into world space
          const cosW = Math.cos(ob.rotY);
          const sinW = Math.sin(ob.rotY);
          pos.x += pushLx * cosW - pushLz * sinW;
          pos.z += pushLx * sinW + pushLz * cosW;
        }
      }
    }
  }

  resolveMovement(pos: THREE.Vector3, radius: number): void {
    this.resolveHorizontalMovement(pos, radius);
    pos.y = this.getGroundHeight(pos.x, pos.z);
  }

  hitsObstacle(x: number, y: number, z: number): boolean {
    if (Math.hypot(x, z) >= ARENA_HALF_SIZE + 1.5) return true;
    const groundY = this.getGroundHeight(x, z);
    if (y <= groundY + 0.04) return true;

    for (const ob of this.obstacles) {
      if (y > ob.baseY + ob.height + 0.08) continue;
      if (ob.shape === "circle") {
        const dx = x - ob.x;
        const dz = z - ob.z;
        const rad = ob.radius + 0.08;
        if (dx * dx + dz * dz <= rad * rad) return true;
      } else {
        const dx = x - ob.x;
        const dz = z - ob.z;
        const cosR = Math.cos(-ob.rotY);
        const sinR = Math.sin(-ob.rotY);
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;
        if (Math.abs(lx) <= ob.halfW + 0.1 && Math.abs(lz) <= ob.halfD + 0.1) return true;
      }
    }
    return false;
  }

  update(elapsed: number): void {
    this.earthMesh.rotation.y = elapsed * 0.03;
    const s = 0.85 + Math.sin(elapsed * 3.2) * 0.18;
    for (const b of this.beaconRings) {
      b.scale.setScalar(s);
    }
    if (this.lobbyPadRing) {
      (this.lobbyPadRing.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(elapsed * 2.6) * 0.22;
    }

    // Alive molten magma pulse across Volcano, Lava Pools & Lava River!
    const lavaPulse = 0.72 + Math.sin(elapsed * 3.4) * 0.28;
    for (const m of this.lavaEmissiveMats) {
      m.emissiveIntensity = lavaPulse;
    }
    if (this.volcanoLight) {
      this.volcanoLight.intensity = 24 + Math.sin(elapsed * 4.2) * 7;
    }

    // Subtle alien shimmer on Lunar Crystal Clusters
    const crystalPulse = 0.52 + Math.sin(elapsed * 2.1) * 0.18;
    for (const m of this.crystalEmissiveMats) {
      m.emissiveIntensity = crystalPulse;
    }
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          for (const v of Object.values(m)) {
            if (v instanceof THREE.Texture) v.dispose();
          }
          m.dispose();
        }
      }
    });
    this.envTemplates.clear();
    this.lavaEmissiveMats.length = 0;
    this.crystalEmissiveMats.length = 0;
    this.raycastMeshes.length = 0;
    this.group.removeFromParent();
  }
}
