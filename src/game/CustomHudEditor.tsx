import {
  ArrowUp,
  Check,
  ChevronDown,
  Crosshair,
  Flame,
  Focus,
  Move,
  RotateCcw,
  RotateCw,
  Wind,
  Zap,
} from "lucide-react";
import { useRef, useState } from "react";
import {
  MOBILE_CONTROL_LABELS,
  createDefaultMobileHud,
  type MobileButtonLayout,
  type MobileControlId,
  type MobileHudConfig,
} from "./settingsStore";

interface CustomHudEditorProps {
  hudConfig: MobileHudConfig;
  rotatedLandscape?: boolean;
  onChange: (next: MobileHudConfig) => void;
  onClose: () => void;
}

const ALL_CONTROLS: MobileControlId[] = [
  "joystick",
  "leftFire",
  "rightFire",
  "scope",
  "dodge",
  "jump",
  "crouch",
  "run",
  "reload",
  "weapons",
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function CustomHudEditor({ hudConfig, rotatedLandscape = false, onChange, onClose }: CustomHudEditorProps) {
  const [selectedId, setSelectedId] = useState<MobileControlId>("rightFire");
  const [applyAllOpacity, setApplyAllOpacity] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: MobileControlId; pointerId: number } | null>(null);

  const selectedBtn = hudConfig.buttons[selectedId];

  function updateButton(id: MobileControlId, patch: Partial<MobileButtonLayout>) {
    onChange({
      ...hudConfig,
      customized: true,
      buttons: {
        ...hudConfig.buttons,
        [id]: {
          ...hudConfig.buttons[id],
          ...patch,
        },
      },
    });
  }

  function handleOpacityChange(val: number) {
    if (applyAllOpacity) {
      const nextBtns = { ...hudConfig.buttons };
      for (const id of ALL_CONTROLS) {
        nextBtns[id] = { ...nextBtns[id], opacity: val };
      }
      onChange({
        ...hudConfig,
        customized: true,
        globalOpacity: val,
        buttons: nextBtns,
      });
    } else {
      updateButton(selectedId, { opacity: val });
    }
  }

  function handleReset() {
    const isLand =
      rotatedLandscape ||
      (typeof window !== "undefined" && window.innerWidth > window.innerHeight && window.innerHeight <= 540);
    onChange(createDefaultMobileHud(isLand));
  }

  function handleDragMove(clientX: number, clientY: number) {
    if (!dragRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rawX = rotatedLandscape
      ? ((clientY - rect.top) / rect.height) * 100
      : ((clientX - rect.left) / rect.width) * 100;
    const rawY = rotatedLandscape
      ? (1 - (clientX - rect.left) / rect.width) * 100
      : ((clientY - rect.top) / rect.height) * 100;
    const xPct = clamp(rawX, 7, 93);
    const yPct = clamp(rawY, 18, 93);
    updateButton(dragRef.current.id, {
      xPct: Math.round(xPct * 10) / 10,
      yPct: Math.round(yPct * 10) / 10,
    });
  }

  function renderControlVisual(id: MobileControlId) {
    switch (id) {
      case "joystick":
        return (
          <div className="hud-edit-joystick">
            <div className="hud-edit-joystick-knob" />
          </div>
        );
      case "leftFire":
        return (
          <div className="hud-edit-circle is-fire-sm">
            <Flame size={18} />
            <span>FIRE</span>
          </div>
        );
      case "rightFire":
        return (
          <div className="hud-edit-circle is-fire-lg">
            <Crosshair size={22} />
            <span>FIRE</span>
            <small>DRAG</small>
          </div>
        );
      case "scope":
        return (
          <div className="hud-edit-circle">
            <Focus size={18} />
            <span>SCOPE</span>
          </div>
        );
      case "dodge":
        return (
          <div className="hud-edit-circle">
            <Wind size={18} />
            <span>DODGE</span>
          </div>
        );
      case "jump":
        return (
          <div className="hud-edit-circle">
            <ArrowUp size={19} />
            <span>JUMP</span>
          </div>
        );
      case "crouch":
        return (
          <div className="hud-edit-circle">
            <ChevronDown size={19} />
            <span>CRCH</span>
          </div>
        );
      case "run":
        return (
          <div className="hud-edit-circle">
            <Zap size={17} />
            <span>RUN</span>
          </div>
        );
      case "reload":
        return (
          <div className="hud-edit-circle">
            <RotateCw size={17} />
            <span>RLD</span>
          </div>
        );
      case "weapons":
        return (
          <div className="hud-edit-weapons-pill">
            <span>1 Gun</span>
            <span>2 Pistol</span>
            <span>3 Run</span>
            <span>4 Melee</span>
          </div>
        );
    }
  }

  const activeOpacity = applyAllOpacity ? hudConfig.globalOpacity : selectedBtn.opacity;

  return (
    <div
      ref={stageRef}
      className="arena-hud-editor-overlay"
      role="dialog"
      aria-label="Custom Mobile Button Map Editor"
      onPointerMove={(e) => {
        if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
          e.preventDefault();
          handleDragMove(e.clientX, e.clientY);
        }
      }}
      onPointerUp={(e) => {
        if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
          dragRef.current = null;
        }
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
    >
      {/* Top Floating BGMI / Free Fire Style Customization Toolbar */}
      <div className="hud-editor-toolbar">
        <div className="hud-editor-head-row">
          <div className="hud-editor-title">
            <Move size={15} aria-hidden="true" />
            <strong>{MOBILE_CONTROL_LABELS[selectedId]}</strong>
            <span>Drag any button to reposition</span>
          </div>

          <div className="hud-editor-actions">
            <button type="button" className="arena-chip-btn" onClick={handleReset}>
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
            <button type="button" className="btn btn-primary hud-editor-save-btn" onClick={onClose}>
              <Check size={15} />
              <span>Save Layout</span>
            </button>
          </div>
        </div>

        <div className="hud-editor-sliders">
          <div className="hud-editor-slider-box">
            <div className="arena-slider-label-row">
              <label htmlFor="hud-opacity-slider">
                Transparency <strong>{Math.round(activeOpacity * 100)}%</strong>
              </label>
              <button
                type="button"
                className={`arena-chip-btn${applyAllOpacity ? " is-active-chip" : ""}`}
                onClick={() => setApplyAllOpacity((p) => !p)}
              >
                {applyAllOpacity ? "All Buttons" : "Selected Only"}
              </button>
            </div>
            <input
              id="hud-opacity-slider"
              type="range"
              min="0.2"
              max="1"
              step="0.05"
              value={activeOpacity}
              onChange={(e) => handleOpacityChange(Number(e.target.value))}
            />
          </div>

          <div className="hud-editor-slider-box">
            <label htmlFor="hud-size-slider">
              Button Size <strong>{Math.round(selectedBtn.scale * 100)}%</strong>
            </label>
            <input
              id="hud-size-slider"
              type="range"
              min="0.7"
              max="1.45"
              step="0.05"
              value={selectedBtn.scale}
              onChange={(e) => updateButton(selectedId, { scale: Number(e.target.value) })}
            />
          </div>
        </div>
      </div>

      {/* Live Draggable Controls Canvas */}
      {ALL_CONTROLS.map((id) => {
        const cfg = hudConfig.buttons[id];
        const isSelected = selectedId === id;
        return (
          <div
            key={id}
            className={`hud-edit-draggable${isSelected ? " is-selected" : ""}`}
            style={{
              left: `${cfg.xPct}%`,
              top: `${cfg.yPct}%`,
              opacity: cfg.opacity,
              transform: `translate(-50%, -50%) scale(${cfg.scale})`,
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setSelectedId(id);
              dragRef.current = { id, pointerId: e.pointerId };
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore synthetic pointer events
              }
            }}
          >
            {renderControlVisual(id)}
          </div>
        );
      })}
    </div>
  );
}
