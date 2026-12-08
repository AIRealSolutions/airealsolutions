// Prospect Scout: scan a prospect's website (and the social profiles it links to). POST { website, links? }
// Reuses the onboarding Discovery agent: public addresses only, short timeouts, a handful of pages.
// Returns the knowledge base (business details, services, tools they already use, and gaps worth fixing).
import { errorResponse, HttpError, readJson } from "../../../../lib/integrations/server";
import { requireOffice, WORK } from "../../../../lib/office/server";
import { discover } from "../../../../lib/onboarding/server/discover";

export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    await requireOffice(request, WORK);
    const { website, links } = await readJson<{ website?: string; links?: string[] }>(request);
    const site = String(website ?? "").trim().slice(0, 400);
    const extra = (Array.isArray(links) ? links : []).map((l) => String(l).trim().slice(0, 400)).filter(Boolean).slice(0, 6);
    if (!site && !extra.length) throw new HttpError(400, "Enter a website address to scan.");
    const knowledge = await discover({ website: site, links: extra });
    return Response.json({ knowledge });
  } catch (e) {
    return errorResponse(e);
  }
}
