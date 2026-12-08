import type { Metadata } from "next";
import "./onboarding.css";
import SiteChrome from "./_components/SiteChrome";

export const metadata: Metadata = {
  title: { default: "Industry onboarding | AI Real Solutions", template: "%s | AI Real Solutions" },
  description:
    "Custom onboarding for real estate, financial advising, health care, home repair, construction, landscaping, cleaning, car detailing, barbershops and junk removal — or build something special. Our AI agents read your website and accounts, design your scheduling, CRM, marketing, social media, accounting and customer portal, and build a free preview.",
};

// Industry onboarding hub (see docs/factory-industry-onboarding.md).
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome>{children}</SiteChrome>;
}
