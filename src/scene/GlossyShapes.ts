import * as THREE from "three";

export interface ShapeSpec {
  id: string;
  mesh: THREE.Mesh;
  radius: number;
  home: THREE.Vector3;
  spinSpeed: THREE.Vector3;
}

export function createGlossyShapes(scene: THREE.Scene, isMobile: boolean): ShapeSpec[] {
  const segScale = isMobile ? 0.65 : 1;

  const crimsonGlass = new THREE.MeshPhysicalMaterial({
    color: 0xff2442,
    metalness: 0.15,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    emissive: 0x550814,
    emissiveIntensity: 0.45,
  });

  const cyanNeon = new THREE.MeshPhysicalMaterial({
    color: 0x22e3ff,
    metalness: 0.25,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: 0x053a47,
    emissiveIntensity: 0.4,
  });

  const obsidianChrome = new THREE.MeshPhysicalMaterial({
    color: 0x1a1728,
    metalness: 0.85,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  const creamGold = new THREE.MeshPhysicalMaterial({
    color: 0xfaf0d7,
    metalness: 0.55,
    roughness: 0.2,
    clearcoat: 0.85,
    emissive: 0x2f1f08,
    emissiveIntensity: 0.18,
  });

  const amberPulse = new THREE.MeshPhysicalMaterial({
    color: 0xff9f2e,
    metalness: 0.3,
    roughness: 0.18,
    clearcoat: 1.0,
    emissive: 0x421904,
    emissiveIntensity: 0.3,
  });

  const spreadX = isMobile ? 0.65 : 1.0;

  const definitions: Array<{
    id: string;
    geometry: THREE.BufferGeometry;
    material: THREE.Material;
    radius: number;
    home: [number, number, number];
    spin: [number, number, number];
  }> = [
    {
      id: "hero-knot",
      geometry: new THREE.TorusKnotGeometry(
        0.68,
        0.22,
        Math.round(96 * segScale),
        Math.round(20 * segScale),
      ),
      material: crimsonGlass,
      radius: 0.92,
      home: [2.7 * spreadX, 0.85, -0.4],
      spin: [0.35, 0.55, 0.15],
    },
    {
      id: "cyber-icosa",
      geometry: new THREE.IcosahedronGeometry(0.66, 0),
      material: cyanNeon,
      radius: 0.68,
      home: [4.2 * spreadX, -1.2, -1.1],
      spin: [0.25, -0.45, 0.3],
    },
    {
      id: "obsidian-octa",
      geometry: new THREE.OctahedronGeometry(0.62, 0),
      material: obsidianChrome,
      radius: 0.64,
      home: [-3.8 * spreadX, 1.8, -1.4],
      spin: [-0.3, 0.4, 0.2],
    },
    {
      id: "cream-torus",
      geometry: new THREE.TorusGeometry(
        0.58,
        0.22,
        Math.round(22 * segScale),
        Math.round(48 * segScale),
      ),
      material: creamGold,
      radius: 0.76,
      home: [1.4 * spreadX, -1.85, -0.9],
      spin: [0.4, 0.22, -0.35],
    },
    {
      id: "ruby-orb",
      geometry: new THREE.SphereGeometry(
        0.48,
        Math.round(32 * segScale),
        Math.round(24 * segScale),
      ),
      material: crimsonGlass,
      radius: 0.5,
      home: [-2.8 * spreadX, -1.65, -0.6],
      spin: [0.15, 0.3, 0.2],
    },
    {
      id: "amber-dodeca",
      geometry: new THREE.DodecahedronGeometry(0.52, 0),
      material: amberPulse,
      radius: 0.55,
      home: [3.6 * spreadX, 2.35, -1.5],
      spin: [-0.25, 0.5, -0.2],
    },
  ];

  return definitions.map((def) => {
    const mesh = new THREE.Mesh(def.geometry, def.material);
    mesh.position.set(...def.home);
    mesh.userData.interactiveShapeId = def.id;
    scene.add(mesh);
    return {
      id: def.id,
      mesh,
      radius: def.radius,
      home: new THREE.Vector3(...def.home),
      spinSpeed: new THREE.Vector3(...def.spin),
    };
  });
}

export function disposeGlossyShapes(shapes: ShapeSpec[]): void {
  const seenMats = new Set<THREE.Material>();
  for (const s of shapes) {
    s.mesh.geometry.dispose();
    if (Array.isArray(s.mesh.material)) {
      s.mesh.material.forEach((m) => seenMats.add(m));
    } else {
      seenMats.add(s.mesh.material);
    }
  }
  seenMats.forEach((m) => m.dispose());
}
