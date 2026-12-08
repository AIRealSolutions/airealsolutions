import type { Metadata } from "next";
import { BRAND } from "../lib/recycling/brand";
import "./recycling.css";

export const metadata: Metadata = {
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description:
    "Post your prices, answer customers 24/7, win commercial accounts and find better buyers. Design your recycling center's system in 10 minutes and see a free preview.",
};

// YardBoost: the Factory's recycling & scrap industry onboarding (see docs/factory-verticals.md).
export default function RecyclingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home">
          <span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span>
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
      <div className="yb">
        <nav className="yb-subnav" aria-label={`${BRAND.name} navigation`}>
          <a className="yb-brand" href="/recycling"><span aria-hidden>♻</span> {BRAND.name}</a>
          <a href="/recycling#plan">Plan</a>
          <a href="/recycling#agents">AI agents</a>
          <a href="/recycling#how">How it works</a>
          <span className="spacer" />
          <a href="/recycling/start">Start free →</a>
        </nav>
        <main>{children}</main>
      </div>
    </>
  );
}
