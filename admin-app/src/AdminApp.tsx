import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  TicketPercent,
  Trash2,
  Trophy,
} from "lucide-react";
import type {
  FullSitePayload,
  GameScoreRow,
  InquiryRecord,
  PartnershipPlan,
  PortfolioItem,
} from "@shared/portfolio";

type StudioTab = "instagram" | "niche" | "portfolio" | "inquiries" | "tournament";

interface AdminVoucherRow {
  week_key: string;
  winner_tag: string;
  winning_score: number;
  level_reached: number;
  coupon_code: string;
  discount_pct: number;
  redeemed: number;
  redeemed_inquiry_id: string | null;
  awarded_at: string;
  has_claim_pin: number;
}

interface AdminOverview extends FullSitePayload {
  inquiries: InquiryRecord[];
  tournament: {
    weekKey: string;
    endsAt: string;
    discountPct: number;
    standings: GameScoreRow[];
    vouchers: AdminVoucherRow[];
  };
}

async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || "Request failed.");
  }
  return data;
}

function toNumberOrNull(val: FormDataEntryValue | null): number | null {
  if (val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function fmt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-IN").format(value);
}

function fmtDate(unix: number): string {
  if (!unix) return "Never";
  return new Date(unix * 1000).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function parseDeliverables(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

export function AdminApp() {
  const params = new URLSearchParams(window.location.search);
  const resetToken = params.get("reset") || "";

  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState("jogajog.rexerkhela@gmail.com");

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>("instagram");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [editingItem, setEditingItem] = useState<PortfolioItem | null>(null);
  const [showNewPortfolioForm, setShowNewPortfolioForm] = useState(false);

  async function loadOverview() {
    const data = await apiRequest<AdminOverview>("/api/admin/overview", { cache: "no-store" });
    setOverview(data);
  }

  useEffect(() => {
    void apiRequest<{ authenticated: boolean; email: string; setupRequired: boolean }>(
      "/api/admin/session",
      { cache: "no-store" },
    )
      .then(async (session) => {
        setAuthenticated(session.authenticated);
        setSetupRequired(session.setupRequired);
        setOwnerEmail(session.email);
        if (session.authenticated) {
          await loadOverview();
        }
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));
  }, []);

  function clearAlerts() {
    setNotice("");
    setError("");
  }

  async function handleSetup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest("/api/admin/setup", {
        method: "POST",
        body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") }),
      });
      setAuthenticated(true);
      setSetupRequired(false);
      await loadOverview();
      setNotice("Separate Admin Studio initialized! You are signed in.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Setup failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") }),
      });
      setAuthenticated(true);
      await loadOverview();
      setNotice("Signed in to Separate Admin Studio.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest("/api/admin/reset", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, password: fd.get("password") }),
      });
      window.history.replaceState({}, "", "/");
      setNotice("Password updated. Sign in with your new password.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot() {
    clearAlerts();
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>("/api/admin/forgot", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reset link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await apiRequest("/api/admin/logout", { method: "POST", body: JSON.stringify({}) });
    setAuthenticated(false);
    setOverview(null);
    setNotice("Signed out cleanly.");
  }

  async function handleSaveInstagram(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest("/api/admin/instagram", {
        method: "PUT",
        body: JSON.stringify({
          followers: Number(fd.get("followers") || 0),
          totalReach: toNumberOrNull(fd.get("totalReach")),
          totalSaves: toNumberOrNull(fd.get("totalSaves")),
          totalLikes: toNumberOrNull(fd.get("totalLikes")),
          totalComments: toNumberOrNull(fd.get("totalComments")),
          postsCount: Number(fd.get("postsCount") || 0),
          nonFollowerPct: toNumberOrNull(fd.get("nonFollowerPct")),
          profileVisits: toNumberOrNull(fd.get("profileVisits")),
          periodStart: String(fd.get("periodStart") || ""),
          periodEnd: String(fd.get("periodEnd") || ""),
          sourceLabel: String(fd.get("sourceLabel") || "Instagram Professional Dashboard (Manual)"),
          notes: String(fd.get("notes") || ""),
          recordHistory: fd.get("recordHistory") === "on",
          historyLabel: String(fd.get("historyLabel") || ""),
        }),
      });
      await loadOverview();
      setNotice("Instagram metrics published live to the public portfolio website!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save metrics.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteHistory(id: string) {
    clearAlerts();
    try {
      await apiRequest(`/api/admin/history/${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadOverview();
      setNotice("Snapshot removed from timeline.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete snapshot.");
    }
  }

  async function handleSaveNicheAndBrand(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!overview) return;
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);

    const subNiches = String(fd.get("subNiches") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const formatMix = overview.profile.formatMix.map((item, idx) => ({
      label: String(fd.get(`formatLabel_${idx}`) || item.label),
      pct: Number(fd.get(`formatPct_${idx}`) || 0),
    }));

    const topRegions = overview.profile.demographics.topRegions.map((item, idx) => ({
      label: String(fd.get(`regionLabel_${idx}`) || item.label),
      pct: Number(fd.get(`regionPct_${idx}`) || 0),
    }));

    const ageBrackets = overview.profile.demographics.ageBrackets.map((item, idx) => ({
      label: String(fd.get(`ageLabel_${idx}`) || item.label),
      pct: Number(fd.get(`agePct_${idx}`) || 0),
    }));

    const contentPillars = overview.profile.contentPillars.map((p, idx) => ({
      title: String(fd.get(`pillarTitle_${idx}`) || p.title),
      description: String(fd.get(`pillarDesc_${idx}`) || p.description),
      accent: p.accent,
    }));

    try {
      await apiRequest("/api/admin/profile", {
        method: "PUT",
        body: JSON.stringify({
          creatorName: String(fd.get("creatorName")),
          brandName: String(fd.get("brandName")),
          handle: String(fd.get("handle")),
          tagline: String(fd.get("tagline")),
          heroHeadlineTop: String(fd.get("heroHeadlineTop")),
          heroHeadlineAccent: String(fd.get("heroHeadlineAccent")),
          heroIntro: String(fd.get("heroIntro")),
          creatorStory: String(fd.get("creatorStory")),
          levelBadge: String(fd.get("levelBadge")),
          primaryNiche: String(fd.get("primaryNiche")),
          subNiches,
          primaryLanguage: String(fd.get("primaryLanguage")),
          audienceRegion: String(fd.get("audienceRegion")),
          instagramUrl: String(fd.get("instagramUrl")),
          youtubeUrl: String(fd.get("youtubeUrl")),
          discordUrl: String(fd.get("discordUrl")),
          communityName: String(fd.get("communityName")),
          contentPillars,
          formatMix,
          demographics: {
            configured: fd.get("demographicsConfigured") === "on",
            note: String(fd.get("demographicsNote") || ""),
            topRegions,
            ageBrackets,
            genderSplit: {
              menPct: Number(fd.get("menPct") || 0),
              womenPct: Number(fd.get("womenPct") || 0),
            },
            peakHours: String(fd.get("peakHours") || ""),
          },
        }),
      });
      await loadOverview();
      setNotice("Brand identity, niche profile, and audience demographics saved!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePlatform(e: React.FormEvent<HTMLFormElement>, platform: string) {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest(`/api/admin/platforms/${platform}`, {
        method: "PUT",
        body: JSON.stringify({
          handle: String(fd.get("handle")),
          url: String(fd.get("url")),
          followers: toNumberOrNull(fd.get("followers")),
          contentCount: toNumberOrNull(fd.get("contentCount")),
          highlightLabel: String(fd.get("highlightLabel") || ""),
          sourceLabel: String(fd.get("sourceLabel") || "Manual update"),
        }),
      });
      await loadOverview();
      setNotice(`${platform.toUpperCase()} stats updated!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update platform.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePortfolioItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    const payload = {
      title: String(fd.get("title")),
      category: String(fd.get("category")),
      formatLabel: String(fd.get("formatLabel")),
      instagramUrl: String(fd.get("instagramUrl") || ""),
      caption: String(fd.get("caption")),
      hookSummary: String(fd.get("hookSummary") || ""),
      brandPartner: String(fd.get("brandPartner") || ""),
      reach: toNumberOrNull(fd.get("reach")),
      saves: toNumberOrNull(fd.get("saves")),
      likes: toNumberOrNull(fd.get("likes")),
      postedDate: String(fd.get("postedDate") || ""),
      accent: "yellow",
      featured: fd.get("featured") === "on",
      sortOrder: Number(fd.get("sortOrder") || 10),
    };

    try {
      if (editingItem) {
        await apiRequest(`/api/admin/portfolio/${editingItem.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setNotice("Portfolio item updated!");
      } else {
        await apiRequest("/api/admin/portfolio", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice("New portfolio item added!");
      }
      setEditingItem(null);
      setShowNewPortfolioForm(false);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save portfolio item.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePortfolioItem(id: string) {
    clearAlerts();
    try {
      await apiRequest(`/api/admin/portfolio/${id}`, { method: "DELETE" });
      await loadOverview();
      setNotice("Portfolio item deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete item.");
    }
  }

  async function handleUpdatePlan(e: React.FormEvent<HTMLFormElement>, plan: PartnershipPlan) {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    const deliverables = String(fd.get("deliverables") || "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await apiRequest(`/api/admin/plans/${plan.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: String(fd.get("title")),
          tagline: String(fd.get("tagline")),
          description: String(fd.get("description")),
          deliverables,
          priceInr: Number(fd.get("priceInr") || 0),
          featured: fd.get("featured") === "on",
        }),
      });
      await loadOverview();
      setNotice(`Saved "${String(fd.get("title"))}" rate card plan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update plan.");
    } finally {
      setBusy(false);
    }
  }

  async function handleInquiryUpdate(id: string, status: string, ownerNotes: string) {
    clearAlerts();
    try {
      await apiRequest(`/api/admin/inquiries/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, ownerNotes }),
      });
      await loadOverview();
      setNotice("Inquiry updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update inquiry.");
    }
  }

  async function handleAwardWeek(weekKey?: string) {
    clearAlerts();
    setBusy(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        voucher: AdminVoucherRow;
      }>("/api/admin/tournament/award-week", {
        method: "POST",
        body: JSON.stringify({ weekKey: weekKey ?? overview?.tournament.weekKey }),
      });
      await loadOverview();
      setNotice(
        `Awarded ${res.voucher.discount_pct}% OFF voucher (${res.voucher.coupon_code}) to ${res.voucher.winner_tag} for ${res.voucher.week_key}!`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not award weekly champion.");
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearAlerts();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest("/api/admin/change-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: fd.get("currentPassword"),
          newPassword: fd.get("newPassword"),
        }),
      });
      e.currentTarget.reset();
      setNotice("Owner password updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change password.");
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
        <div className="h-80 animate-pulse rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  const publicSiteUrl =
    window.location.port === "5174"
      ? "http://127.0.0.1:5173"
      : `${window.location.protocol}//${window.location.hostname}:3001`;

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
      {/* Separate Admin Website Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-glass)] pb-6">
        <div className="flex items-center gap-3.5">
          <img
            src="/assets/rex-creator-favicon.jpg"
            alt="REX ER KHELA Admin"
            className="h-12 w-12 rounded-2xl border-2 border-[var(--accent-red-glow)] object-cover shadow-[0_8px_20px_rgba(220,38,38,0.5)]"
          />
          <div>
            <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
              SEPARATE ADMIN PORTAL · PORT {window.location.port || "3002"}
            </span>
            <h1 className="font-display text-2xl font-bold sm:text-4xl">
              REX DESK <span className="text-[var(--accent-red-text)]">/ OWNER STUDIO</span>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={publicSiteUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-3d-glass"
          >
            Open Public Website <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[var(--border-red)] bg-[var(--accent-red-soft)] px-3.5 py-2 text-xs text-[var(--bg-cream)] uppercase">
            <ShieldCheck className="h-3.5 w-3.5" /> Isolated Admin
          </span>
          {authenticated && (
            <>
              <a href="/api/admin/export" className="btn-3d-glass">
                <Download className="h-3.5 w-3.5" /> Backup JSON
              </a>
              <button type="button" onClick={handleLogout} className="btn-3d-glass">
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </>
          )}
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="mt-6 flex items-center gap-2.5 rounded-2xl border border-[var(--border-cream)] bg-[var(--bg-cream)]/10 px-4 py-3 text-sm text-[var(--bg-cream)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mt-6 rounded-2xl border border-[var(--border-red)] bg-[var(--accent-red-soft)] px-4 py-3 text-sm text-[var(--accent-red-text)]"
        >
          {error}
        </div>
      )}

      {resetToken ? (
        <div className="studio-panel-rounded mx-auto mt-12 max-w-md p-7">
          <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
            ONE-TIME RESET
          </span>
          <h2 className="font-display mt-2 text-2xl font-bold">Set a new owner password</h2>
          <form onSubmit={handleResetPassword} className="mt-5 space-y-4">
            <label className="block">
              <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                New Password (min 12 chars)
              </span>
              <input type="password" name="password" required minLength={12} className="input-rounded" />
            </label>
            <button type="submit" disabled={busy} className="btn-3d-red w-full">
              Update Password
            </button>
          </form>
        </div>
      ) : !authenticated ? (
        <div className="studio-panel-rounded mx-auto mt-12 max-w-md p-7">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-red)] text-[#faf2e1] shadow-[0_10px_24px_rgba(220,38,38,0.55)]">
            {setupRequired ? <Sparkles className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
          </div>

          {setupRequired ? (
            <>
              <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                FIRST-TIME SEPARATE ADMIN SETUP
              </span>
              <h2 className="font-display mt-1 text-2xl font-bold">Create Owner Password</h2>
              <p className="mt-2 text-sm text-[var(--text-body)]">
                Initialize your private Admin Website password for{" "}
                <strong className="text-[var(--bg-cream)]">{ownerEmail}</strong>.
              </p>
              <form onSubmit={handleSetup} className="mt-6 space-y-4">
                <input type="email" name="email" value={ownerEmail} readOnly className="input-rounded opacity-80" />
                <input
                  type="password"
                  name="password"
                  required
                  minLength={12}
                  placeholder="Choose password (min 12 characters)"
                  className="input-rounded"
                />
                <button type="submit" disabled={busy} className="btn-3d-red w-full">
                  {busy ? "Initializing..." : "Initialize Admin Website"}
                </button>
              </form>
            </>
          ) : (
            <>
              <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                SECURE OWNER ACCESS
              </span>
              <h2 className="font-display mt-1 text-2xl font-bold">Sign in to Admin Studio</h2>
              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <input
                  type="email"
                  name="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  required
                  className="input-rounded"
                />
                <input type="password" name="password" required placeholder="Owner password" className="input-rounded" />
                <button type="submit" disabled={busy} className="btn-3d-red w-full">
                  {busy ? "Signing in..." : "Open Admin Studio"}
                </button>
              </form>
              <button
                type="button"
                onClick={handleForgot}
                disabled={busy}
                className="font-mono-tech mt-4 cursor-pointer text-xs text-[var(--bg-cream)] underline"
              >
                Forgot password? Send reset link
              </button>
            </>
          )}
        </div>
      ) : (
        overview && (
          <div className="mt-8">
            <div className="flex flex-wrap gap-2 border-b border-[var(--border-glass)] pb-4">
              {(
                [
                  ["instagram", "1. Instagram Reach & Saves"],
                  ["niche", "2. Niche & Demographics"],
                  ["portfolio", "3. Portfolio Reels"],
                  ["inquiries", `4. Plan & Custom Inquiries (${overview.inquiries.length})`],
                  ["tournament", `5. Weekly Tournament (${overview.tournament.weekKey})`],
                ] as Array<[StudioTab, string]>
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => {
                    clearAlerts();
                    setActiveTab(tabId);
                  }}
                  className={`studio-tab-pill ${activeTab === tabId ? "is-active" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === "instagram" && (
              <div className="mt-8 space-y-8">
                <div className="studio-panel-rounded p-6 sm:p-8">
                  <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                    MANUAL ENTRY · FOLLOWERS, REACH & SAVES (VIEWS & SHARES REMOVED)
                  </span>
                  <h2 className="font-display mt-1 text-2xl font-bold">
                    Update Instagram Professional Dashboard
                  </h2>

                  <form onSubmit={handleSaveInstagram} className="mt-6 space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--bg-cream)] uppercase">
                          Followers *
                        </span>
                        <input
                          type="number"
                          name="followers"
                          required
                          min={0}
                          defaultValue={overview.instagram.followers}
                          className="input-rounded"
                        />
                      </label>

                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--accent-red-text)] uppercase">
                          Total Reach
                        </span>
                        <input
                          type="number"
                          name="totalReach"
                          min={0}
                          placeholder="Accounts reached"
                          defaultValue={overview.instagram.totalReach ?? ""}
                          className="input-rounded"
                        />
                      </label>

                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--accent-red-text)] uppercase">
                          Total Saves
                        </span>
                        <input
                          type="number"
                          name="totalSaves"
                          min={0}
                          placeholder="Bookmarks / saves"
                          defaultValue={overview.instagram.totalSaves ?? ""}
                          className="input-rounded"
                        />
                      </label>

                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Posts / Reels Count *
                        </span>
                        <input
                          type="number"
                          name="postsCount"
                          required
                          min={0}
                          defaultValue={overview.instagram.postsCount}
                          className="input-rounded"
                        />
                      </label>

                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Non-Follower Reach %
                        </span>
                        <input
                          type="number"
                          name="nonFollowerPct"
                          step="0.1"
                          min={0}
                          max={100}
                          defaultValue={overview.instagram.nonFollowerPct ?? ""}
                          className="input-rounded"
                        />
                      </label>

                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Total Likes
                        </span>
                        <input
                          type="number"
                          name="totalLikes"
                          min={0}
                          defaultValue={overview.instagram.totalLikes ?? ""}
                          className="input-rounded"
                        />
                      </label>

                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Total Comments
                        </span>
                        <input
                          type="number"
                          name="totalComments"
                          min={0}
                          defaultValue={overview.instagram.totalComments ?? ""}
                          className="input-rounded"
                        />
                      </label>

                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Profile Visits
                        </span>
                        <input
                          type="number"
                          name="profileVisits"
                          min={0}
                          defaultValue={overview.instagram.profileVisits ?? ""}
                          className="input-rounded"
                        />
                      </label>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-4">
                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Period Start
                        </span>
                        <input type="date" name="periodStart" defaultValue={overview.instagram.periodStart} className="input-rounded" />
                      </label>
                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Period End
                        </span>
                        <input type="date" name="periodEnd" defaultValue={overview.instagram.periodEnd} className="input-rounded" />
                      </label>
                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Source Label *
                        </span>
                        <input name="sourceLabel" required defaultValue={overview.instagram.sourceLabel} className="input-rounded" />
                      </label>
                      <label className="block">
                        <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                          Snapshot Label
                        </span>
                        <input name="historyLabel" placeholder="e.g. Dec 2026" className="input-rounded" />
                      </label>
                    </div>

                    <textarea name="notes" rows={2} defaultValue={overview.instagram.notes} className="input-rounded" />

                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-glass)] pt-5">
                      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text-body)]">
                        <input type="checkbox" name="recordHistory" defaultChecked className="h-4 w-4 accent-[var(--accent-red)]" />
                        Record snapshot in public Media Kit timeline
                      </label>
                      <button type="submit" disabled={busy} className="btn-3d-red">
                        <Save className="h-4 w-4" /> {busy ? "Publishing..." : "Publish Metrics"}
                      </button>
                    </div>
                  </form>
                </div>

                <div className="studio-panel-rounded p-6">
                  <h3 className="font-display text-xl font-bold">Logged Snapshots</h3>
                  <div className="mt-4 divide-y divide-[var(--border-glass)]">
                    {overview.history.map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                        <div>
                          <strong className="text-[var(--bg-cream)]">{entry.label}</strong>
                          <span className="font-mono-tech ml-3 text-[var(--text-muted)]">
                            Followers {fmt(entry.followers)} · Reach {fmt(entry.totalReach)} · Saves {fmt(entry.totalSaves)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteHistory(entry.id)}
                          className="cursor-pointer p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-red-text)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "niche" && (
              <div className="mt-8 space-y-8">
                <form onSubmit={handleSaveNicheAndBrand} className="studio-panel-rounded space-y-6 p-6 sm:p-8">
                  <h2 className="font-display text-2xl font-bold">Edit Brand, Niche & Demographics</h2>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <input name="creatorName" required defaultValue={overview.profile.creatorName} className="input-rounded" />
                    <input name="brandName" required defaultValue={overview.profile.brandName} className="input-rounded" />
                    <input name="handle" required defaultValue={overview.profile.handle} className="input-rounded" />
                    <input name="primaryNiche" required defaultValue={overview.profile.primaryNiche} className="input-rounded" />
                    <input name="primaryLanguage" required defaultValue={overview.profile.primaryLanguage} className="input-rounded" />
                    <input name="audienceRegion" required defaultValue={overview.profile.audienceRegion} className="input-rounded" />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <input name="subNiches" defaultValue={overview.profile.subNiches.join(", ")} className="input-rounded" />
                    <div className="grid grid-cols-3 gap-2">
                      <input name="levelBadge" required defaultValue={overview.profile.levelBadge} className="input-rounded" />
                      <input name="tagline" required defaultValue={overview.profile.tagline} className="input-rounded col-span-2" />
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <input name="heroHeadlineTop" required defaultValue={overview.profile.heroHeadlineTop} className="input-rounded" />
                    <input name="heroHeadlineAccent" required defaultValue={overview.profile.heroHeadlineAccent} className="input-rounded" />
                    <textarea name="heroIntro" rows={3} required defaultValue={overview.profile.heroIntro} className="input-rounded" />
                    <textarea name="creatorStory" rows={3} required defaultValue={overview.profile.creatorStory} className="input-rounded" />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-4">
                    <input name="instagramUrl" type="url" required defaultValue={overview.profile.instagramUrl} className="input-rounded" />
                    <input name="youtubeUrl" type="url" required defaultValue={overview.profile.youtubeUrl} className="input-rounded" />
                    <input name="discordUrl" type="url" required defaultValue={overview.profile.discordUrl} className="input-rounded" />
                    <input name="communityName" required defaultValue={overview.profile.communityName} className="input-rounded" />
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    {overview.profile.contentPillars.map((pillar, idx) => (
                      <div key={idx} className="space-y-2 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-deep)] p-4">
                        <input name={`pillarTitle_${idx}`} required defaultValue={pillar.title} className="input-rounded font-semibold" />
                        <textarea name={`pillarDesc_${idx}`} rows={2} required defaultValue={pillar.description} className="input-rounded text-xs" />
                      </div>
                    ))}
                  </div>

                  <div className="grid gap-6 md:grid-cols-3">
                    <div className="space-y-2">
                      <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">Format Mix (%)</span>
                      {overview.profile.formatMix.map((fmtItem, idx) => (
                        <div key={idx} className="grid grid-cols-3 gap-2">
                          <input name={`formatLabel_${idx}`} defaultValue={fmtItem.label} className="input-rounded col-span-2" />
                          <input type="number" name={`formatPct_${idx}`} defaultValue={fmtItem.pct} className="input-rounded" />
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">Top Regions (%)</span>
                      {overview.profile.demographics.topRegions.map((reg, idx) => (
                        <div key={idx} className="grid grid-cols-3 gap-2">
                          <input name={`regionLabel_${idx}`} defaultValue={reg.label} className="input-rounded col-span-2" />
                          <input type="number" name={`regionPct_${idx}`} defaultValue={reg.pct} className="input-rounded" />
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">Age Brackets (%)</span>
                      {overview.profile.demographics.ageBrackets.map((age, idx) => (
                        <div key={idx} className="grid grid-cols-3 gap-2">
                          <input name={`ageLabel_${idx}`} defaultValue={age.label} className="input-rounded col-span-2" />
                          <input type="number" name={`agePct_${idx}`} defaultValue={age.pct} className="input-rounded" />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-4">
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" name="demographicsConfigured" defaultChecked={overview.profile.demographics.configured} className="h-4 w-4 accent-[var(--accent-red)]" />
                      Verified Demographics
                    </label>
                    <input type="number" name="menPct" placeholder="Men %" defaultValue={overview.profile.demographics.genderSplit.menPct} className="input-rounded" />
                    <input type="number" name="womenPct" placeholder="Women %" defaultValue={overview.profile.demographics.genderSplit.womenPct} className="input-rounded" />
                    <input name="peakHours" placeholder="Peak Hours" defaultValue={overview.profile.demographics.peakHours} className="input-rounded" />
                  </div>
                  <input type="hidden" name="demographicsNote" value={overview.profile.demographics.note} />

                  <button type="submit" disabled={busy} className="btn-3d-red">
                    <Save className="h-4 w-4" /> Save Brand & Demographics
                  </button>
                </form>

                <div className="grid gap-6 md:grid-cols-2">
                  {overview.platforms.map((plat) => (
                    <form
                      key={plat.platform}
                      onSubmit={(e) => void handleSavePlatform(e, plat.platform)}
                      className="studio-panel-rounded space-y-4 p-6"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                          {plat.displayName} (Manual Stats)
                        </span>
                        <span className="font-mono-tech text-xs text-[var(--text-muted)]">
                          {fmtDate(plat.updatedAt)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <input name="handle" defaultValue={plat.handle} className="input-rounded" />
                        <input type="number" name="followers" placeholder="Followers/Subs" defaultValue={plat.followers ?? ""} className="input-rounded" />
                        <input type="number" name="contentCount" placeholder="Videos" defaultValue={plat.contentCount ?? ""} className="input-rounded" />
                      </div>
                      <input name="url" type="url" defaultValue={plat.url} className="input-rounded" />
                      <div className="grid grid-cols-2 gap-3">
                        <input name="highlightLabel" defaultValue={plat.highlightLabel} className="input-rounded" />
                        <input name="sourceLabel" defaultValue={plat.sourceLabel} className="input-rounded" />
                      </div>
                      <button type="submit" disabled={busy} className="btn-3d-glass w-full">
                        Update {plat.displayName}
                      </button>
                    </form>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "portfolio" && (
              <div className="mt-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="font-display text-2xl font-bold">Manage Portfolio Reels</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(null);
                      setShowNewPortfolioForm((prev) => !prev);
                    }}
                    className="btn-3d-red"
                  >
                    <Plus className="h-4 w-4" /> Add Portfolio Reel
                  </button>
                </div>

                {(showNewPortfolioForm || editingItem) && (
                  <form
                    key={editingItem?.id ?? "new-item"}
                    onSubmit={handleSavePortfolioItem}
                    className="studio-panel-rounded space-y-4 !border-[var(--border-red)] p-6"
                  >
                    <div className="grid gap-4 sm:grid-cols-3">
                      <input name="title" required placeholder="Title" defaultValue={editingItem?.title ?? ""} className="input-rounded" />
                      <input name="category" required placeholder="Category" defaultValue={editingItem?.category ?? "Reels"} className="input-rounded" />
                      <input name="formatLabel" required placeholder="Format" defaultValue={editingItem?.formatLabel ?? "Instagram Reel · 9:16"} className="input-rounded" />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <input name="instagramUrl" placeholder="Instagram URL" defaultValue={editingItem?.instagramUrl ?? "https://www.instagram.com/rexerkhela/"} className="input-rounded" />
                      <input name="brandPartner" placeholder="Brand / Series" defaultValue={editingItem?.brandPartner ?? ""} className="input-rounded" />
                      <input name="postedDate" placeholder="Date" defaultValue={editingItem?.postedDate ?? ""} className="input-rounded" />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <input type="number" name="reach" placeholder="Reach" defaultValue={editingItem?.reach ?? ""} className="input-rounded" />
                      <input type="number" name="saves" placeholder="Saves" defaultValue={editingItem?.saves ?? ""} className="input-rounded" />
                      <input type="number" name="likes" placeholder="Likes" defaultValue={editingItem?.likes ?? ""} className="input-rounded" />
                    </div>
                    <textarea name="caption" rows={2} required placeholder="Caption / Description" defaultValue={editingItem?.caption ?? ""} className="input-rounded" />
                    <input name="hookSummary" placeholder="Hook summary" defaultValue={editingItem?.hookSummary ?? ""} className="input-rounded" />
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="featured" defaultChecked={editingItem?.featured ?? true} className="h-4 w-4 accent-[var(--accent-red)]" />
                        Feature on Home page
                      </label>
                      <button type="submit" disabled={busy} className="btn-3d-red">
                        Save Portfolio Item
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  {overview.portfolioItems.map((item) => (
                    <div key={item.id} className="studio-panel-rounded flex flex-col justify-between p-5">
                      <div>
                        <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                          {item.category} · {item.formatLabel}
                        </span>
                        <h3 className="font-display mt-2 text-lg font-bold">{item.title}</h3>
                        <p className="mt-1 text-xs text-[var(--text-body)]">{item.caption}</p>
                        <div className="font-mono-tech mt-3 flex gap-3 text-[11px] text-[var(--text-muted)]">
                          <span>Reach: {fmt(item.reach)}</span>
                          <span>Saves: {fmt(item.saves)}</span>
                          <span>Likes: {fmt(item.likes)}</span>
                        </div>
                      </div>
                      <div className="mt-4 flex gap-3 border-t border-[var(--border-glass)] pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShowNewPortfolioForm(false);
                            setEditingItem(item);
                          }}
                          className="btn-3d-glass !min-h-9 !px-3.5 !text-xs"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePortfolioItem(item.id)}
                          className="font-mono-tech cursor-pointer text-xs text-[var(--accent-red-text)] hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "inquiries" && (
              <div className="mt-8 space-y-10">
                <div>
                  <h2 className="font-display text-2xl font-bold">
                    Brand Plan & Custom Requests ({overview.inquiries.length})
                  </h2>
                  <div className="mt-4 space-y-4">
                    {overview.inquiries.length === 0 ? (
                      <div className="studio-panel-rounded p-10 text-center text-sm text-[var(--text-body)]">
                        No campaign inquiries or custom plan requests yet.
                      </div>
                    ) : (
                      overview.inquiries.map((inq) => (
                        <InquiryCard key={inq.id} inquiry={inq} onSave={handleInquiryUpdate} />
                      ))
                    )}
                  </div>
                </div>

                <div className="border-t border-[var(--border-glass)] pt-8">
                  <div className="mb-4 flex items-center gap-2">
                    <Layers className="h-5 w-5 text-[var(--accent-red-text)]" />
                    <h2 className="font-display text-2xl font-bold">Edit Preset Rate Card Plans</h2>
                  </div>
                  <div className="grid gap-5 md:grid-cols-2">
                    {overview.plans.map((plan) => (
                      <form
                        key={plan.id}
                        onSubmit={(e) => void handleUpdatePlan(e, plan)}
                        className="studio-panel-rounded space-y-3 p-5"
                      >
                        <div className="grid grid-cols-3 gap-3">
                          <input name="title" required defaultValue={plan.title} className="input-rounded col-span-2" />
                          <input type="number" name="priceInr" required min={0} defaultValue={plan.priceInr} className="input-rounded" />
                        </div>
                        <input name="tagline" required defaultValue={plan.tagline} className="input-rounded" />
                        <textarea name="description" rows={2} required defaultValue={plan.description} className="input-rounded text-xs" />
                        <textarea name="deliverables" rows={3} required defaultValue={plan.deliverables.join("\n")} className="input-rounded text-xs" />
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-2 text-xs">
                            <input type="checkbox" name="featured" defaultChecked={plan.featured} className="h-4 w-4 accent-[var(--accent-red)]" />
                            Popular badge
                          </label>
                          <button type="submit" disabled={busy} className="btn-3d-glass !min-h-9 !px-3.5 !text-xs">
                            Save Plan
                          </button>
                        </div>
                      </form>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleChangePassword} className="studio-panel-rounded max-w-lg space-y-4 p-6">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-[var(--accent-red-text)]" />
                    <h3 className="font-display text-lg font-bold">Change Admin Password</h3>
                  </div>
                  <input type="password" name="currentPassword" required placeholder="Current password" className="input-rounded" />
                  <input type="password" name="newPassword" required minLength={12} placeholder="New password (min 12 chars)" className="input-rounded" />
                  <button type="submit" disabled={busy} className="btn-3d-glass">
                    Update Password
                  </button>
                </form>
              </div>
            )}

            {activeTab === "tournament" && (
              <div className="mt-8 space-y-8">
                <div className="studio-panel-rounded p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-glass)] pb-4">
                    <div>
                      <span className="font-mono-tech inline-flex items-center gap-1.5 text-xs text-[var(--accent-amber)] uppercase">
                        <Trophy className="h-3.5 w-3.5" /> WEEK {overview.tournament.weekKey} · #1 WINNER GETS 50% OFF
                      </span>
                      <h2 className="font-display mt-1 text-2xl font-bold">
                        Weekly 3D Shooter Tournament &amp; 50% Coupons
                      </h2>
                    </div>
                    <button
                      type="button"
                      disabled={busy || overview.tournament.standings.length === 0}
                      onClick={() => void handleAwardWeek(overview.tournament.weekKey)}
                      className="btn-3d-red disabled:opacity-50"
                    >
                      <TicketPercent className="h-4 w-4" />
                      Award Current Week Winner (50% Off)
                    </button>
                  </div>

                  <div className="mt-6 grid gap-6 lg:grid-cols-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[var(--bg-cream)]">
                        Current Week Top Runners ({overview.tournament.standings.length})
                      </h3>
                      {overview.tournament.standings.length === 0 ? (
                        <p className="mt-3 text-sm text-[var(--text-body)]">
                          No tournament scores submitted yet for {overview.tournament.weekKey}.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2.5">
                          {overview.tournament.standings.map((row, idx) => (
                            <div
                              key={row.id}
                              className="flex items-center justify-between rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-deep)]/75 px-4 py-3 text-sm"
                            >
                              <div className="flex items-center gap-3">
                                <span
                                  className={`font-mono-tech flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                                    idx === 0
                                      ? "bg-[var(--accent-red)] text-[#faf2e1]"
                                      : "bg-[var(--bg-surface)] text-[var(--text-body)]"
                                  }`}
                                >
                                  #{idx + 1}
                                </span>
                                <div>
                                  <strong className="block">{row.player_tag}</strong>
                                  <span className="font-mono-tech text-xs text-[var(--text-muted)]">
                                    Level {row.level_reached} · Combo x{row.combo_max}
                                  </span>
                                </div>
                              </div>
                              <strong className="font-mono-tech text-[var(--bg-cream)]">
                                {fmt(row.score)} PTS
                              </strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display text-lg font-bold text-[var(--bg-cream)]">
                        Settled 50% Winner Vouchers ({overview.tournament.vouchers.length})
                      </h3>
                      {overview.tournament.vouchers.length === 0 ? (
                        <p className="mt-3 text-sm text-[var(--text-body)]">
                          No settled weekly vouchers yet. Click &ldquo;Award Current Week Winner (50% Off)&rdquo; or wait for automatic weekly turnover.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2.5">
                          {overview.tournament.vouchers.map((v) => (
                            <div
                              key={v.week_key}
                              className="rounded-2xl border border-[var(--border-red)] bg-[var(--bg-deep)]/80 p-4 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono-tech font-bold text-[var(--accent-amber)] uppercase">
                                  {v.week_key} · {v.winner_tag} ({fmt(v.winning_score)} pts · Lv {v.level_reached})
                                </span>
                                <span
                                  className={`font-mono-tech rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                    v.redeemed
                                      ? "bg-[var(--bg-surface)] text-[var(--text-muted)]"
                                      : "bg-[var(--accent-red)] text-[#faf2e1]"
                                  }`}
                                >
                                  {v.redeemed ? "Redeemed" : `${v.discount_pct}% Unredeemed`}
                                </span>
                              </div>
                              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                <code className="font-mono-tech rounded-lg bg-[#140c10] px-2.5 py-1 text-sm font-bold text-[var(--bg-cream)]">
                                  {v.coupon_code}
                                </code>
                                {v.redeemed_inquiry_id && (
                                  <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                                    Inquiry: {v.redeemed_inquiry_id.slice(0, 8)}...
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}

function InquiryCard({
  inquiry,
  onSave,
}: {
  inquiry: InquiryRecord;
  onSave: (id: string, status: string, ownerNotes: string) => Promise<void>;
}) {
  const [status, setStatus] = useState<string>(inquiry.status);
  const [notes, setNotes] = useState(inquiry.owner_notes || "");
  const deliverables = parseDeliverables(inquiry.custom_deliverables_json);

  return (
    <div className="studio-panel-rounded p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <strong className="font-display text-lg">{inquiry.brand}</strong>
            <span className="font-mono-tech rounded-full bg-[var(--bg-deep)] px-3 py-0.5 text-xs text-[var(--bg-cream)]">
              {inquiry.plan_title}
            </span>
            {inquiry.plan_type === "custom" && (
              <span className="font-mono-tech rounded-full bg-[var(--bg-cream)] px-2.5 py-0.5 text-[10px] font-bold text-[#120b0e] uppercase">
                Custom Plan Request
              </span>
            )}
            {Boolean(inquiry.coupon_code) && (
              <span className="font-mono-tech rounded-full border border-[var(--accent-amber)]/50 bg-[#251a07] px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent-amber)] uppercase">
                {inquiry.discount_pct ?? 50}% Coupon: {inquiry.coupon_code}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {inquiry.name} ·{" "}
            <a href={`mailto:${inquiry.email}`} className="text-[var(--accent-red-text)] underline">
              {inquiry.email}
            </a>{" "}
            · {inquiry.created_at}
            {inquiry.timeline ? ` · Timeline: ${inquiry.timeline}` : ""}
          </p>
        </div>
        <div className="font-display text-xl font-bold text-[var(--bg-cream)]">
          ₹{fmt(inquiry.budget_inr)}
        </div>
      </div>

      {deliverables.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {deliverables.map((d) => (
            <span
              key={d}
              className="font-mono-tech rounded-full border border-[var(--border-red)] bg-[var(--accent-red-soft)] px-3 py-0.5 text-[11px] text-[var(--bg-cream)]"
            >
              {d}
            </span>
          ))}
        </div>
      )}

      <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-[var(--bg-deep)]/65 p-3 text-sm text-[var(--text-body)]">
        {inquiry.message}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--border-glass)] pt-4">
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="input-rounded !w-auto">
          <option value="new">New</option>
          <option value="reviewing">Reviewing</option>
          <option value="contacted">Contacted</option>
          <option value="closed">Closed</option>
        </select>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Private creator notes..."
          className="input-rounded flex-1"
        />
        <button type="button" onClick={() => void onSave(inquiry.id, status, notes)} className="btn-3d-red !min-h-10 !px-4 !text-xs">
          Save Lead
        </button>
      </div>
    </div>
  );
}
