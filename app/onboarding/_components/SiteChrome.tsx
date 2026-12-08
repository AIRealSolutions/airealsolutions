import { FACTORY_MANAGER } from "../../lib/onboarding/catalog-data";

/** Site header plus the onboarding sub-navigation, shared by /onboarding and /start. Content goes inside `.ob`. */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home">
          <span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span>
          <span>Real Solutions</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="/start">Agents</a>
          <a href="/services">Services</a>
          <a href="/factory">Factory</a>
          <a href="/login">Login</a>
          <a className="nav-cta" href="/build">Build Something</a>
        </nav>
      </header>
      <div className="ob">
        <nav className="ob-subnav" aria-label="Onboarding navigation">
          <a className="brand-link" href="/start">✦ Meet the agents</a>
          <a href="/start#business">Business</a>
          <a href="/start#personal">Personal</a>
          <a href="/onboarding">How onboarding works</a>
          <span className="spacer" />
          <a href="/onboarding/start?path=agent">Talk to {FACTORY_MANAGER.name} →</a>
        </nav>
        <main>{children}</main>
      </div>
    </>
  );
}
