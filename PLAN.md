# REX ER KHELA — 3D Portfolio, Media Kit & Creator Arena Build Plan (`PLAN.md`)

> **Goal:** Upgrade the copied draft (`rex-er-khela-v2`) into a fast, mobile-first, free-to-host Instagram creator portfolio and brand media kit featuring interactive 3D hero shapes with Rapier physics, smooth GSAP + Lenis scroll choreography, single-file `content.json` editing, and a lazy-loaded 3D third-person arena shooter starring REX's own 3D character (`public/models/hero.glb`).

---

## 1. Audit of Existing Draft: What to Keep vs. Replace

### Keep & Reuse
| Existing Item | Why Keep It |
| --- | --- |
| `my-assets/character-front.jpg` & `character-turnaround-sheet.jpg` | Clear, consistent visual reference for REX (curly black hair, thin glasses, trimmed beard, crimson hoodie with white gamepad emblem, dark cargo joggers, red/white/black sneakers). |
| `public/assets/rex-creator-optimized.jpg`, `rex-creator-favicon.jpg`, `rex-og.png` | Verified creator photos and social preview imagery (will be converted to WebP during optimization). |
| Real verified brand copy, packages, and dated metrics from `server/db.ts` (summarized in `my-assets/brand-notes.md`) | Genuine creator identity (`Pritam Das`, `REX ER KHELA · রেক্স এর খেলা`, `@rexerkhela`), dated Instagram/YouTube snapshots, and service tiers. Everything will move cleanly into `public/content.json`. |
| Core build toolchain: `Vite`, `TypeScript`, `React`, `Tailwind CSS`, `Three.js`, `lucide-react` | Solid, modern, zero-cost open-source foundation. |
| Font stack in `index.html` (`Space Grotesk`, `Plus Jakarta Sans`, `Noto Sans Bengali`, `JetBrains Mono`) | Crisp bilingual English + Bengali branding with readable numeric stat display. |

### Replace / Simplify / Upgrade
| Existing Item | Problem in Draft | What Replaces It |
| --- | --- | --- |
| `server/` (Express + SQLite) & `admin-app/` | Requires a running Node server; cannot deploy directly for free on static **Cloudflare Pages** (`dist/`), and duplicates content across DB seed + UI. | **Single static `content.json`** for all text, stats, gallery links, brand work, and services, paired with **Web3Forms or Formspree (free tier)** for the brand Contact form. Zero backend needed, 100% free hosting on Cloudflare Pages! |
| `vite.config.ts` (`outDir: "dist-client"`) | Cloudflare Pages guide expects output folder `dist`. | Standardize `vite.config.ts` to build cleanly into **`dist/`** with dynamic chunk splitting for the 3D game. |
| `framer-motion` + static `Shapes3D.tsx` | Adds bundle overhead without true 3D physics or scroll-linked 3D camera motion. | **GSAP (`ScrollTrigger`) + Lenis** for silky scroll choreography + **Three.js + Rapier (`@dimforge/rapier3d-compat`)** for glossy floating 3D objects you can grab, throw, and bounce! |
| Monolithic `src/components/Rex3DShooter.tsx` (~1,559 lines) | Loaded eagerly inside the main app bundle (`1.19 MB` JS!), fixed-lane runner rather than a third-person Creator Arena shooter, and lacks object pooling & mobile twin-stick touch controls. | **Lazy-loaded modular `src/game/`** (zero bytes downloaded until the visitor clicks **PLAY**), true third-person Creator Arena with cartoon robots/glitch monsters, WASD/mouse + mobile joystick/aim/fire, object pooling, animation blending, and complete WebGL memory disposal on Exit. |
| `public/models/rex-character.glb` (`2.35 MB` early version) | Missing full animation set (`idle`, `run`, `shoot`, `reload`, `hit`, `death`, `dance`) and needs cleaner stylized character polish matching `my-assets/character-front.jpg`. | New **`public/models/hero.glb`** (`< 5 MB`, Draco/Meshopt compressed) built via Blender + rigged/animated with all 7 required game animations and visually approved from front & side views. |
| Multi-page routing (`AccountPage`, `ArcadePage`, etc.) | Brands had to click across multiple tabs to see stats, media kit, and contact form. | **Cohesive single-page scrollable media kit** with top sticky navigation jumping cleanly to every section (`Hero`, `About`, `Audience Stats`, `Content Gallery`, `Brand Work`, `Services`, `Contact`, plus prominent **PLAY** & **Download Media Kit** CTAs) so brands reach stats and contact immediately without playing. |

---

## 2. Target Folder Structure

```text
rex-er-khela-v2/
├── PLAN.md                      # This master architecture & phase plan
├── AGENTS.md                    # Strict project rules (created in Step 4)
├── index.html                   # Meta tags, OG tags, fonts, root mount
├── package.json                 # Free OSS dependencies only (Vite, Three, Rapier, GSAP, Lenis)
├── vite.config.ts               # Builds static site to dist/ with game code-splitting
├── my-assets/                   # Original reference photos & brand-notes.md (not shipped raw)
├── public/
│   ├── content.json             # SINGLE SOURCE OF TRUTH for all text, stats, links & packages
│   ├── media-kit.pdf            # Clean downloadable media kit PDF
│   ├── assets/                  # Optimized WebP creator photos, gallery thumbs & OG preview
│   ├── audio/                   # Free local SFX & music (CC0 / verified license, Phase 4)
│   └── models/
│       └── hero.glb             # Rigged & animated REX 3D character (< 5 MB)
└── src/
    ├── main.tsx                 # App bootstrap + Lenis smooth scroll + reduced-motion guard
    ├── App.tsx                  # Page layout + lazy game modal trigger (loads game only on PLAY)
    ├── types/
    │   └── content.ts           # TypeScript interfaces matching public/content.json
    ├── lib/
    │   ├── loadContent.ts       # Fetches & validates content.json
    │   └── deviceCaps.ts        # WebGL capability, reduced-motion, mobile/quality tier checks
    ├── styles/
    │   ├── tokens.css           # Dark cinematic palette, glass variables, typography scale
    │   ├── base.css             # Reset, Lenis integration, accessibility, responsive grid
    │   ├── sections.css         # Section layouts, 3D tilt cards, stat counters & charts
    │   └── game-ui.css          # Game HUD, mobile virtual joystick, pause/win overlays
    ├── components/
    │   ├── Navbar.tsx           # Sticky glass nav: quick jump to Stats, Contact, Media Kit, PLAY
    │   ├── HeroSection.tsx      # Bold headline, creator intro, Contact / Media Kit / PLAY CTAs
    │   ├── AboutSection.tsx     # Creator story, niche pillars, Bengali + English identity
    │   ├── StatsSection.tsx     # Animated counters & charts from content.json (dated, real only)
    │   ├── GallerySection.tsx   # 3D-tilting Instagram post/reel cards opening real IG URLs
    │   ├── BrandWorkSection.tsx # Past work / collaboration format blueprints (real only)
    │   ├── ServicesSection.tsx  # Packages, optional INR rates & custom campaign selector
    │   ├── ContactSection.tsx   # Free Web3Forms / Formspree form + direct email & socials
    │   └── MediaKitModal.tsx    # Clean one-click "Download media kit" PDF trigger
    ├── scene/                   # Always-lightweight 3D background & interactive physics hero
    │   ├── HeroSceneManager.ts  # Three.js renderer (capped DPR <= 1.5 mobile), resize, disposal
    │   ├── GlossyShapes.ts      # Floating glossy stylized 3D shapes reacting to pointer & tilt
    │   ├── RapierPlayground.ts  # Rapier physics world: grab, throw & bounce without blocking scroll
    │   └── ScrollCamera.ts      # GSAP ScrollTrigger camera flight synced to page sections
    └── game/                    # LAZY-LOADED ONLY WHEN VISITOR PRESSES PLAY!
        ├── GameOverlay.tsx      # Dynamic import shell, loading bar, HUD, Exit + cleanup
        ├── ArenaEngine.ts       # Main Three.js game loop, fixed timestep, auto quality scaler
        ├── HeroController.ts    # Loads hero.glb, AnimationMixer blending (7 clips), follow cam
        ├── InputController.ts   # Desktop WASD/mouse + Mobile left joystick / right aim / fire
        ├── CombatPool.ts        # Object pools for projectiles, muzzle/hit VFX & enemy entities
        ├── EnemyAI.ts           # Cartoon robots & glitch monsters (1 type in P3 -> 3 + boss P4)
        ├── WaveDirector.ts      # Progressive waves & 3 weapon pickups (Phase 4)
        └── AudioManager.ts      # Local Web Audio SFX/music + mute button (Phase 4)
```

---

## 3. Visual Style Guide

- **Mood & Aesthetic:** Dark cinematic esports & creator studio — sleek obsidian surfaces illuminated by glossy neon-crimson highlights and frosted glass cards, pairing REX's signature red hoodie & gaming culture with an agency-ready brand media kit.
- **Color Palette:**
  - Background Void: `#08070C` / Deep Charcoal `#111018`
  - Glass Panel Surface: `rgba(20, 18, 30, 0.62)` with `backdrop-filter: blur(16px)` and `1px solid rgba(255, 255, 255, 0.10)` border
  - Primary Accent (REX Crimson): `#FF2A42` (glow `#FF2A4244`)
  - Secondary Accent (Neon Cyan): `#2CE6FF` (charts, interactive focus, HUD accents)
  - Warm Highlight (Cream Gold): `#FAF2E1` (high-contrast display headings & badges)
  - Body Text: `#E6E2EC` / Muted Meta: `#9A94A8`
- **Typography:**
  - Display Headlines: `Space Grotesk` (Bold, tight tracking, responsive `clamp()`) + `Noto Sans Bengali` (`রেক্স এর খেলা`)
  - UI & Body Copy: `Plus Jakarta Sans` (clean legibility on mobile)
  - Stat Counters & HUD Numbers: `JetBrains Mono` (`tabular-nums` so animated counters never jitter)
- **Motion, Mobile & Performance Rules:**
  - **Mobile-first FPS targets:** 60 fps on desktop, >= 30 fps on mid-range phones (`devicePixelRatio` capped at `1.5` on mobile, shadow map disabled or `512px` on low-tier GPUs, automatic quality downscaling).
  - **Touch-safe dragging:** Only captures pointer drag when the finger hits an interactive 3D Rapier object (`raycast hit`); touching anywhere else lets native/Lenis vertical scrolling flow uninterrupted.
  - **Phone Tilt:** Behind an explicit user-triggered "Enable Motion" button on iOS/Android (`DeviceOrientationEvent.requestPermission()`).
  - **Graceful Fallbacks:** Honors `prefers-reduced-motion: reduce` (disables float/shake/camera swoops) and renders a sleek static dark-gradient + 2D showcase fallback if WebGL is unavailable.
- **Data Integrity Rule:** Every displayed stat shows its exact date (`24 Aug – 24 Nov 2026`, `27 Dec 2026`, etc.), and any `TBD` Insights fields (Reach, Saves, Age/Gender/Cities) stay cleanly hidden or labelled as pending until real numbers are entered in `public/content.json`.

---

## 4. Phased Build Plan (One Testable Phase at a Time)

### Phase 0 — Project Rules & Git Safety (Step 4 / Prompt 2)
- Initialize Git inside `rex-er-khela-v2` with an initial baseline commit.
- Create `AGENTS.md` enforcing one-phase-at-a-time execution, desktop + mobile browser verification, zero invented stats, asking before adding libraries, and modular code.

### Phase 1 — The 3D Portfolio & Media Kit Website (Step 5 / Prompt 3)
- Ask user approval before installing new free packages (`@dimforge/rapier3d-compat`, `gsap`, `lenis`) and removing unused Express/admin/framer-motion packages from the v2 copy.
- Create `public/content.json` populated strictly with verified creator data + clean `public/media-kit.pdf`.
- Build all 8 sections (`Hero`, `About`, `Audience Stats`, `Content Gallery`, `Brand Work`, `Services`, `Contact`, and big `PLAY` CTA) so brands reach stats, media kit download, and contact immediately.
- Implement glossy floating 3D shapes (mouse/touch/tilt reactive), Rapier grab/throw/bounce physics that never blocks mobile scroll, GSAP + Lenis scroll camera, animated counters/charts, 3D-tilting gallery cards, reduced-motion support, and WebGL fallback.
- **Verify:** Test desktop (`1440×900`) and phone (`390×844`) layouts, scrolling, drag physics, form, and zero console errors -> Git commit.

### Phase 2 — 3D REX Character (`public/models/hero.glb`) (Step 6)
- Build/adapt the stylized REX character in Blender matching `my-assets/character-front.jpg` (Option A: start from a free CC0 rigged/animated character or build/rig with `idle`, `run`, `shoot`, `reload`, `hit`, `death`, and `dance` animations).
- Present front and side renders for your visual approval before proceeding.
- Export optimized `public/models/hero.glb` under `5 MB` and test rendering & animations in Three.js -> Git commit.

### Phase 3 — Creator Arena Game Core (Step 7 / Prompt 4)
- Build lazy-loaded `src/game/` (loaded dynamically only on pressing **PLAY**).
- Implement third-person Creator Arena starring `public/models/hero.glb`: cartoon robot enemy type #1, WASD + mouse on desktop, virtual left joystick + right aim + fire button on mobile, smooth follow camera, animation blending, reload, health, score, game over, restart, object pooling, and an **Exit** button that cleanly disposes GPU memory and returns to the site.
- **Verify:** Playtest movement, aiming, shooting, mobile touch HUD, and clean Exit memory release -> Git commit.

### Phase 4 — Game Juice & Premium Feel (Step 8 / Prompt 5)
Upgrade one item at a time, testing after each:
1. Muzzle flash, hit sparks, screen shake, slow-motion final kill.
2. Local free sound effects & background music with mute toggle.
3. Three distinct cartoon robot/glitch enemy types + 1 Arena Boss.
4. Progressive waves + 3 weapon pickups.
5. Selective bloom + soft shadows with automatic low-quality fallback.
6. Start screen, pause menu, and victory dance animation.
7. Win screen featuring **"Work with me"** CTA (scrolls to Contact) & Instagram link.

### Phase 5 — QA, Optimization & Free Launch (Steps 9 & 10 / Prompt 6)
- Strict desktop + phone QA pass across every section, link, form, and touch control.
- Compress GLB (Draco/Meshopt), resize textures, convert images to WebP + lazy-load, add 3D loading progress bar, verify zero leaks/console errors, polish SEO/OG metadata.
- Push to GitHub and guide you step-by-step to deploy for free on **Cloudflare Pages** (`npm run build`, output `dist`).
