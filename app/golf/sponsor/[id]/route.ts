import { NextResponse } from "next/server";
import { serviceRpc } from "../../../lib/integrations/server";
import { signedIn } from "../../lib/me";
import { getSponsors } from "../../lib/sponsors";

/** Counts the tap, then goes to the sponsor's website (always the address on file, never one from the link). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const url = new URL(request.url);
  const id = Number((await params).id);
  const sponsor = (await getSponsors()).find((s) => s.id === id);
  if (!sponsor?.url) return NextResponse.redirect(new URL("/golf", url), 302);
  if (await signedIn()) {
    await serviceRpc("golf_sponsor_count", { p: { course: Number(url.searchParams.get("course")) || 0, items: [{ id, spot: "click" }] } }).catch((e: Error) =>
      console.error("[golf-sponsor]", e.message),
    );
  }
  return NextResponse.redirect(sponsor.url, { status: 302, headers: { "Cache-Control": "no-store" } });
}
