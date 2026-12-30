import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface ArenaObstacle {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  baseY: number;
  height: number;
}

export const ARENA_HALF_SIZE = 28.0;
const HEIGHT_GRID_N = 65;

export class ArenaEnvironment {
  readonly group = new THREE.Group();
  readonly obstacles: ArenaObstacle[] = [];
  readonly raycastMeshes: THREE.Object3D[] = [];

  private moonTerrain: THREE.Object3D | null = null;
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

    // Deep-space lunar night atmosphere
    scene.background = new THREE.Color("#04050c");
    scene.fog = new THREE.FogExp2("#060814", 0.0085);

    // Crisp lunar sunlight + cool Earthshine fill + crimson studio rim
    const hemi = new THREE.HemisphereLight(0xd9e8ff, 0x1a1e2e, 0.85);
    this.group.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff6e8, 2.35);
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

    const crimsonRim = new THREE.DirectionalLight(0xff2a42, 0.45);
    crimsonRim.position.set(12, 10, -28);
    this.group.add(crimsonRim);

    // Procedural deep-space starfield dome
    const starCount = isLowQuality ? 450 : 950;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.48;
      const r = 82 + Math.random() * 18;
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
      new THREE.SphereGeometry(7.2, 24, 24),
      new THREE.MeshStandardMaterial({
        map: earthTex,
        emissive: new THREE.Color(0x133b66),
        emissiveIntensity: 0.55,
        roughness: 0.72,
      }),
    );
    this.earthMesh.position.set(-28, 22, -52);
    this.group.add(this.earthMesh);

    scene.add(this.group);
  }

  async loadMoonMap(): Promise<void> {
    const gltf = await this.loader.loadAsync("/models/maps/moon_crater_field.glb");
    this.moonTerrain = gltf.scene;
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

    // Place PUBG-style lunar outpost cover crates, glowing boundary pylons & Lobby Hero Pad!
    this.buildLunarOutpostCover();
    this.buildLobbyLandingPad();
  }

  private buildLobbyLandingPad(): void {
    const gy = this.getGroundHeight(0, 0);
    const padGroup = new THREE.Group();
    padGroup.position.set(0, gy, 0);

    // Sleek octagonal lunar command pedestal flush with the crater floor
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

    // Warm Hero Rim/Key Spotlight dedicated to illuminating REX cleanly in the Lobby!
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

  private buildLunarOutpostCover(): void {
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x242838,
      roughness: 0.52,
      metalness: 0.45,
    });
    const trimCyan = new THREE.MeshBasicMaterial({ color: 0x2ce6ff });
    const trimCrimson = new THREE.MeshBasicMaterial({ color: 0xff2a42 });

    // Tactical crouch-cover supply bunkers around the crater field
    const coverDefs: Array<{ x: number; z: number; w: number; d: number; h: number; accent: "cyan" | "crimson" }> = [
      { x: -10.5, z: -9.5, w: 3.4, d: 1.5, h: 1.35, accent: "cyan" },
      { x: 10.5, z: -9.5, w: 3.4, d: 1.5, h: 1.35, accent: "crimson" },
      { x: -10.5, z: 9.5, w: 3.4, d: 1.5, h: 1.35, accent: "crimson" },
      { x: 10.5, z: 9.5, w: 3.4, d: 1.5, h: 1.35, accent: "cyan" },
      { x: 0, z: -15.5, w: 4.8, d: 1.6, h: 1.55, accent: "cyan" },
      { x: -16.5, z: 0, w: 1.6, d: 4.6, h: 1.55, accent: "crimson" },
      { x: 16.5, z: 0, w: 1.6, d: 4.6, h: 1.55, accent: "cyan" },
    ];

    for (const c of coverDefs) {
      const gy = this.getGroundHeight(c.x, c.z);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h + 0.6, c.d), crateMat);
      mesh.position.set(c.x, gy + (c.h - 0.6) * 0.5, c.z);
      mesh.castShadow = !this.isLowQuality;
      mesh.receiveShadow = !this.isLowQuality;
      this.group.add(mesh);
      this.raycastMeshes.push(mesh);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(c.w + 0.08, 0.09, c.d + 0.08),
        c.accent === "cyan" ? trimCyan : trimCrimson,
      );
      trim.position.set(c.x, gy + c.h + 0.02, c.z);
      this.group.add(trim);

      this.obstacles.push({
        x: c.x,
        z: c.z,
        halfW: c.w * 0.5,
        halfD: c.d * 0.5,
        baseY: gy,
        height: c.h,
      });
    }

    // Perimeter glowing lunar boundary pylons so players clearly see the playable crater zone
    const pylonGeo = new THREE.CylinderGeometry(0.14, 0.22, 2.2, 8);
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x1e2230, metalness: 0.6, roughness: 0.4 });
    const beaconGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const pylonCount = 16;
    for (let i = 0; i < pylonCount; i++) {
      const a = (i / pylonCount) * Math.PI * 2;
      const px = Math.cos(a) * (ARENA_HALF_SIZE + 0.8);
      const pz = Math.sin(a) * (ARENA_HALF_SIZE + 0.8);
      const py = this.getGroundHeight(px, pz);

      const post = new THREE.Mesh(pylonGeo, pylonMat);
      post.position.set(px, py + 0.95, pz);
      this.group.add(post);

      const beacon = new THREE.Mesh(beaconGeo, i % 2 === 0 ? trimCrimson : trimCyan);
      beacon.position.set(px, py + 2.15, pz);
      this.group.add(beacon);
      this.beaconRings.push(beacon);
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

      // Stylized continents & bright cloud bands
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

  resolveHorizontalMovement(pos: THREE.Vector3, radius: number): void {
    // Keep within circular lunar crater perimeter
    const maxR = ARENA_HALF_SIZE - radius;
    const r = Math.hypot(pos.x, pos.z);
    if (r > maxR && r > 1e-5) {
      pos.x = (pos.x / r) * maxR;
      pos.z = (pos.z / r) * maxR;
    }

    for (const ob of this.obstacles) {
      // Allow player to leap cleanly OVER crouch-height cover crates when jumping!
      if (pos.y >= ob.baseY + ob.height - 0.1) continue;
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

  resolveMovement(pos: THREE.Vector3, radius: number): void {
    this.resolveHorizontalMovement(pos, radius);
    pos.y = this.getGroundHeight(pos.x, pos.z);
  }

  hitsObstacle(x: number, y: number, z: number): boolean {
    if (Math.hypot(x, z) >= ARENA_HALF_SIZE + 1.2) return true;
    const groundY = this.getGroundHeight(x, z);
    if (y <= groundY + 0.04) return true;

    for (const ob of this.obstacles) {
      if (
        y <= ob.baseY + ob.height + 0.08 &&
        Math.abs(x - ob.x) <= ob.halfW + 0.1 &&
        Math.abs(z - ob.z) <= ob.halfD + 0.1
      ) {
        return true;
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
    this.raycastMeshes.length = 0;
    this.group.removeFromParent();
  }
}
