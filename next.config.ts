import type { NextConfig } from "next";

// The old industry pages moved to shareable start pages at /start/<slug>.
const MOVED = ["real-estate", "financial-advising", "health-care", "home-repair", "construction"];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return MOVED.map((slug) => ({ source: `/onboarding/${slug}`, destination: `/start/${slug}`, permanent: true }));
  },
};

export default nextConfig;
