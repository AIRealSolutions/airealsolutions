// Writes docs/google-business-products.md (copy for Google Business Profile products and services) from the catalog.
//   npx tsx scripts/google-business-doc.mts

import { writeFileSync } from "node:fs";
import { AGENT_PRODUCTS, SOFTWARE_PRODUCTS, type ProductDef } from "../app/lib/products/catalog";

const site = "https://airealsolutions.com";
let o = `# Google Business Profile: products and services

Each product has its own marketing page with a "Request a demo" form. Demo requests arrive in the Office CRM as leads, with the product name in the message.

## How to add them in Google

1. Open your Google Business Profile for AI Real Solutions (search "my business" on Google while signed in, or go to business.google.com).
2. **Products:** choose **Edit products** → **Add product**. Upload the product photo (download it from the image link below), then paste the name, category and description. Under **Button**, pick **Learn more** and paste the page link.
3. **Services:** choose **Edit services** → **Add custom service**. Paste the service name and the short description (Google allows 300 characters).

Google product categories group the listings on your profile. Use **Software** and **AI Agents**.

`;

function table(items: ProductDef[]) {
  let t = "| Name | Page | Photo |\n|---|---|---|\n";
  for (const p of items) t += `| ${p.name} | ${site}/${p.slug} | ${site}${p.image} |\n`;
  return t;
}

function entry(p: ProductDef) {
  const short = `${p.headline} ${p.name}: ${p.category} for ${p.audience.slice(0, 3).join(", ")}.${p.price ? ` ${p.price}.` : ""} Request a free demo.`;
  const features = p.features.map((f) => f.title).join("; ");
  const long = `${p.intro} ${p.agentName ? `${p.agentName} sets up your ${features.toLowerCase()}.` : `Features: ${features}.`}${p.price ? ` ${p.price}.` : ""} Request a free demo at airealsolutions.com/${p.slug}.`;
  if (p.name.length > 58) throw new Error(`${p.slug}: name over Google's 58 characters`);
  if (short.length > 300 || long.length > 1000) throw new Error(`${p.slug}: description too long`);
  return `\n### ${p.name}\n\n- **Product name:** ${p.name}\n- **Product category:** ${p.group === "agent" ? "AI Agents" : "Software"}\n${p.price ? `- **Price:** ${p.price}\n` : ""}- **Photo:** ${site}${p.image}\n- **Button:** Learn more → ${site}/${p.slug}\n- **Service name:** ${p.category}\n- **Service description:** ${short}\n\n**Product description:**\n\n${long}\n`;
}

o += `## AI agents\n\n${table(AGENT_PRODUCTS)}${AGENT_PRODUCTS.map(entry).join("")}\n## Software\n\n${table(SOFTWARE_PRODUCTS)}${SOFTWARE_PRODUCTS.map(entry).join("")}`;
writeFileSync(new URL("../docs/google-business-products.md", import.meta.url), o);
console.log("wrote docs/google-business-products.md");
