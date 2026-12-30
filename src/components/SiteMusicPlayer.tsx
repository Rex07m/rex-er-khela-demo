import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { assetUrl } from "../lib/assetUrl";
import "../styles/music-player.css";

interface SiteMusicPlayerProps {
  /** Temporarily pauses website theme music while the 3D Creator Arena game is open */
  suspended?: boolean;
}

const THEME_SONG_URL = assetUrl("/assets/rex-theme-song.mp3");
const DEFAULT_VOLUME = 0.44;

export function SiteMusicPlayer({ suspended = false }: SiteMusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const userPausedRef = useRef(false);
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;

  const [isPlaying, setIsPlaying] = useState(false);
  const [awaitingGesture, setAwaitingGesture] = useState(false);

  const tryStartPlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || userPausedRef.current || suspendedRef.current) return;
    audio.volume = DEFAULT_VOLUME;
    audio.loop = true;
    try {
      await audio.play();
      setIsPlaying(true);
      setAwaitingGesture(false);
    } catch {
      // Browser autoplay policy blocked unmuted playback before first user gesture
      setIsPlaying(false);
      setAwaitingGesture(true);
    }
  }, []);

  // Attempt immediate loop playback whenever the website opens + unlock seamlessly on first interaction
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = DEFAULT_VOLUME;
    audio.loop = true;

    const onPlay = () => {
      setIsPlaying(true);
      setAwaitingGesture(false);
    };
    const onPause = () => {
      setIsPlaying(false);
    };

    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    void tryStartPlayback();

    const unlockOnGesture = (evt: Event) => {
      if (userPausedRef.current || suspendedRef.current) return;
      // Don't hijack a direct click on the Pause/Play button itself
      if (evt.target instanceof Node && buttonRef.current?.contains(evt.target)) return;
      if (audio.paused) {
        void tryStartPlayback();
      }
    };

    window.addEventListener("pointerdown", unlockOnGesture, { capture: true, passive: true });
    window.addEventListener("keydown", unlockOnGesture, { capture: true, passive: true });
    window.addEventListener("touchstart", unlockOnGesture, { capture: true, passive: true });

    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      window.removeEventListener("pointerdown", unlockOnGesture, { capture: true });
      window.removeEventListener("keydown", unlockOnGesture, { capture: true });
      window.removeEventListener("touchstart", unlockOnGesture, { capture: true });
    };
  }, [tryStartPlayback]);

  // Pause cleanly while 3D Creator Arena is open, and resume automatically on exit if user didn't pause
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (suspended) {
      if (!audio.paused) {
        audio.pause();
      }
    } else if (!userPausedRef.current) {
      void tryStartPlayback();
    }
  }, [suspended, tryStartPlayback]);

  const handleToggle = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audio.paused) {
      userPausedRef.current = true;
      audio.pause();
      setIsPlaying(false);
      setAwaitingGesture(false);
    } else {
      userPausedRef.current = false;
      void tryStartPlayback();
    }
  };

  if (suspended) {
    return (
      <audio
        ref={audioRef}
        src={THEME_SONG_URL}
        loop
        preload="auto"
        aria-hidden="true"
      />
    );
  }

  return (
    <>
      <audio
        ref={audioRef}
        src={THEME_SONG_URL}
        loop
        preload="auto"
        aria-hidden="true"
      />
      <div className="site-music-dock" role="region" aria-label="Background music player">
        <button
          ref={buttonRef}
          type="button"
          className={`site-music-btn${isPlaying ? " is-playing" : ""}`}
          onClick={handleToggle}
          aria-pressed={!isPlaying}
          aria-label={isPlaying ? "Pause Song" : "Play Song"}
          title={
            isPlaying
              ? "Pause REX ER KHELA theme song"
              : awaitingGesture
                ? "Click to play REX ER KHELA theme song"
                : "Play REX ER KHELA theme song"
          }
        >
          <span className="site-music-icon" aria-hidden="true">
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </span>
          <span className="site-music-eq" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="site-music-label">
            {isPlaying ? "Pause Song" : "Play Song"}
          </span>
        </button>
      </div>
    </>
  );
}
