import type { NextConfig } from "next";

// The old industry pages moved to shareable start pages at /start/<slug>.
const MOVED = ["real-estate", "financial-advising", "health-care", "home-repair", "construction"];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The Office's SQL library reads the repository's docs/*.sql at run time.
  outputFileTracingIncludes: {
    "/api/office/sql-docs": ["./docs/*.sql"],
    "/api/office/assistant/chat": ["./docs/*.sql"],
  },
  async redirects() {
    return MOVED.map((slug) => ({ source: `/onboarding/${slug}`, destination: `/start/${slug}`, permanent: true }));
  },
};

export default nextConfig;
