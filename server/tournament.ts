import crypto from "node:crypto";
import { digest } from "./auth.js";
import { db } from "./db.js";

export interface VoucherRow {
  week_key: string;
  winner_tag: string;
  winning_score: number;
  level_reached: number;
  coupon_code: string;
  discount_pct: number;
  claim_hash: string;
  redeemed: number;
  redeemed_inquiry_id: string | null;
  awarded_at: string;
}

export function getIsoWeekKey(date = new Date()): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function getPreviousIsoWeekKey(date = new Date()): string {
  return getIsoWeekKey(new Date(date.getTime() - 7 * 86_400_000));
}

export function getCurrentWeekEndsAt(date = new Date()): string {
  const dayNum = date.getUTCDay() || 7;
  const daysUntilSunday = 7 - dayNum;
  const end = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + daysUntilSunday,
      23,
      59,
      59,
      999,
    ),
  );
  return end.toISOString();
}

export function hashClaimSecret(playerTag: string, claimPin: string): string {
  const tag = playerTag.trim().toLowerCase();
  const pin = claimPin.trim();
  if (!tag || !pin) return "";
  return digest(`${tag}:${pin}`);
}

export function verifyClaimSecret(playerTag: string, claimPin: string, storedHash: string): boolean {
  if (!storedHash) return false;
  const computed = hashClaimSecret(playerTag, claimPin);
  if (!computed) return false;
  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(storedHash, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function buildCouponCode(weekKey: string): string {
  const compactWeek = weekKey.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `REX50-${compactWeek}-${suffix}`;
}

export function settleWeekChampion(
  weekKey: string,
  options: { refreshIfUnredeemed?: boolean } = {},
): VoucherRow | null {
  const existing = db
    .prepare("SELECT * FROM weekly_vouchers WHERE week_key = ?")
    .get(weekKey) as VoucherRow | undefined;

  if (existing && !options.refreshIfUnredeemed) {
    return existing;
  }

  const topScore = db
    .prepare(
      `SELECT player_tag, score, level_reached, claim_hash
       FROM game_scores
       WHERE week_key = ?
       ORDER BY score DESC, level_reached DESC, created_at ASC
       LIMIT 1`,
    )
    .get(weekKey) as
    | { player_tag: string; score: number; level_reached: number; claim_hash: string }
    | undefined;

  if (!topScore) {
    return existing ?? null;
  }

  if (existing) {
    if (existing.redeemed === 0) {
      db.prepare(
        `UPDATE weekly_vouchers
         SET winner_tag = ?, winning_score = ?, level_reached = ?, claim_hash = ?,
             awarded_at = datetime('now')
         WHERE week_key = ?`,
      ).run(
        topScore.player_tag,
        topScore.score,
        topScore.level_reached,
        topScore.claim_hash,
        weekKey,
      );
      return db
        .prepare("SELECT * FROM weekly_vouchers WHERE week_key = ?")
        .get(weekKey) as unknown as VoucherRow;
    }
    return existing;
  }

  const couponCode = buildCouponCode(weekKey);
  db.prepare(
    `INSERT INTO weekly_vouchers (
      week_key, winner_tag, winning_score, level_reached, coupon_code, discount_pct, claim_hash
    ) VALUES (?, ?, ?, ?, ?, 50, ?)`,
  ).run(
    weekKey,
    topScore.player_tag,
    topScore.score,
    topScore.level_reached,
    couponCode,
    topScore.claim_hash,
  );

  return db
    .prepare("SELECT * FROM weekly_vouchers WHERE week_key = ?")
    .get(weekKey) as unknown as VoucherRow;
}

export function autoSettlePreviousWeek(): void {
  const prevWeek = getPreviousIsoWeekKey();
  settleWeekChampion(prevWeek, { refreshIfUnredeemed: false });
}

export function getPublicTournamentState() {
  autoSettlePreviousWeek();
  const weekKey = getIsoWeekKey();
  const standings = db
    .prepare(
      `SELECT id, player_tag, mode, score, combo_max, level_reached, week_key, created_at
       FROM game_scores
       WHERE week_key = ?
       ORDER BY score DESC, level_reached DESC, created_at ASC
       LIMIT 10`,
    )
    .all(weekKey);

  const recentWinners = db
    .prepare(
      `SELECT week_key, winner_tag, winning_score, level_reached, discount_pct,
              redeemed, awarded_at,
              CASE WHEN claim_hash != '' THEN 1 ELSE 0 END AS claimable
       FROM weekly_vouchers
       ORDER BY week_key DESC, awarded_at DESC
       LIMIT 6`,
    )
    .all();

  return {
    weekKey,
    endsAt: getCurrentWeekEndsAt(),
    discountPct: 50,
    standings,
    recentWinners,
  };
}

export function getAdminTournamentState() {
  autoSettlePreviousWeek();
  const weekKey = getIsoWeekKey();
  const standings = db
    .prepare(
      `SELECT id, player_tag, mode, score, combo_max, level_reached, week_key, created_at
       FROM game_scores
       WHERE week_key = ?
       ORDER BY score DESC, level_reached DESC, created_at ASC
       LIMIT 10`,
    )
    .all(weekKey);

  const vouchers = db
    .prepare(
      `SELECT week_key, winner_tag, winning_score, level_reached, coupon_code,
              discount_pct, redeemed, redeemed_inquiry_id, awarded_at,
              CASE WHEN claim_hash != '' THEN 1 ELSE 0 END AS has_claim_pin
       FROM weekly_vouchers
       ORDER BY week_key DESC, awarded_at DESC
       LIMIT 24`,
    )
    .all();

  return {
    weekKey,
    endsAt: getCurrentWeekEndsAt(),
    discountPct: 50,
    standings,
    vouchers,
  };
}

export function lookupValidVoucher(rawCode: string): {
  valid: boolean;
  reason?: string;
  voucher?: VoucherRow;
} {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, reason: "Enter a tournament coupon code." };
  }
  const row = db
    .prepare("SELECT * FROM weekly_vouchers WHERE UPPER(coupon_code) = ?")
    .get(normalized) as VoucherRow | undefined;

  if (!row) {
    return { valid: false, reason: "Coupon code not found." };
  }
  if (row.redeemed !== 0) {
    return { valid: false, reason: "This 50% winner coupon has already been redeemed." };
  }
  return { valid: true, voucher: row };
}
