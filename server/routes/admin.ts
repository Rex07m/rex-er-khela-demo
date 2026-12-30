import crypto from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  OWNER_EMAIL,
  clearSessionCookie,
  cookieValue,
  digest,
  getClientIp,
  getCurrentAdmin,
  hashPassword,
  issueSession,
  safeText,
  setSessionCookie,
  verifyPassword,
} from "../auth.js";
import { db } from "../db.js";
import { sendEmail } from "../email.js";
import { getFullSitePayload } from "../queries.js";
import {
  getAdminTournamentState,
  getIsoWeekKey,
  settleWeekChampion,
} from "../tournament.js";

export const adminRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const admin = getCurrentAdmin(req);
  if (!admin) {
    res.status(401).json({ error: "Owner sign-in required." });
    return;
  }
  next();
}

function needsFirstTimeSetup(): boolean {
  const count = (db.prepare("SELECT COUNT(*) AS count FROM admin_users").get() as { count: number }).count;
  const envBootstrap = process.env.REX_ADMIN_PASSWORD?.trim();
  return count === 0 && (!envBootstrap || envBootstrap.length < 12);
}

adminRouter.get("/session", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const admin = getCurrentAdmin(req);
  res.json({
    authenticated: Boolean(admin),
    email: admin?.email ?? OWNER_EMAIL,
    setupRequired: needsFirstTimeSetup(),
  });
});

adminRouter.post("/setup", (req, res) => {
  if (!needsFirstTimeSetup()) {
    res.status(409).json({ error: "Owner password is already initialized." });
    return;
  }

  const email = safeText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (email !== OWNER_EMAIL) {
    res.status(403).json({ error: `Setup is restricted to ${OWNER_EMAIL}.` });
    return;
  }
  if (password.length < 12) {
    res.status(400).json({ error: "Password must be at least 12 characters." });
    return;
  }

  const id = crypto.randomUUID();
  const { salt, hash } = hashPassword(password);
  db.prepare("INSERT INTO admin_users (id, email, password_salt, password_hash) VALUES (?, ?, ?, ?)").run(
    id,
    OWNER_EMAIL,
    salt,
    hash,
  );

  const token = issueSession("admin_sessions", "admin_id", id);
  setSessionCookie(res, "rex_admin", token);
  res.status(201).json({ ok: true, email: OWNER_EMAIL });
});

adminRouter.post("/login", async (req, res) => {
  const email = safeText(req.body?.email, 254).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const ipHash = digest(getClientIp(req));
  const now = Math.floor(Date.now() / 1000);
  const since = now - 900;

  const attempts = db
    .prepare("SELECT COUNT(*) AS count FROM admin_login_attempts WHERE ip_hash = ? AND attempted_at > ?")
    .get(ipHash, since) as { count: number };

  if (attempts.count >= 10) {
    res.status(429).json({ error: "Too many sign-in attempts. Wait 15 minutes and try again." });
    return;
  }

  db.prepare("INSERT INTO admin_login_attempts (ip_hash, attempted_at) VALUES (?, ?)").run(ipHash, now);
  db.prepare("DELETE FROM admin_login_attempts WHERE attempted_at < ?").run(now - 86400);

  if (email !== OWNER_EMAIL) {
    res.status(403).json({ error: "Owner access is restricted to the creator email." });
    return;
  }

  let admin = db
    .prepare("SELECT id, email, password_salt, password_hash FROM admin_users WHERE email = ? COLLATE NOCASE")
    .get(OWNER_EMAIL) as
    | { id: string; email: string; password_salt: string; password_hash: string }
    | undefined;

  if (!admin) {
    const bootstrap = process.env.REX_ADMIN_PASSWORD?.trim();
    if (!bootstrap || bootstrap.length < 12) {
      res.status(503).json({ error: "Initialize your owner password first." });
      return;
    }
    if (password !== bootstrap) {
      res.status(401).json({ error: "Email or password did not match." });
      return;
    }
    const id = crypto.randomUUID();
    const { salt, hash } = hashPassword(password);
    db.prepare("INSERT INTO admin_users (id, email, password_salt, password_hash) VALUES (?, ?, ?, ?)").run(
      id,
      OWNER_EMAIL,
      salt,
      hash,
    );
    admin = { id, email: OWNER_EMAIL, password_salt: salt, password_hash: hash };
  } else if (!verifyPassword(password, admin.password_salt, admin.password_hash)) {
    res.status(401).json({ error: "Email or password did not match." });
    return;
  }

  const token = issueSession("admin_sessions", "admin_id", admin.id);
  setSessionCookie(res, "rex_admin", token);
  res.json({ ok: true, email: admin.email });
});

adminRouter.post("/logout", (req, res) => {
  const token = cookieValue(req, "rex_admin");
  if (token) {
    db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(digest(token));
  }
  clearSessionCookie(res, "rex_admin");
  res.json({ ok: true });
});

adminRouter.post("/forgot", async (req, res) => {
  const admin = db
    .prepare("SELECT id FROM admin_users WHERE email = ? COLLATE NOCASE")
    .get(OWNER_EMAIL) as { id: string } | undefined;

  if (!admin) {
    res.json({ ok: true, message: "If the owner account is initialized, a reset link will be sent." });
    return;
  }

  const token = crypto.randomUUID() + crypto.randomUUID();
  const expires = Math.floor(Date.now() / 1000) + 1800;
  db.prepare("INSERT INTO admin_password_resets (token_hash, email, expires_at) VALUES (?, ?, ?)").run(
    digest(token),
    OWNER_EMAIL,
    expires,
  );

  const origin = `${req.protocol}://${req.get("host")}`;
  const resetUrl = `${origin}/?reset=${encodeURIComponent(token)}`;
  const delivery = await sendEmail(
    OWNER_EMAIL,
    "Reset your REX ER KHELA Admin Studio password",
    `<div style="font-family:Arial,sans-serif">
      <h2>Owner Studio password reset</h2>
      <p>This one-time link expires in 30 minutes.</p>
      <p><a href="${resetUrl}">Reset password</a></p>
    </div>`,
  );

  res.json({
    ok: true,
    message: delivery.sent
      ? "A one-time reset link has been emailed to the owner address."
      : "Email delivery (RESEND_API_KEY / RESEND_FROM) is not configured yet in .env.",
  });
});

adminRouter.post("/reset", (req, res) => {
  const token = safeText(req.body?.token, 120);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (token.length < 20 || password.length < 12) {
    res.status(400).json({ error: "Provide a valid reset token and a 12+ character password." });
    return;
  }

  const reset = db
    .prepare("SELECT token_hash, email, expires_at, used FROM admin_password_resets WHERE token_hash = ?")
    .get(digest(token)) as
    | { token_hash: string; email: string; expires_at: number; used: number }
    | undefined;

  if (
    !reset ||
    reset.used ||
    reset.expires_at < Math.floor(Date.now() / 1000) ||
    reset.email !== OWNER_EMAIL
  ) {
    res.status(400).json({ error: "Reset token is invalid or expired." });
    return;
  }

  const { salt, hash } = hashPassword(password);
  db.prepare("UPDATE admin_users SET password_salt = ?, password_hash = ? WHERE email = ?").run(
    salt,
    hash,
    OWNER_EMAIL,
  );
  db.prepare("UPDATE admin_password_resets SET used = 1 WHERE token_hash = ?").run(reset.token_hash);
  db.prepare(
    "DELETE FROM admin_sessions WHERE admin_id = (SELECT id FROM admin_users WHERE email = ?)",
  ).run(OWNER_EMAIL);
  res.json({ ok: true });
});

adminRouter.post("/change-password", requireAdmin, (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (newPassword.length < 12) {
    res.status(400).json({ error: "New password must be at least 12 characters." });
    return;
  }

  const admin = db
    .prepare("SELECT id, password_salt, password_hash FROM admin_users WHERE email = ? COLLATE NOCASE")
    .get(OWNER_EMAIL) as { id: string; password_salt: string; password_hash: string } | undefined;

  if (!admin || !verifyPassword(currentPassword, admin.password_salt, admin.password_hash)) {
    res.status(401).json({ error: "Current password did not match." });
    return;
  }

  const { salt, hash } = hashPassword(newPassword);
  db.prepare("UPDATE admin_users SET password_salt = ?, password_hash = ? WHERE id = ?").run(
    salt,
    hash,
    admin.id,
  );
  res.json({ ok: true });
});

adminRouter.get("/overview", requireAdmin, (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const inquiries = db
    .prepare(
      `SELECT id, name, email, brand, plan_type, plan_id, plan_title, custom_deliverables_json,
              budget_inr, coupon_code, discount_pct, timeline, message, status, owner_notes,
              email_sent, email_status, created_at
       FROM inquiries
       ORDER BY created_at DESC, rowid DESC
       LIMIT 100`,
    )
    .all();

  res.json({
    ...getFullSitePayload(),
    inquiries,
    tournament: getAdminTournamentState(),
  });
});

const nullableInt = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
  z.number().int().min(0).max(1_000_000_000).nullable(),
);

const nullableFloat = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
  z.number().min(0).max(100).nullable(),
);

const instagramUpdateSchema = z.object({
  followers: z.coerce.number().int().min(0).max(1_000_000_000),
  totalReach: nullableInt,
  totalSaves: nullableInt,
  totalLikes: nullableInt,
  totalComments: nullableInt,
  postsCount: z.coerce.number().int().min(0).max(100_000),
  nonFollowerPct: nullableFloat,
  profileVisits: nullableInt,
  periodStart: z.string().trim().max(40).default(""),
  periodEnd: z.string().trim().max(40).default(""),
  sourceLabel: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(600).default(""),
  recordHistory: z.boolean().optional().default(true),
  historyLabel: z.string().trim().max(80).optional().default(""),
});

adminRouter.put("/instagram", requireAdmin, (req, res) => {
  const parsed = instagramUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please check your Instagram Dashboard metric values." });
    return;
  }
  const d = parsed.data;
  const now = Math.floor(Date.now() / 1000);

  db.prepare(
    `UPDATE instagram_dashboard
     SET followers = ?, total_reach = ?, total_saves = ?,
         total_likes = ?, total_comments = ?, posts_count = ?,
         non_follower_pct = ?, profile_visits = ?, period_start = ?, period_end = ?,
         source_label = ?, notes = ?, updated_at = ?
     WHERE id = 1`,
  ).run(
    d.followers,
    d.totalReach,
    d.totalSaves,
    d.totalLikes,
    d.totalComments,
    d.postsCount,
    d.nonFollowerPct,
    d.profileVisits,
    d.periodStart,
    d.periodEnd,
    d.sourceLabel,
    d.notes,
    now,
  );

  if (d.recordHistory) {
    const label =
      d.historyLabel ||
      (d.periodEnd ? `Snapshot ${d.periodEnd}` : new Date().toISOString().slice(0, 10));
    db.prepare(
      `INSERT INTO metric_history (
        id, label, followers, total_views, total_reach, total_shares, total_saves, recorded_at
      ) VALUES (?, ?, ?, 0, ?, NULL, ?, ?)`,
    ).run(crypto.randomUUID(), label, d.followers, d.totalReach, d.totalSaves, now);
  }

  res.json({ ok: true, data: getFullSitePayload() });
});

adminRouter.delete("/history/:id", requireAdmin, (req, res) => {
  const id = safeText(req.params.id, 80);
  db.prepare("DELETE FROM metric_history WHERE id = ?").run(id);
  res.json({ ok: true, data: getFullSitePayload() });
});

const profileUpdateSchema = z.object({
  creatorName: z.string().trim().min(1).max(80),
  brandName: z.string().trim().min(1).max(80),
  handle: z.string().trim().min(1).max(60),
  tagline: z.string().trim().min(1).max(120),
  heroHeadlineTop: z.string().trim().min(1).max(60),
  heroHeadlineAccent: z.string().trim().min(1).max(60),
  heroIntro: z.string().trim().min(1).max(500),
  creatorStory: z.string().trim().min(1).max(1200),
  levelBadge: z.string().trim().min(1).max(30),
  primaryNiche: z.string().trim().min(1).max(120),
  subNiches: z.array(z.string().trim().min(1).max(80)).max(12),
  primaryLanguage: z.string().trim().min(1).max(80),
  audienceRegion: z.string().trim().min(1).max(120),
  instagramUrl: z.string().trim().url().max(240),
  youtubeUrl: z.string().trim().url().max(240),
  discordUrl: z.string().trim().url().max(240),
  communityName: z.string().trim().min(1).max(100),
  contentPillars: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(80),
        description: z.string().trim().min(1).max(300),
        accent: z.enum(["yellow", "pink", "teal"]),
      }),
    )
    .max(6),
  formatMix: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        pct: z.coerce.number().min(0).max(100),
      }),
    )
    .max(6),
  demographics: z.object({
    configured: z.boolean(),
    note: z.string().trim().max(300),
    topRegions: z
      .array(z.object({ label: z.string().trim().min(1).max(80), pct: z.coerce.number().min(0).max(100) }))
      .max(8),
    ageBrackets: z
      .array(z.object({ label: z.string().trim().min(1).max(40), pct: z.coerce.number().min(0).max(100) }))
      .max(8),
    genderSplit: z.object({
      menPct: z.coerce.number().min(0).max(100),
      womenPct: z.coerce.number().min(0).max(100),
    }),
    peakHours: z.string().trim().max(100),
  }),
});

adminRouter.put("/profile", requireAdmin, (req, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please validate brand profile and niche fields." });
    return;
  }
  const p = parsed.data;
  const now = Math.floor(Date.now() / 1000);

  db.prepare(
    `UPDATE site_profile
     SET creator_name = ?, brand_name = ?, handle = ?, tagline = ?,
         hero_headline_top = ?, hero_headline_accent = ?, hero_intro = ?, creator_story = ?,
         level_badge = ?, primary_niche = ?, sub_niches_json = ?, primary_language = ?,
         audience_region = ?, instagram_url = ?, youtube_url = ?, discord_url = ?,
         community_name = ?, content_pillars_json = ?, format_mix_json = ?, demographics_json = ?,
         updated_at = ?
     WHERE id = 1`,
  ).run(
    p.creatorName,
    p.brandName,
    p.handle,
    p.tagline,
    p.heroHeadlineTop,
    p.heroHeadlineAccent,
    p.heroIntro,
    p.creatorStory,
    p.levelBadge,
    p.primaryNiche,
    JSON.stringify(p.subNiches),
    p.primaryLanguage,
    p.audienceRegion,
    p.instagramUrl,
    p.youtubeUrl,
    p.discordUrl,
    p.communityName,
    JSON.stringify(p.contentPillars),
    JSON.stringify(p.formatMix),
    JSON.stringify(p.demographics),
    now,
  );

  res.json({ ok: true, data: getFullSitePayload() });
});

const platformUpdateSchema = z.object({
  handle: z.string().trim().min(1).max(80),
  url: z.string().trim().url().max(240),
  followers: nullableInt,
  contentCount: nullableInt,
  highlightLabel: z.string().trim().max(120).default(""),
  sourceLabel: z.string().trim().min(1).max(120),
});

adminRouter.put("/platforms/:platform", requireAdmin, (req, res) => {
  const platform = safeText(req.params.platform, 32);
  if (!["youtube", "discord"].includes(platform)) {
    res.status(404).json({ error: "Unknown platform." });
    return;
  }

  const parsed = platformUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please check the platform fields." });
    return;
  }
  const d = parsed.data;
  const now = Math.floor(Date.now() / 1000);

  db.prepare(
    `UPDATE other_platforms
     SET handle = ?, url = ?, followers = ?, content_count = ?,
         highlight_label = ?, source_label = ?, updated_at = ?
     WHERE platform = ?`,
  ).run(d.handle, d.url, d.followers, d.contentCount, d.highlightLabel, d.sourceLabel, now, platform);

  res.json({ ok: true, data: getFullSitePayload() });
});

const portfolioItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60),
  formatLabel: z.string().trim().min(1).max(60),
  instagramUrl: z.string().trim().max(260).default(""),
  caption: z.string().trim().min(1).max(500),
  hookSummary: z.string().trim().max(240).default(""),
  brandPartner: z.string().trim().max(100).default(""),
  reach: nullableInt,
  saves: nullableInt,
  likes: nullableInt,
  postedDate: z.string().trim().max(40).default(""),
  accent: z.enum(["yellow", "pink", "teal"]).default("yellow"),
  featured: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(999).default(10),
});

adminRouter.post("/portfolio", requireAdmin, (req, res) => {
  const parsed = portfolioItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please fill out title, category, format, and description." });
    return;
  }
  const p = parsed.data;
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);

  db.prepare(
    `INSERT INTO portfolio_items (
      id, title, category, format_label, instagram_url, caption, hook_summary,
      brand_partner, views, reach, shares, saves, likes, posted_date, accent,
      featured, sort_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    p.title,
    p.category,
    p.formatLabel,
    p.instagramUrl,
    p.caption,
    p.hookSummary,
    p.brandPartner,
    p.reach,
    p.saves,
    p.likes,
    p.postedDate,
    p.accent,
    p.featured ? 1 : 0,
    p.sortOrder,
    now,
  );

  res.status(201).json({ ok: true, id, data: getFullSitePayload() });
});

adminRouter.put("/portfolio/:id", requireAdmin, (req, res) => {
  const id = safeText(req.params.id, 80);
  const parsed = portfolioItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid portfolio item fields." });
    return;
  }
  const p = parsed.data;

  const result = db
    .prepare(
      `UPDATE portfolio_items
       SET title = ?, category = ?, format_label = ?, instagram_url = ?, caption = ?,
           hook_summary = ?, brand_partner = ?, reach = ?, saves = ?,
           likes = ?, posted_date = ?, accent = ?, featured = ?, sort_order = ?
       WHERE id = ?`,
    )
    .run(
      p.title,
      p.category,
      p.formatLabel,
      p.instagramUrl,
      p.caption,
      p.hookSummary,
      p.brandPartner,
      p.reach,
      p.saves,
      p.likes,
      p.postedDate,
      p.accent,
      p.featured ? 1 : 0,
      p.sortOrder,
      id,
    );

  if (result.changes === 0) {
    res.status(404).json({ error: "Portfolio item not found." });
    return;
  }

  res.json({ ok: true, data: getFullSitePayload() });
});

adminRouter.delete("/portfolio/:id", requireAdmin, (req, res) => {
  const id = safeText(req.params.id, 80);
  db.prepare("DELETE FROM portfolio_items WHERE id = ?").run(id);
  res.json({ ok: true, data: getFullSitePayload() });
});

const planUpdateSchema = z.object({
  title: z.string().trim().min(1).max(80),
  tagline: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(400),
  deliverables: z.array(z.string().trim().min(1).max(140)).min(1).max(8),
  priceInr: z.coerce.number().int().min(0).max(10_000_000),
  featured: z.boolean(),
});

adminRouter.put("/plans/:id", requireAdmin, (req, res) => {
  const id = safeText(req.params.id, 40);
  const parsed = planUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid partnership plan details." });
    return;
  }
  const d = parsed.data;
  const result = db
    .prepare(
      `UPDATE partnership_plans
       SET title = ?, tagline = ?, description = ?, deliverables_json = ?, price_inr = ?, featured = ?
       WHERE id = ?`,
    )
    .run(d.title, d.tagline, d.description, JSON.stringify(d.deliverables), d.priceInr, d.featured ? 1 : 0, id);

  if (result.changes === 0) {
    res.status(404).json({ error: "Plan not found." });
    return;
  }

  res.json({ ok: true, data: getFullSitePayload() });
});

adminRouter.patch("/inquiries/:id", requireAdmin, (req, res) => {
  const id = safeText(req.params.id, 80);
  const status = safeText(req.body?.status, 24);
  const ownerNotes = safeText(req.body?.ownerNotes, 1000);

  if (!["new", "reviewing", "contacted", "closed"].includes(status)) {
    res.status(400).json({ error: "Invalid inquiry status." });
    return;
  }

  db.prepare("UPDATE inquiries SET status = ?, owner_notes = ? WHERE id = ?").run(status, ownerNotes, id);
  res.json({ ok: true });
});

adminRouter.get("/tournament", requireAdmin, (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(getAdminTournamentState());
});

adminRouter.post("/tournament/award-week", requireAdmin, (req, res) => {
  const requestedWeek = safeText(req.body?.weekKey, 24);
  const weekKey = requestedWeek || getIsoWeekKey();
  const voucher = settleWeekChampion(weekKey, { refreshIfUnredeemed: true });
  if (!voucher) {
    res.status(404).json({ error: `No scores recorded yet for ${weekKey}.` });
    return;
  }
  res.status(201).json({
    ok: true,
    voucher,
    tournament: getAdminTournamentState(),
  });
});

adminRouter.get("/export", requireAdmin, (_req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="rex-er-khela-studio-backup.json"');
  res.send(JSON.stringify(getFullSitePayload(), null, 2));
});
