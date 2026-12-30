# REX ER KHELA (`রেক্স এর খেলা`) — 3D Creator Portfolio, Media Kit & Moon Arena Shooter

Official interactive 3D creator portfolio, verified media kit, and playable PUBG-style 3rd-person Moon Crater 3D shooter for **Pritam Das (`@rexerkhela`)**.

**Live Demo:** https://rex07m.github.io/rex-er-khela-demo/

## Highlights
- **8-Page Multi-Page Experience:** Dedicated Start (`/`), Home (`/home`), About (`/about`), Verified Stats (`/stats`), Content Gallery (`/gallery`), Brand Work (`/brand-work`), Services (`/services`), and Contact (`/contact`) routes with WebGL2 `<LiquidDrag />` page transitions.
- **Interactive Starting Page:** Logo-only `<ScrollExpand />` showcase over the extended halftone logo backdrop, drifting `<ShapeGrid />`, crimson WebGL2 `<GlowCursor />`, directional Gyroscope cursor, `<TechText />`, and looping REX theme song with Pause/Play control.
- **Interactive 3D Portfolio & Gallery:** Three.js + Rapier floating 3D shapes, `<AccordionGallery />` + flippable 3D `<TiltedCard />` Reel cards, holographic `<ProfileCard />`, `<VariableProximity />` headings, and `<RotatingText />`.
- **Lazy-Loaded 3D Moon Crater Shooter ("Creator Arena"):** Separate 3D Lobby with persistent cash bank, 5 Primary + 4 Secondary weapons with Blender-calibrated grips, 47 Mixamo animations (8-way sprints, directional crouch walks, turns, real archery draw/recoil/crouch/jump, two-phase rifle jump/landing), stride-matched movement physics, volcanic obstacles & lava hazards, NPC waves, and Shadow Core Overlord boss.
- **100% Free & Content-Driven:** All creator copy, stats, Reels, and services live in `public/content.json`.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run typecheck
npm run build
npm run preview
```
