import type { WeaponId } from "./weaponsData";

type SoundKey =
  | "bow_shoot"
  | "sniper_shoot"
  | "sword_slash"
  | "staff_cast"
  | "rifle_reload"
  | "weapon_equip"
  | "pistol_shoot"
  | "shotgun_shoot"
  | "claymore_equip"
  | "rifle_burst";

const SOUND_URLS: Record<SoundKey, string> = {
  bow_shoot: "/audio/bow_shoot.mp3",
  sniper_shoot: "/audio/sniper_shoot.mp3",
  sword_slash: "/audio/sword_slash.mp3",
  staff_cast: "/audio/staff_cast.mp3",
  rifle_reload: "/audio/rifle_reload.mp3",
  weapon_equip: "/audio/weapon_equip.mp3",
  pistol_shoot: "/audio/pistol_shoot.mp3",
  shotgun_shoot: "/audio/shotgun_shoot.mp3",
  claymore_equip: "/audio/claymore_equip.mp3",
  rifle_burst: "/audio/rifle_burst.mp3",
};

interface PlayOptions {
  volume?: number;
  rate?: number;
  jitter?: number;
  offset?: number;
  duration?: number;
  delay?: number;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private readonly buffers = new Map<SoundKey, AudioBuffer>();
  private readonly pendingTimers: number[] = [];
  private muted = false;
  private disposed = false;

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.78;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  async loadAll(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const entries = Object.entries(SOUND_URLS) as Array<[SoundKey, string]>;
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (this.disposed) return;
          const decoded = await ctx.decodeAudioData(arr);
          if (!this.disposed) {
            this.buffers.set(key, decoded);
          }
        } catch {
          // Non-fatal: silently skip if a browser blocks decode before user gesture
        }
      }),
    );
  }

  unlock(): void {
    this.ensureContext();
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  private playBuffer(key: SoundKey, opts: PlayOptions = {}): void {
    if (this.muted || this.disposed) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const buf = this.buffers.get(key);
    if (!buf) return;

    const fireNow = () => {
      if (this.muted || this.disposed || !this.ctx || !this.masterGain) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const jitter = opts.jitter ?? 0.04;
      const baseRate = opts.rate ?? 1;
      src.playbackRate.value = Math.max(0.4, baseRate + (Math.random() - 0.5) * 2 * jitter);

      const gain = this.ctx.createGain();
      gain.gain.value = opts.volume ?? 0.75;
      src.connect(gain);
      gain.connect(this.masterGain);

      const offset = Math.min(opts.offset ?? 0, Math.max(0, buf.duration - 0.05));
      if (opts.duration !== undefined) {
        const dur = Math.min(opts.duration, Math.max(0.05, buf.duration - offset));
        src.start(0, offset, dur);
      } else {
        src.start(0, offset);
      }
    };

    if (opts.delay && opts.delay > 0) {
      const id = window.setTimeout(fireNow, Math.round(opts.delay * 1000));
      this.pendingTimers.push(id);
    } else {
      fireNow();
    }
  }

  playWeaponFire(id: WeaponId): void {
    switch (id) {
      case "assault_m4":
        // Crisp single rifle crack sliced from rifle_burst.mp3
        this.playBuffer("rifle_burst", { offset: 0.04, duration: 0.45, volume: 0.65, rate: 1.04, jitter: 0.05 });
        break;
      case "assault_ak":
        // Deeper heavy assault rifle shot sliced from rifle_burst.mp3
        this.playBuffer("rifle_burst", { offset: 1.02, duration: 0.52, volume: 0.72, rate: 0.90, jitter: 0.04 });
        break;
      case "smg":
        // Tight fast SMG burst crack sliced from rifle_burst.mp3
        this.playBuffer("rifle_burst", { offset: 4.18, duration: 0.22, volume: 0.54, rate: 1.16, jitter: 0.06 });
        break;
      case "shotgun":
        // Thunderous shotgun blast + tactical pump rack 0.28s later!
        this.playBuffer("shotgun_shoot", { volume: 0.85, rate: 1.0, jitter: 0.03 });
        this.playBuffer("weapon_equip", { volume: 0.48, rate: 1.12, jitter: 0.03, delay: 0.28 });
        break;
      case "sniper":
        // Massive echoing AWP marksman shot
        this.playBuffer("sniper_shoot", { volume: 0.9, rate: 1.0, jitter: 0.02 });
        break;
      case "pistol":
        // Snappy sci-fi sidearm shot
        this.playBuffer("pistol_shoot", { volume: 0.72, rate: 1.08, jitter: 0.05 });
        break;
      case "claymore":
        // Wide rushing sword cleave
        this.playBuffer("sword_slash", { volume: 0.82, rate: 0.96, jitter: 0.05 });
        break;
      case "ranger_bow":
        // Crisp bowstring release
        this.playBuffer("bow_shoot", { volume: 0.82, rate: 1.0, jitter: 0.05 });
        break;
      case "cleric_staff":
        // Radiant staff orb cast shimmer
        this.playBuffer("staff_cast", { volume: 0.82, rate: 1.02, jitter: 0.06 });
        break;
    }
  }

  playWeaponEquip(id: WeaponId): void {
    if (id === "claymore") {
      this.playBuffer("claymore_equip", { offset: 0, duration: 1.35, volume: 0.58, rate: 1.05, jitter: 0.03 });
    } else if (id === "cleric_staff") {
      this.playBuffer("staff_cast", { volume: 0.45, rate: 1.25, jitter: 0.04 });
    } else if (id === "ranger_bow") {
      this.playBuffer("bow_shoot", { volume: 0.42, rate: 1.18, jitter: 0.04 });
    } else {
      this.playBuffer("weapon_equip", { volume: 0.55, rate: 1.02, jitter: 0.04 });
    }
  }

  playReload(reloadDurationSec: number, weaponId: WeaponId): void {
    if (weaponId === "shotgun") {
      this.playBuffer("weapon_equip", { volume: 0.65, rate: 0.92, jitter: 0.03 });
      this.playBuffer("weapon_equip", { volume: 0.68, rate: 1.06, jitter: 0.03, delay: 0.55 });
      return;
    }
    const buf = this.buffers.get("rifle_reload");
    const rate = buf ? Math.max(0.8, Math.min(2.1, buf.duration / Math.max(0.7, reloadDurationSec))) : 1.1;
    this.playBuffer("rifle_reload", { volume: 0.72, rate, jitter: 0.02 });
  }

  playEnemyShot(isBoss: boolean): void {
    if (isBoss) {
      this.playBuffer("sniper_shoot", { offset: 0, duration: 0.9, volume: 0.42, rate: 0.72, jitter: 0.04 });
    } else {
      this.playBuffer("pistol_shoot", { volume: 0.34, rate: 0.86, jitter: 0.06 });
    }
  }

  playEnemyMelee(isBoss: boolean): void {
    if (isBoss) {
      this.playBuffer("claymore_equip", { offset: 0, duration: 0.95, volume: 0.58, rate: 0.78, jitter: 0.04 });
    } else {
      this.playBuffer("sword_slash", { volume: 0.55, rate: 0.88, jitter: 0.05 });
    }
  }

  playHitConfirm(isBossKill = false): void {
    if (isBossKill) {
      this.playBuffer("sniper_shoot", { volume: 0.65, rate: 0.65, jitter: 0.02 });
      this.playBuffer("claymore_equip", { offset: 0, duration: 1.6, volume: 0.48, rate: 1.15, delay: 0.15 });
    } else {
      this.playBuffer("staff_cast", { offset: 0, duration: 0.28, volume: 0.28, rate: 1.45, jitter: 0.08 });
    }
  }

  playPlayerHurt(): void {
    this.playBuffer("sword_slash", { offset: 0, duration: 0.4, volume: 0.52, rate: 0.68, jitter: 0.05 });
  }

  dispose(): void {
    this.disposed = true;
    for (const id of this.pendingTimers) {
      window.clearTimeout(id);
    }
    this.pendingTimers.length = 0;
    this.buffers.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
  }
}
