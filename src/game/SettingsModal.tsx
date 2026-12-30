import { Music, Play, RotateCcw, Sliders, Swords, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  DEFAULT_KEYBINDS,
  KEY_ACTION_LABELS,
  formatKeyCode,
  type GameSettings,
  type KeyAction,
} from "./settingsStore";

interface SettingsModalProps {
  settings: GameSettings;
  inMatch: boolean;
  onChange: (next: GameSettings) => void;
  onRebindingChange: (active: boolean) => void;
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
  "sprint",
  "crouch",
  "reload",
  "swapWeapon",
  "primarySlot",
  "secondarySlot",
  "toggleCursor",
  "pause",
];

export function SettingsModal({
  settings,
  inMatch,
  onChange,
  onRebindingChange,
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

        {/* Sensitivity + Sound + Music Sliders */}
        <div className="arena-settings-section">
          <div className="arena-slider-row">
            <label htmlFor="arena-sens-slider">
              Mouse Sensitivity <strong>{settings.sensitivity.toFixed(2)}x</strong>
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
                Space Music <strong>{settings.musicMuted ? "Muted" : `${Math.round(settings.musicVolume * 100)}%`}</strong>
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
