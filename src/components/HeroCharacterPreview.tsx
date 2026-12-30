import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const CLIP_ORDER = ["idle", "run", "shoot", "reload", "hit", "death", "dance"] as const;
type ClipName = (typeof CLIP_ORDER)[number];

const CLIP_LABELS: Record<ClipName, string> = {
  idle: "Idle",
  run: "Run",
  shoot: "Shoot",
  reload: "Reload",
  hit: "Hit",
  death: "Death",
  dance: "Victory",
};

interface HeroCharacterPreviewProps {
  prefersReducedMotion: boolean;
}

export default function HeroCharacterPreview({ prefersReducedMotion }: HeroCharacterPreviewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);

  const [loadPct, setLoadPct] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeClip, setActiveClip] = useState<ClipName>("idle");
  const [availableClips, setAvailableClips] = useState<string[]>([]);
  const [meshStats, setMeshStats] = useState<{ bones: number; tris: number } | null>(null);

  function playClip(name: ClipName) {
    const next = actionsRef.current.get(name);
    if (!next) return;

    const prev = currentActionRef.current;
    next.enabled = true;
    next.reset();

    if (name === "death") {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = false;
    }

    if (prev && prev !== next) {
      next.crossFadeFrom(prev, 0.22, false);
    }
    next.play();
    currentActionRef.current = next;
    setActiveClip(name);
  }

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0d0c16");

    const width = Math.max(container.clientWidth, 280);
    const height = Math.max(container.clientHeight, 300);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    camera.position.set(0.75, 1.32, 3.05);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.style.touchAction = "none";
    container.replaceChildren(canvas);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.7;
    controls.maxDistance = 4.8;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.target.set(0, 0.92, 0);
    controls.autoRotate = !prefersReducedMotion;
    controls.autoRotateSpeed = 0.9;
    controls.update();

    // Balanced studio 3-point lighting matching REX crimson/cyan palette
    const hemi = new THREE.HemisphereLight(0xf6f4ff, 0x1b182a, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ef, 2.2);
    keyLight.position.set(2.4, 3.4, 2.8);
    scene.add(keyLight);

    const cyanRim = new THREE.DirectionalLight(0x2ce6ff, 1.1);
    cyanRim.position.set(-2.6, 2.0, -2.0);
    scene.add(cyanRim);

    const crimsonFill = new THREE.DirectionalLight(0xff2a42, 0.75);
    crimsonFill.position.set(2.2, 1.2, -2.2);
    scene.add(crimsonFill);

    // Sleek dark studio pedestal + glowing ring
    const discGeo = new THREE.CylinderGeometry(0.95, 1.08, 0.08, 48);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x141222,
      roughness: 0.42,
      metalness: 0.35,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.04;
    scene.add(disc);

    const ringGeo = new THREE.TorusGeometry(0.98, 0.014, 12, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff2a42 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.004;
    scene.add(ring);

    let mixer: THREE.AnimationMixer | null = null;
    let loadedRoot: THREE.Object3D | null = null;

    const loader = new GLTFLoader();
    loader.load(
      "/models/hero.glb",
      (gltf) => {
        if (disposed) return;

        loadedRoot = gltf.scene;
        let tris = 0;
        let bones = 0;
        loadedRoot.traverse((obj) => {
          if (obj instanceof THREE.Bone) bones += 1;
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = false;
            const geom = obj.geometry;
            if (geom.index) {
              tris += Math.round(geom.index.count / 3);
            } else if (geom.attributes.position) {
              tris += Math.round(geom.attributes.position.count / 3);
            }
          }
        });

        scene.add(loadedRoot);
        mixer = new THREE.AnimationMixer(loadedRoot);
        const map = new Map<string, THREE.AnimationAction>();
        const foundNames: string[] = [];

        for (const clip of gltf.animations) {
          const action = mixer.clipAction(clip);
          map.set(clip.name, action);
          foundNames.push(clip.name);
        }

        actionsRef.current = map;
        setAvailableClips(foundNames);
        setMeshStats({ bones, tris });
        setLoadPct(100);
        setStatus("ready");

        const initial = map.get("idle") ?? map.values().next().value ?? null;
        if (initial) {
          initial.reset().play();
          currentActionRef.current = initial;
          setActiveClip((initial.getClip().name as ClipName) || "idle");
        }
      },
      (progress) => {
        if (disposed) return;
        if (progress.total > 0) {
          setLoadPct(Math.min(99, Math.round((progress.loaded / progress.total) * 100)));
        }
      },
      (err) => {
        if (disposed) return;
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "Failed to load /models/hero.glb");
      },
    );

    const onResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    const tick = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (mixer) mixer.update(dt);
      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      actionsRef.current.clear();
      currentActionRef.current = null;
      if (mixer) {
        mixer.stopAllAction();
        if (loadedRoot) mixer.uncacheRoot(loadedRoot);
      }

      scene.traverse((obj) => {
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

      renderer.dispose();
      container.replaceChildren();
    };
  }, [prefersReducedMotion]);

  return (
    <div className="hero-preview-wrap">
      <div className="hero-preview-stage" aria-label="Interactive 3D REX character viewer">
        <div className="hero-preview-canvas-host" ref={stageRef} />
        {status === "loading" && (
          <div className="hero-preview-overlay">
            <span className="hero-preview-status">Loading hero.glb ({loadPct}%)</span>
            <div className="hero-preview-bar" role="progressbar" aria-valuenow={loadPct} aria-valuemin={0} aria-valuemax={100}>
              <div className="hero-preview-bar-fill" style={{ width: `${loadPct}%` }} />
            </div>
          </div>
        )}
        {status === "error" && (
          <div className="hero-preview-overlay">
            <span className="hero-preview-status" style={{ color: "#ff8b98" }}>
              {errorMsg ?? "Could not load 3D character."}
            </span>
          </div>
        )}
      </div>

      <div className="hero-preview-meta">
        <span>
          {meshStats
            ? `${meshStats.tris.toLocaleString()} tris · ${meshStats.bones} bones · ${availableClips.length} clips`
            : "Preparing 3D skeleton..."}
        </span>
        <span>Drag to orbit · Scroll/pinch to zoom</span>
      </div>

      <div className="hero-clip-controls" role="group" aria-label="Test REX character animations">
        {CLIP_ORDER.map((clip) => {
          const exists = availableClips.includes(clip);
          const isActive = activeClip === clip;
          return (
            <button
              key={clip}
              type="button"
              className={`hero-clip-btn${isActive ? " is-active" : ""}`}
              aria-pressed={isActive}
              disabled={!exists}
              onClick={() => playClip(clip)}
            >
              {CLIP_LABELS[clip]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
