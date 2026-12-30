import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUpRight, Check, Mail, Sliders } from "lucide-react";
import { formatIndianNumber, usePortfolioData } from "@/lib/PortfolioContext";
import { PageShellMotion, RevealBlock, TiltCard } from "@/components/MotionPrimitives";
import { InquiryForm } from "@/components/InquiryForm";
import "@/styles/partnerships.css";

export function PartnershipsPage() {
  const { data, loading } = usePortfolioData();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedPlan = searchParams.get("plan") || undefined;
  const initialCoupon = searchParams.get("coupon") || undefined;
  const [formMode, setFormMode] = useState<"preset" | "custom">(
    selectedPlan === "custom" ? "custom" : "preset",
  );

  useEffect(() => {
    if (selectedPlan === "custom") setFormMode("custom");
    else if (selectedPlan) setFormMode("preset");

    if (window.location.hash === "#inquiry") {
      const el = document.getElementById("inquiry");
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }
  }, [selectedPlan]);

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <div className="h-96 animate-pulse rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  const { plans, profile } = data;

  return (
    <PageShellMotion>
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <section className="relative border-b border-[var(--border-glass)] pb-14">
          <div className="max-w-3xl">
            <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
              BRAND COLLABORATIONS · CHOOSE OR CUSTOMIZE
            </span>
            <h1 className="font-display mt-2 text-4xl font-bold sm:text-6xl">
              GOOD FIT. <span className="text-[var(--accent-red-text)]">GOOD GAME.</span>
              <br />
              GOOD STORY.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[var(--text-body)]">
              Choose one of our ready-made creator packages in INR, or submit a{" "}
              <strong className="text-[var(--bg-cream)]">Custom Plan Request</strong> tailored to
              your brand launch, deliverables, and timeline.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href="#inquiry"
                onClick={() => setFormMode("preset")}
                className="btn-3d-red"
              >
                Choose a Plan <ArrowDown className="h-4 w-4" />
              </a>
              <a
                href="#inquiry"
                onClick={() => {
                  setFormMode("custom");
                  setSearchParams({ plan: "custom" });
                }}
                className="btn-3d-cream"
              >
                <Sliders className="h-4 w-4" /> Request Custom Plan
              </a>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="offer-badge-3d animate-float-3d mt-6 lg:absolute lg:top-6 lg:right-8 lg:mt-0"
          >
            OPEN
            <br />
            TO
            <br />
            OFFERS
          </div>
        </section>

        {/* Choose Plan + Custom Plan Cards */}
        <section className="mt-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
                CHOOSE YOUR PACKAGE
              </span>
              <h2 className="font-display mt-1 text-3xl font-bold sm:text-4xl">
                Preset plans or build your own
              </h2>
            </div>
            <span className="font-mono-tech text-xs text-[var(--text-muted)]">
              Every plan is open to counteroffers
            </span>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-5">
            {plans.map((plan, idx) => {
              const isSelected = selectedPlan === plan.id && formMode === "preset";
              return (
                <RevealBlock key={plan.id} delay={idx * 0.04}>
                  <TiltCard
                    className={`rate-card-rounded ${
                      plan.featured ? "is-featured" : ""
                    } ${isSelected ? "is-selected" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech text-xs text-[var(--accent-red-text)]">
                        PLAN 0{idx + 1}
                      </span>
                      {plan.featured && (
                        <span className="font-mono-tech rounded-full bg-[var(--accent-red)] px-2.5 py-0.5 text-[10px] font-bold text-[#faf2e1] uppercase">
                          Popular
                        </span>
                      )}
                    </div>

                    <h3 className="font-display mt-4 text-lg font-bold">{plan.title}</h3>
                    <span className="font-mono-tech mt-1 text-xs text-[var(--accent-amber)]">
                      {plan.tagline}
                    </span>
                    <p className="mt-3 text-xs leading-relaxed text-[var(--text-body)]">
                      {plan.description}
                    </p>

                    <ul className="mt-4 flex-1 space-y-2 border-t border-[var(--border-glass)] pt-4 text-xs text-[var(--text-body)]">
                      {plan.deliverables.map((d) => (
                        <li key={d} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-red-text)]" />
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-6 border-t border-[var(--border-glass)] pt-4">
                      <span className="font-mono-tech block text-[10px] text-[var(--text-muted)] uppercase">
                        Starting from
                      </span>
                      <strong className="font-display mt-1 block text-2xl font-bold text-[var(--bg-cream)]">
                        ₹{formatIndianNumber(plan.priceInr)}
                      </strong>
                      <button
                        type="button"
                        onClick={() => {
                          setFormMode("preset");
                          setSearchParams({ plan: plan.id });
                          document.getElementById("inquiry")?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className={`font-display mt-4 inline-flex w-full cursor-pointer items-center justify-between rounded-full px-4 py-2.5 text-xs font-bold uppercase transition ${
                          isSelected
                            ? "bg-[var(--bg-cream)] text-[#120b0e]"
                            : "border border-[var(--border-glass)] bg-[var(--bg-deep)] text-[var(--bg-cream)] hover:border-[var(--border-red)]"
                        }`}
                      >
                        {isSelected ? "Plan Chosen ✓" : "Choose Plan"}{" "}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </TiltCard>
                </RevealBlock>
              );
            })}

            {/* 5th Card: Custom Plan Request (Cream Hero Card) */}
            <RevealBlock delay={0.18}>
              <TiltCard glowColor="rgba(220, 38, 38, 0.14)" className="rate-card-custom">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-xs font-bold text-[#b91c1c] uppercase">
                    CUSTOM
                  </span>
                  <span className="font-mono-tech rounded-full bg-[#120b0e] px-2.5 py-0.5 text-[10px] font-bold text-[#faf2e1] uppercase">
                    Flexible
                  </span>
                </div>

                <h3 className="font-display mt-4 text-lg font-bold text-[#120b0e]">
                  Custom Plan Request
                </h3>
                <span className="font-mono-tech mt-1 text-xs font-semibold text-[#991b1b]">
                  Tailored campaign scope
                </span>
                <p className="mt-3 text-xs leading-relaxed text-[#332127]">
                  Need multi-Reel bundles, SMP tournaments, YouTube crossovers, or paid ad
                  whitelisting? Design your exact deliverables below.
                </p>

                <ul className="mt-4 flex-1 space-y-2 border-t border-[#120b0e]/15 pt-4 text-xs text-[#24171c]">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#dc2626]" />
                    <span>Pick any mix of Reels, Stories & SMP</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#dc2626]" />
                    <span>Custom usage & exclusivity terms</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#dc2626]" />
                    <span>Propose your custom campaign budget</span>
                  </li>
                </ul>

                <div className="mt-6 border-t border-[#120b0e]/15 pt-4">
                  <span className="font-mono-tech block text-[10px] text-[#573a42] uppercase">
                    Budget
                  </span>
                  <strong className="font-display mt-1 block text-xl font-bold text-[#120b0e]">
                    Your Custom Offer
                  </strong>
                  <button
                    type="button"
                    onClick={() => {
                      setFormMode("custom");
                      setSearchParams({ plan: "custom" });
                      document.getElementById("inquiry")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="font-display mt-4 inline-flex w-full cursor-pointer items-center justify-between rounded-full bg-[#dc2626] px-4 py-2.5 text-xs font-bold text-[#faf2e1] uppercase transition hover:bg-[#b91c1c]"
                  >
                    Build Custom Plan <Sliders className="h-3.5 w-3.5" />
                  </button>
                </div>
              </TiltCard>
            </RevealBlock>
          </div>
        </section>

        {/* Inquiry & Custom Plan Builder Section */}
        <section
          id="inquiry"
          className="brief-container-rounded mt-16 scroll-mt-24 p-6 sm:p-10"
        >
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <span className="font-mono-tech text-xs tracking-widest text-[var(--accent-red-text)] uppercase">
                CHOOSE PLAN OR CUSTOM REQUEST
              </span>
              <h2 className="font-display mt-2 text-3xl font-bold sm:text-4xl">
                Send your <span className="text-[var(--accent-red-text)]">campaign brief.</span>
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-body)]">
                Switch between choosing a preset package with a counteroffer, or crafting a full
                Custom Plan Request with exact deliverables.
              </p>

              <div className="mt-8 border-t border-[var(--border-glass)] pt-6">
                <span className="font-mono-tech block text-xs text-[var(--text-muted)] uppercase">
                  Direct Creator Email
                </span>
                <a
                  href={`mailto:${profile.contactEmail}`}
                  className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-[var(--bg-cream)] underline"
                >
                  <Mail className="h-4 w-4 text-[var(--accent-red-text)]" />
                  {profile.contactEmail}
                </a>
              </div>
            </div>

            <div className="lg:col-span-8">
              <InquiryForm
                plans={plans}
                selectedPlanId={selectedPlan}
                modeOverride={formMode}
                initialCouponCode={initialCoupon}
                contactEmail={profile.contactEmail}
              />
            </div>
          </div>
        </section>
      </div>
    </PageShellMotion>
  );
}
