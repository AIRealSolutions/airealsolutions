import type { Metadata } from "next";
import "../onboarding/onboarding.css";
import SiteChrome from "../onboarding/_components/SiteChrome";

export const metadata: Metadata = {
  title: { default: "Meet your AI agents | AI Real Solutions", template: "%s | AI Real Solutions" },
  description: "Specialist AI agents for real estate, financial advising, health care, home repair, construction, landscaping, cleaning, car detailing, barbershops, junk removal, retail, e-commerce, consignment, pet sitting, product sales, social media, real estate investing and small business — plus personal agents for privacy, scheduling, family care, news, email, travel, stocks, shopping, legal paperwork, home security, home automation and a full personal assistant. Cicero, our Factory manager, coordinates every build.",
};

// Shareable start pages, one per specialty (see docs/factory-industry-onboarding.md).
export default function StartLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome>{children}</SiteChrome>;
}
