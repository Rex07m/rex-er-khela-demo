import type { WeaponId } from "./weaponsData";

export type KeyAction =
  | "forward"
  | "backward"
  | "left"
  | "right"
  | "jump"
  | "sprint"
  | "crouch"
  | "reload"
  | "swapWeapon"
  | "primarySlot"
  | "secondarySlot"
  | "toggleCursor"
  | "pause";

export type Keybinds = Record<KeyAction, string>;

export interface GameSettings {
  sensitivity: number; // 0.2 .. 2.5
  sfxVolume: number; // 0 .. 1
  musicVolume: number; // 0 .. 1
  sfxMuted: boolean;
  musicMuted: boolean;
  keybinds: Keybinds;
}

export interface LobbyProfile {
  cash: number;
  totalKills: number;
  bossesDefeated: number;
  bestWave: number;
  selectedPrimary: WeaponId;
  selectedSecondary: WeaponId;
}

export const KEY_ACTION_LABELS: Record<KeyAction, string> = {
  forward: "Move Forward",
  backward: "Move Backward",
  left: "Move Left",
  right: "Move Right",
  jump: "Jump",
  sprint: "Run / Sprint",
  crouch: "Crouch Toggle",
  reload: "Reload Weapon",
  swapWeapon: "Swap Primary / Secondary",
  primarySlot: "Equip Primary",
  secondarySlot: "Equip Secondary",
  toggleCursor: "Hide / Show Cursor",
  pause: "Settings / Pause",
};

export const DEFAULT_KEYBINDS: Keybinds = {
  forward: "KeyW",
  backward: "KeyS",
  left: "KeyA",
  right: "KeyD",
  jump: "Space",
  sprint: "ShiftLeft",
  crouch: "KeyC",
  reload: "KeyR",
  swapWeapon: "KeyQ",
  primarySlot: "Digit1",
  secondarySlot: "Digit2",
  toggleCursor: "KeyX",
  pause: "KeyP",
};

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  sfxVolume: 0.82,
  musicVolume: 0.42,
  sfxMuted: false,
  musicMuted: false,
  keybinds: { ...DEFAULT_KEYBINDS },
};

export const DEFAULT_PROFILE: LobbyProfile = {
  cash: 0,
  totalKills: 0,
  bossesDefeated: 0,
  bestWave: 1,
  selectedPrimary: "assault_m4",
  selectedSecondary: "pistol",
};

const SETTINGS_KEY = "rex_arena_settings_v2";
const PROFILE_KEY = "rex_arena_profile_v2";

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      sensitivity: typeof parsed.sensitivity === "number" ? Math.max(0.2, Math.min(2.5, parsed.sensitivity)) : DEFAULT_SETTINGS.sensitivity,
      sfxVolume: typeof parsed.sfxVolume === "number" ? Math.max(0, Math.min(1, parsed.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
      musicVolume: typeof parsed.musicVolume === "number" ? Math.max(0, Math.min(1, parsed.musicVolume)) : DEFAULT_SETTINGS.musicVolume,
      sfxMuted: Boolean(parsed.sfxMuted),
      musicMuted: Boolean(parsed.musicMuted),
      keybinds: {
        ...DEFAULT_KEYBINDS,
        ...(parsed.keybinds ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function loadProfile(): LobbyProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<LobbyProfile>;
    return {
      cash: typeof parsed.cash === "number" && Number.isFinite(parsed.cash) ? Math.max(0, Math.floor(parsed.cash)) : 0,
      totalKills: typeof parsed.totalKills === "number" ? Math.max(0, Math.floor(parsed.totalKills)) : 0,
      bossesDefeated: typeof parsed.bossesDefeated === "number" ? Math.max(0, Math.floor(parsed.bossesDefeated)) : 0,
      bestWave: typeof parsed.bestWave === "number" ? Math.max(1, Math.floor(parsed.bestWave)) : 1,
      selectedPrimary: (parsed.selectedPrimary as WeaponId) || DEFAULT_PROFILE.selectedPrimary,
      selectedSecondary: (parsed.selectedSecondary as WeaponId) || DEFAULT_PROFILE.selectedSecondary,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: LobbyProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatKeyCode(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code === "ShiftLeft" || code === "ShiftRight") return "Shift";
  if (code === "ControlLeft" || code === "ControlRight") return "Ctrl";
  if (code === "Space") return "Space";
  if (code === "Escape") return "Esc";
  return code;
}
