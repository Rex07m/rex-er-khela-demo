import { assetUrl } from "../lib/assetUrl";
import type { GameSettings } from "./settingsStore";
import type { WeaponId } from "./weaponsData";

type SoundKey =
  | "sniper_shoot"
  | "sword_slash"
  | "staff_cast"
  | "weapon_equip"
  | "pistol_shoot"
  | "shotgun_shoot"
  | "claymore_equip"
  | "rifle_burst"
  | "footsteps";

export type MovementGait = "idle" | "crouch" | "walk" | "run";

const SOUND_URLS: Record<SoundKey, string> = {
  sniper_shoot: "/audio/sniper_shoot.mp3",
  sword_slash: "/audio/sword_slash.mp3",
  staff_cast: "/audio/staff_cast.mp3",
  weapon_equip: "/audio/weapon_equip.mp3",
  pistol_shoot: "/audio/pistol_shoot.mp3",
  shotgun_shoot: "/audio/shotgun_shoot.mp3",
  claymore_equip: "/audio/claymore_equip.mp3",
  rifle_burst: "/audio/rifle_burst.mp3",
  footsteps: "/audio/footsteps.mp3",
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
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private readonly buffers = new Map<SoundKey, AudioBuffer>();
  private readonly pendingTimers: number[] = [];

  private sfxVolume = 0.82;
  private musicVolume = 0.42;
  private sfxMuted = false;
  private musicMuted = false;
  private disposed = false;

  private footstepSource: AudioBufferSourceNode | null = null;
  private footstepGain: GainNode | null = null;
  private currentGait: MovementGait = "idle";

  private musicIntervalId: number | null = null;
  private musicStep = 0;

  // Dedicated streaming HTMLAudioElement for the looping Starting Lobby Song (zero mobile RAM bloat!)
  private lobbyAudio: HTMLAudioElement | null = null;
  private lobbyMusicWanted = false;
  private lobbyUnlockBound = false;

  constructor(settings: GameSettings) {
    this.applySettings(settings);
    this.initLobbyAudio();
  }

  private initLobbyAudio(): void {
    if (typeof Audio === "undefined" || this.lobbyAudio) return;
    const el = new Audio(assetUrl("/audio/lobby_song.mp3"));
    el.loop = true;
    el.preload = "auto";
    el.volume = this.musicMuted ? 0 : this.musicVolume;
    el.muted = this.musicMuted;
    this.lobbyAudio = el;
  }

  private readonly onLobbyGestureUnlock = (): void => {
    if (!this.lobbyMusicWanted || this.disposed) return;
    this.tryPlayLobbyAudio();
  };

  private tryPlayLobbyAudio(): void {
    if (!this.lobbyAudio || this.disposed || !this.lobbyMusicWanted) return;
    this.lobbyAudio.volume = this.musicMuted ? 0 : Math.max(0, Math.min(1, this.musicVolume));
    this.lobbyAudio.muted = this.musicMuted;
    const p = this.lobbyAudio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        if (this.lobbyUnlockBound) {
          this.lobbyUnlockBound = false;
          window.removeEventListener("pointerdown", this.onLobbyGestureUnlock);
          window.removeEventListener("keydown", this.onLobbyGestureUnlock);
        }
      }).catch(() => {
        if (!this.lobbyUnlockBound && !this.disposed) {
          this.lobbyUnlockBound = true;
          window.addEventListener("pointerdown", this.onLobbyGestureUnlock, { passive: true });
          window.addEventListener("keydown", this.onLobbyGestureUnlock, { passive: true });
        }
      });
    }
  }

  setLobbyMusicActive(active: boolean): void {
    this.lobbyMusicWanted = active;
    if (!this.lobbyAudio) this.initLobbyAudio();
    if (!this.lobbyAudio) return;

    if (active && !this.disposed) {
      this.tryPlayLobbyAudio();
    } else {
      try {
        this.lobbyAudio.pause();
        this.lobbyAudio.currentTime = 0;
      } catch {
        // Ignore pause guard
      }
      if (this.lobbyUnlockBound) {
        this.lobbyUnlockBound = false;
        window.removeEventListener("pointerdown", this.onLobbyGestureUnlock);
        window.removeEventListener("keydown", this.onLobbyGestureUnlock);
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxMuted ? 0 : this.sfxVolume;
      this.sfxGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : this.musicVolume;
      this.musicGain.connect(this.ctx.destination);

      this.startAmbientMusicLoop();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  applySettings(settings: GameSettings): void {
    this.sfxVolume = settings.sfxVolume;
    this.musicVolume = settings.musicVolume;
    this.sfxMuted = settings.sfxMuted;
    this.musicMuted = settings.musicMuted;

    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxMuted ? 0 : this.sfxVolume, this.ctx.currentTime, 0.025);
    }
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : this.musicVolume, this.ctx.currentTime, 0.04);
    }
    if (this.lobbyAudio) {
      this.lobbyAudio.volume = this.musicMuted ? 0 : Math.max(0, Math.min(1, this.musicVolume));
      this.lobbyAudio.muted = this.musicMuted;
      if (this.lobbyMusicWanted && !this.musicMuted && this.lobbyAudio.paused) {
        this.tryPlayLobbyAudio();
      }
    }
  }

  async loadAll(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const entries = Object.entries(SOUND_URLS) as Array<[SoundKey, string]>;
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(assetUrl(url));
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (this.disposed) return;
          const decoded = await ctx.decodeAudioData(arr);
          if (!this.disposed) {
            this.buffers.set(key, decoded);
          }
        } catch {
          // Non-fatal audio decode guard
        }
      }),
    );
  }

  unlock(): void {
    this.ensureContext();
  }

  private startAmbientMusicLoop(): void {
    if (this.musicIntervalId !== null) return;
    const bassNotes = [110, 110, 87.31, 87.31, 130.81, 130.81, 98.0, 98.0];
    const arpNotes = [220, 261.63, 329.63, 261.63, 174.61, 220, 261.63, 329.63];

    this.musicIntervalId = window.setInterval(() => {
      if (
        this.disposed ||
        this.lobbyMusicWanted ||
        this.musicMuted ||
        this.musicVolume <= 0.01 ||
        !this.ctx ||
        !this.musicGain
      ) {
        return;
      }
      if (this.ctx.state !== "running") return;

      const now = this.ctx.currentTime;
      const idx = this.musicStep % bassNotes.length;
      this.musicStep += 1;

      const bassOsc = this.ctx.createOscillator();
      const bassFilter = this.ctx.createBiquadFilter();
      const bassEnv = this.ctx.createGain();
      bassOsc.type = "sawtooth";
      bassOsc.frequency.setValueAtTime(bassNotes[idx] * 0.5, now);
      bassFilter.type = "lowpass";
      bassFilter.frequency.setValueAtTime(220, now);
      bassEnv.gain.setValueAtTime(0.0001, now);
      bassEnv.gain.exponentialRampToValueAtTime(0.14, now + 0.08);
      bassEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      bassOsc.connect(bassFilter);
      bassFilter.connect(bassEnv);
      bassEnv.connect(this.musicGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.65);

      if (this.musicStep % 2 === 0) {
        const padOsc = this.ctx.createOscillator();
        const padEnv = this.ctx.createGain();
        padOsc.type = "triangle";
        padOsc.frequency.setValueAtTime(arpNotes[idx], now);
        padEnv.gain.setValueAtTime(0.0001, now);
        padEnv.gain.exponentialRampToValueAtTime(0.055, now + 0.12);
        padEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
        padOsc.connect(padEnv);
        padEnv.connect(this.musicGain);
        padOsc.start(now);
        padOsc.stop(now + 1.0);
      }
    }, 680);
  }

  updateFootsteps(gait: MovementGait): void {
    if (this.disposed) return;
    if (gait === this.currentGait && (gait === "idle" || this.footstepSource !== null)) {
      return;
    }
    this.currentGait = gait;

    if (gait === "idle" || this.sfxMuted) {
      if (this.footstepGain && this.ctx) {
        this.footstepGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
      }
      if (this.footstepSource) {
        try {
          this.footstepSource.stop();
        } catch {
          // Already stopped
        }
        this.footstepSource = null;
        this.footstepGain = null;
      }
      return;
    }

    const ctx = this.ensureContext();
    const buf = this.buffers.get("footsteps");
    if (!ctx || !this.sfxGain || !buf) return;

    const rate = gait === "run" ? 1.24 : gait === "crouch" ? 0.62 : 0.86;
    const vol = gait === "run" ? 0.68 : gait === "crouch" ? 0.26 : 0.46;

    if (!this.footstepSource || !this.footstepGain) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = 0.05;
      src.loopEnd = Math.max(0.5, buf.duration - 0.12);
      src.playbackRate.value = rate;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.08);
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(0, Math.random() * Math.max(0.1, buf.duration * 0.5));

      this.footstepSource = src;
      this.footstepGain = gain;
    } else {
      this.footstepSource.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.05);
      this.footstepGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.05);
    }
  }

  private playBuffer(key: SoundKey, opts: PlayOptions = {}): void {
    if (this.sfxMuted || this.disposed) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const buf = this.buffers.get(key);
    if (!buf) return;

    const fireNow = () => {
      if (this.sfxMuted || this.disposed || !this.ctx || !this.sfxGain) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const jitter = opts.jitter ?? 0.04;
      const baseRate = opts.rate ?? 1;
      src.playbackRate.value = Math.max(0.4, baseRate + (Math.random() - 0.5) * 2 * jitter);

      const gain = this.ctx.createGain();
      gain.gain.value = opts.volume ?? 0.75;
      src.connect(gain);
      gain.connect(this.sfxGain);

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
        this.playBuffer("rifle_burst", { offset: 0.04, duration: 0.45, volume: 0.65, rate: 1.04, jitter: 0.05 });
        break;
      case "assault_ak":
        this.playBuffer("rifle_burst", { offset: 1.02, duration: 0.52, volume: 0.72, rate: 0.9, jitter: 0.04 });
        break;
      case "scar_l":
        this.playBuffer("rifle_burst", { offset: 0.48, duration: 0.46, volume: 0.68, rate: 0.97, jitter: 0.04 });
        break;
      case "smg":
        this.playBuffer("rifle_burst", { offset: 4.18, duration: 0.22, volume: 0.54, rate: 1.16, jitter: 0.06 });
        break;
      case "shotgun":
        this.playBuffer("shotgun_shoot", { volume: 0.85, rate: 1.0, jitter: 0.03 });
        this.playBuffer("weapon_equip", { volume: 0.48, rate: 1.12, jitter: 0.03, delay: 0.28 });
        break;
      case "sniper":
        this.playBuffer("sniper_shoot", { volume: 0.9, rate: 1.0, jitter: 0.02 });
        break;
      case "pistol":
        this.playBuffer("pistol_shoot", { volume: 0.8, rate: 0.94, jitter: 0.04 });
        break;
      case "g18":
        this.playBuffer("pistol_shoot", { volume: 0.6, rate: 1.22, jitter: 0.06 });
        break;
      case "combat_knife":
        this.playBuffer("sword_slash", { volume: 0.68, rate: 1.38, jitter: 0.06 });
        break;
      case "frying_pan":
        this.playBuffer("claymore_equip", { offset: 0.05, duration: 0.42, volume: 0.78, rate: 1.48, jitter: 0.05 });
        break;
      case "fire_axe":
        this.playBuffer("sword_slash", { volume: 0.88, rate: 0.78, jitter: 0.04 });
        break;
      case "claymore":
        this.playBuffer("sword_slash", { volume: 0.82, rate: 0.96, jitter: 0.05 });
        break;
    }
  }

  playWeaponEquip(id: WeaponId): void {
    if (id === "claymore" || id === "fire_axe" || id === "combat_knife" || id === "frying_pan") {
      this.playBuffer("claymore_equip", { offset: 0, duration: 1.0, volume: 0.55, rate: 1.08, jitter: 0.04 });
    } else {
      this.playBuffer("weapon_equip", { volume: 0.48, rate: 1.14, jitter: 0.04 });
    }
  }

  playScopeToggle(opening: boolean): void {
    this.playBuffer("weapon_equip", { offset: 0.02, duration: 0.12, volume: 0.28, rate: opening ? 1.55 : 1.22, jitter: 0.02 });
  }

  playDryClick(): void {
    this.playBuffer("weapon_equip", { offset: 0.01, duration: 0.09, volume: 0.4, rate: 1.85, jitter: 0.03 });
  }

  playDodge(): void {
    this.playBuffer("sword_slash", { offset: 0.04, duration: 0.34, volume: 0.48, rate: 1.28, jitter: 0.05 });
  }

  playReload(reloadDurationSec: number, weaponId: WeaponId): void {
    if (weaponId === "pistol" || weaponId === "g18" || weaponId === "smg") {
      this.playBuffer("weapon_equip", { volume: 0.74, rate: 1.06, jitter: 0.03 });
      return;
    }
    this.playBuffer("weapon_equip", { volume: 0.72, rate: 0.92, jitter: 0.03 });
    this.playBuffer("weapon_equip", {
      volume: 0.78,
      rate: 1.08,
      jitter: 0.03,
      delay: Math.max(0.32, reloadDurationSec * 0.46),
    });
  }

  playJump(): void {
    this.playBuffer("footsteps", { offset: 0.12, duration: 0.22, volume: 0.45, rate: 1.35, jitter: 0.05 });
  }

  playLand(): void {
    this.playBuffer("footsteps", { offset: 0.42, duration: 0.28, volume: 0.62, rate: 0.78, jitter: 0.04 });
  }

  playEnemyShot(isBoss: boolean): void {
    if (isBoss) {
      this.playBuffer("sniper_shoot", { offset: 0, duration: 0.9, volume: 0.48, rate: 0.62, jitter: 0.04 });
    } else {
      this.playBuffer("pistol_shoot", { volume: 0.34, rate: 0.86, jitter: 0.06 });
    }
  }

  playEnemyMelee(isBoss: boolean): void {
    if (isBoss) {
      this.playBuffer("shotgun_shoot", { volume: 0.72, rate: 0.56, jitter: 0.04 });
    } else {
      this.playBuffer("sword_slash", { volume: 0.55, rate: 0.88, jitter: 0.05 });
    }
  }

  playHitConfirm(isBossKill = false): void {
    if (isBossKill) {
      this.playBuffer("sniper_shoot", { volume: 0.65, rate: 0.65, jitter: 0.02 });
      this.playBuffer("claymore_equip", { offset: 0, duration: 1.6, volume: 0.48, rate: 1.15, delay: 0.15 });
    } else {
      this.playBuffer("staff_cast", { offset: 0, duration: 0.24, volume: 0.26, rate: 1.5, jitter: 0.08 });
    }
  }

  playPickup(kind: "medkit" | "cash" | "chest" | "ammo"): void {
    if (this.sfxMuted || this.disposed) return;
    if (kind === "ammo") {
      this.playBuffer("weapon_equip", { volume: 0.68, rate: 1.24, jitter: 0.03 });
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const notes =
      kind === "chest" ? [523.25, 659.25, 783.99, 1046.5] : kind === "cash" ? [659.25, 880] : [440, 587.33, 698.46];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "chest" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.075);
      gain.gain.setValueAtTime(0.001, now + i * 0.075);
      gain.gain.exponentialRampToValueAtTime(kind === "chest" ? 0.22 : 0.14, now + i * 0.075 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.075 + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.3);
    });
  }

  playPlayerHurt(): void {
    this.playBuffer("sword_slash", { offset: 0, duration: 0.4, volume: 0.52, rate: 0.68, jitter: 0.05 });
  }

  dispose(): void {
    this.disposed = true;
    this.setLobbyMusicActive(false);
    if (this.lobbyAudio) {
      this.lobbyAudio.src = "";
      this.lobbyAudio = null;
    }
    this.updateFootsteps("idle");
    if (this.musicIntervalId !== null) {
      window.clearInterval(this.musicIntervalId);
      this.musicIntervalId = null;
    }
    for (const id of this.pendingTimers) {
      window.clearTimeout(id);
    }
    this.pendingTimers.length = 0;
    this.buffers.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.sfxGain = null;
    this.musicGain = null;
  }
}
