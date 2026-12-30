# AGENTS.md — Project Rules for REX ER KHELA v2

Every AI agent and contributor working in `rex-er-khela-v2` must follow these rules strictly:

1. **Follow `PLAN.md`, one phase at a time.**
   - Complete only the active phase. Wait for explicit user approval before starting the next phase or step.
2. **Verify and commit after every phase.**
   - After each phase, build and run the site, inspect it in a browser at both **desktop** (`1440×900`) and **phone** (`390×844`) viewport sizes, fix any visual or console errors, and then commit the working phase with Git.
3. **Never invent followers, stats, brands, or testimonials.**
   - All text, numbers, links, and service details must live in `public/content.json`.
   - Every displayed metric must be real and dated. Leave missing Instagram Insights fields blank/TBD until the creator provides verified numbers.
4. **Ask before adding any new library or external service.**
   - Only use free and open-source tools/libraries and free-tier static services (no paid APIs, no paid credits).
   - Always list the exact library or external service name and get user approval before installing or wiring it up.
5. **Keep code in small modules.**
   - Split UI sections (`src/components/`), 3D hero & physics (`src/scene/`), styles (`src/styles/`), and game systems (`src/game/`) into clean, small, single-responsibility files.

## Engineering Guardrails
- **Mobile-first performance:** Target 60 fps on desktop and at least 30 fps on mid-range phones. Cap pixel ratio sensibly on mobile and keep initial bundle lean.
- **Lazy-load the 3D game:** Never load `src/game/` or `public/models/hero.glb` on initial page load — load them only when the visitor clicks **Play**, and dispose WebGL resources cleanly when clicking **Exit**.
- **Accessible & resilient UX:** Dragging 3D Rapier objects must never block vertical page scrolling on phones. Respect `prefers-reduced-motion`, ask permission before enabling phone tilt, and provide a clean fallback if WebGL is unavailable.
- **Brand access first:** Brands must be able to reach Audience Stats, Download Media Kit, and the Contact button without playing the game.
- **No secrets in code:** Never commit passwords, tokens, or private keys.
