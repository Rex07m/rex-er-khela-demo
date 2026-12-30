import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Check, CheckCircle2, Sliders, Sparkles, TicketPercent, X } from "lucide-react";
import type { PartnershipPlan } from "@/types/portfolio";
import { formatIndianNumber } from "@/lib/PortfolioContext";

const CUSTOM_DELIVERABLE_OPTIONS = [
  "Instagram Reel(s)",
  "Instagram Stories + CTA Link",
  "YouTube Video / Shoutout",
  "Bangaliana SMP Live Event",
  "Raw UGC Ad File",
  "30-Day Paid Ad Whitelisting",
  "Pinned Comment & Bio Link",
];

interface VerifiedCoupon {
  couponCode: string;
  discountPct: number;
  weekKey: string;
  winnerTag: string;
}

export function InquiryForm({
  plans,
  selectedPlanId,
  modeOverride,
  initialCouponCode,
  contactEmail,
}: {
  plans: PartnershipPlan[];
  selectedPlanId?: string;
  modeOverride?: "preset" | "custom";
  initialCouponCode?: string;
  contactEmail: string;
}) {
  const initialPlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];
  const [planType, setPlanType] = useState<"preset" | "custom">(
    modeOverride ?? (selectedPlanId === "custom" ? "custom" : "preset"),
  );
  const [planId, setPlanId] = useState(initialPlan?.id ?? "reel");
  const [offer, setOffer] = useState<number>(initialPlan?.priceInr ?? 1999);
  const [customTitle, setCustomTitle] = useState("");
  const [customDeliverables, setCustomDeliverables] = useState<string[]>(["Instagram Reel(s)"]);

  const [couponInput, setCouponInput] = useState(initialCouponCode ?? "");
  const [appliedCoupon, setAppliedCoupon] = useState<VerifiedCoupon | null>(null);
  const [couponStatusMsg, setCouponStatusMsg] = useState("");
  const [couponErrMsg, setCouponErrMsg] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (modeOverride) {
      setPlanType(modeOverride);
      return;
    }
    if (selectedPlanId === "custom") {
      setPlanType("custom");
      return;
    }
    if (selectedPlanId) {
      const matched = plans.find((p) => p.id === selectedPlanId);
      if (matched) {
        setPlanType("preset");
        setPlanId(matched.id);
        setOffer(matched.priceInr);
      }
    }
  }, [selectedPlanId, modeOverride, plans]);

  const validateAndApplyCoupon = useCallback(async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    setCheckingCoupon(true);
    setCouponErrMsg("");
    setCouponStatusMsg("");
    try {
      const res = await fetch("/api/tournament/validate-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponCode: trimmed }),
      });
      const data = (await res.json()) as Partial<VerifiedCoupon> & { valid?: boolean; error?: string };
      if (!res.ok || !data.valid || !data.couponCode) {
        setAppliedCoupon(null);
        throw new Error(data.error || "Invalid or redeemed tournament coupon.");
      }
      setAppliedCoupon({
        couponCode: data.couponCode,
        discountPct: data.discountPct ?? 50,
        weekKey: data.weekKey ?? "",
        winnerTag: data.winnerTag ?? "",
      });
      setCouponInput(data.couponCode);
      setCouponStatusMsg(
        `Applied ${data.discountPct ?? 50}% OFF (${data.weekKey} Champion: ${data.winnerTag})`,
      );
    } catch (err) {
      setCouponErrMsg(err instanceof Error ? err.message : "Could not validate coupon.");
    } finally {
      setCheckingCoupon(false);
    }
  }, []);

  useEffect(() => {
    if (initialCouponCode && initialCouponCode.trim()) {
      setCouponInput(initialCouponCode.trim());
      void validateAndApplyCoupon(initialCouponCode.trim());
    }
  }, [initialCouponCode, validateAndApplyCoupon]);

  const currentPlan = plans.find((p) => p.id === planId) ?? plans[0];
  const discountPct = appliedCoupon?.discountPct ?? 0;
  const discountedFinalOffer =
    discountPct > 0 ? Math.max(0, Math.round(offer * (1 - discountPct / 100))) : offer;

  function toggleDeliverable(label: string) {
    setCustomDeliverables((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setStatus("sending");
    setFeedback("");

    const fd = new FormData(formEl);
    const payload = {
      name: fd.get("name"),
      email: fd.get("email"),
      brand: fd.get("brand"),
      planType,
      planId: planType === "custom" ? "custom" : planId,
      customTitle: planType === "custom" ? customTitle : "",
      customDeliverables: planType === "custom" ? customDeliverables : [],
      offer,
      couponCode: appliedCoupon?.couponCode ?? "",
      timeline: fd.get("timeline"),
      message: fd.get("message"),
      website: fd.get("website"),
    };

    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        finalOffer?: number;
        discountPct?: number;
        emailSent?: boolean;
        emailStatus?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not submit your inquiry.");
      }

      const discountNote =
        data.discountPct && data.discountPct > 0
          ? ` (${data.discountPct}% Weekly Tournament discount applied -> Final ₹${formatIndianNumber(data.finalOffer ?? discountedFinalOffer)}!)`
          : "";

      setStatus("sent");
      setFeedback(
        data.emailSent
          ? `Your campaign request has been sent to REX ER KHELA${discountNote}! Track status in Client Portal.`
          : `Your ${planType === "custom" ? "custom plan request" : "plan offer"} is saved${discountNote}! (${contactEmail} email notification awaits Resend API setup.)`,
      );
      formEl.reset();
      if (planType === "custom") setCustomTitle("");
      if (appliedCoupon) {
        setAppliedCoupon(null);
        setCouponInput("");
        setCouponStatusMsg("");
      }
    } catch (err) {
      setStatus("error");
      setFeedback(err instanceof Error ? err.message : "Failed to submit inquiry.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Mode Switcher: Choose Plan vs Custom Plan Request */}
      <div className="grid grid-cols-2 gap-2 rounded-full border border-[var(--border-glass)] bg-[var(--bg-deep)] p-1.5">
        <button
          type="button"
          onClick={() => setPlanType("preset")}
          className={`font-display cursor-pointer rounded-full py-2.5 text-xs font-bold uppercase transition sm:text-sm ${
            planType === "preset"
              ? "bg-[var(--accent-red)] text-[#faf2e1] shadow-[0_6px_16px_rgba(220,38,38,0.45)]"
              : "text-[var(--text-body)] hover:text-[var(--bg-cream)]"
          }`}
        >
          Choose a Preset Plan
        </button>
        <button
          type="button"
          onClick={() => setPlanType("custom")}
          className={`font-display inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold uppercase transition sm:text-sm ${
            planType === "custom"
              ? "bg-[var(--bg-cream)] text-[#120b0e] shadow-[0_6px_16px_rgba(250,242,225,0.28)]"
              : "text-[var(--text-body)] hover:text-[var(--bg-cream)]"
          }`}
        >
          <Sliders className="h-3.5 w-3.5" /> Custom Plan Request
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="font-mono-tech mb-1.5 block text-xs text-[var(--text-body)] uppercase">
            Your Name *
          </span>
          <input
            required
            name="name"
            maxLength={100}
            autoComplete="name"
            placeholder="Alex Rivera"
            className="input-rounded"
          />
        </label>

        <label className="block">
          <span className="font-mono-tech mb-1.5 block text-xs text-[var(--text-body)] uppercase">
            Work Email *
          </span>
          <input
            required
            type="email"
            name="email"
            maxLength={254}
            autoComplete="email"
            placeholder="alex@gamebrand.com"
            className="input-rounded"
          />
        </label>

        <label className="block">
          <span className="font-mono-tech mb-1.5 block text-xs text-[var(--text-body)] uppercase">
            Brand / Studio *
          </span>
          <input
            required
            name="brand"
            maxLength={140}
            placeholder="PixelForge Studios"
            className="input-rounded"
          />
        </label>

        <label className="block">
          <span className="font-mono-tech mb-1.5 block text-xs text-[var(--text-body)] uppercase">
            Target Timeline
          </span>
          <input
            name="timeline"
            maxLength={120}
            placeholder="e.g. Next 2 weeks / Jan Launch"
            className="input-rounded"
          />
        </label>

        {planType === "preset" ? (
          <>
            <label className="block">
              <span className="font-mono-tech mb-1.5 block text-xs text-[var(--text-body)] uppercase">
                Choose Plan *
              </span>
              <select
                name="planId"
                value={planId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setPlanId(nextId);
                  const found = plans.find((p) => p.id === nextId);
                  if (found) setOffer(found.priceInr);
                }}
                className="input-rounded"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} · ₹{formatIndianNumber(p.priceInr)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-mono-tech mb-1.5 flex items-center justify-between text-xs text-[var(--text-body)] uppercase">
                <span>Your Offer Before Discount (₹) *</span>
                {currentPlan && (
                  <span className="text-[11px] text-[var(--accent-red-text)]">
                    Listed: ₹{formatIndianNumber(currentPlan.priceInr)}
                  </span>
                )}
              </span>
              <input
                required
                type="number"
                name="offer"
                min={0}
                max={10000000}
                step={100}
                value={offer}
                onChange={(e) => setOffer(Number(e.target.value))}
                className="input-rounded"
              />
            </label>
          </>
        ) : (
          <>
            <label className="block">
              <span className="font-mono-tech mb-1.5 block text-xs text-[var(--bg-cream)] uppercase">
                Custom Plan Title *
              </span>
              <input
                required
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                maxLength={120}
                placeholder="e.g. 3 Reels + SMP Tournament Bundle"
                className="input-rounded"
              />
            </label>

            <label className="block">
              <span className="font-mono-tech mb-1.5 block text-xs text-[var(--bg-cream)] uppercase">
                Proposed Base Budget (₹) *
              </span>
              <input
                required
                type="number"
                name="offer"
                min={0}
                max={10000000}
                step={100}
                value={offer}
                onChange={(e) => setOffer(Number(e.target.value))}
                className="input-rounded"
              />
            </label>

            <div className="sm:col-span-2">
              <span className="font-mono-tech mb-2 block text-xs text-[var(--text-body)] uppercase">
                Select Deliverables Needed for Your Custom Plan
              </span>
              <div className="flex flex-wrap gap-2">
                {CUSTOM_DELIVERABLE_OPTIONS.map((item) => {
                  const checked = customDeliverables.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleDeliverable(item)}
                      className={`deliverable-chip-toggle inline-flex items-center gap-1.5 ${
                        checked ? "is-checked" : ""
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Weekly Tournament 50% Winner Coupon Box */}
      <div className="rounded-3xl border border-[var(--border-red)] bg-[var(--bg-deep)]/75 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-tech inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-amber)] uppercase">
            <TicketPercent className="h-4 w-4 text-[var(--accent-red-text)]" />
            Weekly Arcade Champion Coupon (50% OFF)
          </span>
          {appliedCoupon && (
            <button
              type="button"
              onClick={() => {
                setAppliedCoupon(null);
                setCouponInput("");
                setCouponStatusMsg("");
                setCouponErrMsg("");
              }}
              className="font-mono-tech inline-flex cursor-pointer items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--bg-cream)]"
            >
              <X className="h-3 w-3" /> Remove
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
          <input
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value)}
            placeholder="e.g. REX50-2026W53-XXXX (from Weekly #1 Claim)"
            className="input-rounded flex-1 font-mono-tech text-xs uppercase"
          />
          <button
            type="button"
            disabled={checkingCoupon || !couponInput.trim()}
            onClick={() => void validateAndApplyCoupon(couponInput)}
            className="btn-3d-cream !min-h-11 shrink-0 !px-5 !text-xs disabled:opacity-50"
          >
            {checkingCoupon ? "Verifying..." : "Apply 50% Code"}
          </button>
        </div>

        {couponStatusMsg && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent-amber)]/40 bg-[#1a1308]/90 px-3.5 py-2.5 text-xs">
            <span className="font-medium text-[var(--accent-amber)]">{couponStatusMsg}</span>
            <span className="font-mono-tech font-bold text-[var(--bg-cream)]">
              ₹{formatIndianNumber(offer)} → ₹{formatIndianNumber(discountedFinalOffer)} Final
            </span>
          </div>
        )}

        {couponErrMsg && (
          <p className="mt-2 text-xs text-[var(--accent-red-text)]">{couponErrMsg}</p>
        )}
      </div>

      <label className="block">
        <span className="font-mono-tech mb-1.5 block text-xs text-[var(--text-body)] uppercase">
          Campaign Brief & Goals *
        </span>
        <textarea
          required
          name="message"
          rows={4}
          minLength={5}
          maxLength={2000}
          placeholder="Tell us about your game/product, target audience, desired hook, deliverables, and timeline..."
          className="input-rounded resize-y"
        />
      </label>

      <label className="sr-only" aria-hidden="true">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <button
          type="submit"
          disabled={status === "sending"}
          className={planType === "custom" ? "btn-3d-cream" : "btn-3d-red"}
        >
          {status === "sending" ? (
            "Sending request..."
          ) : planType === "custom" ? (
            <>
              Submit Custom Plan Request <ArrowUpRight className="h-4 w-4" />
            </>
          ) : (
            <>
              Send Plan Offer <ArrowUpRight className="h-4 w-4" />
            </>
          )}
        </button>
        <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-red-text)]" />
          Stored securely & linked to Client Portal if signed in
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            status === "sent"
              ? "border-[var(--border-cream)] bg-[var(--bg-cream)]/10 text-[var(--bg-cream)]"
              : "border-[var(--border-red)] bg-[var(--accent-red-soft)] text-[var(--accent-red-text)]"
          }`}
        >
          {status === "sent" && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-amber)]" />}
          <span>{feedback}</span>
        </div>
      )}
    </form>
  );
}
