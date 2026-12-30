import crypto from "node:crypto";
import { Router } from "express";
import {
  clearSessionCookie,
  cookieValue,
  digest,
  getCurrentCustomer,
  hashPassword,
  issueSession,
  safeText,
  setSessionCookie,
  validEmail,
  verifyPassword,
} from "../auth.js";
import { db } from "../db.js";

export const accountRouter = Router();

accountRouter.get("/", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const user = getCurrentCustomer(req);
  if (!user) {
    res.json({ user: null, inquiries: [] });
    return;
  }

  const inquiries = db
    .prepare(
      `SELECT id, brand, plan_type, plan_title, custom_deliverables_json, budget_inr, timeline, status, email_sent, created_at
       FROM inquiries
       WHERE customer_id = ?
       ORDER BY created_at DESC
       LIMIT 30`,
    )
    .all(user.id);

  res.json({ user, inquiries });
});

accountRouter.post("/", (req, res) => {
  const action = safeText(req.body?.action, 20);

  if (action === "logout") {
    const token = cookieValue(req, "rex_customer");
    if (token) {
      db.prepare("DELETE FROM customer_sessions WHERE token_hash = ?").run(digest(token));
    }
    clearSessionCookie(res, "rex_customer");
    res.json({ ok: true });
    return;
  }

  if (action === "register") {
    const name = safeText(req.body?.name, 100);
    const email = safeText(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!name || !validEmail(email) || password.length < 10) {
      res.status(400).json({
        error: "Use your name, a valid email, and a password of at least 10 characters.",
      });
      return;
    }

    const existingEmail = db
      .prepare("SELECT id FROM customer_accounts WHERE email = ? COLLATE NOCASE")
      .get(email);
    if (existingEmail) {
      res.status(409).json({ error: "An account with this email already exists. Please sign in." });
      return;
    }

    const rawHandle =
      safeText(req.body?.handle, 32)
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "")
        .slice(0, 24) ||
      email
        .split("@")[0]
        .replace(/[^a-z0-9_]/g, "")
        .slice(0, 24) ||
      "partner";

    let handle = rawHandle.length >= 3 ? rawHandle : `${rawHandle}_brand`;
    let suffix = 1;
    while (
      db.prepare("SELECT id FROM customer_accounts WHERE handle = ? COLLATE NOCASE").get(handle)
    ) {
      handle = `${rawHandle.slice(0, 20)}${suffix++}`;
    }

    const id = crypto.randomUUID();
    const { salt, hash } = hashPassword(password);
    db.prepare(
      `INSERT INTO customer_accounts (id, name, email, password_salt, password_hash, handle)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, name, email, salt, hash, handle);

    const token = issueSession("customer_sessions", "customer_id", id);
    setSessionCookie(res, "rex_customer", token);
    res.status(201).json({
      ok: true,
      user: { id, name, email, handle, bio: "" },
    });
    return;
  }

  if (action === "login") {
    const email = safeText(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    const account = db
      .prepare(
        `SELECT id, name, email, handle, bio, password_salt, password_hash
         FROM customer_accounts
         WHERE email = ? COLLATE NOCASE`,
      )
      .get(email) as
      | {
          id: string;
          name: string;
          email: string;
          handle: string;
          bio: string;
          password_salt: string;
          password_hash: string;
        }
      | undefined;

    if (!account || !verifyPassword(password, account.password_salt, account.password_hash)) {
      res.status(401).json({ error: "Email or password did not match." });
      return;
    }

    const token = issueSession("customer_sessions", "customer_id", account.id);
    setSessionCookie(res, "rex_customer", token);
    res.json({
      ok: true,
      user: {
        id: account.id,
        name: account.name,
        email: account.email,
        handle: account.handle,
        bio: account.bio,
      },
    });
    return;
  }

  if (action === "profile") {
    const user = getCurrentCustomer(req);
    if (!user) {
      res.status(401).json({ error: "Sign in to update your profile." });
      return;
    }

    const name = safeText(req.body?.name, 100);
    const bio = safeText(req.body?.bio, 500);
    const handle = safeText(req.body?.handle, 32)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "");

    if (!name || handle.length < 3) {
      res.status(400).json({ error: "Name and a 3–32 character profile handle are required." });
      return;
    }

    const collision = db
      .prepare("SELECT id FROM customer_accounts WHERE handle = ? COLLATE NOCASE AND id <> ?")
      .get(handle, user.id);

    if (collision) {
      res.status(409).json({ error: "That profile handle is already taken." });
      return;
    }

    db.prepare("UPDATE customer_accounts SET name = ?, handle = ?, bio = ? WHERE id = ?").run(
      name,
      handle,
      bio,
      user.id,
    );

    res.json({ ok: true, user: { ...user, name, handle, bio } });
    return;
  }

  res.status(400).json({ error: "Unknown account action." });
});
