# REX ER KHELA (রেক্স এর খেলা) — Bengali Gaming Portfolio, 3D Face Shooter & Separate Admin Studio

Multi-page, multi-CSS creator brand platform built with a **Bengali Cream, Crimson Red & Obsidian Black** rounded 3D design system, featuring a **Three.js 3D Face Shooter mini-game (`REX 3D Blaster`)**, preset + custom partnership plan builder, and a **physically separated Admin Website** running on its own port.

## Dual-Website Architecture
1. **Public Portfolio Website (`http://127.0.0.1:3001` prod / `5173` dev)**
   - `/` — Creator Home (3D portrait stage, rotating 3D cube & wireframe icosahedron, Cream scoreboard with Followers / Total Reach / Total Saves / Posts, and embedded 3D Face Shooter)
   - `/media-kit` — Instagram Media Kit (Followers, Total Reach, Total Saves, Likes/Comments, Timeline Chart, Content Mix, Demographics, PDF export — zero Views or Shares clutter)
   - `/portfolio` — Reels & Work Showcase with 3D hover cards and detail modals
   - `/partnerships` — Choose Preset Plan + **Custom Plan Request** deliverables builder
   - `/arcade` — Full **REX 3D Blaster** WebGL Shooter featuring the creator's face emblem + SQLite leaderboard
   - `/account` — Brand / Partner Portal
2. **Separate Owner Admin Website (`http://127.0.0.1:3002` prod / `5174` dev)**
   - Completely isolated bundle (`admin-app/` -> `dist-admin/`) and API surface (`/api/admin/*`)
   - Update Instagram Followers, Total Reach, Total Saves, Niche, Demographics, Reels, Preset Plans, and review Preset + Custom Plan Requests

## Run Locally
```bash
npm install
npm run dev      # runs API (3001 + 3002), Public Vite (5173), and Admin Vite (5174)
```

### Production Build & Start
```bash
npm run build
npm run start:win
```
- Public Website: `http://127.0.0.1:3001`
- Separate Admin Website: `http://127.0.0.1:3002`
