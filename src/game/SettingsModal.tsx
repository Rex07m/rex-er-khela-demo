import { Crosshair, Move, Music, Play, RotateCcw, Sliders, Swords, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  DEFAULT_KEYBINDS,
  KEY_ACTION_LABELS,
  createDefaultMobileHud,
  formatKeyCode,
  type GameSettings,
  type KeyAction,
  type MobileControlId,
} from "./settingsStore";

interface SettingsModalProps {
  settings: GameSettings;
  inMatch: boolean;
  onChange: (next: GameSettings) => void;
  onRebindingChange: (active: boolean) => void;
  onOpenHudEditor: () => void;
  onClose: () => void;
  onReturnLobby?: () => void;
  onRestartMatch?: () => void;
  onJumpToBoss?: () => void;
  onExitPortfolio: () => void;
}

const KEY_ORDER: KeyAction[] = [
  "forward",
  "backward",
  "left",
  "right",
  "jump",
  "dodge",
  "sprint",
  "crouch",
  "reload",
  "useMedkit",
  "swapWeapon",
  "primarySlot",
  "secondarySlot",
  "freeHandSlot",
  "meleeSlot",
  "toggleCursor",
  "pause",
];

export function SettingsModal({
  settings,
  inMatch,
  onChange,
  onRebindingChange,
  onOpenHudEditor,
  onClose,
  onReturnLobby,
  onRestartMatch,
  onJumpToBoss,
  onExitPortfolio,
}: SettingsModalProps) {
  const [listeningAction, setListeningAction] = useState<KeyAction | null>(null);

  useEffect(() => {
    onRebindingChange(listeningAction !== null);
    return () => onRebindingChange(false);
  }, [listeningAction, onRebindingChange]);

  useEffect(() => {
    if (!listeningAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setListeningAction(null);
        return;
      }
      onChange({
        ...settings,
        keybinds: {
          ...settings.keybinds,
          [listeningAction]: e.code,
        },
      });
      setListeningAction(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [listeningAction, onChange, settings]);

  return (
    <div className="arena-center-overlay arena-settings-backdrop" role="dialog" aria-label="Creator Arena Settings">
      <div className="arena-settings-card">
        <div className="arena-settings-head">
          <div>
            <span className="eyebrow" style={{ marginBottom: "0.35rem" }}>
              <Sliders size={13} aria-hidden="true" />
              {inMatch ? "Paused · Settings" : "Lobby Settings"}
            </span>
            <h2>Controls &amp; Audio</h2>
          </div>
          <button
            type="button"
            className="arena-icon-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scope Toggle + Sensitivity + Sound + Music */}
        <div className="arena-settings-section">
          <div className="arena-toggle-row">
            <div className="arena-toggle-copy">
              <strong>
                <Crosshair size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: "5px" }} />
                Toggle Scope (Right-Click)
              </strong>
              <span>
                {settings.toggleScope
                  ? "ON — Click Right Mouse once to zoom in, click again to exit scope"
                  : "OFF — Hold Right Mouse to stay zoomed in, release to exit scope"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.toggleScope}
              className={`arena-switch-btn${settings.toggleScope ? " is-on" : ""}`}
              onClick={() => onChange({ ...settings, toggleScope: !settings.toggleScope })}
            >
              <span className="arena-switch-thumb" />
              <span className="arena-switch-text">{settings.toggleScope ? "ON" : "OFF"}</span>
            </button>
          </div>

          <div className="arena-toggle-row">
            <div className="arena-toggle-copy">
              <strong>Auto-Rotate Landscape (Mobile)</strong>
              <span>
                {settings.autoRotateLandscape
                  ? "ON — Automatically rotates into widescreen Battle Royale landscape on mobile launch"
                  : "OFF — Keeps standard portrait orientation on mobile"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoRotateLandscape}
              className={`arena-switch-btn${settings.autoRotateLandscape ? " is-on" : ""}`}
              onClick={() => onChange({ ...settings, autoRotateLandscape: !settings.autoRotateLandscape })}
            >
              <span className="arena-switch-thumb" />
              <span className="arena-switch-text">{settings.autoRotateLandscape ? "ON" : "OFF"}</span>
            </button>
          </div>

          <div className="arena-slider-row">
            <label htmlFor="arena-sens-slider">
              Mouse / Touch Sensitivity <strong>{settings.sensitivity.toFixed(2)}x</strong>
            </label>
            <input
              id="arena-sens-slider"
              type="range"
              min="0.2"
              max="2.5"
              step="0.05"
              value={settings.sensitivity}
              onChange={(e) => onChange({ ...settings, sensitivity: Number(e.target.value) })}
            />
          </div>

          <div className="arena-slider-row">
            <div className="arena-slider-label-row">
              <label htmlFor="arena-sfx-slider">
                Sound Effects (SFX) <strong>{settings.sfxMuted ? "Muted" : `${Math.round(settings.sfxVolume * 100)}%`}</strong>
              </label>
              <button
                type="button"
                className="arena-chip-btn"
                onClick={() => onChange({ ...settings, sfxMuted: !settings.sfxMuted })}
                aria-pressed={settings.sfxMuted}
              >
                {settings.sfxMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                <span>{settings.sfxMuted ? "Unmute" : "Mute"}</span>
              </button>
            </div>
            <input
              id="arena-sfx-slider"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.sfxVolume}
              onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value), sfxMuted: false })}
            />
          </div>

          <div className="arena-slider-row">
            <div className="arena-slider-label-row">
              <label htmlFor="arena-music-slider">
                <Music size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: "4px" }} />
                Lobby &amp; Game Music <strong>{settings.musicMuted ? "Muted" : `${Math.round(settings.musicVolume * 100)}%`}</strong>
              </label>
              <button
                type="button"
                className="arena-chip-btn"
                onClick={() => onChange({ ...settings, musicMuted: !settings.musicMuted })}
                aria-pressed={settings.musicMuted}
              >
                {settings.musicMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                <span>{settings.musicMuted ? "Unmute" : "Mute"}</span>
              </button>
            </div>
            <input
              id="arena-music-slider"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.musicVolume}
              onChange={(e) => onChange({ ...settings, musicVolume: Number(e.target.value), musicMuted: false })}
            />
          </div>
        </div>

        {/* Mobile Custom Button Map & Transparency */}
        <div className="arena-settings-section">
          <div className="arena-slider-label-row">
            <span className="arena-settings-subhead">Mobile Custom Button Map &amp; Transparency</span>
            <button
              type="button"
              className="arena-chip-btn"
              onClick={() =>
                onChange({
                  ...settings,
                  mobileHud: createDefaultMobileHud(
                    window.innerWidth > window.innerHeight && window.innerHeight <= 540,
                  ),
                })
              }
            >
              Reset HUD
            </button>
          </div>

          <div className="arena-slider-row">
            <label htmlFor="arena-hud-opacity-slider">
              Mobile Button Transparency <strong>{Math.round(settings.mobileHud.globalOpacity * 100)}%</strong>
            </label>
            <input
              id="arena-hud-opacity-slider"
              type="range"
              min="0.2"
              max="1"
              step="0.05"
              value={settings.mobileHud.globalOpacity}
              onChange={(e) => {
                const nextOpacity = Number(e.target.value);
                const nextButtons = { ...settings.mobileHud.buttons };
                for (const id of Object.keys(nextButtons) as MobileControlId[]) {
                  nextButtons[id] = { ...nextButtons[id], opacity: nextOpacity };
                }
                onChange({
                  ...settings,
                  mobileHud: {
                    ...settings.mobileHud,
                    globalOpacity: nextOpacity,
                    buttons: nextButtons,
                  },
                });
              }}
            />
          </div>

          <button type="button" className="btn btn-cyan arena-customize-hud-btn" onClick={onOpenHudEditor}>
            <Move size={15} />
            <span>Open Custom Button Map (Drag &amp; Resize)</span>
          </button>
        </div>

        {/* Key Mapping Section */}
        <div className="arena-settings-section">
          <div className="arena-slider-label-row" style={{ marginBottom: "0.5rem" }}>
            <span className="arena-settings-subhead">Key Mapping (Click a key to rebind)</span>
            <button
              type="button"
              className="arena-chip-btn"
              onClick={() => onChange({ ...settings, keybinds: { ...DEFAULT_KEYBINDS } })}
            >
              Reset Keys
            </button>
          </div>
          <div className="arena-keybind-grid">
            {KEY_ORDER.map((action) => {
              const isListening = listeningAction === action;
              return (
                <div key={action} className="arena-keybind-row">
                  <span>{KEY_ACTION_LABELS[action]}</span>
                  <button
                    type="button"
                    className={`arena-key-btn${isListening ? " is-listening" : ""}`}
                    onClick={() => setListeningAction(isListening ? null : action)}
                  >
                    {isListening ? "Press key..." : formatKeyCode(settings.keybinds[action])}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Actions including Exit */}
        <div className="arena-settings-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            <Play size={15} />
            {inMatch ? "Resume Match" : "Back to Lobby"}
          </button>

          {inMatch && onJumpToBoss ? (
            <button type="button" className="btn btn-cyan" onClick={onJumpToBoss}>
              <Swords size={15} />
              Boss Fight
            </button>
          ) : null}

          {inMatch && onRestartMatch ? (
            <button type="button" className="btn btn-glass" onClick={onRestartMatch}>
              <RotateCcw size={15} />
              Restart
            </button>
          ) : null}

          {inMatch && onReturnLobby ? (
            <button type="button" className="btn btn-glass" onClick={onReturnLobby}>
              Lobby
            </button>
          ) : null}

          <button type="button" className="btn btn-glass arena-exit-danger" onClick={onExitPortfolio}>
            <X size={15} />
            Exit Game
          </button>
        </div>
      </div>
    </div>
  );
}
