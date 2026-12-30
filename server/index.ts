import fs from "node:fs";
import path from "node:path";
import express from "express";
import { initDatabase } from "./db.js";
import { accountRouter } from "./routes/account.js";
import { adminRouter } from "./routes/admin.js";
import { publicRouter } from "./routes/public.js";

initDatabase();

const publicPort = Number(process.env.PORT || 3001);
const adminPort = Number(process.env.ADMIN_PORT || 3002);

function applySecurityHeaders(_req: express.Request, res: express.Response, next: express.NextFunction) {
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' blob: data:",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
}

/* ── 1. PUBLIC PORTFOLIO WEBSITE (NO ADMIN ROUTES OR HTML) ─────────────── */
const publicApp = express();
publicApp.disable("x-powered-by");
publicApp.use(applySecurityHeaders);
publicApp.use(express.json({ limit: "1mb" }));

publicApp.use("/api", publicRouter);
publicApp.use("/api/account", accountRouter);
publicApp.all("/api/*", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found on public server." });
});

const clientDist = path.resolve(process.cwd(), "dist-client");
if (process.env.NODE_ENV !== "development" && fs.existsSync(clientDist)) {
  publicApp.use(
    express.static(clientDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=86400");
        }
      },
    }),
  );
  publicApp.get("*", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

publicApp.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Public server error:", err);
  res.status(500).json({ error: "Internal server error." });
});

/* ── 2. SEPARATE ADMIN WEBSITE (DEDICATED PORT & STANDALONE BUNDLE) ───── */
const adminApp = express();
adminApp.disable("x-powered-by");
adminApp.use(applySecurityHeaders);
adminApp.use(express.json({ limit: "1mb" }));

adminApp.use("/api/admin", adminRouter);
adminApp.use("/api", publicRouter);
adminApp.all("/api/*", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found on admin server." });
});

const adminDist = path.resolve(process.cwd(), "dist-admin");
if (process.env.NODE_ENV !== "development" && fs.existsSync(adminDist)) {
  adminApp.use(
    express.static(adminDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=86400");
        }
      },
    }),
  );
  adminApp.get("*", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(adminDist, "index.html"));
  });
}

adminApp.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Admin server error:", err);
  res.status(500).json({ error: "Internal server error." });
});

publicApp.listen(publicPort, "127.0.0.1", () => {
  console.log(`REX ER KHELA Public Website listening on http://127.0.0.1:${publicPort}`);
});

if (adminPort > 0) {
  adminApp.listen(adminPort, "127.0.0.1", () => {
    console.log(`REX ER KHELA Separate Admin Website listening on http://127.0.0.1:${adminPort}`);
  });
}
