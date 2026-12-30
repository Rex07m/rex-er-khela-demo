import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CheckCircle2, LogOut, Sparkles, UserCheck } from "lucide-react";
import type { CustomerUser } from "@/types/portfolio";
import { formatIndianNumber } from "@/lib/PortfolioContext";
import { PageShellMotion } from "@/components/MotionPrimitives";
import "@/styles/account.css";

interface CustomerInquiry {
  id: string;
  brand: string;
  plan_type: string;
  plan_title: string;
  custom_deliverables_json: string;
  budget_inr: number;
  timeline: string;
  status: string;
  email_sent: number;
  created_at: string;
}

function parseDeliverables(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

export function AccountPage() {
  const [user, setUser] = useState<CustomerUser | null>(null);
  const [inquiries, setInquiries] = useState<CustomerInquiry[]>([]);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadAccount() {
    try {
      const res = await fetch("/api/account", { cache: "no-store" });
      const data = (await res.json()) as {
        user?: CustomerUser | null;
        inquiries?: CustomerInquiry[];
      };
      setUser(data.user ?? null);
      setInquiries(data.inquiries ?? []);
    } catch {
      setError("Could not load client portal.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadAccount();
  }, []);

  async function handleAuth(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const fd = new FormData(e.currentTarget);

    try {
      const res = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode,
          name: fd.get("name"),
          handle: fd.get("handle"),
          email: fd.get("email"),
          password: fd.get("password"),
        }),
      });
      const data = (await res.json()) as { user?: CustomerUser; error?: string };
      if (!res.ok || !data.user) throw new Error(data.error || "Authentication failed.");
      setUser(data.user);
      setMessage(mode === "register" ? "Client profile created." : "Welcome back!");
      await loadAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const fd = new FormData(e.currentTarget);

    try {
      const res = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "profile",
          name: fd.get("name"),
          handle: fd.get("handle"),
          bio: fd.get("bio"),
        }),
      });
      const data = (await res.json()) as { user?: CustomerUser; error?: string };
      if (!res.ok || !data.user) throw new Error(data.error || "Could not update profile.");
      setUser(data.user);
      setMessage("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setUser(null);
    setInquiries([]);
    setMode("login");
    setMessage("Signed out.");
  }

  return (
    <PageShellMotion>
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
        <div className="max-w-2xl">
          <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
            BRAND & PARTNER PORTAL
          </span>
          <h1 className="font-display mt-2 text-4xl font-bold sm:text-5xl">
            Track your <span className="text-[var(--accent-red-text)]">campaign briefs.</span>
          </h1>
          <p className="mt-3 text-base text-[var(--text-body)]">
            Create a private brand profile to manage your details and monitor every preset or custom
            plan inquiry sent to REX ER KHELA.
          </p>
        </div>

        {message && (
          <div
            role="status"
            className="mt-6 flex items-center gap-2 rounded-2xl border border-[var(--border-cream)] bg-[var(--bg-cream)]/10 px-4 py-3 text-sm text-[var(--bg-cream)]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
            <span>{message}</span>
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

        {user ? (
          <div className="mt-10 grid gap-8 lg:grid-cols-12">
            <div className="portal-card-rounded p-6 lg:col-span-5">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-glass)] pb-5">
                <div className="flex items-center gap-3">
                  <div className="portal-avatar-badge">
                    {user.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <span className="font-mono-tech block text-[11px] text-[var(--accent-red-text)] uppercase">
                      Client Profile
                    </span>
                    <strong className="font-mono-tech text-sm">@{user.handle}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-3d-glass !min-h-9 !px-3.5 !text-xs"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                <label className="block">
                  <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                    Display Name
                  </span>
                  <input
                    name="name"
                    required
                    maxLength={100}
                    defaultValue={user.name}
                    className="input-rounded"
                  />
                </label>

                <label className="block">
                  <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                    Handle
                  </span>
                  <input
                    name="handle"
                    required
                    minLength={3}
                    maxLength={32}
                    defaultValue={user.handle}
                    className="input-rounded"
                  />
                </label>

                <label className="block">
                  <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                    Brand / Company Bio
                  </span>
                  <textarea
                    name="bio"
                    rows={4}
                    maxLength={500}
                    defaultValue={user.bio}
                    placeholder="Share what your team builds or promotes..."
                    className="input-rounded"
                  />
                </label>

                <button type="submit" disabled={busy} className="btn-3d-red w-full">
                  <UserCheck className="h-4 w-4" /> Save Profile
                </button>
              </form>
            </div>

            <div className="portal-card-rounded p-6 lg:col-span-7">
              <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-4">
                <div>
                  <span className="font-mono-tech text-xs text-[var(--accent-red-text)] uppercase">
                    YOUR REQUESTS
                  </span>
                  <h2 className="font-display text-xl font-bold">Inquiry History</h2>
                </div>
                <Link
                  to="/partnerships#inquiry"
                  className="font-display inline-flex items-center gap-1 text-xs font-bold text-[var(--bg-cream)] uppercase hover:underline"
                >
                  New Brief <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {inquiries.length > 0 ? (
                <div className="divide-y divide-[var(--border-glass)]">
                  {inquiries.map((inq) => {
                    const customDeliv = parseDeliverables(inq.custom_deliverables_json);
                    return (
                      <div key={inq.id} className="py-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <strong className="text-base text-[var(--text-main)]">
                                {inq.brand}
                              </strong>
                              {inq.plan_type === "custom" && (
                                <span className="font-mono-tech rounded-full bg-[var(--bg-cream)] px-2 py-0.5 text-[10px] font-bold text-[#120b0e] uppercase">
                                  Custom
                                </span>
                              )}
                            </div>
                            <span className="font-mono-tech text-xs text-[var(--text-muted)]">
                              {inq.plan_title} · Offer ₹{formatIndianNumber(inq.budget_inr)}
                              {inq.timeline ? ` · ${inq.timeline}` : ""}
                            </span>
                          </div>
                          <span className="font-mono-tech rounded-full border border-[var(--border-glass)] px-3 py-1 text-xs text-[var(--bg-cream)] uppercase">
                            {inq.status}
                          </span>
                        </div>
                        {customDeliv.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {customDeliv.map((d) => (
                              <span
                                key={d}
                                className="font-mono-tech rounded-full bg-[var(--bg-deep)] px-2.5 py-0.5 text-[10px] text-[var(--text-body)]"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex min-h-56 flex-col items-center justify-center text-center">
                  <Sparkles className="h-7 w-7 text-[var(--accent-red-text)]" />
                  <p className="mt-3 text-sm text-[var(--text-body)]">
                    No campaign inquiries linked to this account yet.
                  </p>
                  <Link to="/partnerships#inquiry" className="btn-3d-red mt-5">
                    Explore Plans <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="portal-card-rounded mx-auto mt-12 max-w-md p-7">
            <div className="grid grid-cols-2 gap-2 rounded-full border border-[var(--border-glass)] bg-[var(--bg-deep)] p-1.5">
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`font-display cursor-pointer rounded-full py-2.5 text-xs font-bold uppercase transition ${
                  mode === "register"
                    ? "bg-[var(--accent-red)] text-[#faf2e1]"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Create Profile
              </button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`font-display cursor-pointer rounded-full py-2.5 text-xs font-bold uppercase transition ${
                  mode === "login"
                    ? "bg-[var(--accent-red)] text-[#faf2e1]"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleAuth} className="mt-6 space-y-4">
              {mode === "register" && (
                <>
                  <label className="block">
                    <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                      Your Name
                    </span>
                    <input name="name" required maxLength={100} className="input-rounded" />
                  </label>
                  <label className="block">
                    <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                      Brand Handle
                    </span>
                    <input
                      name="handle"
                      maxLength={32}
                      placeholder="your_studio"
                      className="input-rounded"
                    />
                  </label>
                </>
              )}

              <label className="block">
                <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                  Work Email
                </span>
                <input
                  type="email"
                  name="email"
                  required
                  maxLength={254}
                  className="input-rounded"
                />
              </label>

              <label className="block">
                <span className="font-mono-tech mb-1 block text-xs text-[var(--text-body)] uppercase">
                  Password
                </span>
                <input
                  type="password"
                  name="password"
                  required
                  minLength={10}
                  className="input-rounded"
                />
                <span className="mt-1 block text-xs text-[var(--text-muted)]">
                  Minimum 10 characters.
                </span>
              </label>

              <button type="submit" disabled={busy} className="btn-3d-red w-full">
                {busy
                  ? "Working..."
                  : mode === "register"
                    ? "Create Client Profile"
                    : "Sign In to Portal"}
              </button>
            </form>

            <p className="mt-5 border-t border-[var(--border-glass)] pt-4 text-xs text-[var(--text-muted)]">
              Note: Creating an account is optional. Brands can submit preset or custom plan briefs
              directly on Partnerships.
            </p>
          </div>
        )}
      </div>
    </PageShellMotion>
  );
}
