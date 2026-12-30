import {
  Coins,
  Crosshair,
  Eye,
  EyeOff,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Shield,
  Swords,
  Trophy,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import "../styles/game-ui.css";
import { ArenaEngine, type ArenaHudSnapshot } from "./ArenaEngine";
import { SettingsModal } from "./SettingsModal";
import { DEFAULT_PROFILE, DEFAULT_SETTINGS, formatKeyCode } from "./settingsStore";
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
  loadStatus: "Initializing Moon Crater Arena...",
  hp: 100,
  maxHp: 100,
  score: 0,
  kills: 0,
  matchCash: 0,
  lobbyProfile: DEFAULT_PROFILE,
  settings: DEFAULT_SETTINGS,
  wave: 1,
  waveBanner: "MOON CRATER ARENA",
  enemiesLeft: 0,
  activeWeaponId: "assault_m4",
  activeSlot: "primary",
  primaryWeaponId: "assault_m4",
  secondaryWeaponId: "pistol",
  ammo: 30,
  magSize: 30,
  reloading: false,
  stance: "stand",
  adsActive: false,
  cursorLocked: false,
  crosshairSpread: 11,
  hitmarkerActive: false,
  toasts: [],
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
  const [lobbySettingsOpen, setLobbySettingsOpen] = useState(false);
  const [mobileSprintOn, setMobileSprintOn] = useState(false);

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

  function handleLobbyWeaponPick(id: WeaponId) {
    void engineRef.current?.chooseLobbyWeapon(id);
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
  const primaryDef = WEAPON_BY_ID[hud.primaryWeaponId];
  const secondaryDef = WEAPON_BY_ID[hud.secondaryWeaponId];
  const hpPct = Math.max(0, Math.min(100, Math.round((hud.hp / Math.max(hud.maxHp, 1)) * 100)));
  const bossPct = Math.max(0, Math.min(100, Math.round((hud.boss.hp / Math.max(hud.boss.maxHp, 1)) * 100)));
  const kb = hud.settings.keybinds;

  const settingsModalVisible = hud.phase === "paused" || (hud.phase === "lobby" && lobbySettingsOpen);

  return (
    <dialog
      ref={dialogRef}
      className="arena-dialog"
      aria-label="Creator Arena PUBG-Style 3D Third-Person Shooter"
      onCancel={(e) => {
        e.preventDefault();
        if (hud.phase === "playing") {
          engineRef.current?.togglePause();
        } else if (hud.phase === "paused") {
          engineRef.current?.togglePause();
        } else if (lobbySettingsOpen) {
          setLobbySettingsOpen(false);
        } else {
          onExit();
        }
      }}
    >
      <div className="arena-root">
        {/* Dedicated imperative WebGL host (strictly isolated from React children!) */}
        <div className="arena-canvas-host" ref={hostRef} />

        {/* ==================== SEPARATE 3D LOBBY SCREEN ==================== */}
        {hud.phase === "lobby" ? (
          <div className="arena-lobby-shell">
            <header className="arena-lobby-top">
              <div className="arena-lobby-brand">
                <span className="eyebrow">Moon Crater Arena · 3rd-Person Shooter</span>
                <h1>REX ER KHELA · LOBBY</h1>
              </div>

              <div className="arena-lobby-bank-row">
                <div className="arena-cash-badge" aria-label="Stored Lobby Cash">
                  <Coins size={18} aria-hidden="true" />
                  <div>
                    <span className="arena-cash-label">LOBBY CASH</span>
                    <strong>${hud.lobbyProfile.cash.toLocaleString()}</strong>
                  </div>
                </div>

                <div className="arena-mini-career">
                  <span>KILLS <strong>{hud.lobbyProfile.totalKills}</strong></span>
                  <span>BOSSES <strong>{hud.lobbyProfile.bossesDefeated}</strong></span>
                  <span>BEST WAVE <strong>{hud.lobbyProfile.bestWave}</strong></span>
                </div>

                <button
                  type="button"
                  className="arena-icon-btn"
                  onClick={() => setLobbySettingsOpen(true)}
                  aria-label="Open settings"
                >
                  <Settings size={16} />
                  <span>Settings</span>
                </button>

                <button type="button" className="arena-icon-btn is-exit" onClick={onExit} aria-label="Exit to Media Kit">
                  <X size={16} />
                  <span>Exit</span>
                </button>
              </div>
            </header>

            <div className="arena-lobby-body">
              <aside className="arena-lobby-panel">
                <div className="arena-loadout-summary">
                  <span>PRE-MATCH LOADOUT · CHOOSE 1 PRIMARY + 1 SECONDARY</span>
                  <p>
                    Equipped: <strong>{primaryDef.name}</strong> + <strong>{secondaryDef.name}</strong>
                  </p>
                </div>

                <div className="arena-loadout-section">
                  <h3>Primary Weapon (Slot {formatKeyCode(kb.primarySlot)})</h3>
                  <div className="arena-loadout-grid" role="radiogroup" aria-label="Choose Primary Weapon">
                    {PRIMARY_WEAPONS.map((w) => {
                      const selected = hud.primaryWeaponId === w.id;
                      const dmgPct = Math.min(100, Math.round((w.damage * w.pellets) / 1.05));
                      return (
                        <button
                          key={w.id}
                          type="button"
                          className={`arena-loadout-card${selected ? " is-selected" : ""}`}
                          aria-pressed={selected}
                          onClick={() => handleLobbyWeaponPick(w.id)}
                        >
                          <div className="arena-card-title-row">
                            <strong>{w.name}</strong>
                            {selected ? <span className="arena-equipped-dot">READY</span> : null}
                          </div>
                          <span>
                            DMG {w.damage}{w.pellets > 1 ? `×${w.pellets}` : ""} · MAG {w.magSize}
                          </span>
                          <div className="arena-stat-mini-bar" aria-hidden="true">
                            <div style={{ width: `${dmgPct}%` }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="arena-loadout-section">
                  <h3>Secondary Weapon (Slot {formatKeyCode(kb.secondarySlot)})</h3>
                  <div className="arena-loadout-grid" role="radiogroup" aria-label="Choose Secondary Weapon">
                    {SECONDARY_WEAPONS.map((w) => {
                      const selected = hud.secondaryWeaponId === w.id;
                      const dmgPct = Math.min(100, Math.round(w.damage * 1.15));
                      return (
                        <button
                          key={w.id}
                          type="button"
                          className={`arena-loadout-card is-secondary${selected ? " is-selected" : ""}`}
                          aria-pressed={selected}
                          onClick={() => handleLobbyWeaponPick(w.id)}
                        >
                          <div className="arena-card-title-row">
                            <strong>{w.name}</strong>
                            {selected ? <span className="arena-equipped-dot is-cyan">READY</span> : null}
                          </div>
                          <span>
                            DMG {w.damage} · {w.magSize > 0 ? `MAG ${w.magSize}` : "∞ AMMO"}
                          </span>
                          <div className="arena-stat-mini-bar is-cyan" aria-hidden="true">
                            <div style={{ width: `${dmgPct}%` }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="arena-lobby-deploy-row">
                  <button
                    type="button"
                    className="btn btn-play arena-deploy-btn"
                    onClick={() => engineRef.current?.startMatch()}
                  >
                    <Play size={18} />
                    DEPLOY TO MOON ARENA
                  </button>
                </div>
              </aside>

              {/* Floating Hero Operator Plate on right side of Lunar Landing Pad */}
              <div className="arena-operator-plate" aria-hidden="true">
                <span className="arena-operator-tag">OPERATOR · @REXERKHELA</span>
                <strong>REX · MOON COMMANDER</strong>
                <div className="arena-operator-loadout-pills">
                  <span>1 {primaryDef.shortName}</span>
                  <span>2 {secondaryDef.shortName}</span>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* ==================== IN-MATCH PUBG 3RD-PERSON HUD ==================== */}
        {hud.phase === "playing" ? (
          <>
            {/* Center Dynamic PUBG Crosshair & Hitmarker */}
            <div className="arena-crosshair" aria-hidden="true">
              <span
                className="xhair-tick xhair-top"
                style={{ transform: `translate(-50%, -${hud.crosshairSpread}px)` }}
              />
              <span
                className="xhair-tick xhair-bottom"
                style={{ transform: `translate(-50%, ${hud.crosshairSpread}px)` }}
              />
              <span
                className="xhair-tick xhair-left"
                style={{ transform: `translate(-${hud.crosshairSpread}px, -50%)` }}
              />
              <span
                className="xhair-tick xhair-right"
                style={{ transform: `translate(${hud.crosshairSpread}px, -50%)` }}
              />
              <span className="xhair-dot" />
              {hud.hitmarkerActive ? (
                <span className="xhair-hitmarker" />
              ) : null}
            </div>

            {/* Top HUD Bar */}
            <div className="arena-hud-top">
              <div className="arena-stat-cluster">
                <div className="arena-hp-row">
                  <span>
                    <Shield size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: "4px" }} />
                    REX HP
                  </span>
                  <span className={`arena-stance-tag is-${hud.stance}`}>{hud.stance.toUpperCase()}</span>
                  <strong>
                    {hud.hp}/{hud.maxHp}
                  </strong>
                </div>
                <div className="arena-hp-track" role="progressbar" aria-valuenow={hpPct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="arena-hp-fill" style={{ width: `${hpPct}%` }} />
                </div>
                <div className="arena-score-row">
                  <span>
                    CASH <strong>${hud.lobbyProfile.cash.toLocaleString()}</strong>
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
                  className={`arena-icon-btn arena-cursor-btn${hud.cursorLocked ? " is-locked" : ""}`}
                  onClick={() => engineRef.current?.toggleCursorLock()}
                  aria-label="Toggle hidden mouse cursor"
                >
                  {hud.cursorLocked ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span>
                    {hud.cursorLocked
                      ? `Cursor Hidden (${formatKeyCode(kb.toggleCursor)})`
                      : `Hide Cursor (${formatKeyCode(kb.toggleCursor)})`}
                  </span>
                </button>

                <button
                  type="button"
                  className="arena-icon-btn"
                  onClick={() => engineRef.current?.togglePause()}
                  aria-label="Open settings and pause"
                >
                  <Settings size={16} />
                  <span>Settings</span>
                </button>
              </div>
            </div>

            {/* Pickup Feed Toasts (Medkit / Cash / Treasure Chest) */}
            {hud.toasts.length > 0 ? (
              <div className="arena-toast-stack" aria-live="polite">
                {hud.toasts.map((t) => (
                  <div key={t.id} className={`arena-toast is-${t.kind}`}>
                    {t.label}
                  </div>
                ))}
              </div>
            ) : null}

            {/* Boss Health Bar */}
            {hud.boss.active ? (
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

            {/* Strict 2-Slot PUBG Weapon Dock (ONLY Chosen Primary + Secondary!) */}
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
              </div>

              <div className="arena-two-slot-bar" role="group" aria-label="Equipped Match Weapons">
                <button
                  type="button"
                  className={`arena-slot-card${hud.activeSlot === "primary" ? " is-active" : ""}`}
                  aria-pressed={hud.activeSlot === "primary"}
                  onClick={() => engineRef.current?.equipMatchSlot("primary")}
                >
                  <span className="arena-slot-num">{formatKeyCode(kb.primarySlot)}</span>
                  <div>
                    <small>PRIMARY</small>
                    <strong>{primaryDef.shortName}</strong>
                  </div>
                </button>

                <button
                  type="button"
                  className={`arena-slot-card is-secondary${hud.activeSlot === "secondary" ? " is-active" : ""}`}
                  aria-pressed={hud.activeSlot === "secondary"}
                  onClick={() => engineRef.current?.equipMatchSlot("secondary")}
                >
                  <span className="arena-slot-num">{formatKeyCode(kb.secondarySlot)}</span>
                  <div>
                    <small>SECONDARY</small>
                    <strong>{secondaryDef.shortName}</strong>
                  </div>
                </button>
              </div>

              <div className="arena-controls-hint">
                {formatKeyCode(kb.forward)}/{formatKeyCode(kb.left)}/{formatKeyCode(kb.backward)}/{formatKeyCode(kb.right)} Walk ·{" "}
                {formatKeyCode(kb.sprint)} Run · {formatKeyCode(kb.crouch)} Crouch · {formatKeyCode(kb.jump)} Jump · Mouse + LMB Shoot + RMB Aim ·{" "}
                {formatKeyCode(kb.toggleCursor)} Cursor · {formatKeyCode(kb.swapWeapon)} Swap · {formatKeyCode(kb.reload)} Reload ·{" "}
                {formatKeyCode(kb.pause)} Settings
              </div>
            </div>

            {/* Mobile Virtual Joystick & PUBG Touch Controls */}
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
                  onClick={() => engineRef.current?.triggerJump()}
                >
                  Jump
                </button>
                <button
                  type="button"
                  className={`arena-mini-touch-btn${mobileSprintOn ? " is-toggled" : ""}`}
                  aria-pressed={mobileSprintOn}
                  onClick={() => {
                    const next = !mobileSprintOn;
                    setMobileSprintOn(next);
                    engineRef.current?.setMobileSprint(next);
                  }}
                >
                  Run
                </button>
                <button
                  type="button"
                  className={`arena-mini-touch-btn${hud.stance === "crouch" ? " is-toggled" : ""}`}
                  aria-pressed={hud.stance === "crouch"}
                  onClick={() => engineRef.current?.toggleCrouch()}
                >
                  Crouch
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
          </>
        ) : null}

        {/* ==================== LOADING / ERROR OVERLAY ==================== */}
        {!webglSupported ? (
          <div className="arena-center-overlay">
            <div className="arena-modal-card">
              <h2>WebGL Unavailable</h2>
              <p>Your browser does not have WebGL enabled for the 3D Moon Arena.</p>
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
              <span className="eyebrow">Moon Crater Arena · Loading</span>
              <h2>Preparing 3D Lobby</h2>
              <p>{hud.loadStatus}</p>
              <div className="arena-progress-track" role="progressbar" aria-valuenow={hud.loadProgress} aria-valuemin={0} aria-valuemax={100}>
                <div className="arena-progress-fill" style={{ width: `${hud.loadProgress}%` }} />
              </div>
            </div>
          </div>
        ) : null}

        {/* ==================== SETTINGS MODAL (LOBBY + IN-MATCH PAUSE) ==================== */}
        {settingsModalVisible ? (
          <SettingsModal
            settings={hud.settings}
            inMatch={hud.phase === "paused"}
            onChange={(next) => engineRef.current?.updateSettings(next)}
            onRebindingChange={(active) => engineRef.current?.setRebindingKey(active)}
            onClose={() => {
              if (hud.phase === "paused") {
                engineRef.current?.togglePause();
              } else {
                setLobbySettingsOpen(false);
              }
            }}
            onReturnLobby={() => engineRef.current?.enterLobby()}
            onRestartMatch={() => engineRef.current?.startMatch()}
            onJumpToBoss={() => engineRef.current?.jumpToBossWave()}
            onExitPortfolio={onExit}
          />
        ) : null}

        {/* ==================== VICTORY OVERLAY (BOSS TREASURE CLAIMED!) ==================== */}
        {hud.phase === "victory" ? (
          <div className="arena-center-overlay" style={{ background: "rgba(7, 6, 13, 0.36)", alignItems: "flex-end", paddingBottom: "1.75rem" }}>
            <div className="arena-modal-card">
              <span className="eyebrow">
                <Trophy size={14} /> Boss &amp; Treasure Claimed!
              </span>
              <h2>MOON ARENA CLEARED!</h2>
              <p>
                Match Cash <strong>+${hud.matchCash.toLocaleString()}</strong> · Lobby Bank{" "}
                <strong>${hud.lobbyProfile.cash.toLocaleString()}</strong> · {hud.kills} Kills
              </p>
              <div className="arena-modal-actions">
                <button type="button" className="btn btn-primary" onClick={() => engineRef.current?.enterLobby()}>
                  <Swords size={15} />
                  Back to Lobby
                </button>
                <button type="button" className="btn btn-cyan" onClick={() => engineRef.current?.continueEndless()}>
                  <RefreshCw size={15} />
                  Endless Waves
                </button>
                <button type="button" className="btn btn-glass" onClick={onWorkWithMe}>
                  Work with REX
                </button>
                <a className="btn btn-glass" href={instagramUrl} target="_blank" rel="noreferrer">
                  @rexerkhela
                </a>
              </div>
            </div>
          </div>
        ) : null}

        {/* ==================== GAME OVER OVERLAY ==================== */}
        {hud.phase === "gameover" ? (
          <div className="arena-center-overlay">
            <div className="arena-modal-card">
              <span className="eyebrow">Eliminated on Moon Surface</span>
              <h2>Game Over</h2>
              <p>
                Wave {hud.wave} · Banked <strong>+${hud.matchCash.toLocaleString()}</strong> · Lobby Cash{" "}
                <strong>${hud.lobbyProfile.cash.toLocaleString()}</strong>
              </p>
              <div className="arena-modal-actions">
                <button type="button" className="btn btn-primary" onClick={() => engineRef.current?.startMatch()}>
                  <RotateCcw size={15} />
                  Deploy Again
                </button>
                <button type="button" className="btn btn-cyan" onClick={() => engineRef.current?.enterLobby()}>
                  Change Loadout (Lobby)
                </button>
                <button type="button" className="btn btn-glass" onClick={onExit}>
                  Exit Game
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
