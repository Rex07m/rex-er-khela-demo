import { assetUrl } from "../lib/assetUrl";

export type WeaponSlot = "primary" | "secondary";

export type WeaponFireStyle =
  | "bullet"
  | "shotgun"
  | "sniper"
  | "melee"
  | "arrow"
  | "staff_orb";

export type WeaponId =
  | "assault_m4"
  | "assault_ak"
  | "smg"
  | "shotgun"
  | "sniper"
  | "pistol"
  | "claymore"
  | "ranger_bow"
  | "cleric_staff";

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: WeaponSlot;
  keyHint: string;
  modelUrl: string;
  fireStyle: WeaponFireStyle;
  damage: number;
  fireRate: number; // shots per second
  magSize: number; // 0 = infinite (melee/bow/staff)
  reloadTime: number; // seconds
  projectileSpeed: number; // m/s
  range: number; // max meters
  pellets: number;
  spreadRad: number;
  splashRadius: number;
  colorHex: number;
  muzzleOffset: [number, number, number]; // local weapon glTF coords
  handMode: "two_hand_rifle" | "right_pistol" | "right_melee" | "left_bow" | "right_staff";
  scale: number;
}

export const WEAPONS: readonly WeaponDef[] = [
  // PRIMARY WEAPONS (Keys 1 - 5)
  {
    id: "assault_m4",
    name: "M4 Tactical",
    shortName: "M4",
    slot: "primary",
    keyHint: "1",
    modelUrl: assetUrl("/models/weapons/assault_m4.glb"),
    fireStyle: "bullet",
    damage: 24,
    fireRate: 7.5,
    magSize: 30,
    reloadTime: 1.5,
    projectileSpeed: 42,
    range: 34,
    pellets: 1,
    spreadRad: 0.025,
    splashRadius: 0,
    colorHex: 0xffd166,
    muzzleOffset: [0, 0.067, 0.63],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "assault_ak",
    name: "AK-47 Striker",
    shortName: "AK-47",
    slot: "primary",
    keyHint: "2",
    modelUrl: assetUrl("/models/weapons/assault_ak.glb"),
    fireStyle: "bullet",
    damage: 32,
    fireRate: 5.5,
    magSize: 28,
    reloadTime: 1.65,
    projectileSpeed: 40,
    range: 34,
    pellets: 1,
    spreadRad: 0.04,
    splashRadius: 0,
    colorHex: 0xff6b35,
    muzzleOffset: [0, 0.064, 0.65],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "smg",
    name: "Pulse SMG",
    shortName: "SMG",
    slot: "primary",
    keyHint: "3",
    modelUrl: assetUrl("/models/weapons/smg.glb"),
    fireStyle: "bullet",
    damage: 15,
    fireRate: 12.5,
    magSize: 40,
    reloadTime: 1.25,
    projectileSpeed: 38,
    range: 26,
    pellets: 1,
    spreadRad: 0.055,
    splashRadius: 0,
    colorHex: 0x2ce6ff,
    muzzleOffset: [0, 0.059, 0.40],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "shotgun",
    name: "Breacher Shotgun",
    shortName: "Shotgun",
    slot: "primary",
    keyHint: "4",
    modelUrl: assetUrl("/models/weapons/shotgun.glb"),
    fireStyle: "shotgun",
    damage: 16, // x6 pellets = 96 close-range burst!
    fireRate: 1.45,
    magSize: 8,
    reloadTime: 1.75,
    projectileSpeed: 34,
    range: 17,
    pellets: 6,
    spreadRad: 0.16,
    splashRadius: 0,
    colorHex: 0xff3b5c,
    muzzleOffset: [0, 0.028, 0.75],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "sniper",
    name: "AWP Marksman",
    shortName: "Sniper",
    slot: "primary",
    keyHint: "5",
    modelUrl: assetUrl("/models/weapons/sniper.glb"),
    fireStyle: "sniper",
    damage: 95,
    fireRate: 1.05,
    magSize: 6,
    reloadTime: 1.9,
    projectileSpeed: 68,
    range: 46,
    pellets: 1,
    spreadRad: 0.004,
    splashRadius: 0,
    colorHex: 0x5ef2ff,
    muzzleOffset: [0, 0.045, 0.94],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },

  // SECONDARY WEAPONS (Keys 6 - 9, or Q to swap Primary <-> Secondary!)
  {
    id: "pistol",
    name: "Sci-Fi Sidearm",
    shortName: "Pistol",
    slot: "secondary",
    keyHint: "6",
    modelUrl: assetUrl("/models/weapons/pistol.glb"),
    fireStyle: "bullet",
    damage: 28,
    fireRate: 4.5,
    magSize: 15,
    reloadTime: 1.05,
    projectileSpeed: 44,
    range: 28,
    pellets: 1,
    spreadRad: 0.022,
    splashRadius: 0,
    colorHex: 0x38f2ff,
    muzzleOffset: [0, 0.048, 0.27],
    handMode: "right_pistol",
    scale: 1.08,
  },
  {
    id: "claymore",
    name: "Crimson Claymore",
    shortName: "Claymore",
    slot: "secondary",
    keyHint: "7",
    modelUrl: assetUrl("/models/weapons/claymore.glb"),
    fireStyle: "melee",
    damage: 72,
    fireRate: 2.1,
    magSize: 0,
    reloadTime: 0,
    projectileSpeed: 20,
    range: 5.5,
    pellets: 1,
    spreadRad: 0,
    splashRadius: 2.4,
    colorHex: 0xff2a42,
    muzzleOffset: [0, 0.85, 0.15],
    handMode: "right_melee",
    scale: 1.05,
  },
  {
    id: "ranger_bow",
    name: "Ranger Bow",
    shortName: "Bow",
    slot: "secondary",
    keyHint: "8",
    modelUrl: assetUrl("/models/weapons/ranger_bow.glb"),
    fireStyle: "arrow",
    damage: 58,
    fireRate: 2.2,
    magSize: 0,
    reloadTime: 0,
    projectileSpeed: 46,
    range: 36,
    pellets: 1,
    spreadRad: 0.012,
    splashRadius: 0,
    colorHex: 0x4dff9b,
    muzzleOffset: [0, 0, 0.22],
    handMode: "left_bow",
    scale: 1.0,
  },
  {
    id: "cleric_staff",
    name: "Sun Cleric Staff",
    shortName: "Staff",
    slot: "secondary",
    keyHint: "9",
    modelUrl: assetUrl("/models/weapons/cleric_staff.glb"),
    fireStyle: "staff_orb",
    damage: 52,
    fireRate: 1.8,
    magSize: 0,
    reloadTime: 0,
    projectileSpeed: 26,
    range: 30,
    pellets: 1,
    spreadRad: 0.015,
    splashRadius: 3.6,
    colorHex: 0xffc845,
    muzzleOffset: [0, 0.78, 0.12],
    handMode: "right_staff",
    scale: 0.96,
  },
];

export const WEAPON_BY_ID: Record<WeaponId, WeaponDef> = WEAPONS.reduce(
  (acc, w) => {
    acc[w.id] = w;
    return acc;
  },
  {} as Record<WeaponId, WeaponDef>,
);

export const PRIMARY_WEAPONS = WEAPONS.filter((w) => w.slot === "primary");
export const SECONDARY_WEAPONS = WEAPONS.filter((w) => w.slot === "secondary");
