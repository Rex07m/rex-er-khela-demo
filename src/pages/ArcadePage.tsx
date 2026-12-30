import { Link } from "react-router-dom";
import { ArrowUpRight, Gamepad2 } from "lucide-react";
import { PageShellMotion, RevealBlock } from "@/components/MotionPrimitives";
import { Canvas3DPolyhedron, FloatingCube3D, FloatingOrb3D } from "@/components/Shapes3D";
import { Rex3DShooter } from "@/components/Rex3DShooter";
import "@/styles/arcade-game.css";

export function ArcadePage() {
  return (
    <PageShellMotion>
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="relative mb-10 flex flex-col justify-between gap-6 rounded-[30px] border border-[var(--border-glass)] bg-[var(--bg-surface)]/85 p-7 sm:p-10 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <span className="font-mono-tech inline-flex items-center gap-2 rounded-full bg-[var(--accent-red-soft)] px-3.5 py-1 text-xs text-[var(--accent-red-text)] uppercase">
              <Gamepad2 className="h-3.5 w-3.5" /> REX 3D SHOOTER ARENA
            </span>
            <h1 className="font-display mt-3 text-4xl font-bold sm:text-5xl">
              Pilot Your <span className="text-[var(--accent-red-text)]">3D Blender REX Hero</span>
            </h1>
            <p className="mt-3 text-base text-[var(--text-body)]">
              Steer your Blender-crafted 3D REX character down the cyber runway, jump over 3D
              crimson laser hurdles, clear escalating infinite levels, and finish #1 on the{" "}
              <strong className="text-[var(--bg-cream)]">Weekly Tournament</strong> to win a{" "}
              <strong className="text-[var(--accent-amber)]">50% OFF Partner Plan Coupon!</strong>
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/partnerships#inquiry" className="btn-3d-red">
                Sponsor a Gaming Event <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link to="/portfolio" className="btn-3d-cream">
                View Reels Portfolio
              </Link>
            </div>
          </div>

          <div className="relative flex items-center justify-center gap-5 self-center">
            <FloatingOrb3D size={46} variant="red" />
            <Canvas3DPolyhedron size={150} />
            <FloatingCube3D />
          </div>
        </div>

        <RevealBlock>
          <Rex3DShooter />
        </RevealBlock>
      </div>
    </PageShellMotion>
  );
}
