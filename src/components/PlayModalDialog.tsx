import { Gamepad2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { SiteContent } from "../types/content";

interface PlayModalDialogProps {
  open: boolean;
  game: SiteContent["game"];
  onClose: () => void;
}

export function PlayModalDialog({ open, game, onClose }: PlayModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without native dialog closedby support
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="rex-dialog"
      aria-labelledby="play-dialog-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="rex-dialog-inner">
        <div className="rex-dialog-head">
          <div>
            <span className="eyebrow" style={{ marginBottom: "0.5rem" }}>
              <Gamepad2 size={14} aria-hidden="true" />
              On-Demand 3D Arena
            </span>
            <h1 id="play-dialog-title" className="rex-dialog-title">
              {game.title}
            </h1>
          </div>
          <form method="dialog">
            <button
              type="submit"
              className="mobile-menu-btn"
              aria-label="Close game preview dialog"
              autoFocus
            >
              <X size={20} aria-hidden="true" />
            </button>
          </form>
        </div>

        <p style={{ margin: "0 0 1.25rem", color: "var(--text-secondary)" }}>
          {game.phase1Notice}
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", justifyContent: "flex-end" }}>
          <form method="dialog">
            <button type="submit" className="btn btn-primary">
              Back to Media Kit
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
