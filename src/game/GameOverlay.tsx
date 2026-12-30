import { Crosshair, Pause, Play, RefreshCw, RotateCcw, Shield, Swords, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import "../styles/game-ui.css";
import { ArenaEngine, type ArenaHudSnapshot } from "./ArenaEngine";
import { PRIMARY_WEAPONS, SECONDARY_WEAPONS, WEAPON_BY_ID, type WeaponId } from "./weaponsData";

interface GameOverlayProps {
  prefersReducedMotion: boolean;
  webglSupported: boolean;
  instagramUrl: string;
  onExit: () => void;
  onWorkWithMe: () => void;
}

const INITIAL_HUD: ArenaHudSnapshot = {
  phase: "loading",
  loadProgress: 0,
  loadStatus: "Initializing Creator Arena...",
  hp: 100,
  maxHp: 100,
  score: 0,
  kills: 0,
  wave: 1,
  waveBanner: "WAVE 1 · SPEC-OPS AMBUSH",
  enemiesLeft: 0,
  activeWeaponId: "assault_m4",
  activeSlot: "primary",
  primaryWeaponId: "assault_m4",
  secondaryWeaponId: "pistol",
  ammo: 30,
  magSize: 30,
  reloading: false,
  muted: false,
  boss: { active: false, name: "", hp: 0, maxHp: 1 },
  endlessMode: false,
};

export default function GameOverlay({
  prefersReducedMotion,
  webglSupported,
  instagramUrl,
  onExit,
  onWorkWithMe,
}: GameOverlayProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ArenaEngine | null>(null);

  const [hud, setHud] = useState<ArenaHudSnapshot>(INITIAL_HUD);
  const [mobileArmoryOpen, setMobileArmoryOpen] = useState(false);

  // Mobile virtual joystick visual knob state
  const joyPadRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!webglSupported || !hostRef.current) return;
    const engine = new ArenaEngine(hostRef.current, prefersReducedMotion, setHud);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [prefersReducedMotion, webglSupported]);

  function handleSelectWeapon(id: WeaponId) {
    void engineRef.current?.selectWeapon(id);
    setMobileArmoryOpen(false);
  }

  function updateJoystickFromPointer(clientX: number, clientY: number) {
    const pad = joyPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    engineRef.current?.setJoystick(dx / maxR, dy / maxR);
  }

  function resetJoystick() {
    joyTouchIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    engineRef.current?.setJoystick(0, 0);
  }

  const activeWeapon = WEAPON_BY_ID[hud.activeWeaponId];
  const hpPct = Math.max(0, Math.min(100, Math.round((hud.hp / Math.max(hud.maxHp, 1)) * 100)));
  const bossPct = Math.max(0, Math.min(100, Math.round((hud.boss.hp / Math.max(hud.boss.maxHp, 1)) * 100)));

  return (
    <dialog
      ref={dialogRef}
      className="arena-dialog"
      aria-label="Creator Arena 3D Third-Person Shooter"
      onCancel={(e) => {
        e.preventDefault();
        onExit();
      }}
    >
      <div className="arena-root">
        {/* Dedicated imperative WebGL host (strictly isolated from React children!) */}
        <div className="arena-canvas-host" ref={hostRef} />

        {/* Top HUD */}
        <div className="arena-hud-top">
          <div className="arena-stat-cluster">
            <div className="arena-hp-row">
              <span>
                <Shield size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: "4px" }} />
                REX HP
              </span>
              <strong>
                {hud.hp}/{hud.maxHp}
              </strong>
            </div>
            <div className="arena-hp-track" role="progressbar" aria-valuenow={hpPct} aria-valuemin={0} aria-valuemax={100}>
              <div className="arena-hp-fill" style={{ width: `${hpPct}%` }} />
            </div>
            <div className="arena-score-row">
              <span>
                SCORE <strong>{hud.score.toLocaleString()}</strong>
              </span>
              <span>
                KILLS <strong>{hud.kills}</strong>
              </span>
              <span>
                LEFT <strong>{hud.enemiesLeft}</strong>
              </span>
            </div>
          </div>

          <div className="arena-wave-pill" aria-live="polite">
            {hud.waveBanner}
          </div>

          <div className="arena-top-actions">
            <button
              type="button"
              className="arena-icon-btn"
              onClick={() => engineRef.current?.toggleMute()}
              aria-label={hud.muted ? "Unmute sound effects" : "Mute sound effects"}
              aria-pressed={hud.muted}
            >
              {hud.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>

            {hud.phase === "playing" || hud.phase === "paused" ? (
              <button
                type="button"
                className="arena-icon-btn"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={hud.phase === "paused" ? "Resume game" : "Pause game"}
              >
                {hud.phase === "paused" ? <Play size={16} /> : <Pause size={16} />}
                <span>{hud.phase === "paused" ? "Resume" : "Pause"}</span>
              </button>
            ) : null}

            <button type="button" className="arena-icon-btn is-exit" onClick={onExit} aria-label="Exit Creator Arena">
              <X size={16} />
              <span>Exit</span>
            </button>
          </div>
        </div>

        {/* Boss Health Bar */}
        {hud.boss.active && hud.phase === "playing" ? (
          <div className="arena-boss-bar" role="status" aria-label={`Boss health: ${hud.boss.name}`}>
            <div className="arena-boss-head">
              <span>☠ {hud.boss.name}</span>
              <span>
                {hud.boss.hp} / {hud.boss.maxHp}
              </span>
            </div>
            <div className="arena-boss-track">
              <div className="arena-boss-fill" style={{ width: `${bossPct}%` }} />
            </div>
          </div>
        ) : null}

        {/* Active Weapon Status & 9-Weapon Loadout Tray */}
        {hud.phase === "playing" ? (
          <div className="arena-bottom-dock">
            <div className="arena-ammo-pill">
              <Crosshair size={14} aria-hidden="true" />
              <span>{activeWeapon.name}</span>
              <span className="arena-ammo-count">
                {hud.reloading
                  ? "RELOADING..."
                  : hud.magSize > 0
                    ? `${hud.ammo} / ${hud.magSize}`
                    : "∞"}
              </span>
              <button
                type="button"
                className="arena-weapon-btn"
                style={{ minHeight: "28px", padding: "0.18rem 0.55rem" }}
                onClick={() => engineRef.current?.swapPrimarySecondary()}
              >
                Swap (Q)
              </button>
            </div>

            <div
              className={`arena-weapon-tray${mobileArmoryOpen ? " is-open-mobile" : ""}`}
              role="group"
              aria-label="Primary and Secondary Weapons"
            >
              <span className="arena-weapon-group-tag">Primary</span>
              {PRIMARY_WEAPONS.map((w) => {
                const isActive = hud.activeWeaponId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    className={`arena-weapon-btn${isActive ? " is-active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => handleSelectWeapon(w.id)}
                  >
                    <span className="arena-key-hint">{w.keyHint}</span>
                    <span>{w.shortName}</span>
                  </button>
                );
              })}

              <span className="arena-weapon-group-tag">Secondary</span>
              {SECONDARY_WEAPONS.map((w) => {
                const isActive = hud.activeWeaponId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    className={`arena-weapon-btn is-secondary${isActive ? " is-active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => handleSelectWeapon(w.id)}
                  >
                    <span className="arena-key-hint">{w.keyHint}</span>
                    <span>{w.shortName}</span>
                  </button>
                );
              })}
            </div>

            <div className="arena-controls-hint">
              WASD Move · Mouse Aim &amp; Shoot (or Space) · 1–5 Primary · 6–9 Secondary · Q Swap · R Reload · M Mute · P Pause
            </div>
          </div>
        ) : null}

        {/* Mobile Virtual Joystick & Touch Combat Buttons */}
        {hud.phase === "playing" ? (
          <div className="arena-mobile-controls">
            <div
              ref={joyPadRef}
              className="arena-joy-pad"
              aria-label="Move virtual joystick"
              onPointerDown={(e) => {
                e.stopPropagation();
                joyTouchIdRef.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateJoystickFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyTouchIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                updateJoystickFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (joyTouchIdRef.current === e.pointerId) resetJoystick();
              }}
              onPointerCancel={resetJoystick}
            >
              <div
                className="arena-joy-knob"
                style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
              />
            </div>

            <div className="arena-touch-actions">
              <button
                type="button"
                className="arena-mini-touch-btn"
                onClick={() => setMobileArmoryOpen((v) => !v)}
                aria-expanded={mobileArmoryOpen}
              >
                <Swords size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: "4px" }} />
                Armory
              </button>
              <button
                type="button"
                className="arena-mini-touch-btn"
                onClick={() => engineRef.current?.swapPrimarySecondary()}
              >
                Swap
              </button>
              <button
                type="button"
                className="arena-mini-touch-btn"
                onClick={() => engineRef.current?.startReload()}
              >
                Reload
              </button>
              <button
                type="button"
                className="arena-fire-btn"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  engineRef.current?.setMobileFiring(true);
                }}
                onPointerUp={() => engineRef.current?.setMobileFiring(false)}
                onPointerCancel={() => engineRef.current?.setMobileFiring(false)}
              >
                FIRE
              </button>
            </div>
          </div>
        ) : null}

        {/* Loading Overlay */}
        {!webglSupported ? (
          <div className="arena-center-overlay">
            <div className="arena-modal-card">
              <h2>WebGL Unavailable</h2>
              <p>Your browser does not have WebGL enabled for the 3D Creator Arena.</p>
              <div className="arena-modal-actions">
                <button type="button" className="btn btn-primary" onClick={onExit}>
                  Back to Media Kit
                </button>
              </div>
            </div>
          </div>
        ) : hud.phase === "loading" ? (
          <div className="arena-center-overlay">
            <div className="arena-modal-card">
              <span className="eyebrow">Creator Arena · 3D Shooter</span>
              <h2>Loading Arena Assets</h2>
              <p>{hud.loadStatus}</p>
              <div className="arena-progress-track" role="progressbar" aria-valuenow={hud.loadProgress} aria-valuemin={0} aria-valuemax={100}>
                <div className="arena-progress-fill" style={{ width: `${hud.loadProgress}%` }} />
              </div>
            </div>
          </div>
        ) : null}

        {/* Pause Overlay */}
        {hud.phase === "paused" ? (
          <div className="arena-center-overlay">
            <div className="arena-modal-card">
              <span className="eyebrow">Game Paused</span>
              <h2>Take a Breather</h2>
              <p>
                Wave {hud.wave} · Score {hud.score.toLocaleString()} · Kills {hud.kills}
              </p>
              <div className="arena-modal-actions">
                <button type="button" className="btn btn-primary" onClick={() => engineRef.current?.togglePause()}>
                  <Play size={16} />
                  Resume
                </button>
                <button type="button" className="btn btn-cyan" onClick={() => engineRef.current?.jumpToBossWave()}>
                  <Swords size={16} />
                  Boss Fight
                </button>
                <button type="button" className="btn btn-glass" onClick={() => engineRef.current?.startNewRun()}>
                  <RotateCcw size={16} />
                  Restart
                </button>
                <button type="button" className="btn btn-glass" onClick={onExit}>
                  Exit to Media Kit
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Victory Overlay (Boss Defeated + REX Victory Dance!) */}
        {hud.phase === "victory" ? (
          <div className="arena-center-overlay" style={{ background: "rgba(7, 6, 13, 0.35)", alignItems: "flex-end", paddingBottom: "2rem" }}>
            <div className="arena-modal-card">
              <span className="eyebrow">
                <Trophy size={14} /> Boss Defeated!
              </span>
              <h2>SHADOW CORE OVERLORD CLEARED!</h2>
              <p>
                Final Score <strong>{hud.score.toLocaleString()}</strong> · {hud.kills} Eliminations
              </p>
              <div className="arena-modal-actions">
                <button type="button" className="btn btn-primary" onClick={() => engineRef.current?.continueEndless()}>
                  <RefreshCw size={16} />
                  Endless Arena
                </button>
                <button type="button" className="btn btn-cyan" onClick={onWorkWithMe}>
                  Work with REX
                </button>
                <a className="btn btn-glass" href={instagramUrl} target="_blank" rel="noreferrer">
                  Follow @rexerkhela
                </a>
                <button type="button" className="btn btn-glass" onClick={onExit}>
                  Exit
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Game Over Overlay */}
        {hud.phase === "gameover" ? (
          <div className="arena-center-overlay">
            <div className="arena-modal-card">
              <span className="eyebrow">Arena Eliminated</span>
              <h2>Game Over</h2>
              <p>
                Reached Wave {hud.wave} · Score <strong>{hud.score.toLocaleString()}</strong> · {hud.kills} Kills
              </p>
              <div className="arena-modal-actions">
                <button type="button" className="btn btn-primary" onClick={() => engineRef.current?.startNewRun()}>
                  <RotateCcw size={16} />
                  Play Again
                </button>
                <button type="button" className="btn btn-glass" onClick={onExit}>
                  Exit to Media Kit
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
