import type { Metadata } from "next";
import "./onboarding.css";

export const metadata: Metadata = {
  title: { default: "Industry onboarding | AI Real Solutions", template: "%s | AI Real Solutions" },
  description:
    "Custom onboarding for real estate, financial advising, health care, home repair and construction — or build something special. Our AI agents read your website and accounts, design your scheduling, CRM, marketing, social media, accounting and customer portal, and build a free preview.",
};

// Industry onboarding hub (see docs/factory-industry-onboarding.md).
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home">
          <span className="brand-mark">AI</span>
          <span>Real Solutions</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="/services">Services</a>
          <a href="/products">Products</a>
          <a href="/factory">Factory</a>
          <a href="/login">Login</a>
          <a className="nav-cta" href="/build">Build Something</a>
        </nav>
      </header>
      <div className="ob">
        <nav className="ob-subnav" aria-label="Onboarding navigation">
          <a className="brand-link" href="/onboarding">✦ Onboarding</a>
          <a href="/onboarding#industries">Industries</a>
          <a href="/onboarding#portal">Customer portal</a>
          <a href="/onboarding#addons">Add-ons</a>
          <span className="spacer" />
          <a href="/onboarding/start?path=agent">Talk to the onboarding agent →</a>
        </nav>
        <main>{children}</main>
      </div>
    </>
  );
}
