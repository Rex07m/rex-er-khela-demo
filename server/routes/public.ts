import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { OWNER_EMAIL, getCurrentCustomer, safeText } from "../auth.js";
import { db } from "../db.js";
import { escapeHtml, sendEmail } from "../email.js";
import { getFullSitePayload } from "../queries.js";
import {
  getIsoWeekKey,
  getPublicTournamentState,
  hashClaimSecret,
  lookupValidVoucher,
  verifyClaimSecret,
  type VoucherRow,
} from "../tournament.js";

export const publicRouter = Router();

publicRouter.get("/health", (_req, res) => {
  res.json({ ok: true, mode: "manual-first", db: "sqlite", app: "public" });
});

publicRouter.get("/portfolio-data", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(getFullSitePayload());
});

const inquirySchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  brand: z.string().trim().min(1).max(140),
  planType: z.enum(["preset", "custom"]).default("preset"),
  planId: z.string().trim().min(1).max(64),
  customTitle: z.string().trim().max(120).optional().default(""),
  customDeliverables: z.array(z.string().trim().min(1).max(100)).max(12).optional().default([]),
  offer: z.coerce.number().finite().min(0).max(10_000_000),
  timeline: z.string().trim().max(120).optional().default(""),
  message: z.string().trim().min(5).max(2000),
  couponCode: z.string().trim().max(48).optional().default(""),
  website: z.string().optional().default(""),
});

publicRouter.post("/inquiries", async (req, res) => {
  if (safeText(req.body?.website, 100)) {
    res.json({ ok: true });
    return;
  }

  const parsed = inquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please complete each required field with a valid offer." });
    return;
  }

  const {
    name,
    brand,
    planType,
    planId,
    customTitle,
    customDeliverables,
    offer,
    timeline,
    message,
    couponCode,
  } = parsed.data;
  const email = parsed.data.email.toLowerCase();

  let resolvedPlanId = planId;
  let resolvedPlanTitle = "";
  let listPriceText = "Custom Scope";

  if (planType === "custom" || planId === "custom") {
    resolvedPlanId = "custom";
    resolvedPlanTitle = customTitle
      ? `Custom Plan: ${customTitle}`
      : "Custom Campaign Request";
    if (customDeliverables.length === 0 && !customTitle) {
      res.status(400).json({
        error: "Please give your Custom Plan a title or pick at least one deliverable.",
      });
      return;
    }
  } else {
    const plan = db
      .prepare("SELECT id, title, price_inr FROM partnership_plans WHERE id = ?")
      .get(planId) as { id: string; title: string; price_inr: number } | undefined;

    if (!plan) {
      res.status(400).json({ error: "Selected partnership plan was not found." });
      return;
    }
    resolvedPlanId = plan.id;
    resolvedPlanTitle = plan.title;
    listPriceText = `list ₹${plan.price_inr.toLocaleString("en-IN")}`;
  }

  const baseOffer = Math.round(offer);
  let appliedCoupon = "";
  let discountPct = 0;
  let finalOffer = baseOffer;

  if (couponCode) {
    const lookup = lookupValidVoucher(couponCode);
    if (!lookup.valid || !lookup.voucher) {
      res.status(400).json({ error: lookup.reason ?? "Invalid tournament coupon." });
      return;
    }
    appliedCoupon = lookup.voucher.coupon_code;
    discountPct = lookup.voucher.discount_pct;
    finalOffer = Math.max(0, Math.round(baseOffer * (1 - discountPct / 100)));
  }

  const id = crypto.randomUUID();
  const customer = getCurrentCustomer(req);

  try {
    db.exec("BEGIN IMMEDIATE");
    if (appliedCoupon) {
      const redeemResult = db
        .prepare(
          `UPDATE weekly_vouchers
           SET redeemed = 1, redeemed_inquiry_id = ?
           WHERE coupon_code = ? AND redeemed = 0`,
        )
        .run(id, appliedCoupon);
      if (redeemResult.changes !== 1) {
        db.exec("ROLLBACK");
        res.status(409).json({ error: "This 50% winner coupon has already been redeemed." });
        return;
      }
    }

    db.prepare(
      `INSERT INTO inquiries (
        id, name, email, brand, plan_type, plan_id, plan_title, custom_deliverables_json,
        budget_inr, coupon_code, discount_pct, timeline, message, customer_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      name,
      email,
      brand,
      planType === "custom" || planId === "custom" ? "custom" : "preset",
      resolvedPlanId,
      resolvedPlanTitle,
      JSON.stringify(customDeliverables),
      finalOffer,
      appliedCoupon,
      discountPct,
      timeline,
      message,
      customer?.id ?? null,
    );
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback error
    }
    throw error;
  }

  const deliverablesHtml =
    customDeliverables.length > 0
      ? `<p><b>Requested Deliverables:</b> ${escapeHtml(customDeliverables.join(", "))}</p>`
      : "";
  const couponHtml = appliedCoupon
    ? `<p><b>Weekly Tournament Coupon:</b> ${escapeHtml(appliedCoupon)} (${discountPct}% OFF from ₹${baseOffer.toLocaleString("en-IN")})</p>`
    : "";

  const sent = await sendEmail(
    OWNER_EMAIL,
    `New REX ER KHELA inquiry: ${brand.replace(/[\r\n]+/g, " ")}`,
    `<div style="font-family:Arial,sans-serif">
      <h2>New REX ER KHELA brand inquiry</h2>
      <p><b>Contact:</b> ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p>
      <p><b>Brand:</b> ${escapeHtml(brand)}</p>
      <p><b>Plan:</b> ${escapeHtml(resolvedPlanTitle)} (${escapeHtml(listPriceText)})</p>
      ${deliverablesHtml}
      ${couponHtml}
      <p><b>Final Offer:</b> ₹${finalOffer.toLocaleString("en-IN")}</p>
      ${timeline ? `<p><b>Timeline:</b> ${escapeHtml(timeline)}</p>` : ""}
      <p><b>Brief:</b><br/>${escapeHtml(message).replaceAll("\n", "<br/>")}</p>
      <p>Inquiry ID: ${id}</p>
    </div>`,
  );

  db.prepare("UPDATE inquiries SET email_sent = ?, email_status = ? WHERE id = ?").run(
    sent.sent ? 1 : 0,
    sent.reason,
    id,
  );

  res.status(201).json({
    ok: true,
    id,
    finalOffer,
    discountPct,
    couponCode: appliedCoupon,
    emailSent: sent.sent,
    emailStatus: sent.reason,
  });
});

function resolveGameMode(rawMode: unknown): "unlimited" | "blitz" | "endless" {
  if (rawMode === "blitz" || rawMode === "endless" || rawMode === "unlimited") {
    return rawMode;
  }
  return "unlimited";
}

publicRouter.get("/game/scores", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const mode = resolveGameMode(req.query.mode);
  const rows = db
    .prepare(
      `SELECT id, player_tag, mode, score, combo_max, level_reached, week_key, created_at
       FROM game_scores
       WHERE mode = ?
       ORDER BY score DESC, level_reached DESC, created_at ASC
       LIMIT 10`,
    )
    .all(mode);
  res.json({ mode, scores: rows, tournament: getPublicTournamentState() });
});

const gameScoreSchema = z.object({
  playerTag: z
    .string()
    .trim()
    .min(2)
    .max(18)
    .regex(/^[a-zA-Z0-9_ -]+$/),
  mode: z.enum(["unlimited", "blitz", "endless"]).default("unlimited"),
  score: z.coerce.number().int().min(0).max(9_999_999),
  comboMax: z.coerce.number().int().min(1).max(9_999),
  levelReached: z.coerce.number().int().min(1).max(999).default(1),
  claimPin: z
    .string()
    .trim()
    .max(24)
    .optional()
    .default("")
    .refine((val) => val.length === 0 || val.length >= 4, {
      message: "Claim PIN must be 4-24 characters when provided.",
    }),
});

publicRouter.post("/game/scores", (req, res) => {
  const parsed = gameScoreSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Enter a 2-18 char gamer tag and a 4+ char secret PIN to lock in your run.",
    });
    return;
  }

  const { playerTag, mode, score, comboMax, levelReached, claimPin } = parsed.data;
  const id = crypto.randomUUID();
  const weekKey = getIsoWeekKey();
  const claimHash = claimPin ? hashClaimSecret(playerTag, claimPin) : "";

  db.prepare(
    `INSERT INTO game_scores (
      id, player_tag, mode, score, combo_max, level_reached, week_key, claim_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, playerTag, mode, score, comboMax, levelReached, weekKey, claimHash);

  const scores = db
    .prepare(
      `SELECT id, player_tag, mode, score, combo_max, level_reached, week_key, created_at
       FROM game_scores
       WHERE mode = ?
       ORDER BY score DESC, level_reached DESC, created_at ASC
       LIMIT 10`,
    )
    .all(mode);

  res.status(201).json({
    ok: true,
    id,
    mode,
    weekKey,
    scores,
    tournament: getPublicTournamentState(),
  });
});

publicRouter.get("/tournament/current", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(getPublicTournamentState());
});

const claimSchema = z.object({
  weekKey: z.string().trim().max(24).optional().default(""),
  playerTag: z.string().trim().min(2).max(18),
  claimPin: z.string().trim().min(4).max(24),
});

publicRouter.post("/tournament/claim", (req, res) => {
  const parsed = claimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter your winning gamer tag and 4+ character Claim PIN." });
    return;
  }

  const { weekKey, playerTag, claimPin } = parsed.data;
  const voucher = (weekKey
    ? db.prepare("SELECT * FROM weekly_vouchers WHERE week_key = ?").get(weekKey)
    : db
        .prepare(
          `SELECT * FROM weekly_vouchers
           WHERE LOWER(winner_tag) = LOWER(?)
           ORDER BY awarded_at DESC
           LIMIT 1`,
        )
        .get(playerTag)) as VoucherRow | undefined;

  if (!voucher || !verifyClaimSecret(playerTag, claimPin, voucher.claim_hash)) {
    res.status(403).json({
      error: "No matching settled weekly champion coupon found for that tag and Claim PIN.",
    });
    return;
  }

  res.json({
    ok: true,
    weekKey: voucher.week_key,
    winnerTag: voucher.winner_tag,
    couponCode: voucher.coupon_code,
    discountPct: voucher.discount_pct,
    redeemed: Boolean(voucher.redeemed),
  });
});

const validateCouponSchema = z.object({
  couponCode: z.string().trim().min(3).max(48),
});

publicRouter.post("/tournament/validate-coupon", (req, res) => {
  const parsed = validateCouponSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ valid: false, error: "Enter a valid coupon code." });
    return;
  }
  const lookup = lookupValidVoucher(parsed.data.couponCode);
  if (!lookup.valid || !lookup.voucher) {
    res.status(400).json({ valid: false, error: lookup.reason ?? "Invalid coupon." });
    return;
  }
  res.json({
    valid: true,
    couponCode: lookup.voucher.coupon_code,
    discountPct: lookup.voucher.discount_pct,
    weekKey: lookup.voucher.week_key,
    winnerTag: lookup.voucher.winner_tag,
  });
});
