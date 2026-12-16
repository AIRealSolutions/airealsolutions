import type { Metadata } from "next";
import "./globals.css";
import { ldJson, SITE, siteJsonLd } from "./lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} | ${SITE.tagline}`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  authors: [{ name: SITE.name, url: SITE.url }],
  creator: SITE.name,
  publisher: SITE.name,
  category: "technology",
  keywords: [
    "AI agents for small business",
    "AI consulting",
    "business automation",
    "custom software development",
    "real estate AI agent",
    "real estate software",
    "local government software",
    "municipal AI",
    "AI clerk",
    "campaign software",
    "cemetery software",
    "workflow automation",
    "North Carolina software company",
  ],
  // Canonical URLs are set per page (see pageMetadata in lib/seo.ts), never here: a root canonical
  // would be inherited by every page that forgot one.
  openGraph: {
    title: SITE.name,
    description: SITE.description,
    url: SITE.url,
    siteName: SITE.name,
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE.name,
    description: SITE.description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  formatDetection: { telephone: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(siteJsonLd()) }} />
        {children}
      </body>
    </html>
  );
}
