import { Check, Copy, Download, ExternalLink, Mail, Send } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { SiteContent } from "../types/content";
import { ProximityHeading } from "./ProximityHeading";

interface ContactSectionProps {
  brand: SiteContent["brand"];
  contact: SiteContent["contact"];
  services: SiteContent["services"];
  selectedPackage: string;
}

export function ContactSection({
  brand,
  contact,
  services,
  selectedPackage,
}: ContactSectionProps) {
  const [pkgValue, setPkgValue] = useState(selectedPackage || "Custom Campaign");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: "idle" | "success" | "error"; text: string }>({
    kind: "idle",
    text: "",
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (selectedPackage) {
      setPkgValue(selectedPackage);
    }
  }, [selectedPackage]);

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText(contact.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;

    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector<HTMLElement>(":invalid");
      firstInvalid?.focus();
      form.reportValidity();
      return;
    }

    const fd = new FormData(form);
    const botTrap = String(fd.get("botcheck") || "");
    if (botTrap) return;

    const senderName = String(fd.get("name") || "").trim();
    const senderEmail = String(fd.get("email") || "").trim();
    const company = String(fd.get("brand") || "").trim();
    const chosenPackage = String(fd.get("package") || "Custom Campaign").trim();
    const message = String(fd.get("message") || "").trim();

    if (!contact.web3formsAccessKey) {
      const subject = encodeURIComponent(
        `Brand Inquiry (${chosenPackage}) — ${company || senderName}`,
      );
      const body = encodeURIComponent(
        `Name: ${senderName}\nEmail: ${senderEmail}\nBrand: ${company || "N/A"}\nPackage: ${chosenPackage}\n\nBrief:\n${message}`,
      );
      window.location.href = `mailto:${contact.email}?subject=${subject}&body=${body}`;
      setStatus({
        kind: "success",
        text: `Opened your email app addressed to ${contact.email}. To receive instant form submissions without opening an email app, paste your free Web3Forms access key into public/content.json.`,
      });
      return;
    }

    setSubmitting(true);
    setStatus({ kind: "idle", text: "" });
    try {
      const res = await fetch(contact.web3formsEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          access_key: contact.web3formsAccessKey,
          subject: `REX ER KHELA Inquiry: ${chosenPackage} — ${company || senderName}`,
          from_name: senderName,
          email: senderEmail,
          brand: company,
          package: chosenPackage,
          message,
        }),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Submission failed. Please try email directly.");
      }
      form.reset();
      setStatus({
        kind: "success",
        text: "Inquiry sent! Pritam will get back to you soon.",
      });
    } catch (err) {
      setStatus({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : `Could not submit form. Please email ${contact.email} directly.`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section id="contact" className="page-section" aria-labelledby="contact-heading">
      <div className="container">
        <span className="eyebrow">
          <Mail size={14} aria-hidden="true" />
          Brand Contact
        </span>
        <ProximityHeading id="contact-heading" label="Let's Build A Campaign" />
        <p className="section-subtitle">{contact.responseNote}</p>

        <div className="contact-grid">
          <div className="glass-panel contact-panel">
            <form
              aria-labelledby="contact-heading"
              method="POST"
              action={contact.web3formsEndpoint}
              onSubmit={handleSubmit}
              noValidate
            >
              {/* Accessible honeypot spam trap */}
              <input
                type="text"
                name="botcheck"
                tabIndex={-1}
                aria-hidden="true"
                autoComplete="off"
                className="visually-hidden"
              />

              <div className="field">
                <label htmlFor="contact-name">
                  Full name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="contact-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  required
                  minLength={2}
                />
                <div className="field-error">
                  <span role="img" aria-label="Error">⚠</span> Please enter your name (at least 2 characters).
                </div>
              </div>

              <div className="field">
                <label htmlFor="contact-email">
                  Work email <span aria-hidden="true">*</span>
                </label>
                <span id="contact-email-hint" className="hint">
                  Format: name@company.com
                </span>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  aria-describedby="contact-email-hint"
                  required
                />
                <div className="field-error">
                  <span role="img" aria-label="Error">⚠</span> Enter a valid email address like name@company.com.
                </div>
              </div>

              <div className="field">
                <label htmlFor="contact-brand">Brand or Agency</label>
                <input
                  id="contact-brand"
                  name="brand"
                  type="text"
                  autoComplete="organization"
                  enterKeyHint="next"
                />
              </div>

              <div className="field">
                <label htmlFor="contact-package">Interested Package</label>
                <select
                  id="contact-package"
                  name="package"
                  value={pkgValue}
                  onChange={(ev) => setPkgValue(ev.target.value)}
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.title}>
                      {s.title} ({s.priceLabel})
                    </option>
                  ))}
                  <option value="Custom Campaign">Custom Campaign</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="contact-message">
                  Campaign brief <span aria-hidden="true">*</span>
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  enterKeyHint="send"
                  required
                  minLength={10}
                  placeholder="Share your game/product, target timeline, and deliverables..."
                />
                <div className="field-error">
                  <span role="img" aria-label="Error">⚠</span> Please share a brief note (at least 10 characters).
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: "100%" }}>
                <Send size={17} aria-hidden="true" />
                <span>{submitting ? "Sending Inquiry..." : "Send Brand Inquiry"}</span>
              </button>

              <div role="status" aria-live="polite">
                {status.kind !== "idle" && (
                  <p className={`form-status ${status.kind}`}>{status.text}</p>
                )}
              </div>
            </form>
          </div>

          <aside className="glass-panel contact-panel">
            <h3 style={{ margin: "0 0 0.4rem", fontFamily: "var(--font-display)", fontSize: "1.35rem", color: "var(--accent-cream)" }}>
              Direct Channels
            </h3>
            <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-secondary)" }}>
              Need the one-page media kit or prefer direct email? Everything is one tap away.
            </p>

            <div className="contact-direct-list">
              <div className="contact-direct-item">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                    DIRECT EMAIL
                  </div>
                  <a
                    href={`mailto:${contact.email}`}
                    style={{ fontWeight: 600, wordBreak: "break-all", color: "var(--accent-cream)" }}
                  >
                    {contact.email}
                  </a>
                </div>
                <button
                  type="button"
                  className="scene-pill-btn"
                  onClick={handleCopyEmail}
                  aria-label="Copy email address"
                >
                  {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>

              <a
                href={brand.mediaKitPdf}
                download="REX-ER-KHELA-Media-Kit.pdf"
                className="btn btn-cyan"
                style={{ width: "100%" }}
              >
                <Download size={17} aria-hidden="true" />
                <span>Download Media Kit (PDF)</span>
              </a>

              <a
                href={brand.socials.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-glass"
                style={{ width: "100%" }}
              >
                <span>Instagram ({brand.handle})</span>
                <ExternalLink size={15} aria-hidden="true" />
              </a>

              <a
                href={brand.socials.youtube}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-glass"
                style={{ width: "100%" }}
              >
                <span>YouTube ({brand.handle})</span>
                <ExternalLink size={15} aria-hidden="true" />
              </a>

              <a
                href={brand.socials.discord}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-glass"
                style={{ width: "100%" }}
              >
                <span>Discord (Bangla Gamers)</span>
                <ExternalLink size={15} aria-hidden="true" />
              </a>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
