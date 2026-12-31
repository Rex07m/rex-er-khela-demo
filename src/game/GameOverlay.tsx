import {
  ArrowUp,
  ChevronDown,
  Coins,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  Focus,
  HeartPulse,
  Lock,
  Package,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  Shield,
  ShoppingBag,
  Swords,
  Trophy,
  Wind,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import "../styles/game-ui.css";
import { ArenaEngine, type ArenaHudSnapshot } from "./ArenaEngine";
import { CustomHudEditor } from "./CustomHudEditor";
import { SettingsModal } from "./SettingsModal";
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  STARTING_AMMO_POOL,
  createDefaultMobileButtons,
  formatKeyCode,
  type MobileButtonLayout,
  type MobileControlId,
} from "./settingsStore";
import {
  MELEE_WEAPONS,
  PRIMARY_WEAPONS,
  SHOP_SUPPLIES,
  SIDEARM_WEAPONS,
  WEAPON_BY_ID,
  type WeaponDef,
  type WeaponId,
} from "./weaponsData";

interface GameOverlayProps {
  prefersReducedMotion: boolean;
  webglSupported: boolean;
  instagramUrl: string;
  onExit: () => void;
  onWorkWithMe: () => void;
}

type ShopTab = "primary" | "sidearm" | "melee" | "supplies";

const INITIAL_HUD: ArenaHudSnapshot = {
  phase: "loading",
  prepTimer: 0,
  prepShopOpen: false,
  isInvincible: false,
  loadProgress: 0,
  loadStatus: "Initializing CS de_dust2 Arena...",
  hp: 100,
  maxHp: 100,
  score: 0,
  kills: 0,
  matchCoins: 0,
  comboCount: 0,
  comboTimer: 0,
  lobbyProfile: DEFAULT_PROFILE,
  settings: DEFAULT_SETTINGS,
  wave: 1,
  totalWaves: 5,
  waveBanner: "WAVE 1 / 5 · DUST2 RECON SQUAD",
  enemiesLeft: 0,
  waveRespawnsLeft: 1,
  respawningTimer: 0,
  hasCaptainTarget: true,
  activeWeaponId: "assault_m4",
  activeSlot: "primary",
  primaryWeaponId: "assault_m4",
  secondaryWeaponId: "pistol",
  meleeWeaponId: "combat_knife",
  isFreeHand: false,
  heroAnimState: "orc_idle",
  ammo: 30,
  magSize: 30,
  reserveAmmo: STARTING_AMMO_POOL - 30,
  medkitsLeft: 1,
  reloading: false,
  dodgeCooldown: 0,
  isDodging: false,
  stance: "stand",
  adsActive: false,
  activeScopeType: "4x",
  scopeOpticalActive: false,
  mobileSprintLocked: false,
  isFiring: false,
  camYawDeg: 0,
  camPitchDeg: 8,
  cursorLocked: false,
  crosshairSpread: 11,
  hitmarkerActive: false,
  toasts: [],
  boss: { active: false, name: "", hp: 0, maxHp: 1, phase: 1, blocking: false, actionLabel: "" },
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
  const [shopTab, setShopTab] = useState<ShopTab>("primary");
  const [lobbySettingsOpen, setLobbySettingsOpen] = useState(false);
  const [hudEditorOpen, setHudEditorOpen] = useState(false);
  const [viewportInfo, setViewportInfo] = useState(() => {
    if (typeof window === "undefined") return { isLandscape: false, isMobilePortrait: false };
    const isMobile = window.matchMedia("(max-width: 920px), (pointer: coarse)").matches;
    return {
      isLandscape: window.innerWidth > window.innerHeight && window.innerHeight <= 540,
      isMobilePortrait: isMobile && window.innerHeight > window.innerWidth,
    };
  });
  const autoRotatedLandscape = viewportInfo.isMobilePortrait && hud.settings.autoRotateLandscape;
  const effectiveLandscape = viewportInfo.isLandscape || autoRotatedLandscape;

  // Mobile multi-touch refs & visual states (BGMI / Free Fire independent pointers!)
  const joyPadRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [autoSprintActive, setAutoSprintActive] = useState(false);

  const rightFirePointerIdRef = useRef<number | null>(null);
  const rightFireLastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rightFireHeld, setRightFireHeld] = useState(false);

  const leftFirePointerIdRef = useRef<number | null>(null);
  const [leftFireHeld, setLeftFireHeld] = useState(false);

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
    const onResize = () => {
      const isMobile = window.matchMedia("(max-width: 920px), (pointer: coarse)").matches;
      setViewportInfo({
        isLandscape: window.innerWidth > window.innerHeight && window.innerHeight <= 540,
        isMobilePortrait: isMobile && window.innerHeight > window.innerWidth,
      });
    };
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setRotatedLandscape(autoRotatedLandscape);
  }, [autoRotatedLandscape]);

  useEffect(() => {
    if (!webglSupported || !hostRef.current) return;
    const engine = new ArenaEngine(hostRef.current, prefersReducedMotion, setHud);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [prefersReducedMotion, webglSupported]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "KeyB" && hud.phase === "prep" && !hudEditorOpen) {
        e.preventDefault();
        engineRef.current?.togglePrepShop();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hud.phase, hudEditorOpen]);

  function handleShopWeaponAction(id: WeaponId) {
    void engineRef.current?.buyOrEquipWeapon(id);
  }

  function safeSetPointerCapture(el: HTMLElement, pointerId: number) {
    try {
      el.setPointerCapture(pointerId);
    } catch {
      // Ignore synthetic pointer events
    }
  }

  function updateJoystickFromPointer(clientX: number, clientY: number) {
    const pad = joyPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = Math.min(rect.width, rect.height) * 0.38;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    let dx = autoRotatedLandscape ? rawDy : rawDx;
    let dy = autoRotatedLandscape ? -rawDx : rawDy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    const nx = dx / maxR;
    const ny = dy / maxR;
    const mag = Math.hypot(nx, ny);
    const deadzone = 0.08;
    setKnobOffset({ x: dx, y: dy });
    if (mag < deadzone) {
      engineRef.current?.setJoystick(0, 0);
      setAutoSprintActive(false);
      engineRef.current?.setMobileAutoSprint(false);
      return;
    }
    engineRef.current?.setJoystick(nx, ny);
    const inSprintZone = ny < -0.84 && Math.abs(nx) < 0.55;
    setAutoSprintActive(inSprintZone);
    engineRef.current?.setMobileAutoSprint(inSprintZone);
  }

  function resetJoystick() {
    joyTouchIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    setAutoSprintActive(false);
    engineRef.current?.setJoystick(0, 0);
    engineRef.current?.setMobileAutoSprint(false);
  }

  function releaseRightFire() {
    rightFirePointerIdRef.current = null;
    setRightFireHeld(false);
    engineRef.current?.setMobileFire("right", false);
  }

  function releaseLeftFire() {
    leftFirePointerIdRef.current = null;
    setLeftFireHeld(false);
    engineRef.current?.setMobileFire("left", false);
  }

  const activeWeapon = WEAPON_BY_ID[hud.activeWeaponId];
  const primaryDef = WEAPON_BY_ID[hud.primaryWeaponId];
  const secondaryDef = WEAPON_BY_ID[hud.secondaryWeaponId];
  const meleeDef = WEAPON_BY_ID[hud.meleeWeaponId];
  const hpPct = Math.max(0, Math.min(100, Math.round((hud.hp / Math.max(hud.maxHp, 1)) * 100)));
  const bossPct = Math.max(0, Math.min(100, Math.round((hud.boss.hp / Math.max(hud.boss.maxHp, 1)) * 100)));
  const kb = hud.settings.keybinds;

  const settingsModalVisible =
    !hudEditorOpen && (hud.phase === "paused" || (hud.phase === "lobby" && lobbySettingsOpen));

  const resolvedMobileButtons: Record<MobileControlId, MobileButtonLayout> = (() => {
    const mh = hud.settings.mobileHud;
    if (mh.customized) return mh.buttons;
    const base = createDefaultMobileButtons(effectiveLandscape);
    const out = { ...base };
    for (const id of Object.keys(out) as MobileControlId[]) {
      out[id] = { ...out[id], opacity: mh.globalOpacity };
    }
    return out;
  })();

  function btnStyle(id: MobileControlId) {
    const b = resolvedMobileButtons[id];
    return {
      left: `${b.xPct}%`,
      top: `${b.yPct}%`,
      opacity: b.opacity,
      transform: `translate(-50%, -50%) scale(${b.scale})`,
    };
  }

  function caliberBadgeText(caliber: WeaponDef["caliber"]): string {
    switch (caliber) {
      case "9mm":
        return "9mm";
      case "556":
        return "5.56mm";
      case "762":
        return "7.62mm";
      case "sniper":
        return ".338 Sniper";
      case "12g":
        return "12-Gauge";
      default:
        return "Melee ∞";
    }
  }

  function renderShopWeaponGrid(list: WeaponDef[], isSecondaryStyle: boolean) {
    return (
      <div className="arena-loadout-grid" role="list">
        {list.map((w) => {
          const owned = hud.lobbyProfile.ownedWeapons.includes(w.id);
          const equipped =
            w.slot === "primary"
              ? hud.primaryWeaponId === w.id
              : w.slot === "melee"
                ? hud.meleeWeaponId === w.id
                : hud.secondaryWeaponId === w.id;
          const canAfford = hud.lobbyProfile.cash >= w.price;
          const dmgPct = Math.min(100, Math.round((w.damage * w.pellets) / 1.35));
          return (
            <button
              key={w.id}
              type="button"
              className={`arena-loadout-card${isSecondaryStyle ? " is-secondary" : ""}${
                equipped ? " is-selected" : ""
              }${!owned ? " is-locked" : ""}`}
              aria-pressed={equipped}
              disabled={!owned && !canAfford}
              onClick={() => handleShopWeaponAction(w.id)}
            >
              <div className="arena-card-title-row">
                <strong>{w.name}</strong>
                {equipped ? (
                  <span className={`arena-equipped-dot${isSecondaryStyle ? " is-cyan" : ""}`}>EQUIPPED</span>
                ) : owned ? (
                  <span className="arena-owned-tag">OWNED</span>
                ) : (
                  <span className={`arena-price-tag${canAfford ? "" : " is-cant-afford"}`}>
                    <Lock size={10} /> {w.price} C
                  </span>
                )}
              </div>
              <span>
                DMG {w.damage}
                {w.pellets > 1 ? `×${w.pellets}` : ""} · {caliberBadgeText(w.caliber)} · {w.scopeLabel}
              </span>
              <div className={`arena-stat-mini-bar${isSecondaryStyle ? " is-cyan" : ""}`} aria-hidden="true">
                <div style={{ width: `${dmgPct}%` }} />
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  const showLiveMatchHud = hud.phase === "playing" || (hud.phase === "prep" && !hud.prepShopOpen);
  const prepSecondsCeil = Math.max(0, Math.ceil(hud.prepTimer));
  const prepPct = Math.max(0, Math.min(100, (hud.prepTimer / 30) * 100));

  return (
    <dialog
      ref={dialogRef}
      className="arena-dialog"
      aria-label="Creator Arena Dust2 3D Third-Person Shooter"
      onCancel={(e) => {
        e.preventDefault();
        if (hudEditorOpen) {
          setHudEditorOpen(false);
        } else if (hud.phase === "prep" && hud.prepShopOpen) {
          engineRef.current?.setPrepShopOpen(false);
        } else if (hud.phase === "playing" || hud.phase === "prep") {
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
      <div
        className={`arena-root${autoRotatedLandscape ? " is-auto-landscape" : ""}`}
        data-phase={hud.phase}
        data-prep-shop={hud.prepShopOpen ? "open" : "closed"}
        data-invincible={hud.isInvincible ? "true" : "false"}
        data-auto-landscape={autoRotatedLandscape ? "true" : "false"}
        data-slot={hud.activeSlot}
        data-anim={hud.heroAnimState}
        data-stance={hud.stance}
        data-ads={hud.adsActive ? "true" : "false"}
        data-scope={hud.activeScopeType}
        data-optical-scope={hud.scopeOpticalActive ? "true" : "false"}
        data-firing={hud.isFiring ? "true" : "false"}
        data-sprint-lock={hud.mobileSprintLocked ? "true" : "false"}
        data-cam-yaw={hud.camYawDeg}
        data-cam-pitch={hud.camPitchDeg}
      >
        {/* Dedicated imperative WebGL host */}
        <div className="arena-canvas-host" ref={hostRef} />

        {/* ==================== CLEAN SEPARATE BATTLE ROYALE STARTING LOBBY ==================== */}
        {hud.phase === "lobby" ? (
          <div className="arena-br-lobby">
            <header className="arena-br-lobby-top">
              <div className="arena-br-cash-wrap">
                <div className="arena-cash-badge" aria-label="Cash Count">
                  <Coins size={20} aria-hidden="true" />
                  <div>
                    <span className="arena-cash-label">CASH</span>
                    <strong>{hud.lobbyProfile.cash.toLocaleString()}</strong>
                  </div>
                </div>
              </div>

              <div className="arena-br-top-right">
                <button
                  type="button"
                  className="arena-icon-btn arena-br-settings-btn"
                  onClick={() => setLobbySettingsOpen(true)}
                  aria-label="Open settings"
                >
                  <Settings size={18} />
                  <span>Settings</span>
                </button>

                <button
                  type="button"
                  className="arena-icon-btn is-exit"
                  onClick={onExit}
                  aria-label="Exit to Media Kit"
                >
                  <X size={18} />
                </button>
              </div>
            </header>

            <footer className="arena-br-lobby-bottom">
              <button
                type="button"
                className="arena-br-start-btn"
                onClick={() => engineRef.current?.startMatch(1)}
              >
                <Play size={22} fill="currentColor" aria-hidden="true" />
                <span>START</span>
              </button>
            </footer>
          </div>
        ) : null}

        {/* ==================== 30-SECOND INVINCIBLE BATTLE ROYALE PREP & SHOP OVERLAY ==================== */}
        {hud.phase === "prep" && hud.prepShopOpen ? (
          <div className="arena-prep-shop-overlay">
            <header className="arena-prep-shop-top">
              <div className="arena-prep-timer-pill" role="status" aria-live="polite">
                <Shield size={17} aria-hidden="true" />
                <div className="arena-prep-timer-copy">
                  <strong>INVINCIBLE WARMUP · {prepSecondsCeil}s</strong>
                  <div className="arena-prep-timer-track">
                    <div className="arena-prep-timer-fill" style={{ width: `${prepPct}%` }} />
                  </div>
                </div>
              </div>

              <div className="arena-prep-top-right">
                <div className="arena-cash-badge" aria-label="Available Coins">
                  <Coins size={18} aria-hidden="true" />
                  <div>
                    <span className="arena-cash-label">CASH / COINS</span>
                    <strong>{hud.lobbyProfile.cash.toLocaleString()}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  className="arena-icon-btn"
                  onClick={() => engineRef.current?.togglePause()}
                  aria-label="Open settings"
                >
                  <Settings size={16} />
                  <span>Settings</span>
                </button>
              </div>
            </header>

            <div className="arena-prep-shop-body">
              <aside className="arena-lobby-panel arena-prep-shop-panel">
                <div className="arena-loadout-summary">
                  <span>
                    <ShoppingBag size={12} style={{ display: "inline", verticalAlign: "-2px", marginRight: "5px" }} />
                    BATTLE ROYALE ARMORY SHOP · CLOSES AUTOMATICALLY IN {prepSecondsCeil}s
                  </span>
                  <p>
                    1: <strong>{primaryDef.shortName}</strong> · 2: <strong>{secondaryDef.shortName}</strong> · 4:{" "}
                    <strong>{meleeDef.shortName}</strong> · <strong>{hud.ammo + hud.reserveAmmo} Ammo</strong>
                  </p>
                </div>

                <div className="arena-shop-tabs" role="tablist" aria-label="Armory Shop Categories">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shopTab === "primary"}
                    className={`arena-shop-tab${shopTab === "primary" ? " is-active" : ""}`}
                    onClick={() => setShopTab("primary")}
                  >
                    Primaries ({PRIMARY_WEAPONS.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shopTab === "sidearm"}
                    className={`arena-shop-tab${shopTab === "sidearm" ? " is-active" : ""}`}
                    onClick={() => setShopTab("sidearm")}
                  >
                    Sidearms ({SIDEARM_WEAPONS.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shopTab === "melee"}
                    className={`arena-shop-tab${shopTab === "melee" ? " is-active" : ""}`}
                    onClick={() => setShopTab("melee")}
                  >
                    Melee ({MELEE_WEAPONS.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shopTab === "supplies"}
                    className={`arena-shop-tab${shopTab === "supplies" ? " is-active" : ""}`}
                    onClick={() => setShopTab("supplies")}
                  >
                    Ammo &amp; Medikit
                  </button>
                </div>

                <div className="arena-shop-content">
                  {shopTab === "primary" ? (
                    <div className="arena-loadout-section">
                      <h3>Primary Guns (Slot {formatKeyCode(kb.primarySlot)})</h3>
                      {renderShopWeaponGrid(PRIMARY_WEAPONS, false)}
                    </div>
                  ) : shopTab === "sidearm" ? (
                    <div className="arena-loadout-section">
                      <h3>Sidearms · 9mm (Slot {formatKeyCode(kb.secondarySlot)})</h3>
                      {renderShopWeaponGrid(SIDEARM_WEAPONS, true)}
                    </div>
                  ) : shopTab === "melee" ? (
                    <div className="arena-loadout-section">
                      <h3>Melee Weapons · Dedicated Slot {formatKeyCode(kb.meleeSlot)} (Infinite Ammo)</h3>
                      {renderShopWeaponGrid(MELEE_WEAPONS, true)}
                    </div>
                  ) : (
                    <div className="arena-loadout-section">
                      <h3>Combat Supplies (150 Base Ammo + 1 Respawn / Wave)</h3>
                      <div className="arena-supplies-grid">
                        <div className="arena-supply-card">
                          <div className="arena-supply-head">
                            <Package size={18} className="is-amber" />
                            <div>
                              <strong>{SHOP_SUPPLIES.ammoCrate.name}</strong>
                              <span>{SHOP_SUPPLIES.ammoCrate.description}</span>
                            </div>
                          </div>
                          <div className="arena-supply-foot">
                            <span className="arena-supply-owned">
                              Reserve Ammo: <strong>{hud.reserveAmmo}</strong>
                            </span>
                            <button
                              type="button"
                              className="btn btn-cyan arena-buy-supply-btn"
                              disabled={
                                hud.lobbyProfile.cash < SHOP_SUPPLIES.ammoCrate.price ||
                                hud.reserveAmmo >= STARTING_AMMO_POOL + SHOP_SUPPLIES.ammoCrate.maxBonus
                              }
                              onClick={() => engineRef.current?.buyShopAmmoCrate()}
                            >
                              {hud.reserveAmmo >= STARTING_AMMO_POOL + SHOP_SUPPLIES.ammoCrate.maxBonus
                                ? "MAXED"
                                : `BUY · ${SHOP_SUPPLIES.ammoCrate.price} C`}
                            </button>
                          </div>
                        </div>

                        <div className="arena-supply-card">
                          <div className="arena-supply-head">
                            <HeartPulse size={18} className="is-green" />
                            <div>
                              <strong>{SHOP_SUPPLIES.medkit.name}</strong>
                              <span>{SHOP_SUPPLIES.medkit.description}</span>
                            </div>
                          </div>
                          <div className="arena-supply-foot">
                            <span className="arena-supply-owned">
                              Carried: <strong>{hud.medkitsLeft} / {SHOP_SUPPLIES.medkit.maxCarry}</strong>
                            </span>
                            <button
                              type="button"
                              className="btn btn-cyan arena-buy-supply-btn"
                              disabled={
                                hud.lobbyProfile.cash < SHOP_SUPPLIES.medkit.price ||
                                hud.medkitsLeft >= SHOP_SUPPLIES.medkit.maxCarry
                              }
                              onClick={() => engineRef.current?.buyShopMedkit()}
                            >
                              {hud.medkitsLeft >= SHOP_SUPPLIES.medkit.maxCarry
                                ? "MAXED"
                                : `BUY · ${SHOP_SUPPLIES.medkit.price} C`}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="arena-prep-shop-actions">
                  <button
                    type="button"
                    className="btn btn-glass arena-prep-close-btn"
                    onClick={() => engineRef.current?.setPrepShopOpen(false)}
                  >
                    TEST GUNS ({prepSecondsCeil}s)
                  </button>
                  <button
                    type="button"
                    className="btn btn-play arena-prep-ready-btn"
                    onClick={() => engineRef.current?.skipPrepCountdown()}
                  >
                    <Play size={16} />
                    START WAVE 1 NOW
                  </button>
                </div>
              </aside>
            </div>
          </div>
        ) : null}

        {/* ==================== IN-MATCH PUBG / BGMI 3RD-PERSON HUD (ALSO ACTIVE DURING PREP WARMUP!) ==================== */}
        {showLiveMatchHud ? (
          <>
            {/* Optical Scope Zoom Overlays (8x Sniper / 4x ACOG / Aimpoint Red Dot!) */}
            {hud.adsActive && hud.activeScopeType === "8x" ? (
              <div className="arena-scope-overlay is-8x" aria-hidden="true">
                <svg className="arena-scope-svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
                  <defs>
                    <mask id="scope8xMask">
                      <rect width="1000" height="1000" fill="white" />
                      <circle cx="500" cy="500" r="355" fill="black" />
                    </mask>
                  </defs>
                  <rect width="1000" height="1000" fill="rgba(2, 3, 6, 0.96)" mask="url(#scope8xMask)" />
                  <circle cx="500" cy="500" r="355" fill="none" stroke="rgba(44,230,255,0.28)" strokeWidth="4" />
                  <circle cx="500" cy="500" r="348" fill="none" stroke="#080a0f" strokeWidth="14" />
                  <line x1="145" y1="500" x2="855" y2="500" stroke="rgba(18,24,32,0.9)" strokeWidth="2" />
                  <line x1="500" y1="145" x2="500" y2="855" stroke="rgba(18,24,32,0.9)" strokeWidth="2" />
                  <line x1="145" y1="500" x2="340" y2="500" stroke="#06080c" strokeWidth="7" />
                  <line x1="660" y1="500" x2="855" y2="500" stroke="#06080c" strokeWidth="7" />
                  <line x1="500" y1="660" x2="500" y2="855" stroke="#06080c" strokeWidth="7" />
                  {[380, 420, 460, 540, 580, 620].map((v) => (
                    <g key={v}>
                      <line x1={v} y1="492" x2={v} y2="508" stroke="#11161f" strokeWidth="2.5" />
                      <line x1="492" y1={v} x2="508" y2={v} stroke="#11161f" strokeWidth="2.5" />
                    </g>
                  ))}
                  <circle cx="500" cy="500" r="3.5" fill="#ff2a42" />
                </svg>
                <span className="arena-scope-readout arena-scope-badge">8X SNIPER OPTIC · {activeWeapon.shortName}</span>
                {hud.hitmarkerActive ? <span className="xhair-hitmarker scope-hitmarker" /> : null}
              </div>
            ) : hud.adsActive && hud.activeScopeType === "4x" ? (
              <div className="arena-scope-overlay is-4x" aria-hidden="true">
                <svg className="arena-scope-svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
                  <defs>
                    <mask id="scope4xMask">
                      <rect width="1000" height="1000" fill="white" />
                      <circle cx="500" cy="500" r="385" fill="black" />
                    </mask>
                  </defs>
                  <rect width="1000" height="1000" fill="rgba(3, 5, 10, 0.88)" mask="url(#scope4xMask)" />
                  <circle cx="500" cy="500" r="385" fill="none" stroke="rgba(255,42,66,0.34)" strokeWidth="5" />
                  <circle cx="500" cy="500" r="378" fill="none" stroke="#0b0d14" strokeWidth="14" />
                  <polyline
                    points="484,516 500,500 516,516"
                    fill="none"
                    stroke="#ff2a42"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <line x1="500" y1="518" x2="500" y2="660" stroke="rgba(16,20,28,0.88)" strokeWidth="2.5" />
                  <line x1="478" y1="548" x2="522" y2="548" stroke="rgba(16,20,28,0.88)" strokeWidth="2.5" />
                  <line x1="484" y1="582" x2="516" y2="582" stroke="rgba(16,20,28,0.88)" strokeWidth="2.5" />
                  <line x1="489" y1="616" x2="511" y2="616" stroke="rgba(16,20,28,0.88)" strokeWidth="2.5" />
                  <line x1="250" y1="500" x2="430" y2="500" stroke="rgba(16,20,28,0.85)" strokeWidth="3.5" />
                  <line x1="570" y1="500" x2="750" y2="500" stroke="rgba(16,20,28,0.85)" strokeWidth="3.5" />
                </svg>
                <span className="arena-scope-readout arena-scope-badge">4X ACOG SCOPE · {activeWeapon.shortName}</span>
                {hud.hitmarkerActive ? <span className="xhair-hitmarker scope-hitmarker" /> : null}
              </div>
            ) : hud.adsActive && hud.activeScopeType === "reddot" ? (
              <div className="arena-crosshair is-reddot" aria-hidden="true">
                <span className="reddot-ring" />
                <span className="reddot-core" />
                {hud.hitmarkerActive ? <span className="xhair-hitmarker" /> : null}
              </div>
            ) : (
              <div className={`arena-crosshair${hud.adsActive ? " is-ads" : ""}`} aria-hidden="true">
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
                {hud.hitmarkerActive ? <span className="xhair-hitmarker" /> : null}
              </div>
            )}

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
                    COINS <strong>{hud.lobbyProfile.cash.toLocaleString()}</strong>
                  </span>
                  <span>
                    KILLS <strong>{hud.kills}</strong>
                  </span>
                  <span>
                    RESPAWN <strong>{hud.waveRespawnsLeft}/1</strong>
                  </span>
                </div>
              </div>

              <div className="arena-wave-center">
                {hud.phase === "prep" ? (
                  <>
                    <div className="arena-wave-pill is-prep-countdown" aria-live="polite">
                      <Shield size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: "5px" }} />
                      INVINCIBLE WARMUP · {prepSecondsCeil}s
                    </div>
                    <div className="arena-prep-mini-actions">
                      <button
                        type="button"
                        className="arena-prep-pill-btn is-shop"
                        onClick={() => engineRef.current?.setPrepShopOpen(true)}
                      >
                        <ShoppingBag size={13} />
                        <span>SHOP (B)</span>
                      </button>
                      <button
                        type="button"
                        className="arena-prep-pill-btn is-go"
                        onClick={() => engineRef.current?.skipPrepCountdown()}
                      >
                        <Play size={12} />
                        <span>START NOW</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="arena-wave-pill" aria-live="polite">
                      {hud.waveBanner}
                    </div>
                    {hud.comboCount >= 2 ? (
                      <div className="arena-combo-pill">
                        {hud.comboCount}x COMBO · +300 COINS!
                      </div>
                    ) : hud.hasCaptainTarget && !hud.boss.active ? (
                      <div className="arena-hvt-tip">
                        GOLD CAPTAIN ACTIVE · SNIPE EARLY = MORE COINS
                      </div>
                    ) : null}
                  </>
                )}
              </div>

              <div className="arena-top-actions">
                {hud.medkitsLeft > 0 ? (
                  <button
                    type="button"
                    className="arena-icon-btn arena-medkit-quick-btn"
                    onClick={() => engineRef.current?.useCarryMedkit()}
                    aria-label="Use carry medikit"
                  >
                    <HeartPulse size={15} />
                    <span>
                      {hud.medkitsLeft} ({formatKeyCode(kb.useMedkit)})
                    </span>
                  </button>
                ) : null}

                <button
                  type="button"
                  className={`arena-icon-btn arena-cursor-btn${hud.cursorLocked ? " is-locked" : ""}`}
                  onClick={() => engineRef.current?.toggleCursorLock()}
                  aria-label="Toggle hidden mouse cursor"
                >
                  {hud.cursorLocked ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span>
                    {hud.cursorLocked
                      ? `Cursor (${formatKeyCode(kb.toggleCursor)})`
                      : `Hide (${formatKeyCode(kb.toggleCursor)})`}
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

            {/* Pickup & Reward Feed Toasts */}
            {hud.toasts.length > 0 ? (
              <div className="arena-toast-stack" aria-live="polite">
                {hud.toasts.map((t) => (
                  <div key={t.id} className={`arena-toast is-${t.kind}`}>
                    {t.label}
                  </div>
                ))}
              </div>
            ) : null}

            {/* Wave Respawn Countdown Banner */}
            {hud.respawningTimer > 0 ? (
              <div className="arena-respawn-banner" role="alert">
                <strong>WAVE RESPAWN ACTIVE</strong>
                <span>Redeploying in {hud.respawningTimer.toFixed(1)}s with 2.5s Shield...</span>
              </div>
            ) : null}

            {/* Huge Animated Boss Health Bar (VORGULTH · Multi-Phase) */}
            {hud.boss.active ? (
              <div
                className={`arena-boss-bar${hud.boss.blocking ? " is-blocking" : ""}${
                  hud.boss.phase === 2 ? " is-phase2" : ""
                }`}
                role="status"
                aria-label={`Boss health: ${hud.boss.name}`}
              >
                <div className="arena-boss-head">
                  <span>☠ {hud.boss.name}</span>
                  <span className="arena-boss-action-tag">{hud.boss.actionLabel}</span>
                  <span>
                    {hud.boss.hp} / {hud.boss.maxHp}
                  </span>
                </div>
                <div className="arena-boss-track">
                  <div className="arena-boss-fill" style={{ width: `${bossPct}%` }} />
                </div>
              </div>
            ) : null}

            {/* Strict 2-Slot PUBG Weapon Dock (Hidden during 4x/8x optical scope for unobstructed lens!) */}
            {!hud.scopeOpticalActive ? (
              <div
                className="arena-bottom-dock"
                style={
                  {
                    "--dock-x": `${resolvedMobileButtons.weapons.xPct}%`,
                    "--dock-y": `${resolvedMobileButtons.weapons.yPct}%`,
                    "--dock-scale": resolvedMobileButtons.weapons.scale,
                    "--dock-opacity": resolvedMobileButtons.weapons.opacity,
                  } as CSSProperties
                }
              >
                <div className={`arena-ammo-pill${!hud.isFreeHand && hud.magSize > 0 && hud.reserveAmmo <= 25 ? " is-low-ammo" : ""}`}>
                  <Crosshair size={14} aria-hidden="true" />
                  <span>{hud.isFreeHand ? "FREE HAND" : activeWeapon.shortName}</span>
                  <span className="arena-scope-mini-tag">
                    {hud.isFreeHand ? "+18% SPRINT" : activeWeapon.scopeLabel}
                  </span>
                  <span className="arena-ammo-count">
                    {hud.isFreeHand
                      ? "UNARMED RUN"
                      : hud.reloading
                        ? "RELOADING..."
                        : hud.magSize > 0
                          ? `${hud.ammo} / ${hud.reserveAmmo}`
                          : "∞ MELEE"}
                  </span>
                </div>

                <div className="arena-four-slot-bar" role="group" aria-label="Equipped Match Weapons">
                  <button
                    type="button"
                    className={`arena-slot-card${hud.activeSlot === "primary" ? " is-active" : ""}`}
                    aria-pressed={hud.activeSlot === "primary"}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      engineRef.current?.equipMatchSlot("primary");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        engineRef.current?.equipMatchSlot("primary");
                      }
                    }}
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
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      engineRef.current?.equipMatchSlot("secondary");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        engineRef.current?.equipMatchSlot("secondary");
                      }
                    }}
                  >
                    <span className="arena-slot-num">{formatKeyCode(kb.secondarySlot)}</span>
                    <div>
                      <small>SIDEARM</small>
                      <strong>{secondaryDef.shortName}</strong>
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`arena-slot-card is-freehand${hud.activeSlot === "freehand" ? " is-active" : ""}`}
                    aria-pressed={hud.activeSlot === "freehand"}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      engineRef.current?.equipMatchSlot("freehand");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        engineRef.current?.equipMatchSlot("freehand");
                      }
                    }}
                  >
                    <span className="arena-slot-num">{formatKeyCode(kb.freeHandSlot)}</span>
                    <div>
                      <small>FREE HAND</small>
                      <strong>Fast Run</strong>
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`arena-slot-card is-melee${hud.activeSlot === "melee" ? " is-active" : ""}`}
                    aria-pressed={hud.activeSlot === "melee"}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      engineRef.current?.equipMatchSlot("melee");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        engineRef.current?.equipMatchSlot("melee");
                      }
                    }}
                  >
                    <span className="arena-slot-num">{formatKeyCode(kb.meleeSlot)}</span>
                    <div>
                      <small>MELEE</small>
                      <strong>{meleeDef.shortName}</strong>
                    </div>
                  </button>
                </div>

                <div className="arena-controls-hint">
                  Scroll / {formatKeyCode(kb.primarySlot)}-{formatKeyCode(kb.meleeSlot)} Switch ·{" "}
                  {formatKeyCode(kb.freeHandSlot)} Free Hand · {formatKeyCode(kb.sprint)} Run ·{" "}
                  {formatKeyCode(kb.dodge)} Dodge · {formatKeyCode(kb.crouch)} Crouch ·{" "}
                  {formatKeyCode(kb.jump)} Jump · LMB Shoot · RMB Scope · {formatKeyCode(kb.reload)} Reload ·{" "}
                  {formatKeyCode(kb.pause)} Settings
                </div>
              </div>
            ) : null}

            {/* BGMI / Free Fire Customizable Rounder Multi-Touch Controls */}
            <div className="arena-mobile-controls">
              {/* Left Secondary Fire */}
              <button
                type="button"
                className={`arena-custom-slot arena-left-fire-btn${leftFireHeld ? " is-firing" : ""}`}
                style={btnStyle("leftFire")}
                aria-label="Left Fire Button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  leftFirePointerIdRef.current = e.pointerId;
                  setLeftFireHeld(true);
                  safeSetPointerCapture(e.currentTarget, e.pointerId);
                  engineRef.current?.setMobileFire("left", true);
                }}
                onPointerUp={(e) => {
                  if (leftFirePointerIdRef.current === e.pointerId) {
                    e.stopPropagation();
                    releaseLeftFire();
                  }
                }}
                onPointerCancel={(e) => {
                  if (leftFirePointerIdRef.current === e.pointerId) releaseLeftFire();
                }}
              >
                <Flame size={20} aria-hidden="true" />
                <span>FIRE</span>
              </button>

              {/* Virtual Movement Joystick + Auto-Sprint Lock */}
              <div className="arena-custom-slot arena-joy-wrap" style={btnStyle("joystick")}>
                <div
                  className={`arena-autosprint-chip${
                    autoSprintActive || hud.mobileSprintLocked || hud.stance === "sprint" ? " is-active" : ""
                  }`}
                  aria-hidden="true"
                >
                  <Zap size={11} />
                  <span>{hud.mobileSprintLocked ? "SPRINT LOCK" : "SPRINT"}</span>
                </div>

                <div
                  ref={joyPadRef}
                  className={`arena-joy-pad${joyTouchIdRef.current !== null ? " is-active" : ""}`}
                  aria-label="Move virtual joystick"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    joyTouchIdRef.current = e.pointerId;
                    safeSetPointerCapture(e.currentTarget, e.pointerId);
                    updateJoystickFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (joyTouchIdRef.current !== e.pointerId) return;
                    e.preventDefault();
                    e.stopPropagation();
                    updateJoystickFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={(e) => {
                    if (joyTouchIdRef.current === e.pointerId) {
                      e.stopPropagation();
                      resetJoystick();
                    }
                  }}
                  onPointerCancel={(e) => {
                    if (joyTouchIdRef.current === e.pointerId) resetJoystick();
                  }}
                >
                  <div
                    className="arena-joy-knob"
                    style={{ transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)` }}
                  />
                </div>
              </div>

              {/* DODGE ROLL (F) */}
              <button
                type="button"
                className={`arena-custom-slot arena-tac-btn arena-tac-dodge${
                  hud.isDodging ? " is-toggled" : hud.dodgeCooldown > 0 ? " is-cooldown" : ""
                }`}
                style={btnStyle("dodge")}
                aria-label="Dodge Roll"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.triggerDodge();
                }}
              >
                <Wind size={18} aria-hidden="true" />
                <span>DODGE</span>
              </button>

              {/* RUN / SPRINT LOCK */}
              <button
                type="button"
                className={`arena-custom-slot arena-tac-btn arena-tac-run${
                  hud.mobileSprintLocked || hud.stance === "sprint" ? " is-toggled-amber" : ""
                }`}
                style={btnStyle("run")}
                aria-label="Toggle Sprint"
                aria-pressed={hud.mobileSprintLocked}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.toggleMobileSprintLock();
                }}
              >
                <Zap size={18} aria-hidden="true" />
                <span>RUN</span>
              </button>

              {/* RELOAD */}
              <button
                type="button"
                className={`arena-custom-slot arena-tac-btn arena-tac-reload${hud.reloading ? " is-toggled-amber" : ""}`}
                style={btnStyle("reload")}
                aria-label="Reload Weapon"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.startReload();
                }}
              >
                <RotateCw size={18} aria-hidden="true" />
                <span>RLD</span>
              </button>

              {/* SCOPE / ZOOM */}
              <button
                type="button"
                className={`arena-custom-slot arena-tac-btn arena-tac-scope${hud.adsActive ? " is-toggled" : ""}`}
                style={btnStyle("scope")}
                aria-label="Toggle Scope Zoom"
                aria-pressed={hud.adsActive}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.toggleMobileAds();
                }}
              >
                <Focus size={19} aria-hidden="true" />
                <span>{activeWeapon.scopeType === "8x" ? "8X" : activeWeapon.scopeType === "4x" ? "4X" : "AIM"}</span>
              </button>

              {/* JUMP */}
              <button
                type="button"
                className={`arena-custom-slot arena-tac-btn arena-tac-jump${hud.stance === "jump" ? " is-toggled-amber" : ""}`}
                style={btnStyle("jump")}
                aria-label="Jump"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.triggerJump();
                }}
              >
                <ArrowUp size={20} aria-hidden="true" />
                <span>JUMP</span>
              </button>

              {/* CROUCH */}
              <button
                type="button"
                className={`arena-custom-slot arena-tac-btn arena-tac-crouch${hud.stance === "crouch" ? " is-toggled" : ""}`}
                style={btnStyle("crouch")}
                aria-label="Toggle Crouch"
                aria-pressed={hud.stance === "crouch"}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.toggleCrouch();
                }}
              >
                <ChevronDown size={20} aria-hidden="true" />
                <span>CRCH</span>
              </button>

              {/* PRIMARY RIGHT FIRE + DRAG-AIM BUTTON */}
              <button
                type="button"
                className={`arena-custom-slot arena-fire-btn arena-right-fire-btn${rightFireHeld ? " is-firing" : ""}`}
                style={btnStyle("rightFire")}
                aria-label="Fire and Drag to Aim"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  rightFirePointerIdRef.current = e.pointerId;
                  rightFireLastPosRef.current = { x: e.clientX, y: e.clientY };
                  setRightFireHeld(true);
                  safeSetPointerCapture(e.currentTarget, e.pointerId);
                  engineRef.current?.setMobileFire("right", true);
                }}
                onPointerMove={(e) => {
                  if (rightFirePointerIdRef.current !== e.pointerId) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const dx = e.clientX - rightFireLastPosRef.current.x;
                  const dy = e.clientY - rightFireLastPosRef.current.y;
                  rightFireLastPosRef.current = { x: e.clientX, y: e.clientY };
                  engineRef.current?.addTouchLookDelta(dx, dy);
                }}
                onPointerUp={(e) => {
                  if (rightFirePointerIdRef.current === e.pointerId) {
                    e.stopPropagation();
                    releaseRightFire();
                  }
                }}
                onPointerCancel={(e) => {
                  if (rightFirePointerIdRef.current === e.pointerId) releaseRightFire();
                }}
              >
                <Crosshair size={24} aria-hidden="true" />
                <span>FIRE</span>
                <small>DRAG AIM</small>
              </button>
            </div>
          </>
        ) : null}

        {/* ==================== LOADING / ERROR OVERLAY ==================== */}
        {!webglSupported ? (
          <div className="arena-center-overlay">
            <div className="arena-modal-card">
              <h2>WebGL Unavailable</h2>
              <p>Your browser does not have WebGL enabled for the 3D Dust2 Arena.</p>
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
              <span className="eyebrow">CS de_dust2 Arena · Loading</span>
              <h2>Entering Battle Royale Lobby</h2>
              <p>{hud.loadStatus}</p>
              <div className="arena-progress-track" role="progressbar" aria-valuenow={hud.loadProgress} aria-valuemin={0} aria-valuemax={100}>
                <div className="arena-progress-fill" style={{ width: `${hud.loadProgress}%` }} />
              </div>
            </div>
          </div>
        ) : null}

        {/* ==================== SETTINGS MODAL ==================== */}
        {settingsModalVisible ? (
          <SettingsModal
            settings={hud.settings}
            inMatch={hud.phase === "paused"}
            onChange={(next) => engineRef.current?.updateSettings(next)}
            onRebindingChange={(active) => engineRef.current?.setRebindingKey(active)}
            onOpenHudEditor={() => setHudEditorOpen(true)}
            onClose={() => {
              if (hud.phase === "paused") {
                engineRef.current?.togglePause();
              } else {
                setLobbySettingsOpen(false);
              }
            }}
            onReturnLobby={() => engineRef.current?.enterLobby()}
            onRestartMatch={() => engineRef.current?.startMatch(1)}
            onJumpToBoss={() => engineRef.current?.jumpToBossWave()}
            onExitPortfolio={onExit}
          />
        ) : null}

        {/* ==================== CUSTOM MOBILE BUTTON MAP EDITOR ==================== */}
        {hudEditorOpen ? (
          <CustomHudEditor
            rotatedLandscape={autoRotatedLandscape}
            hudConfig={
              hud.settings.mobileHud.customized
                ? hud.settings.mobileHud
                : { ...hud.settings.mobileHud, buttons: resolvedMobileButtons }
            }
            onChange={(nextHud) =>
              engineRef.current?.updateSettings({
                ...hud.settings,
                mobileHud: nextHud,
              })
            }
            onClose={() => setHudEditorOpen(false)}
          />
        ) : null}

        {/* ==================== VICTORY OVERLAY (VORGULTH DEFEATED!) ==================== */}
        {hud.phase === "victory" ? (
          <div className="arena-center-overlay" style={{ background: "rgba(7, 6, 13, 0.36)", alignItems: "flex-end", paddingBottom: "1.75rem" }}>
            <div className="arena-modal-card">
              <span className="eyebrow">
                <Trophy size={14} /> Final Boss VORGULTH Defeated!
              </span>
              <h2>DUST2 ARENA CONQUERED!</h2>
              <p>
                Match Coins <strong>+{hud.matchCoins.toLocaleString()}</strong> · Wallet{" "}
                <strong>{hud.lobbyProfile.cash.toLocaleString()} Coins</strong> · {hud.kills} Kills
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
              <span className="eyebrow">Eliminated on CS de_dust2 (0 Wave Respawns Left)</span>
              <h2>Game Over</h2>
              <p>
                Wave {hud.wave}/{hud.totalWaves} · Earned <strong>+{hud.matchCoins.toLocaleString()} Coins</strong> · Wallet{" "}
                <strong>{hud.lobbyProfile.cash.toLocaleString()} Coins</strong>
              </p>
              <div className="arena-modal-actions">
                <button type="button" className="btn btn-primary" onClick={() => engineRef.current?.startMatch(1)}>
                  <RotateCcw size={15} />
                  Deploy Again
                </button>
                <button type="button" className="btn btn-cyan" onClick={() => engineRef.current?.enterLobby()}>
                  Return to Lobby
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
