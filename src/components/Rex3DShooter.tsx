import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Clock,
  Crosshair,
  Crown,
  Flame,
  Heart,
  KeyRound,
  Layers,
  Play,
  RotateCcw,
  Shield,
  TicketPercent,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import type { GameScoreRow, TournamentStatePublic } from "@/types/portfolio";
import "@/styles/arcade-game.css";

interface ClaimResult {
  weekKey: string;
  winnerTag: string;
  couponCode: string;
  discountPct: number;
  redeemed: boolean;
}

function formatTimeRemaining(endsAtIso: string): string {
  const diffMs = new Date(endsAtIso).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return "Settling soon";
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  return `${hours}h ${mins}m left`;
}

function levelThresholdFor(level: number): number {
  let total = 0;
  for (let i = 1; i <= level; i++) {
    total += 320 + (i - 1) * 200;
  }
  return total;
}

export function Rex3DShooter({ compact = false }: { compact?: boolean }) {
  const mountRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<"idle" | "playing" | "gameover">("idle");
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [combo, setCombo] = useState(1);
  const [maxCombo, setMaxCombo] = useState(1);
  const [shields, setShields] = useState(3);
  const [rapidFire, setRapidFire] = useState(false);
  const [autoFire, setAutoFire] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [webGlActive, setWebGlActive] = useState(true);
  const [modelStatus, setModelStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const [levelBanner, setLevelBanner] = useState("");

  const [tournament, setTournament] = useState<TournamentStatePublic | null>(null);
  const [boardTab, setBoardTab] = useState<"weekly" | "winners">("weekly");

  const [playerTag, setPlayerTag] = useState("");
  const [claimPin, setClaimPin] = useState("");
  const [submittingScore, setSubmittingScore] = useState(false);
  const [scoreSavedMsg, setScoreSavedMsg] = useState("");
  const [scoreErrMsg, setScoreErrMsg] = useState("");

  // Champion coupon reveal form
  const [claimTag, setClaimTag] = useState("");
  const [claimSecret, setClaimSecret] = useState("");
  const [claimWeek, setClaimWeek] = useState("");
  const [claimingCoupon, setClaimingCoupon] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [revealedCoupon, setRevealedCoupon] = useState<ClaimResult | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  const autoFireRef = useRef(autoFire);
  autoFireRef.current = autoFire;

  const statusRef = useRef(status);
  statusRef.current = status;

  const playTone = useCallback((freq: number, duration = 0.07, type: OscillatorType = "triangle") => {
    if (!soundRef.current) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Ignore WebAudio blocks
    }
  }, []);

  const loadTournament = useCallback(async () => {
    try {
      const res = await fetch("/api/tournament/current", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as TournamentStatePublic;
      setTournament(data);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void loadTournament();
  }, [loadTournament]);

  const gameStateRef = useRef({
    targetX: 0,
    posY: -2.0,
    vy: 0,
    grounded: true,
    firing: false,
    jumpQueued: false,
    keys: { left: false, right: false, fire: false },
    score: 0,
    level: 1,
    nextLevelScore: levelThresholdFor(1),
    combo: 1,
    maxCombo: 1,
    shields: 3,
    invulnTimer: 0,
    rapidTimer: 0,
    fireCooldown: 0,
    enemySpawnCooldown: 0,
    hurdleSpawnCooldown: 0,
    elapsed: 0,
    shake: 0,
    resetRequested: false,
    bannerTimer: 0,
  });

  const triggerJump = useCallback(() => {
    const g = gameStateRef.current;
    if (statusRef.current !== "playing") return;
    if (g.grounded) {
      g.vy = 11.4;
      g.grounded = false;
      playTone(420, 0.09, "sine");
    } else {
      g.jumpQueued = true;
    }
  }, [playTone]);

  const startGame = useCallback(() => {
    const g = gameStateRef.current;
    g.targetX = 0;
    g.posY = -2.0;
    g.vy = 0;
    g.grounded = true;
    g.jumpQueued = false;
    g.score = 0;
    g.level = 1;
    g.nextLevelScore = levelThresholdFor(1);
    g.combo = 1;
    g.maxCombo = 1;
    g.shields = 3;
    g.invulnTimer = 0;
    g.rapidTimer = 0;
    g.fireCooldown = 0;
    g.enemySpawnCooldown = 0.25;
    g.hurdleSpawnCooldown = 1.6;
    g.elapsed = 0;
    g.shake = 0;
    g.bannerTimer = 1.6;
    g.resetRequested = true;

    setScore(0);
    setLevel(1);
    setCombo(1);
    setMaxCombo(1);
    setShields(3);
    setRapidFire(false);
    setLevelBanner("LEVEL 1 — BLAST OFF!");
    setScoreSavedMsg("");
    setScoreErrMsg("");
    setStatus("playing");
    playTone(540, 0.14, "sine");
  }, [playTone]);

  // Keyboard Listeners (A/D/Arrows move horizontally; W/ArrowUp/Space jump over 3D hurdles; F manual fire)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (statusRef.current !== "playing") return;
      const k = gameStateRef.current.keys;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") k.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") k.right = true;
      if (e.key === "f" || e.key === "F") k.fire = true;
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        triggerJump();
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      const k = gameStateRef.current.keys;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") k.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") k.right = false;
      if (e.key === "f" || e.key === "F") k.fire = false;
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [triggerJump]);

  // Three.js Blender GLB Hero + Progressive Hurdles + Unlimited Shooter Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebGlActive(false);
      return;
    }

    const width = container.clientWidth || 640;
    const height = compact ? 370 : 440;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090608, 0.025);

    const camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 100);
    camera.position.set(0, 1.85, 6.4);
    camera.lookAt(0, -0.55, -8);

    // Warm Cream + Bengali Crimson 3-point rig for rich GLB character readability
    scene.add(new THREE.AmbientLight(0xfaf2e1, 0.85));
    scene.add(new THREE.HemisphereLight(0xfaf2e1, 0x261015, 0.9));

    const keyLight = new THREE.DirectionalLight(0xfaf2e1, 2.0);
    keyLight.position.set(4, 9, 7);
    scene.add(keyLight);

    const frontFillLight = new THREE.DirectionalLight(0xfff1d6, 0.95);
    frontFillLight.position.set(-3, 3, 8);
    scene.add(frontFillLight);

    const redRimLight = new THREE.PointLight(0xff3b47, 4.5, 24);
    redRimLight.position.set(0, 1.6, 1.5);
    scene.add(redRimLight);

    // 3D Floor Track & Side Energy Rails
    const gridFloor = new THREE.GridHelper(64, 32, 0xdc2626, 0x3b1b22);
    gridFloor.position.set(0, -2.02, -18);
    scene.add(gridFloor);

    const railGeo = new THREE.BoxGeometry(0.14, 0.16, 46);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xff3b47,
      emissive: 0xdc2626,
      emissiveIntensity: 0.7,
    });
    const leftRail = new THREE.Mesh(railGeo, railMat);
    leftRail.position.set(-4.6, -1.92, -17);
    const rightRail = new THREE.Mesh(railGeo, railMat);
    rightRail.position.set(4.6, -1.92, -17);
    scene.add(leftRail, rightRail);

    // Star Tunnel Particles
    const starGeo = new THREE.BufferGeometry();
    const starCount = 240;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 24;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      starPos[i * 3 + 2] = -Math.random() * 44;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xfaf2e1,
      size: 0.11,
      transparent: true,
      opacity: 0.75,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // PLAYER 3D CHARACTER (Blender GLB Hero inside playerGroup)
    const playerGroup = new THREE.Group();
    const heroAnchor = new THREE.Group();
    playerGroup.add(heroAnchor);

    // Under-foot cream-crimson thrusters ring
    const haloGeo = new THREE.TorusGeometry(0.76, 0.045, 10, 32);
    haloGeo.rotateX(Math.PI / 2);
    const haloMat = new THREE.MeshStandardMaterial({
      color: 0xff3b47,
      emissive: 0xdc2626,
      emissiveIntensity: 0.9,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = 0.05;
    playerGroup.add(haloMesh);

    // Standby portrait fallback visible only until /models/rex-character.glb finishes loading
    const standbyGroup = new THREE.Group();
    const texLoader = new THREE.TextureLoader();
    const fallbackTex = texLoader.load("/assets/rex-creator-optimized.jpg");
    fallbackTex.colorSpace = THREE.SRGBColorSpace;
    const standbyBody = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 0.85, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }),
    );
    standbyBody.position.y = 0.9;
    const standbyHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.72, 0.52),
      new THREE.MeshStandardMaterial({ map: fallbackTex, roughness: 0.25 }),
    );
    standbyHead.position.y = 1.65;
    standbyGroup.add(standbyBody, standbyHead);
    heroAnchor.add(standbyGroup);

    let disposed = false;
    let loadedModel: THREE.Object3D | null = null;
    interface RigBoneEntry {
      bone: THREE.Bone;
      restQuat: THREE.Quaternion;
      localX: THREE.Vector3;
      localY: THREE.Vector3;
      localZ: THREE.Vector3;
    }
    const rigBones: Record<string, RigBoneEntry> = {};

    function setBoneDelta(name: string, rx: number, ry: number, rz: number) {
      const entry = rigBones[name];
      if (!entry) return;
      const qx = new THREE.Quaternion().setFromAxisAngle(entry.localX, rx);
      const qy = new THREE.Quaternion().setFromAxisAngle(entry.localY, ry);
      const qz = new THREE.Quaternion().setFromAxisAngle(entry.localZ, rz);
      entry.bone.quaternion.copy(qx).multiply(qy).multiply(qz).multiply(entry.restQuat);
    }

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      "/models/rex-character.glb",
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = 2.08 / Math.max(size.y, 0.01);
        model.scale.setScalar(scale);

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        model.position.set(-center.x, -scaledBox.min.y, -center.z);
        model.updateMatrixWorld(true);

        const modelWorldQuat = new THREE.Quaternion();
        model.getWorldQuaternion(modelWorldQuat);

        model.traverse((obj) => {
          const pObj = obj.parent;
          if ((obj as THREE.Bone).isBone && pObj) {
            const b = obj as THREE.Bone;
            const pWorldQuat = new THREE.Quaternion();
            pObj.getWorldQuaternion(pWorldQuat);
            const invP = pWorldQuat.clone().invert().multiply(modelWorldQuat);
            rigBones[b.name] = {
              bone: b,
              restQuat: b.quaternion.clone(),
              localX: new THREE.Vector3(1, 0, 0).applyQuaternion(invP).normalize(),
              localY: new THREE.Vector3(0, 1, 0).applyQuaternion(invP).normalize(),
              localZ: new THREE.Vector3(0, 0, 1).applyQuaternion(invP).normalize(),
            };
          }
        });

        // Set initial relaxed hero arm stance immediately
        setBoneDelta("UpperArm_L", 0, -0.18, -0.98);
        setBoneDelta("UpperArm_R", 0, 0.18, 0.98);

        heroAnchor.remove(standbyGroup);
        heroAnchor.add(model);
        loadedModel = model;
        setModelStatus("ready");
      },
      undefined,
      () => {
        if (!disposed) setModelStatus("fallback");
      },
    );

    playerGroup.position.set(0, -2.0, 2.0);
    scene.add(playerGroup);

    // Dynamic Arena Entities
    interface Bullet3D {
      mesh: THREE.Mesh;
      vx: number;
    }
    interface Enemy3D {
      mesh: THREE.Mesh;
      hp: number;
      kind: "drone" | "heavy" | "power";
      vz: number;
      rotSpeed: number;
    }
    interface Hurdle3D {
      mesh: THREE.Mesh;
      kind: "low_bar" | "pillar" | "sweeper";
      width: number;
      height: number;
      depth: number;
      yCenter: number;
      baseX: number;
      sweepPhase: number;
      vz: number;
      clearedRewarded: boolean;
    }
    interface Shard3D {
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      life: number;
    }

    const bullets: Bullet3D[] = [];
    const enemies: Enemy3D[] = [];
    const hurdles: Hurdle3D[] = [];
    const shards: Shard3D[] = [];

    const bulletGeo = new THREE.CapsuleGeometry(0.075, 0.55, 4, 8);
    bulletGeo.rotateX(Math.PI / 2);
    const bulletMatNormal = new THREE.MeshBasicMaterial({ color: 0xfaf2e1 });
    const bulletMatRapid = new THREE.MeshBasicMaterial({ color: 0xff3b47 });

    const droneGeo = new THREE.OctahedronGeometry(0.65, 0);
    const heavyGeo = new THREE.BoxGeometry(1.02, 1.02, 1.02);
    const powerGeo = new THREE.TorusKnotGeometry(0.42, 0.13, 36, 8);
    const shardGeo = new THREE.TetrahedronGeometry(0.15);

    const lowBarMat = new THREE.MeshStandardMaterial({
      color: 0xff3b47,
      emissive: 0xdc2626,
      emissiveIntensity: 0.95,
      metalness: 0.4,
      roughness: 0.2,
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x160f13,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.65,
      metalness: 0.7,
      roughness: 0.28,
    });
    const sweeperMat = new THREE.MeshStandardMaterial({
      color: 0xfaf2e1,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.55,
      roughness: 0.25,
    });

    function clearArenaObjects() {
      for (const b of bullets) scene.remove(b.mesh);
      for (const e of enemies) scene.remove(e.mesh);
      for (const h of hurdles) scene.remove(h.mesh);
      for (const s of shards) scene.remove(s.mesh);
      bullets.length = 0;
      enemies.length = 0;
      hurdles.length = 0;
      shards.length = 0;
    }

    function spawnExplosion(pos: THREE.Vector3, colorHex: number, count = 11) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(shardGeo, mat);
        mesh.position.copy(pos);
        scene.add(mesh);
        shards.push({
          mesh,
          vx: (Math.random() - 0.5) * 9,
          vy: (Math.random() - 0.5) * 9,
          vz: (Math.random() - 0.5) * 9,
          life: 0.7,
        });
      }
    }

    function fireTwinBolts(rapid: boolean) {
      const mat = rapid ? bulletMatRapid : bulletMatNormal;
      const offsets = rapid ? [-0.82, 0, 0.82] : [-0.72, 0.72];
      for (let i = 0; i < offsets.length; i++) {
        const mesh = new THREE.Mesh(bulletGeo, mat);
        mesh.position.set(
          playerGroup.position.x + offsets[i],
          playerGroup.position.y + 1.05,
          playerGroup.position.z - 0.45,
        );
        scene.add(mesh);
        const spreadVx = rapid && offsets.length === 3 ? (i - 1) * 2.1 : 0;
        bullets.push({ mesh, vx: spreadVx });
      }
      playTone(rapid ? 780 : 620, 0.04, "square");
    }

    function addScorePoints(points: number) {
      const g = gameStateRef.current;
      g.score += points;
      setScore(g.score);

      while (g.score >= g.nextLevelScore) {
        g.level += 1;
        g.nextLevelScore = levelThresholdFor(g.level);
        setLevel(g.level);

        let bonusMsg = `LEVEL ${g.level} UNLOCKED!`;
        if (g.level % 3 === 0 && g.shields < 3) {
          g.shields += 1;
          setShields(g.shields);
          bonusMsg = `LEVEL ${g.level} • +1 SHIELD RESTORED!`;
        }
        g.bannerTimer = 2.3;
        setLevelBanner(bonusMsg);
        playTone(680, 0.14, "sine");
        setTimeout(() => playTone(920, 0.18, "triangle"), 95);
      }
    }

    function applyDamage() {
      const g = gameStateRef.current;
      if (g.invulnTimer > 0) return;
      g.combo = 1;
      g.shake = 0.35;
      g.invulnTimer = 1.15;
      setCombo(1);
      spawnExplosion(
        new THREE.Vector3(playerGroup.position.x, playerGroup.position.y + 1.0, playerGroup.position.z),
        0xff3b47,
        16,
      );
      playTone(125, 0.22, "sawtooth");

      g.shields = Math.max(0, g.shields - 1);
      setShields(g.shields);
      if (g.shields <= 0) {
        setStatus("gameover");
      }
    }

    function spawnHurdle(currentLevel: number, speedMult: number) {
      const roll = Math.random();
      let kind: Hurdle3D["kind"] = "low_bar";
      if (currentLevel >= 3 && roll < 0.3) kind = "sweeper";
      else if (currentLevel >= 2 && roll < 0.62) kind = "pillar";

      if (kind === "low_bar") {
        const isFullTrack = currentLevel >= 2 && Math.random() < 0.48;
        const w = isFullTrack ? 8.6 : 4.1;
        const h = 0.56;
        const d = 0.5;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lowBarMat);
        const x = isFullTrack ? 0 : (Math.random() < 0.5 ? -2.0 : 2.0);
        const yCenter = -1.72;
        mesh.position.set(x, yCenter, -40);
        scene.add(mesh);
        hurdles.push({
          mesh,
          kind,
          width: w,
          height: h,
          depth: d,
          yCenter,
          baseX: x,
          sweepPhase: 0,
          vz: 12.2 * speedMult,
          clearedRewarded: false,
        });
        return;
      }

      if (kind === "pillar") {
        const lanes = [-2.75, 0, 2.75];
        const x = lanes[Math.floor(Math.random() * lanes.length)];
        const w = 1.38;
        const h = 3.2;
        const d = 1.05;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pillarMat);
        const yCenter = -0.4;
        mesh.position.set(x, yCenter, -40);
        scene.add(mesh);
        hurdles.push({
          mesh,
          kind,
          width: w,
          height: h,
          depth: d,
          yCenter,
          baseX: x,
          sweepPhase: 0,
          vz: 11.8 * speedMult,
          clearedRewarded: false,
        });
        return;
      }

      // Moving Sweeper Gate (Lv 3+)
      const w = 2.15;
      const h = 1.35;
      const d = 0.65;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sweeperMat);
      const yCenter = -1.32;
      mesh.position.set(0, yCenter, -40);
      scene.add(mesh);
      hurdles.push({
        mesh,
        kind,
        width: w,
        height: h,
        depth: d,
        yCenter,
        baseX: 0,
        sweepPhase: Math.random() * Math.PI * 2,
        vz: 11.2 * speedMult,
        clearedRewarded: false,
      });
    }

    function onResize() {
      if (!container || !renderer) return;
      const w = container.clientWidth || 640;
      const h = compact ? 370 : 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", onResize);

    let rafId = 0;
    let last = performance.now();

    function animateLoop(now: number) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      const g = gameStateRef.current;

      if (g.resetRequested) {
        g.resetRequested = false;
        clearArenaObjects();
        playerGroup.position.set(0, -2.0, 2.0);
        heroAnchor.visible = true;
      }

      const speedMult =
        statusRef.current === "playing" ? 1 + Math.min(1.65, (g.level - 1) * 0.16) : 0.6;

      gridFloor.position.z += dt * 11.5 * speedMult;
      if (gridFloor.position.z > -16) gridFloor.position.z = -18;

      const starAttr = starGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < starCount; i++) {
        let z = starAttr.getZ(i) + dt * (statusRef.current === "playing" ? 18 * speedMult : 5);
        if (z > 6) z = -40;
        starAttr.setZ(i, z);
      }
      starAttr.needsUpdate = true;

      if (statusRef.current === "idle") {
        // Showcase the rigged Blender character facing forward (+Z) with breathing & relaxed hero pose
        const breath = Math.sin(now * 0.0022);
        playerGroup.position.x = Math.sin(now * 0.001) * 0.35;
        playerGroup.position.y = -2.0 + Math.abs(Math.sin(now * 0.002)) * 0.08;
        heroAnchor.rotation.y = Math.sin(now * 0.0011) * 0.52;
        heroAnchor.rotation.z = Math.sin(now * 0.001) * -0.04;
        heroAnchor.visible = true;
        haloMesh.rotation.z += dt * 1.4;

        setBoneDelta("UpperArm_L", 0, -0.18 + breath * 0.04, -0.96 + breath * 0.05);
        setBoneDelta("UpperArm_R", 0, 0.18 - breath * 0.04, 0.96 - breath * 0.05);
        setBoneDelta("Forearm_L", 0, -0.25, 0);
        setBoneDelta("Forearm_R", 0, 0.25, 0);
        setBoneDelta("Thigh_L", 0, 0, 0);
        setBoneDelta("Thigh_R", 0, 0, 0);
        setBoneDelta("Shin_L", 0, 0, 0);
        setBoneDelta("Shin_R", 0, 0, 0);
        setBoneDelta("Head", breath * 0.04, Math.sin(now * 0.0015) * 0.12, 0);
        setBoneDelta("Chest", breath * 0.03, 0, 0);
      }

      if (statusRef.current === "playing") {
        g.elapsed += dt;
        const runCycle = g.elapsed * (9.5 + g.level * 0.6);
        const stride = Math.sin(runCycle);
        if (g.grounded) {
          setBoneDelta("Thigh_L", stride * 0.55, 0, 0);
          setBoneDelta("Thigh_R", -stride * 0.55, 0, 0);
          setBoneDelta("Shin_L", Math.max(0.08, -stride * 0.65 + 0.25), 0, 0);
          setBoneDelta("Shin_R", Math.max(0.08, stride * 0.65 + 0.25), 0, 0);
          setBoneDelta("UpperArm_L", 0, -0.45 - stride * 0.18, -0.78);
          setBoneDelta("UpperArm_R", 0, 0.45 + stride * 0.18, 0.78);
          setBoneDelta("Forearm_L", 0, -0.52, 0);
          setBoneDelta("Forearm_R", 0, 0.52, 0);
          setBoneDelta("Chest", -0.10, 0, 0);
        } else {
          // Hero airborne leap tuck pose over 3D hurdles
          setBoneDelta("Thigh_L", -0.55, 0, 0);
          setBoneDelta("Thigh_R", -0.25, 0, 0);
          setBoneDelta("Shin_L", 0.75, 0, 0);
          setBoneDelta("Shin_R", 0.50, 0, 0);
          setBoneDelta("UpperArm_L", 0, -0.55, -0.45);
          setBoneDelta("UpperArm_R", 0, 0.55, 0.45);
          setBoneDelta("Chest", -0.16, 0, 0);
        }
        setBoneDelta("Head", 0.05, 0, 0);

        if (g.bannerTimer > 0) {
          g.bannerTimer = Math.max(0, g.bannerTimer - dt);
          if (g.bannerTimer === 0) setLevelBanner("");
        }

        if (g.invulnTimer > 0) {
          g.invulnTimer = Math.max(0, g.invulnTimer - dt);
          heroAnchor.visible = Math.floor(g.invulnTimer * 16) % 2 === 0;
        } else {
          heroAnchor.visible = true;
        }

        if (g.rapidTimer > 0) {
          g.rapidTimer = Math.max(0, g.rapidTimer - dt);
          if (g.rapidTimer === 0) setRapidFire(false);
        }

        // Horizontal Steering
        if (g.keys.left) g.targetX -= 7.4 * dt;
        if (g.keys.right) g.targetX += 7.4 * dt;
        g.targetX = THREE.MathUtils.clamp(g.targetX, -3.95, 3.95);

        const prevX = playerGroup.position.x;
        playerGroup.position.x += (g.targetX - playerGroup.position.x) * Math.min(1, dt * 14);
        const dx = playerGroup.position.x - prevX;

        // Jump Arc Physics
        if (!g.grounded || g.vy !== 0) {
          g.posY += g.vy * dt;
          g.vy -= 28.0 * dt;
          if (g.posY <= -2.0) {
            g.posY = -2.0;
            g.vy = 0;
            g.grounded = true;
            if (g.jumpQueued) {
              g.jumpQueued = false;
              g.vy = 11.4;
              g.grounded = false;
              playTone(420, 0.09, "sine");
            }
          }
        }
        playerGroup.position.y = g.posY + (g.grounded ? Math.abs(Math.sin(now * 0.012)) * 0.05 : 0);

        // Turn GLB character into -Z runway so back Jetpack Face Logo faces viewer while cannons shoot -Z
        heroAnchor.rotation.y = THREE.MathUtils.lerp(heroAnchor.rotation.y, Math.PI - dx * 0.7, 0.22);
        heroAnchor.rotation.z = THREE.MathUtils.lerp(heroAnchor.rotation.z, -dx * 1.6, 0.25);
        haloMesh.rotation.z += dt * (g.rapidTimer > 0 ? 6.0 : 2.6);

        // Firing
        g.fireCooldown = Math.max(0, g.fireCooldown - dt);
        const wantsToFire = g.firing || g.keys.fire || autoFireRef.current;
        if (wantsToFire && g.fireCooldown <= 0) {
          const isRapid = g.rapidTimer > 0;
          g.fireCooldown = isRapid ? 0.11 : 0.2;
          fireTwinBolts(isRapid);
        }

        // Spawn Shootable Enemies scaled by Level
        g.enemySpawnCooldown -= dt;
        if (g.enemySpawnCooldown <= 0) {
          const minCd = Math.max(0.24, 0.74 - g.level * 0.05);
          g.enemySpawnCooldown = minCd;
          const roll = Math.random();
          const heavyChance = Math.min(0.45, 0.2 + g.level * 0.03);
          const kind: Enemy3D["kind"] =
            roll < 0.11 ? "power" : roll < 0.11 + heavyChance ? "heavy" : "drone";

          const mat =
            kind === "power"
              ? new THREE.MeshStandardMaterial({
                  color: 0xfaf2e1,
                  emissive: 0xf59e0b,
                  emissiveIntensity: 0.75,
                  metalness: 0.6,
                  roughness: 0.2,
                })
              : kind === "heavy"
                ? new THREE.MeshStandardMaterial({
                    color: 0x180f13,
                    emissive: 0xdc2626,
                    emissiveIntensity: 0.58,
                    metalness: 0.5,
                    roughness: 0.35,
                  })
                : new THREE.MeshStandardMaterial({
                    color: 0xef4444,
                    emissive: 0x991b1b,
                    emissiveIntensity: 0.6,
                    roughness: 0.25,
                  });

          const geo = kind === "power" ? powerGeo : kind === "heavy" ? heavyGeo : droneGeo;
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set((Math.random() - 0.5) * 7.4, -1.25 + Math.random() * 1.45, -39);
          scene.add(mesh);

          enemies.push({
            mesh,
            hp: kind === "heavy" ? (g.level >= 4 ? 3 : 2) : 1,
            kind,
            vz: (10.5 + Math.random() * 3.5) * speedMult,
            rotSpeed: (Math.random() - 0.5) * 3.5,
          });
        }

        // Spawn 3D Hurdles scaled by Level
        g.hurdleSpawnCooldown -= dt;
        if (g.hurdleSpawnCooldown <= 0) {
          g.hurdleSpawnCooldown = Math.max(1.05, 2.35 - g.level * 0.14);
          spawnHurdle(g.level, speedMult);
        }

        // Update Bullets vs Enemies & Hurdles
        for (let bi = bullets.length - 1; bi >= 0; bi--) {
          const b = bullets[bi];
          b.mesh.position.z -= 35 * dt;
          b.mesh.position.x += b.vx * dt;

          let hit = false;
          for (let ei = enemies.length - 1; ei >= 0; ei--) {
            const e = enemies[ei];
            if (b.mesh.position.distanceTo(e.mesh.position) < 0.96) {
              hit = true;
              e.hp -= 1;
              if (e.hp <= 0) {
                scene.remove(e.mesh);
                enemies.splice(ei, 1);

                if (e.kind === "power") {
                  g.rapidTimer = 5.5;
                  setRapidFire(true);
                  addScorePoints(80 * g.combo);
                  spawnExplosion(e.mesh.position, 0xfaf2e1);
                  playTone(880, 0.14, "sine");
                } else {
                  const basePts = e.kind === "heavy" ? 55 : 25;
                  g.combo = Math.min(8, g.combo + 1);
                  g.maxCombo = Math.max(g.maxCombo, g.combo);
                  setCombo(g.combo);
                  setMaxCombo(g.maxCombo);
                  addScorePoints(basePts * g.combo);
                  spawnExplosion(e.mesh.position, e.kind === "heavy" ? 0xf59e0b : 0xff3b47);
                  playTone(300 + g.combo * 45, 0.07, "triangle");
                }
              } else {
                (e.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(0xfaf2e1);
                playTone(240, 0.04, "square");
              }
              break;
            }
          }

          // Bullets bounce/spark off indestructible 3D hurdles
          if (!hit) {
            for (const h of hurdles) {
              if (
                Math.abs(b.mesh.position.z - h.mesh.position.z) < h.depth * 0.5 + 0.3 &&
                Math.abs(b.mesh.position.x - h.mesh.position.x) < h.width * 0.5 + 0.15 &&
                Math.abs(b.mesh.position.y - h.mesh.position.y) < h.height * 0.5 + 0.15
              ) {
                hit = true;
                spawnExplosion(b.mesh.position, 0xfaf2e1, 3);
                break;
              }
            }
          }

          if (hit || b.mesh.position.z < -43) {
            scene.remove(b.mesh);
            bullets.splice(bi, 1);
          }
        }

        // Update Enemies vs Player
        const playerCenter = new THREE.Vector3(
          playerGroup.position.x,
          playerGroup.position.y + 0.95,
          playerGroup.position.z,
        );
        for (let ei = enemies.length - 1; ei >= 0; ei--) {
          const e = enemies[ei];
          e.mesh.position.z += e.vz * dt;
          e.mesh.rotation.x += e.rotSpeed * dt;
          e.mesh.rotation.y += e.rotSpeed * dt;

          if (e.mesh.position.distanceTo(playerCenter) < 1.15) {
            scene.remove(e.mesh);
            enemies.splice(ei, 1);

            if (e.kind === "power") {
              g.rapidTimer = 5.5;
              setRapidFire(true);
              addScorePoints(80 * g.combo);
              spawnExplosion(e.mesh.position, 0xfaf2e1);
              playTone(880, 0.14, "sine");
            } else {
              applyDamage();
            }
            continue;
          }

          if (e.mesh.position.z > 6) {
            scene.remove(e.mesh);
            enemies.splice(ei, 1);
          }
        }

        // Update 3D Hurdles vs Player (jump over low_bar; sidestep pillar & sweeper)
        const playerFeet = playerGroup.position.y;
        const playerHead = playerFeet + 1.85;
        for (let hi = hurdles.length - 1; hi >= 0; hi--) {
          const h = hurdles[hi];
          h.mesh.position.z += h.vz * dt;
          if (h.kind === "sweeper") {
            h.mesh.position.x = h.baseX + Math.sin(g.elapsed * 2.4 + h.sweepPhase) * 2.5;
          }

          const overlapZ = Math.abs(h.mesh.position.z - playerGroup.position.z) < h.depth * 0.5 + 0.35;
          const overlapX = Math.abs(h.mesh.position.x - playerGroup.position.x) < h.width * 0.5 + 0.34;
          const hBottom = h.yCenter - h.height * 0.5;
          const hTop = h.yCenter + h.height * 0.5;
          const overlapY = playerFeet < hTop - 0.12 && playerHead > hBottom + 0.05;

          if (overlapZ && overlapX && overlapY) {
            scene.remove(h.mesh);
            hurdles.splice(hi, 1);
            applyDamage();
            continue;
          }

          if (!h.clearedRewarded && h.mesh.position.z > playerGroup.position.z + 0.8) {
            h.clearedRewarded = true;
            addScorePoints(35);
          }

          if (h.mesh.position.z > 6.5) {
            scene.remove(h.mesh);
            hurdles.splice(hi, 1);
          }
        }
      }

      // Shards
      for (let si = shards.length - 1; si >= 0; si--) {
        const s = shards[si];
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += 6 * dt;
        s.mesh.rotation.y += 6 * dt;
        s.life -= dt * 1.6;
        s.mesh.scale.setScalar(Math.max(0.01, s.life));
        if (s.life <= 0) {
          scene.remove(s.mesh);
          shards.splice(si, 1);
        }
      }

      g.shake = Math.max(0, g.shake - dt);
      const sx = g.shake > 0 ? (Math.random() - 0.5) * 0.38 : 0;
      const sy = g.shake > 0 ? (Math.random() - 0.5) * 0.38 : 0;
      camera.position.x =
        THREE.MathUtils.lerp(camera.position.x, playerGroup.position.x * 0.22, 0.08) + sx;
      camera.position.y = 1.85 + sy;

      renderer?.render(scene, camera);
      rafId = requestAnimationFrame(animateLoop);
    }

    rafId = requestAnimationFrame(animateLoop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      clearArenaObjects();
      if (loadedModel) {
        loadedModel.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) mat?.dispose();
          }
        });
      }
      renderer?.dispose();
    };
  }, [compact, playTone]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (status !== "playing" || !mountRef.current) return;
    const rect = mountRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    gameStateRef.current.targetX = THREE.MathUtils.clamp(nx * 4.0, -3.95, 3.95);
  }

  async function handleSaveScore(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingScore(true);
    setScoreErrMsg("");
    setScoreSavedMsg("");
    try {
      const res = await fetch("/api/game/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerTag: playerTag.trim(),
          mode: "unlimited",
          score,
          comboMax: maxCombo,
          levelReached: level,
          claimPin: claimPin.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        tournament?: TournamentStatePublic;
        error?: string;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not save run.");
      if (data.tournament) setTournament(data.tournament);
      setScoreSavedMsg(
        "Score locked into the Weekly Tournament! Keep your Claim PIN safe to unlock 50% OFF if you finish #1.",
      );
      setPlayerTag("");
      setClaimPin("");
    } catch (err) {
      setScoreErrMsg(err instanceof Error ? err.message : "Could not save score.");
    } finally {
      setSubmittingScore(false);
    }
  }

  async function handleClaimCoupon(e: React.FormEvent) {
    e.preventDefault();
    setClaimingCoupon(true);
    setClaimError("");
    setRevealedCoupon(null);
    try {
      const res = await fetch("/api/tournament/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerTag: claimTag.trim(),
          claimPin: claimSecret.trim(),
          weekKey: claimWeek.trim() || undefined,
        }),
      });
      const data = (await res.json()) as ClaimResult & { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || "Claim verification failed.");
      setRevealedCoupon(data);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : "Could not verify winner claim.");
    } finally {
      setClaimingCoupon(false);
    }
  }

  const nextLevelTarget = useMemo(() => levelThresholdFor(level), [level]);
  const weeklyStandings: GameScoreRow[] = tournament?.standings ?? [];
  const recentWinners = tournament?.recentWinners ?? [];

  return (
    <div className="game-shell-rounded p-5 sm:p-7">
      {/* Top Arena Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-glass)] pb-4">
        <div className="flex items-center gap-3">
          <img
            src="/assets/rex-creator-optimized.jpg"
            alt="REX 3D Blender Hero"
            className="h-12 w-12 rounded-2xl border-2 border-[var(--accent-red-glow)] object-cover shadow-[0_6px_16px_rgba(220,38,38,0.5)]"
          />
          <div>
            <span className="font-mono-tech inline-flex items-center gap-1.5 text-xs text-[var(--accent-red-text)] uppercase">
              <Flame className="h-3.5 w-3.5" /> UNLIMITED 3D BLENDER HERO SHOOTER
            </span>
            <h3 className="font-display text-2xl font-bold text-[var(--text-main)]">
              REX 3D RUNNER & BLASTER
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="game-hud-pill inline-flex items-center gap-1.5 border-[var(--border-red)] text-[var(--bg-cream)]">
            <Crown className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
            {modelStatus === "ready"
              ? "Blender 3D Rig Live"
              : modelStatus === "loading"
                ? "Loading 3D Model..."
                : "3D Standby Rig"}
          </span>

          <button
            type="button"
            onClick={() => setAutoFire((prev) => !prev)}
            className={`game-hud-pill inline-flex cursor-pointer items-center gap-1.5 ${
              autoFire ? "border-[var(--border-red)] text-[var(--bg-cream)]" : "text-[var(--text-muted)]"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 text-[var(--accent-red-text)]" />
            Auto-Fire: {autoFire ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((prev) => !prev)}
            aria-label={soundOn ? "Mute game sound" : "Enable game sound"}
            className="game-hud-pill inline-flex cursor-pointer items-center gap-1.5 text-[var(--text-body)] hover:border-[var(--border-red)]"
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            SFX
          </button>
        </div>
      </div>

      {/* Weekly 50% Prize Banner */}
      <div className="tournament-banner-pill mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 text-[var(--bg-cream)]">
          <TicketPercent className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
          <span>
            <strong className="text-[var(--accent-amber)]">WEEKLY TOURNAMENT ({tournament?.weekKey ?? "LIVE"}):</strong>{" "}
            #1 highest Unlimited Score wins a <strong>50% OFF Partner Plan Coupon!</strong>
          </span>
        </div>
        <span className="font-mono-tech inline-flex items-center gap-1 text-[var(--text-body)]">
          <Clock className="h-3.5 w-3.5 text-[var(--accent-red-text)]" />
          {tournament ? formatTimeRemaining(tournament.endsAt) : "Unlimited Endless Arena"}
        </span>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {/* HUD Bar */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <span className="game-hud-pill inline-flex items-center gap-1.5 border-[var(--border-red)] text-[var(--bg-cream)]">
                <Layers className="h-3.5 w-3.5 text-[var(--accent-red-text)]" />
                LV <strong className="text-[var(--accent-amber)]">{level}</strong>
              </span>
              <span className="game-hud-pill text-[var(--bg-cream)]">
                SCORE <strong className="text-[var(--accent-red-text)]">{score.toLocaleString("en-IN")}</strong>
                <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                  / {nextLevelTarget.toLocaleString("en-IN")}
                </span>
              </span>
              <span className="game-hud-pill text-[var(--accent-amber)]">
                COMBO <strong>x{combo}</strong>
              </span>
              {rapidFire && (
                <span className="game-hud-pill inline-flex items-center gap-1 border-[var(--border-red)] bg-[var(--accent-red-soft)] text-[var(--bg-cream)]">
                  <Zap className="h-3.5 w-3.5 text-[var(--accent-amber)]" /> TRIPLE LASER!
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {status === "playing" && (
                <button
                  type="button"
                  onClick={triggerJump}
                  className="game-hud-pill cursor-pointer border-[var(--bg-cream)]/40 bg-[var(--accent-red)] font-semibold text-[#faf2e1] lg:hidden"
                >
                  JUMP
                </button>
              )}
              <span className="game-hud-pill inline-flex items-center gap-1 text-[var(--accent-red-text)]">
                <Shield className="h-3.5 w-3.5" />
                {Array.from({ length: 3 }, (_, idx) => (
                  <Heart
                    key={idx}
                    className={`h-3.5 w-3.5 ${
                      idx < shields
                        ? "fill-[var(--accent-red)] text-[var(--accent-red)]"
                        : "opacity-25"
                    }`}
                  />
                ))}
              </span>
            </div>
          </div>

          <div
            className="game-canvas-frame relative"
            onPointerMove={handlePointerMove}
            onPointerDown={(e) => {
              handlePointerMove(e);
              gameStateRef.current.firing = true;
            }}
            onPointerUp={() => {
              gameStateRef.current.firing = false;
            }}
            onPointerLeave={() => {
              gameStateRef.current.firing = false;
            }}
          >
            <div
              ref={mountRef}
              className="w-full touch-none select-none"
              style={{ height: compact ? 370 : 440 }}
            />

            {levelBanner && status === "playing" && (
              <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2">
                <span className="level-toast-3d font-mono-tech text-xs font-bold tracking-wider text-[#faf2e1] uppercase">
                  {levelBanner}
                </span>
              </div>
            )}

            {!webGlActive && (
              <div className="flex h-72 flex-col items-center justify-center p-6 text-center text-sm text-[var(--text-body)]">
                WebGL 3D context is disabled in this browser environment. Enable hardware acceleration to play.
              </div>
            )}

            {status === "idle" && webGlActive && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end bg-gradient-to-t from-[#090709]/92 via-[#090709]/25 to-transparent p-6 text-center">
                <p className="font-display text-xl font-bold text-[var(--bg-cream)] sm:text-2xl">
                  Control the 3D REX Avatar. Leap Hurdles. Go Unlimited!
                </p>
                <p className="mt-1.5 max-w-lg text-xs text-[var(--text-body)] sm:text-sm">
                  Steer with <strong>Mouse / Touch / A-D</strong>. Press{" "}
                  <strong>Space / W / Up</strong> to <strong>Jump</strong> over Crimson Laser Hurdles, dodge tall Pillars, and climb endless Levels for the <strong>50% Weekly Prize</strong>!
                </p>
                <button
                  type="button"
                  onClick={startGame}
                  className="btn-3d-red pointer-events-auto mt-4"
                >
                  <Play className="h-4 w-4" /> Start Unlimited Tournament Run
                </button>
              </div>
            )}

            {status === "gameover" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto bg-[#090709]/90 p-5 text-center backdrop-blur-md">
                <span className="font-mono-tech rounded-full bg-[var(--accent-red-soft)] px-3 py-1 text-xs text-[var(--accent-red-text)] uppercase">
                  GAME OVER • LEVEL {level}
                </span>
                <div className="font-display mt-2 text-3xl font-bold text-[var(--bg-cream)] sm:text-4xl">
                  {score.toLocaleString("en-IN")} PTS
                </div>
                <p className="font-mono-tech mt-1 text-xs text-[var(--text-body)]">
                  Level Reached: {level} • Peak Combo: x{maxCombo}
                </p>

                {!scoreSavedMsg ? (
                  <form
                    onSubmit={handleSaveScore}
                    className="mt-4 grid w-full max-w-sm gap-2 sm:grid-cols-12"
                  >
                    <input
                      value={playerTag}
                      onChange={(e) => setPlayerTag(e.target.value)}
                      required
                      minLength={2}
                      maxLength={18}
                      placeholder="Gamer tag"
                      className="input-rounded !py-2 text-xs sm:col-span-5"
                    />
                    <input
                      type="password"
                      value={claimPin}
                      onChange={(e) => setClaimPin(e.target.value)}
                      required
                      minLength={4}
                      maxLength={24}
                      placeholder="Secret PIN (4+)"
                      title="Used to verify & unlock your 50% Winner Coupon if you finish #1 this week"
                      className="input-rounded !py-2 text-xs sm:col-span-4"
                    />
                    <button
                      type="submit"
                      disabled={submittingScore}
                      className="btn-3d-cream !min-h-10 shrink-0 !px-3 !text-xs sm:col-span-3"
                    >
                      {submittingScore ? "Saving" : "Submit"}
                    </button>
                  </form>
                ) : (
                  <p className="mt-3 max-w-md text-xs font-medium text-[var(--accent-amber)]">
                    {scoreSavedMsg}
                  </p>
                )}

                {scoreErrMsg && (
                  <p className="mt-2 text-xs text-[var(--accent-red-text)]">{scoreErrMsg}</p>
                )}

                <button type="button" onClick={startGame} className="btn-3d-red mt-4 !min-h-10 !text-xs">
                  <RotateCcw className="h-3.5 w-3.5" /> Play Again (Unlimited)
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Weekly Tournament Standings & 50% Claim Box */}
        <div className="flex flex-col justify-between rounded-[24px] border border-[var(--border-glass)] bg-[var(--bg-deep)]/85 p-5 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-glass)] pb-3">
              <span className="font-display inline-flex items-center gap-2 text-base font-bold text-[var(--bg-cream)]">
                <Trophy className="h-4 w-4 text-[var(--accent-red)]" />
                Weekly 50% Arena
              </span>
              <div className="flex gap-1 rounded-full border border-[var(--border-glass)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setBoardTab("weekly")}
                  className={`font-mono-tech cursor-pointer rounded-full px-2.5 py-1 ${
                    boardTab === "weekly"
                      ? "bg-[var(--accent-red)] font-semibold text-[#faf2e1]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  This Week
                </button>
                <button
                  type="button"
                  onClick={() => setBoardTab("winners")}
                  className={`font-mono-tech cursor-pointer rounded-full px-2.5 py-1 ${
                    boardTab === "winners"
                      ? "bg-[var(--accent-red)] font-semibold text-[#faf2e1]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  Winners & Claim
                </button>
              </div>
            </div>

            {boardTab === "weekly" ? (
              weeklyStandings.length === 0 ? (
                <div className="mt-7 text-center">
                  <Award className="mx-auto h-8 w-8 text-[var(--accent-red-text)] opacity-85" />
                  <p className="mt-2 text-xs text-[var(--text-body)]">
                    No tournament runs submitted for {tournament?.weekKey ?? "this week"} yet. Set a Level & Score to lead #1 for 50% OFF!
                  </p>
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {weeklyStandings.slice(0, 6).map((row, idx) => (
                    <div
                      key={row.id}
                      className="leaderboard-row-rounded flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-mono-tech flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                            idx === 0
                              ? "bg-[var(--accent-red)] text-[#faf2e1]"
                              : idx === 1
                                ? "bg-[var(--bg-cream)] text-[#120b0e]"
                                : "bg-[var(--bg-elevated)] text-[var(--text-body)]"
                          }`}
                        >
                          {idx === 0 ? "50%" : idx + 1}
                        </span>
                        <div>
                          <span className="block font-semibold text-[var(--text-main)]">
                            {row.player_tag}
                          </span>
                          <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                            Lv {row.level_reached} • x{row.combo_max}
                          </span>
                        </div>
                      </div>
                      <strong className="font-mono-tech text-[var(--bg-cream)]">
                        {row.score.toLocaleString("en-IN")}
                      </strong>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="mt-3 space-y-3">
                {recentWinners.length === 0 ? (
                  <p className="text-xs text-[var(--text-body)]">
                    Weekly champions appear here after Sunday 23:59 UTC settlement or Admin award.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {recentWinners.slice(0, 4).map((w) => (
                      <div
                        key={w.week_key}
                        className="leaderboard-row-rounded flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-mono-tech block text-[10px] text-[var(--accent-amber)] uppercase">
                            {w.week_key} • {w.discount_pct}% OFF
                          </span>
                          <strong className="text-[var(--text-main)]">{w.winner_tag}</strong>
                        </div>
                        <div className="text-right">
                          <span className="font-mono-tech block text-[var(--bg-cream)]">
                            {w.winning_score.toLocaleString("en-IN")}
                          </span>
                          <span
                            className={`font-mono-tech text-[10px] uppercase ${
                              w.redeemed ? "text-[var(--text-muted)]" : "text-[var(--accent-red-text)]"
                            }`}
                          >
                            {w.redeemed ? "Redeemed" : "Active Prize"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={handleClaimCoupon}
                  className="rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-surface)]/80 p-3.5"
                >
                  <p className="font-mono-tech mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--bg-cream)] uppercase">
                    <KeyRound className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                    Claim 50% Winner Code
                  </p>
                  <div className="space-y-2">
                    <input
                      value={claimTag}
                      onChange={(e) => setClaimTag(e.target.value)}
                      required
                      placeholder="Winning Gamer Tag"
                      className="input-rounded !py-1.5 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="password"
                        value={claimSecret}
                        onChange={(e) => setClaimSecret(e.target.value)}
                        required
                        placeholder="Claim PIN"
                        className="input-rounded !py-1.5 text-xs"
                      />
                      <input
                        value={claimWeek}
                        onChange={(e) => setClaimWeek(e.target.value)}
                        placeholder="Week (optional)"
                        className="input-rounded !py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={claimingCoupon}
                      className="btn-3d-cream w-full !min-h-9 !text-xs"
                    >
                      {claimingCoupon ? "Checking..." : "Unlock 50% Code"}
                    </button>
                  </div>

                  {claimError && (
                    <p className="mt-2 text-[11px] text-[var(--accent-red-text)]">{claimError}</p>
                  )}

                  {revealedCoupon && (
                    <div className="mt-3 rounded-xl border border-[var(--accent-amber)]/40 bg-[#1a1308]/90 p-2.5 text-xs">
                      <p className="flex items-center gap-1 font-semibold text-[var(--accent-amber)]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {revealedCoupon.redeemed ? "Already Redeemed:" : "50% Coupon Unlocked:"}
                      </p>
                      <code className="font-mono-tech mt-1 block text-sm font-bold text-[var(--bg-cream)]">
                        {revealedCoupon.couponCode}
                      </code>
                      {!revealedCoupon.redeemed && (
                        <Link
                          to={`/partnerships?coupon=${encodeURIComponent(revealedCoupon.couponCode)}#inquiry`}
                          className="font-mono-tech mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-red-text)] underline"
                        >
                          Redeem 50% Off in Partnerships <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  )}
                </form>
              </div>
            )}
          </div>

          <div className="mt-4 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-surface)]/80 p-3.5 text-xs text-[var(--text-body)]">
            <div className="flex items-center justify-between">
              <span className="text-[var(--accent-red-text)]">═ Crimson Laser Hurdle</span>
              <span>Jump (`Space`/`W`)</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[var(--accent-amber)]">■ Armored Pillar / Gate</span>
              <span>Sidestep (`A`/`D`/Mouse)</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[var(--bg-cream)]">✦ Every 3 Levels</span>
              <span>+1 Shield (if damaged)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
