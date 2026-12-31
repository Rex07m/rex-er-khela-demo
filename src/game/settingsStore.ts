import { STARTER_OWNED_WEAPONS, WEAPON_BY_ID, type WeaponId } from "./weaponsData";

export type KeyAction =
  | "forward"
  | "backward"
  | "left"
  | "right"
  | "jump"
  | "dodge"
  | "sprint"
  | "crouch"
  | "reload"
  | "useMedkit"
  | "swapWeapon"
  | "primarySlot"
  | "secondarySlot"
  | "freeHandSlot"
  | "meleeSlot"
  | "toggleCursor"
  | "pause";

export type Keybinds = Record<KeyAction, string>;

export type MobileControlId =
  | "joystick"
  | "leftFire"
  | "rightFire"
  | "scope"
  | "dodge"
  | "jump"
  | "crouch"
  | "run"
  | "reload"
  | "weapons";

export interface MobileButtonLayout {
  xPct: number; // 5..95 (% of viewport width)
  yPct: number; // 12..94 (% of viewport height)
  scale: number; // 0.7..1.45
  opacity: number; // 0.2..1.0
}

export interface MobileHudConfig {
  customized: boolean;
  globalOpacity: number; // 0.2..1.0
  buttons: Record<MobileControlId, MobileButtonLayout>;
}

export interface GameSettings {
  sensitivity: number; // 0.2 .. 2.5
  toggleScope: boolean; // true = Toggle RMB scope on/off, false = Hold RMB to scope
  autoRotateLandscape: boolean; // true = Auto-rotate mobile launch to landscape Battle Royale view
  sfxVolume: number; // 0 .. 1
  musicVolume: number; // 0 .. 1
  sfxMuted: boolean;
  musicMuted: boolean;
  keybinds: Keybinds;
  mobileHud: MobileHudConfig;
}

export interface LobbyProfile {
  cash: number; // Coins currency (starts at 1000 Coins!)
  totalKills: number;
  bossesDefeated: number;
  bestWave: number;
  selectedPrimary: WeaponId;
  selectedSecondary: WeaponId;
  selectedMelee: WeaponId;
  ownedWeapons: WeaponId[];
  bonusAmmo: number; // Extra starting reserve ammo bought in Pre-Match Shop
  medkitsOwned: number; // Carryable medikits bought in Pre-Match Shop
}

export const STARTING_COINS = 1000;
export const STARTING_AMMO_POOL = 150;

export const MOBILE_CONTROL_LABELS: Record<MobileControlId, string> = {
  joystick: "Move Joystick",
  leftFire: "Left Fire",
  rightFire: "Fire + Drag Aim",
  scope: "Scope / Zoom",
  dodge: "Dodge Roll (F)",
  jump: "Jump",
  crouch: "Crouch",
  run: "Run / Sprint",
  reload: "Reload",
  weapons: "Weapon Slots",
};

export function createDefaultMobileButtons(isLandscape = false): Record<MobileControlId, MobileButtonLayout> {
  if (isLandscape) {
    return {
      joystick: { xPct: 12, yPct: 76, scale: 0.96, opacity: 0.85 },
      leftFire: { xPct: 9, yPct: 48, scale: 0.95, opacity: 0.86 },
      weapons: { xPct: 50, yPct: 88, scale: 0.92, opacity: 0.86 },
      rightFire: { xPct: 87, yPct: 76, scale: 0.96, opacity: 0.92 },
      crouch: { xPct: 74, yPct: 87, scale: 0.92, opacity: 0.84 },
      dodge: { xPct: 65, yPct: 75, scale: 0.94, opacity: 0.86 },
      run: { xPct: 72, yPct: 62, scale: 0.92, opacity: 0.84 },
      reload: { xPct: 77, yPct: 46, scale: 0.92, opacity: 0.84 },
      scope: { xPct: 86, yPct: 46, scale: 0.96, opacity: 0.88 },
      jump: { xPct: 94, yPct: 58, scale: 0.94, opacity: 0.84 },
    };
  }
  return {
    joystick: { xPct: 19, yPct: 86, scale: 1.0, opacity: 0.85 },
    leftFire: { xPct: 11, yPct: 71, scale: 1.0, opacity: 0.88 },
    weapons: { xPct: 50, yPct: 57, scale: 0.95, opacity: 0.88 },
    rightFire: { xPct: 83, yPct: 87, scale: 1.0, opacity: 0.92 },
    crouch: { xPct: 57, yPct: 91, scale: 0.98, opacity: 0.85 },
    run: { xPct: 49, yPct: 82, scale: 0.98, opacity: 0.85 },
    dodge: { xPct: 43, yPct: 72, scale: 0.98, opacity: 0.88 },
    reload: { xPct: 60, yPct: 74, scale: 0.98, opacity: 0.85 },
    scope: { xPct: 76, yPct: 69, scale: 1.0, opacity: 0.88 },
    jump: { xPct: 91, yPct: 75, scale: 0.98, opacity: 0.85 },
  };
}

export function createDefaultMobileHud(isLandscape = false): MobileHudConfig {
  return {
    customized: false,
    globalOpacity: 0.85,
    buttons: createDefaultMobileButtons(isLandscape),
  };
}

export const KEY_ACTION_LABELS: Record<KeyAction, string> = {
  forward: "Move Forward",
  backward: "Move Backward",
  left: "Move Left",
  right: "Move Right",
  jump: "Jump",
  dodge: "Dodge Roll",
  sprint: "Run / Sprint",
  crouch: "Crouch Toggle",
  reload: "Reload Weapon",
  useMedkit: "Use Carry Medikit",
  swapWeapon: "Quick Swap Weapon",
  primarySlot: "Equip Primary (1)",
  secondarySlot: "Equip Sidearm (2)",
  freeHandSlot: "Free Hand Fast Run (3)",
  meleeSlot: "Equip Melee (4)",
  toggleCursor: "Hide / Show Cursor",
  pause: "Settings / Pause",
};

export const DEFAULT_KEYBINDS: Keybinds = {
  forward: "KeyW",
  backward: "KeyS",
  left: "KeyA",
  right: "KeyD",
  jump: "Space",
  dodge: "KeyF",
  sprint: "ShiftLeft",
  crouch: "KeyC",
  reload: "KeyR",
  useMedkit: "KeyH",
  swapWeapon: "KeyQ",
  primarySlot: "Digit1",
  secondarySlot: "Digit2",
  freeHandSlot: "Digit3",
  meleeSlot: "Digit4",
  toggleCursor: "KeyX",
  pause: "KeyP",
};

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  toggleScope: true,
  autoRotateLandscape: true,
  sfxVolume: 0.82,
  musicVolume: 0.42,
  sfxMuted: false,
  musicMuted: false,
  keybinds: { ...DEFAULT_KEYBINDS },
  mobileHud: createDefaultMobileHud(false),
};

export const DEFAULT_PROFILE: LobbyProfile = {
  cash: STARTING_COINS,
  totalKills: 0,
  bossesDefeated: 0,
  bestWave: 1,
  selectedPrimary: "assault_m4",
  selectedSecondary: "pistol",
  selectedMelee: "combat_knife",
  ownedWeapons: [...STARTER_OWNED_WEAPONS],
  bonusAmmo: 0,
  medkitsOwned: 1,
};

const SETTINGS_KEY = "rex_arena_settings_v4";
const PROFILE_KEY = "rex_arena_profile_v3";

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function loadSettings(): GameSettings {
  const defaultHud = createDefaultMobileHud(
    typeof window !== "undefined" ? window.innerWidth > window.innerHeight && window.innerHeight <= 540 : false,
  );
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        keybinds: { ...DEFAULT_KEYBINDS },
        mobileHud: defaultHud,
      };
    }
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const parsedHud = parsed.mobileHud;
    const buttons = { ...defaultHud.buttons };
    if (parsedHud?.buttons) {
      for (const id of Object.keys(buttons) as MobileControlId[]) {
        const b = parsedHud.buttons[id];
        if (b && typeof b.xPct === "number" && typeof b.yPct === "number") {
          buttons[id] = {
            xPct: clamp(b.xPct, 6, 94),
            yPct: clamp(b.yPct, 12, 94),
            scale: typeof b.scale === "number" ? clamp(b.scale, 0.7, 1.45) : buttons[id].scale,
            opacity: typeof b.opacity === "number" ? clamp(b.opacity, 0.2, 1.0) : buttons[id].opacity,
          };
        }
      }
    }
    return {
      sensitivity: typeof parsed.sensitivity === "number" ? clamp(parsed.sensitivity, 0.2, 2.5) : DEFAULT_SETTINGS.sensitivity,
      toggleScope: typeof parsed.toggleScope === "boolean" ? parsed.toggleScope : DEFAULT_SETTINGS.toggleScope,
      autoRotateLandscape:
        typeof parsed.autoRotateLandscape === "boolean"
          ? parsed.autoRotateLandscape
          : DEFAULT_SETTINGS.autoRotateLandscape,
      sfxVolume: typeof parsed.sfxVolume === "number" ? clamp(parsed.sfxVolume, 0, 1) : DEFAULT_SETTINGS.sfxVolume,
      musicVolume: typeof parsed.musicVolume === "number" ? clamp(parsed.musicVolume, 0, 1) : DEFAULT_SETTINGS.musicVolume,
      sfxMuted: Boolean(parsed.sfxMuted),
      musicMuted: Boolean(parsed.musicMuted),
      keybinds: {
        ...DEFAULT_KEYBINDS,
        ...(parsed.keybinds ?? {}),
      },
      mobileHud: {
        customized: Boolean(parsedHud?.customized),
        globalOpacity:
          typeof parsedHud?.globalOpacity === "number" ? clamp(parsedHud.globalOpacity, 0.2, 1.0) : defaultHud.globalOpacity,
        buttons,
      },
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      keybinds: { ...DEFAULT_KEYBINDS },
      mobileHud: defaultHud,
    };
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
    if (!raw) {
      return {
        ...DEFAULT_PROFILE,
        ownedWeapons: [...STARTER_OWNED_WEAPONS],
      };
    }
    const parsed = JSON.parse(raw) as Partial<LobbyProfile>;
    const ownedSet = new Set<WeaponId>(STARTER_OWNED_WEAPONS);
    if (Array.isArray(parsed.ownedWeapons)) {
      for (const w of parsed.ownedWeapons) {
        if (w in WEAPON_BY_ID) ownedSet.add(w as WeaponId);
      }
    }
    const ownedWeapons = Array.from(ownedSet);
    const rawPrimary = parsed.selectedPrimary as WeaponId | undefined;
    const rawSecondary = parsed.selectedSecondary as WeaponId | undefined;
    const rawMelee = parsed.selectedMelee as WeaponId | undefined;

    // Migrate old saves where a melee weapon was stored in selectedSecondary
    const migratedMelee =
      rawMelee && WEAPON_BY_ID[rawMelee]?.slot === "melee" && ownedSet.has(rawMelee)
        ? rawMelee
        : rawSecondary && WEAPON_BY_ID[rawSecondary]?.slot === "melee" && ownedSet.has(rawSecondary)
          ? rawSecondary
          : DEFAULT_PROFILE.selectedMelee;

    return {
      cash:
        typeof parsed.cash === "number" && Number.isFinite(parsed.cash)
          ? Math.max(0, Math.floor(parsed.cash))
          : STARTING_COINS,
      totalKills: typeof parsed.totalKills === "number" ? Math.max(0, Math.floor(parsed.totalKills)) : 0,
      bossesDefeated: typeof parsed.bossesDefeated === "number" ? Math.max(0, Math.floor(parsed.bossesDefeated)) : 0,
      bestWave: typeof parsed.bestWave === "number" ? Math.max(1, Math.floor(parsed.bestWave)) : 1,
      selectedPrimary:
        rawPrimary && WEAPON_BY_ID[rawPrimary]?.slot === "primary" && ownedSet.has(rawPrimary)
          ? rawPrimary
          : DEFAULT_PROFILE.selectedPrimary,
      selectedSecondary:
        rawSecondary && WEAPON_BY_ID[rawSecondary]?.slot === "secondary" && ownedSet.has(rawSecondary)
          ? rawSecondary
          : DEFAULT_PROFILE.selectedSecondary,
      selectedMelee: migratedMelee,
      ownedWeapons,
      bonusAmmo: typeof parsed.bonusAmmo === "number" ? clamp(Math.floor(parsed.bonusAmmo), 0, 450) : 0,
      medkitsOwned: typeof parsed.medkitsOwned === "number" ? clamp(Math.floor(parsed.medkitsOwned), 0, 5) : 1,
    };
  } catch {
    return {
      ...DEFAULT_PROFILE,
      ownedWeapons: [...STARTER_OWNED_WEAPONS],
    };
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
