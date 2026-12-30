import crypto from "node:crypto";
import type { Request, Response } from "express";
import { db } from "./db.js";

export const OWNER_EMAIL = "jogajog.rexerkhela@gmail.com";

export function digest(value: string): string {
  return crypto.createHash("sha256").update(value).digest("base64url");
}

export function hashPassword(
  password: string,
  salt = crypto.randomBytes(16).toString("base64url"),
): { salt: string; hash: string } {
  const hash = crypto
    .pbkdf2Sync(password, Buffer.from(salt, "base64url"), 120000, 32, "sha256")
    .toString("base64url");
  return { salt, hash };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const computed = hashPassword(password, salt).hash;
  const a = Buffer.from(computed);
  const b = Buffer.from(expectedHash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function cookieValue(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return null;
}

export function setSessionCookie(res: Response, name: string, token: string, maxAgeSec = 60 * 60 * 24 * 30) {
  const isProd = process.env.NODE_ENV === "production";
  res.cookie(name, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: maxAgeSec * 1000,
  });
}

export function clearSessionCookie(res: Response, name: string) {
  res.clearCookie(name, { path: "/" });
}

export function issueSession(
  table: "customer_sessions" | "admin_sessions",
  idColumn: "customer_id" | "admin_id",
  userId: string,
): string {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
  db.prepare(`INSERT INTO ${table} (token_hash, ${idColumn}, expires_at) VALUES (?, ?, ?)`).run(
    digest(token),
    userId,
    expiresAt,
  );
  return token;
}

export function getCurrentCustomer(req: Request) {
  const token = cookieValue(req, "rex_customer");
  if (!token) return null;
  const now = Math.floor(Date.now() / 1000);
  const row = db
    .prepare(
      `SELECT a.id, a.name, a.email, a.handle, a.bio
       FROM customer_sessions s
       JOIN customer_accounts a ON a.id = s.customer_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(digest(token), now) as
    | { id: string; name: string; email: string; handle: string; bio: string }
    | undefined;
  return row ?? null;
}

export function getCurrentAdmin(req: Request) {
  const token = cookieValue(req, "rex_admin");
  if (!token) return null;
  const now = Math.floor(Date.now() / 1000);
  const row = db
    .prepare(
      `SELECT a.id, a.email
       FROM admin_sessions s
       JOIN admin_users a ON a.id = s.admin_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(digest(token), now) as { id: string; email: string } | undefined;
  return row ?? null;
}

export function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export function safeText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress ?? "unknown";
}
