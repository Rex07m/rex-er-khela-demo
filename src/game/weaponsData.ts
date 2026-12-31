import { assetUrl } from "../lib/assetUrl";

export type WeaponSlot = "primary" | "secondary" | "melee";
export type ActiveMatchSlot = "primary" | "secondary" | "freehand" | "melee";
export type WeaponCategory = "primary" | "sidearm" | "melee";

export type ScopeType = "none" | "reddot" | "4x" | "8x";

export type WeaponFireStyle = "bullet" | "shotgun" | "sniper" | "melee";

export type BulletCaliber = "9mm" | "556" | "762" | "sniper" | "12g" | "none";

export type WeaponId =
  | "assault_m4"
  | "assault_ak"
  | "scar_l"
  | "smg"
  | "shotgun"
  | "sniper"
  | "pistol"
  | "g18"
  | "combat_knife"
  | "frying_pan"
  | "fire_axe"
  | "claymore";

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: WeaponSlot;
  category: WeaponCategory;
  price: number; // 0 = Starter weapon owned from start
  keyHint: string;
  modelUrl: string;
  fireStyle: WeaponFireStyle;
  caliber: BulletCaliber;
  scopeType: ScopeType;
  scopeLabel: string;
  scopeOffset: [number, number, number]; // glTF top-rail mount socket
  scopeScale: number;
  zoomFov: number; // camera FOV when scoped in
  adsSensMult: number; // fine aiming multiplier when scoped in
  damage: number;
  fireRate: number; // shots per second
  magSize: number; // 0 = infinite (melee)
  reloadTime: number; // seconds
  projectileSpeed: number; // m/s
  range: number; // max meters
  pellets: number;
  spreadRad: number;
  splashRadius: number;
  colorHex: number;
  muzzleOffset: [number, number, number]; // local weapon glTF coords
  handMode: "two_hand_rifle" | "right_pistol" | "right_melee";
  scale: number;
}

export const SCOPE_URLS: Record<Exclude<ScopeType, "none">, string> = {
  reddot: assetUrl("/models/scopes/aimpoint_reddot.glb"),
  "4x": assetUrl("/models/scopes/scope_4x.glb"),
  "8x": assetUrl("/models/scopes/scope_8x.glb"),
};

export const BULLET_MODEL_URLS: Record<Exclude<BulletCaliber, "none">, string> = {
  "9mm": assetUrl("/models/bullets/bullet_9mm.glb"),
  "556": assetUrl("/models/bullets/bullet_556.glb"),
  "762": assetUrl("/models/bullets/bullet_762.glb"),
  sniper: assetUrl("/models/bullets/bullet_sniper.glb"),
  "12g": assetUrl("/models/bullets/bullet_12g.glb"),
};

export const SHOP_SUPPLIES = {
  ammoCrate: {
    id: "ammo_pack" as const,
    name: "Extra Ammo Crate",
    description: "+75 Reserve Ammo added to your 150 starting pool",
    amount: 75,
    price: 120,
    maxBonus: 450,
  },
  medkit: {
    id: "medkit_pack" as const,
    name: "Field Medikit",
    description: "Carryable +55 HP instant heal (press H or tap Medkit)",
    healAmount: 55,
    price: 150,
    maxCarry: 5,
  },
} as const;

export const WEAPONS: readonly WeaponDef[] = [
  // ==================== PRIMARY WEAPONS (NEW WEAPON PACK + 3D SCOPES) ====================
  {
    id: "assault_m4",
    name: "M4A1 Tactical",
    shortName: "M4A1",
    slot: "primary",
    category: "primary",
    price: 0,
    keyHint: "1",
    modelUrl: assetUrl("/models/weapons/assault_m4.glb"),
    fireStyle: "bullet",
    caliber: "556",
    scopeType: "4x",
    scopeLabel: "4x ACOG",
    scopeOffset: [0, 0.174, 0.09],
    scopeScale: 0.94,
    zoomFov: 19,
    adsSensMult: 0.42,
    damage: 27,
    fireRate: 8.0,
    magSize: 30,
    reloadTime: 1.45,
    projectileSpeed: 44,
    range: 66,
    pellets: 1,
    spreadRad: 0.02,
    splashRadius: 0,
    colorHex: 0xffd166,
    muzzleOffset: [0, 0.114, 0.588],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "smg",
    name: "Mini Uzi SMG",
    shortName: "Uzi",
    slot: "primary",
    category: "primary",
    price: 250,
    keyHint: "2",
    modelUrl: assetUrl("/models/weapons/smg.glb"),
    fireStyle: "bullet",
    caliber: "9mm",
    scopeType: "reddot",
    scopeLabel: "Red Dot",
    scopeOffset: [0, 0.212, 0.03],
    scopeScale: 0.8,
    zoomFov: 36,
    adsSensMult: 0.66,
    damage: 18,
    fireRate: 13.5,
    magSize: 40,
    reloadTime: 1.2,
    projectileSpeed: 40,
    range: 44,
    pellets: 1,
    spreadRad: 0.048,
    splashRadius: 0,
    colorHex: 0x2ce6ff,
    muzzleOffset: [0, 0.149, 0.273],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "assault_ak",
    name: "AK-47 Striker",
    shortName: "AK-47",
    slot: "primary",
    category: "primary",
    price: 350,
    keyHint: "3",
    modelUrl: assetUrl("/models/weapons/assault_ak.glb"),
    fireStyle: "bullet",
    caliber: "762",
    scopeType: "reddot",
    scopeLabel: "Red Dot",
    scopeOffset: [0, 0.158, 0.1],
    scopeScale: 0.95,
    zoomFov: 33,
    adsSensMult: 0.62,
    damage: 36,
    fireRate: 6.2,
    magSize: 30,
    reloadTime: 1.55,
    projectileSpeed: 44,
    range: 62,
    pellets: 1,
    spreadRad: 0.032,
    splashRadius: 0,
    colorHex: 0xff6b35,
    muzzleOffset: [0, 0.172, 0.616],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "shotgun",
    name: "M1014 Breacher",
    shortName: "M1014",
    slot: "primary",
    category: "primary",
    price: 400,
    keyHint: "4",
    modelUrl: assetUrl("/models/weapons/shotgun.glb"),
    fireStyle: "shotgun",
    caliber: "12g",
    scopeType: "reddot",
    scopeLabel: "Red Dot",
    scopeOffset: [0, 0.138, 0.1],
    scopeScale: 0.9,
    zoomFov: 38,
    adsSensMult: 0.7,
    damage: 21, // x6 pellets = 126 close burst!
    fireRate: 1.7,
    magSize: 8,
    reloadTime: 1.65,
    projectileSpeed: 36,
    range: 26,
    pellets: 6,
    spreadRad: 0.13,
    splashRadius: 0,
    colorHex: 0xff3b5c,
    muzzleOffset: [0, 0.111, 0.706],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "scar_l",
    name: "SCAR-L Carbine",
    shortName: "SCAR-L",
    slot: "primary",
    category: "primary",
    price: 500,
    keyHint: "5",
    modelUrl: assetUrl("/models/weapons/scar_l.glb"),
    fireStyle: "bullet",
    caliber: "556",
    scopeType: "4x",
    scopeLabel: "4x ACOG",
    scopeOffset: [0, 0.146, 0.1],
    scopeScale: 0.94,
    zoomFov: 19,
    adsSensMult: 0.42,
    damage: 32,
    fireRate: 7.2,
    magSize: 30,
    reloadTime: 1.48,
    projectileSpeed: 46,
    range: 70,
    pellets: 1,
    spreadRad: 0.018,
    splashRadius: 0,
    colorHex: 0xffb703,
    muzzleOffset: [0, 0.086, 0.602],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },
  {
    id: "sniper",
    name: "AWM Sniper",
    shortName: "AWM",
    slot: "primary",
    category: "primary",
    price: 700,
    keyHint: "6",
    modelUrl: assetUrl("/models/weapons/sniper.glb"),
    fireStyle: "sniper",
    caliber: "sniper",
    scopeType: "8x",
    scopeLabel: "8x Sniper",
    scopeOffset: [0, 0.112, 0.11],
    scopeScale: 1.02,
    zoomFov: 9.5,
    adsSensMult: 0.24,
    damage: 135,
    fireRate: 1.05,
    magSize: 5,
    reloadTime: 1.8,
    projectileSpeed: 74,
    range: 100,
    pellets: 1,
    spreadRad: 0.0015,
    splashRadius: 0,
    colorHex: 0x5ef2ff,
    muzzleOffset: [0, 0.027, 0.835],
    handMode: "two_hand_rifle",
    scale: 1.0,
  },

  // ==================== SIDEARMS (SECONDARY SLOT) ====================
  {
    id: "pistol",
    name: "Desert Eagle",
    shortName: "Deagle",
    slot: "secondary",
    category: "sidearm",
    price: 0,
    keyHint: "7",
    modelUrl: assetUrl("/models/weapons/pistol.glb"),
    fireStyle: "bullet",
    caliber: "9mm",
    scopeType: "reddot",
    scopeLabel: "Red Dot",
    scopeOffset: [0, 0.122, 0.04],
    scopeScale: 0.62,
    zoomFov: 36,
    adsSensMult: 0.65,
    damage: 42,
    fireRate: 3.9,
    magSize: 7,
    reloadTime: 1.0,
    projectileSpeed: 42,
    range: 48,
    pellets: 1,
    spreadRad: 0.018,
    splashRadius: 0,
    colorHex: 0xffe285,
    muzzleOffset: [0, 0.109, 0.234],
    handMode: "right_pistol",
    scale: 1.05,
  },
  {
    id: "g18",
    name: "G18 Auto",
    shortName: "G18",
    slot: "secondary",
    category: "sidearm",
    price: 300,
    keyHint: "8",
    modelUrl: assetUrl("/models/weapons/g18.glb"),
    fireStyle: "bullet",
    caliber: "9mm",
    scopeType: "reddot",
    scopeLabel: "Red Dot",
    scopeOffset: [0, 0.124, 0.035],
    scopeScale: 0.56,
    zoomFov: 38,
    adsSensMult: 0.68,
    damage: 19,
    fireRate: 10.8,
    magSize: 20,
    reloadTime: 0.98,
    projectileSpeed: 40,
    range: 38,
    pellets: 1,
    spreadRad: 0.038,
    splashRadius: 0,
    colorHex: 0x38f2ff,
    muzzleOffset: [0, 0.1, 0.195],
    handMode: "right_pistol",
    scale: 1.05,
  },

  // ==================== MELEE WEAPONS (DEDICATED EXTRA SLOT 4 · INFINITE AMMO!) ====================
  {
    id: "combat_knife",
    name: "Tactical Knife",
    shortName: "Knife",
    slot: "melee",
    category: "melee",
    price: 0,
    keyHint: "9",
    modelUrl: assetUrl("/models/weapons/combat_knife.glb"),
    fireStyle: "melee",
    caliber: "none",
    scopeType: "none",
    scopeLabel: "Melee",
    scopeOffset: [0, 0, 0],
    scopeScale: 1,
    zoomFov: 48,
    adsSensMult: 0.85,
    damage: 58,
    fireRate: 3.1,
    magSize: 0,
    reloadTime: 0,
    projectileSpeed: 22,
    range: 4.4,
    pellets: 1,
    spreadRad: 0,
    splashRadius: 1.8,
    colorHex: 0x7df9ff,
    muzzleOffset: [0, 0.36, 0.08],
    handMode: "right_melee",
    scale: 1.05,
  },
  {
    id: "frying_pan",
    name: "Iron Frying Pan",
    shortName: "Pan",
    slot: "melee",
    category: "melee",
    price: 200,
    keyHint: "0",
    modelUrl: assetUrl("/models/weapons/frying_pan.glb"),
    fireStyle: "melee",
    caliber: "none",
    scopeType: "none",
    scopeLabel: "Melee",
    scopeOffset: [0, 0, 0],
    scopeScale: 1,
    zoomFov: 48,
    adsSensMult: 0.85,
    damage: 74,
    fireRate: 2.2,
    magSize: 0,
    reloadTime: 0,
    projectileSpeed: 20,
    range: 4.9,
    pellets: 1,
    spreadRad: 0,
    splashRadius: 2.1,
    colorHex: 0xffd166,
    muzzleOffset: [0, 0.48, 0.08],
    handMode: "right_melee",
    scale: 1.05,
  },
  {
    id: "fire_axe",
    name: "Breacher Fire Axe",
    shortName: "Fire Axe",
    slot: "melee",
    category: "melee",
    price: 320,
    keyHint: "-",
    modelUrl: assetUrl("/models/weapons/fire_axe.glb"),
    fireStyle: "melee",
    caliber: "none",
    scopeType: "none",
    scopeLabel: "Melee",
    scopeOffset: [0, 0, 0],
    scopeScale: 1,
    zoomFov: 48,
    adsSensMult: 0.85,
    damage: 98,
    fireRate: 1.75,
    magSize: 0,
    reloadTime: 0,
    projectileSpeed: 20,
    range: 5.5,
    pellets: 1,
    spreadRad: 0,
    splashRadius: 2.4,
    colorHex: 0xff5a36,
    muzzleOffset: [0, 0.72, 0.1],
    handMode: "right_melee",
    scale: 1.0,
  },
  {
    id: "claymore",
    name: "Shadow Katana",
    shortName: "Katana",
    slot: "melee",
    category: "melee",
    price: 450,
    keyHint: "=",
    modelUrl: assetUrl("/models/weapons/claymore.glb"),
    fireStyle: "melee",
    caliber: "none",
    scopeType: "none",
    scopeLabel: "Melee",
    scopeOffset: [0, 0, 0],
    scopeScale: 1,
    zoomFov: 48,
    adsSensMult: 0.85,
    damage: 90,
    fireRate: 2.35,
    magSize: 0,
    reloadTime: 0,
    projectileSpeed: 22,
    range: 5.8,
    pellets: 1,
    spreadRad: 0,
    splashRadius: 2.6,
    colorHex: 0xff2a42,
    muzzleOffset: [0, 0.85, 0.12],
    handMode: "right_melee",
    scale: 1.0,
  },
];

export const STARTER_OWNED_WEAPONS: readonly WeaponId[] = ["assault_m4", "pistol", "combat_knife"];

export const WEAPON_BY_ID: Record<WeaponId, WeaponDef> = WEAPONS.reduce(
  (acc, w) => {
    acc[w.id] = w;
    return acc;
  },
  {} as Record<WeaponId, WeaponDef>,
);

export const PRIMARY_WEAPONS = WEAPONS.filter((w) => w.slot === "primary");
export const SECONDARY_WEAPONS = WEAPONS.filter((w) => w.slot === "secondary");
export const SIDEARM_WEAPONS = WEAPONS.filter((w) => w.category === "sidearm");
export const MELEE_WEAPONS = WEAPONS.filter((w) => w.slot === "melee");
