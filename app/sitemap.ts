import type { MetadataRoute } from "next";
import { PRODUCTS } from "./lib/products/catalog";
import { INDUSTRIES, startPath } from "./lib/onboarding/industries";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/start", ...INDUSTRIES.map((d) => startPath(d.code)), "/services", "/products", ...PRODUCTS.map((p) => `/${p.slug}`), "/about", "/contact", "/build", "/recycling", "/onboarding", "/factory", "/golf", "/golf/leaderboard", "/site-map"];

  return routes.map((route, index) => ({
    url: `https://airealsolutions.com${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: index === 0 ? 1 : route.startsWith("/start") || route === "/build" ? 0.95 : route === "/factory" ? 0.9 : 0.8,
  }));
}
